// R1, R2, R10 (formato e identidades), R13 (c2, i), R14, R21: JSON canônico, identificador, classificação e migração.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canonical, contentId, scan, hasDuplicate } from '../../../src/progress/json.ts'
import { classifyV1, classifyV2, LIMIT, validNoticeIdentity } from '../../../src/progress/classify.ts'
import { buildMaps, convert } from '../../../src/progress/convert.ts'
import { migrate, quarantineId, readV1 } from '../../../src/progress/reconcile.ts'
import { copyNoticeId } from '../../../src/progress/backup.ts'
import { identity } from '../../../src/progress/items.ts'
import { legacyModule, m01, T0, X1 } from './helpers.mjs'

/** FNV-1a de referência, calculado de forma independente com Buffer (R13 (c2)). */
function fnvRef(text) {
  let h = 2166136261n
  for (const b of Buffer.from(text, 'utf8')) {
    h ^= BigInt(b)
    h = (h * 16777619n) % 4294967296n
  }
  return h.toString(16).padStart(8, '0')
}

test('identificador: valores da seção 3.1 e bytes UTF-8 (P21, N13)', () => {
  assert.equal(contentId('{quebrado'), '4b222f43')
  assert.equal(contentId('{"version":2,"entries":{'), '35a37569')
  assert.equal(contentId('{"route53":"mastered"}'), '7770cc0b')
  for (const t of ['ação é ótima', '😀 fora do plano básico', '\u0000', '']) assert.equal(contentId(t), fnvRef(t))
  assert.match(contentId('x'), /^[0-9a-f]{8}$/)
})

// I5 (caracterização, sem regra nova do produto): o R13 (c2) cobre acentos e caracteres fora do plano básico; aqui se
// registra o que o identificador faz com unidade substituta isolada. Os bytes UTF-8 de um texto JS com unidade isolada
// são os do U+FFFD (EF BF BD), então o identificador coincide com o do texto equivalente com U+FFFD. A referência é a
// independente por Buffer (fnvRef), não o produto.
test('identificador: unidade substituta isolada tem o valor de referência por Buffer e coincide com o do U+FFFD (caracterização)', () => {
  for (const t of ['\ud800', '\udc00', '\udc00\ud800', 'abc\ud800def', 'a\ud83d\ude00b\ud800\udc00c\udbff\udfff']) assert.equal(contentId(t), fnvRef(t), t)
  assert.deepEqual([...Buffer.from('\ud800', 'utf8')], [0xef, 0xbf, 0xbd])
  assert.equal(contentId('\ud800'), contentId('\ufffd'))
  assert.equal(contentId('abc\ud800def'), contentId('abc\ufffddef'))
  assert.notEqual(contentId('\ud800'), contentId('a\ufffdb')) // controle: textos de tamanhos diferentes não coincidem
})

test('JSON canônico: mesma identidade em ordens diferentes, sem espaços (R10)', () => {
  const a = canonical({ v1Key: 'k', reason: 'valor-new', value: { b: 1, a: [2, { d: 1, c: 0 }] } })
  const b = canonical({ value: { a: [2, { c: 0, d: 1 }], b: 1 }, reason: 'valor-new', v1Key: 'k' })
  assert.equal(a, b)
  assert.equal(a, '{"reason":"valor-new","v1Key":"k","value":{"a":[2,{"c":0,"d":1}],"b":1}}')
})

test('analisador próprio: duplicatas, inclusive com escapes (Dec-24)', () => {
  assert.equal(hasDuplicate(scan('{"a":1,"\\u0061":2}')), true)
  assert.equal(hasDuplicate(scan('{"x":[{"k":1,"k":1}]}')), true)
  assert.equal(hasDuplicate(scan('{"a":1,"b":{"a":2}}')), false)
  assert.equal(scan('{"a":1,}'), null)
  assert.equal(scan('{"a":01}'), null)
})

test('classes da v1 (P9, R9 (d), Dec-12)', () => {
  assert.equal(classifyV1(null).status, 'absent')
  assert.equal(classifyV1('{}').status, 'empty')
  assert.equal(classifyV1('{"a":"learning"}').status, 'readable')
  for (const t of ['{quebrado', 'null', '[]', '5', '"texto"', 'true', '{"a":1e400}', '{"a":{"b":[-1e400]}}']) assert.equal(classifyV1(t).status, 'unreadable', t)
})

const valid = (o = {}) =>
  JSON.stringify({
    version: 2, state: 'complete', entries: {}, sync: { seq: 0, v1Raw: null, v1Status: 'absent', baseV1: {}, baseV2: {} },
    backup: { status: 'not-needed' }, unmapped: [], quarantine: [], conflicts: [], incorporated: [], heldRemovals: [], notices: [], dismissedNotices: [], displaced: [], ...o,
  })

test('classes da v2: válida, versão futura e inválida (P9, Dec-14, Dec-24, Dec-27, Dec-30, Dec-46)', () => {
  assert.equal(classifyV2(null).kind, 'absent')
  assert.equal(classifyV2(valid()).kind, 'valid')
  assert.equal(classifyV2(valid({ extra: { z: 1 } })).kind, 'valid')
  assert.equal(classifyV2('{"version":3,"x":1e400}').kind, 'future')
  assert.equal(classifyV2('{"version":3,"a":{"k":1,"k":2}}').kind, 'future')
  assert.equal(classifyV2('{"version":3,"version":3}').kind, 'invalid')
  assert.equal(classifyV2(valid().replace('"version":2', '"version":2,"version":2')).kind, 'invalid')
  // repetição fora de `version`, com o mesmo valor e com escape (Dec-24): inválida mesmo que JSON.parse aceite
  assert.equal(classifyV2(valid({ entries: { 'demo:a@x1': 'learning' } }).replace('"entries":{', '"entries":{"demo:a@x1":"learning",')).kind, 'invalid')
  assert.equal(classifyV2(valid().replace('"state":"complete"', '"state":"complete","st\\u0061te":"complete"')).kind, 'invalid')
  assert.equal(classifyV2(valid().replace('"displaced":[]', '"displaced":[],"n":1e400')).kind, 'invalid')
  assert.equal(classifyV2(valid().replace('"displaced":[]', '"displaced":[],"n":-1e400')).kind, 'invalid')
  assert.equal(classifyV2(valid().replace('"displaced":[]', '"displaced":[],"n":1e3')).kind, 'valid')
  assert.equal(classifyV2(valid({ state: 'outro' })).kind, 'invalid')
  assert.equal(classifyV2(valid({ entries: { semArroba: 'learning' } })).kind, 'invalid')
  assert.equal(classifyV2(valid({ entries: { 'a@m': 'new' } })).kind, 'invalid')
  assert.equal(classifyV2(valid({ sync: { seq: LIMIT + 1, v1Raw: null, v1Status: 'absent', baseV1: {}, baseV2: {} } })).kind, 'invalid')
  assert.equal(classifyV2(valid({ sync: { seq: LIMIT, v1Raw: null, v1Status: 'absent', baseV1: {}, baseV2: {} } })).kind, 'valid')
  assert.equal(classifyV2('{"version":2,"entries":{').kind, 'invalid')
  const noList = JSON.parse(valid())
  delete noList.displaced
  assert.equal(classifyV2(JSON.stringify(noList)).kind, 'invalid')
})

test('recuperação: dismissedNotices e seq só com caminho sem repetição (P11, Dec-30, Dec-41)', () => {
  const id = '{"seq":3,"type":"remocoes-retidas"}'
  let c = classifyV2(`{"version":2,"dismissedNotices":[${JSON.stringify(id)},"lixo"],"sync":{"seq":1}}`)
  assert.deepEqual(c.recovery, { dismissed: [id], max: 3 })
  c = classifyV2(`{"version":2,"dismissedNotices":[${JSON.stringify(id)}],"dismissedNotices":[],"sync":{"seq":9}}`)
  assert.deepEqual(c.recovery, { dismissed: [], max: 9 })
  c = classifyV2(`{"version":2,"version":2,"dismissedNotices":[${JSON.stringify(id)}],"sync":{"seq":9}}`)
  assert.deepEqual(c.recovery, { dismissed: [], max: null })
  c = classifyV2(`{"version":2,"sync":{"seq":${LIMIT + 1}}}`)
  assert.deepEqual(c.recovery, { dismissed: [], max: null })
  assert.equal(validNoticeIdentity('{"type":"remocoes-retidas","seq":3}'), null) // não canônica
  assert.equal(validNoticeIdentity(`{"seq":${LIMIT + 1},"type":"remocoes-retidas"}`), null)
})

test('R1: as 95 chaves do M01 viram sujeito@m01 por classe (65, 24 e 6), com valor idêntico', () => {
  const { module, entries } = m01()
  const maps = buildMaps([module])
  const v1 = {}
  entries.forEach((e, i) => (v1[e.legacyKey] = i % 2 ? 'mastered' : 'learning'))
  v1['desconhecida'] = 'mastered'
  const raw = JSON.stringify(v1)
  const res = migrate(readV1(raw), maps, T0, null)
  const expected = {}
  entries.forEach((e, i) => (expected[`${e.target}@m01`] = i % 2 ? 'mastered' : 'learning'))
  assert.deepEqual({ ...res.env.entries }, expected)
  const byClass = { entity: 0, topic: 0, structure: 0 }
  for (const e of entries) byClass[e.class]++
  assert.deepEqual(byClass, { entity: 65, topic: 24, structure: 6 })
  assert.deepEqual(res.env.unmapped.map((u) => identity('unmapped', u)), ['{"reason":"sem-correspondencia","v1Key":"desconhecida","value":"mastered"}'])
  assert.equal(res.env.sync.v1Raw, raw)
})

test('R2: motivos da F4 na precedência da seção 3.1; ambíguo com dois módulos (Dec-18)', () => {
  const a = legacyModule('a1', [['comum', 'demo:mesma'], ['so-a', 'demo:a']])
  const b = legacyModule('b1', [['comum', 'demo:mesma'], ['so-b', 'demo:b']])
  const maps = buildMaps([a, b])
  const c = convert({ comum: 'mastered', 'so-a': 'learning', 'so-b': 'new', x: 5, 'so-a2': null }, maps)
  assert.deepEqual({ ...c.converted }, { 'demo:a@a1': 'learning' })
  const reasons = Object.fromEntries(c.unmapped.map((u) => [u.v1Key, u.reason]))
  assert.deepEqual(reasons, { comum: 'ambiguous-module', 'so-b': 'valor-new', x: 'sem-correspondencia', 'so-a2': 'sem-correspondencia' })
  const amb = convert({ comum: 'new' }, maps)
  assert.equal(amb.unmapped[0]?.reason, 'ambiguous-module')
  const inv = convert({ 'so-a': { o: 1 } }, buildMaps([a]))
  assert.equal(inv.unmapped[0]?.reason, 'valor-invalido')
})

test('R2: um item por combinação distinta, valores A→B→A; número não finito não gera unmapped', () => {
  const maps = buildMaps([X1])
  let env = migrate(readV1('{"alpha":"x"}'), maps, T0, null).env
  const n0 = env.unmapped.length
  assert.equal(n0, 1)
  const r1 = migrate(readV1('{"alpha":1e400}'), maps, T0, null)
  assert.equal(r1.env.unmapped.length, 0)
  assert.equal(r1.env.quarantine.length, 1)
  assert.ok(!r1.env.quarantine[0]?.raw.includes('null'))
})

test('R14: chaves especiais vão para unmapped sem alterar protótipos', () => {
  const maps = buildMaps([X1])
  const raw = '{"__proto__":"mastered","constructor":"learning","toString":"mastered","hasOwnProperty":"learning"}'
  const res = migrate(readV1(raw), maps, T0, null)
  assert.equal(Object.keys(res.env.entries).length, 0)
  assert.deepEqual(res.env.unmapped.map((u) => u.v1Key).sort(), ['__proto__', 'constructor', 'hasOwnProperty', 'toString'])
  assert.equal({}.polluted, undefined)
  assert.equal(Object.prototype.toString.call({}), '[object Object]')
})

test('F5: fusão no mapa com módulo fictício (valor mais avançado, chave menor, item merge)', () => {
  const x = legacyModule('x1', [['alpha', 'demo:alpha'], ['alpha-old', 'demo:alpha'], ['alpha-z', 'demo:alpha']])
  const maps = buildMaps([x])
  const c = convert({ 'alpha-old': 'learning', alpha: 'mastered', 'alpha-z': 'mastered' }, maps)
  assert.deepEqual({ ...c.converted }, { 'demo:alpha@x1': 'mastered' })
  assert.equal(c.keptKey.get('demo:alpha@x1'), 'alpha')
  const env = migrate(readV1('{"alpha-old":"learning","alpha":"mastered"}'), maps, T0, null).env
  assert.equal(JSON.stringify(env.conflicts[0]), '{"entryKey":"demo:alpha@x1","keptV1Key":"alpha","keptValue":"mastered","kind":"merge","v1Key":"alpha-old","value":"learning","at":"2026-12-20T10:00:00.000Z"}')
  assert.equal(identity('conflicts', env.conflicts[0]), '{"entryKey":"demo:alpha@x1","keptV1Key":"alpha","keptValue":"mastered","kind":"merge","v1Key":"alpha-old","value":"learning"}')
})

test('R10: exemplos da seção 3.1 com o texto e a identidade idênticos', () => {
  const maps = buildMaps([legacyModule('m01', [['route53', 'aws:route53']])])
  const u = migrate(readV1('{"no-que-nao-existe":"mastered","route53":5}'), maps, T0, null).env
  assert.deepEqual(u.unmapped.map((i) => canonical(i)), [
    '{"at":"2026-12-20T10:00:00.000Z","reason":"sem-correspondencia","v1Key":"no-que-nao-existe","value":"mastered"}',
    '{"at":"2026-12-20T10:00:00.000Z","reason":"valor-invalido","v1Key":"route53","value":5}',
  ])
  const q = migrate(readV1('{quebrado'), maps, T0, null).env
  assert.equal(canonical(q.quarantine[0]), '{"at":"2026-12-20T10:00:00.000Z","contentId":"4b222f43","raw":"{quebrado","source":"v1"}')
  assert.equal(identity('quarantine', q.quarantine[0]), '{"contentId":"4b222f43","source":"v1"}')
  assert.equal(canonical(q.notices[0]), '{"at":"2026-12-20T10:00:00.000Z","contentId":"4b222f43","seq":0,"source":"v1","type":"dados-ilegiveis"}')
  assert.equal(identity('notices', q.notices[0]), '{"contentId":"4b222f43","seq":0,"source":"v1","type":"dados-ilegiveis"}')
})

test('F6/Dec-56: identidade fechada sem item em quarantine reserva o contentId; o texto recebe -2', () => {
  const maps = buildMaps([X1])
  const cid = contentId('{quebrado')
  const closed = canonical({ contentId: cid, seq: 0, source: 'v1', type: 'dados-ilegiveis' })
  const r = migrate(readV1('{quebrado'), maps, T0, { dismissed: [closed], max: 0 })
  assert.equal(r.env.quarantine[0]?.contentId, cid + '-2')
  assert.equal(r.env.notices[0]?.contentId, cid + '-2')
  assert.equal(r.env.notices[0]?.seq, 1)
})

test('migração com recuperação: seq = maior + 1; no limite, aviso da v1 só em memória (Dec-41, Dec-48)', () => {
  const maps = buildMaps([X1])
  const r = migrate(readV1('{quebrado'), maps, T0, { dismissed: ['{"seq":3,"type":"remocoes-retidas"}'], max: 3 })
  assert.equal(r.env.sync.seq, 4)
  assert.equal(r.env.notices[0]?.seq, 4)
  assert.deepEqual(r.env.dismissedNotices, ['{"seq":3,"type":"remocoes-retidas"}'])
  const l = migrate(readV1('{quebrado'), maps, T0, { dismissed: [], max: LIMIT })
  assert.equal(l.env.sync.seq, LIMIT)
  assert.equal(l.env.notices.length, 0)
  assert.equal(l.env.quarantine.length, 1)
  assert.ok(l.memIllegibleV1)
})

test('M-4/F6, F13: identidade fechada não canônica não reserva identificador', () => {
  const maps = buildMaps([X1])
  const cid = contentId('{quebrado')
  const loose = `{"type":"dados-ilegiveis","source":"v1","seq":0,"contentId":"${cid}"}` // propriedades fora de ordem
  const env = migrate(readV1('{quebrado'), maps, T0, null).env
  env.quarantine.length = 0
  env.notices.length = 0
  env.dismissedNotices.push(loose)
  assert.equal(quarantineId(env, '{quebrado').id, cid)
  const raw = '{"alpha":"learning"}'
  const cc = contentId(raw)
  env.dismissedNotices.push(`{"type":"falha-copia-v1","reason":"QuotaExceededError","contentId":"${cc}"}`)
  assert.equal(copyNoticeId(env, raw), cc)
  env.dismissedNotices.push(canonical({ contentId: cc, reason: 'QuotaExceededError', type: 'falha-copia-v1' }))
  assert.equal(copyNoticeId(env, raw), cc + '-2')
})
