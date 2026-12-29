// Lacunas apontadas pela auditoria da 5.1a (T-4, T-6, T-7): R2, R4, R5, R6 (j)–(n), R7 (f), (m), (n), (q), (r),
// R9 (j)–(l), R10 (F11, F12, F6), R11, R12 (displaced), R13 (j), (k), R14, R25 (textos aprovados) e index.ts.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as api from '../../../src/progress/index.ts'
import { load, setStatus, dismiss } from '../../../src/progress/session.ts'
import { visibleNotices, TEXTS } from '../../../src/progress/notices.ts'
import { canonical, contentId } from '../../../src/progress/json.ts'
import { LIMIT } from '../../../src/progress/classify.ts'
import { buildMaps, convert } from '../../../src/progress/convert.ts'
import { migrate, quarantineId, readV1, reconcile } from '../../../src/progress/reconcile.ts'
import { copyNoticeId } from '../../../src/progress/backup.ts'
import { identity } from '../../../src/progress/items.ts'
import { counter } from '../../../src/progress/view.ts'
import { memStorage, err, legacyModule, T0, T1, T2, T3, X1, v2, notice, types, SPEC_TEXTS } from './helpers.mjs'

const MODS = [X1]
const V1 = 'nexlabs.progress.v1'
const V2 = 'nexlabs.progress.v2'
const HELD = 'nexlabs.progress.v2.held-v1e.' // família nova; `startsWith(HELD)` não casa com a antiga `held-v1.` (a antiga não termina o prefixo com `e.`)
const A = 'demo:alpha@x1'
const B = 'demo:beta@x1'
const BAD = '{"version":2,"entries":{'
const maps = buildMaps([X1])
const start = (raw) => migrate(readV1(raw), maps, T0, null).env
const step = (env, raw, now = T1, m = maps) => reconcile(env, readV1(raw), m, now).env
const keyOf = (raw, n = 1) => `nexlabs.progress.v2.backup-v1.${contentId(raw)}${n === 1 ? '' : '-' + n}`
const SINCE_TEXT = SPEC_TEXTS['falha-copia-v1']
const EXHAUSTED_TEXT = SPEC_TEXTS['falha-copia-v1-sem-chave']

// ------------------------------------------------------------------ R25: textos aprovados

test('R25: os 12 textos do código são, tipo a tipo, os textos literais da tabela da P23', () => {
  assert.deepEqual(Object.keys(SPEC_TEXTS).sort(), Object.keys(TEXTS).sort())
  assert.equal(Object.keys(SPEC_TEXTS).length, 12)
  for (const k of Object.keys(SPEC_TEXTS)) assert.equal(TEXTS[k], SPEC_TEXTS[k], k)
  // conferência independente do analisador: dois textos copiados à mão da P23
  assert.equal(SPEC_TEXTS['falha-gravacao-v2'], 'Não foi possível salvar o progresso neste navegador. As alterações desta sessão continuam visíveis, mas podem não estar disponíveis ao recarregar a página.')
  assert.ok(SPEC_TEXTS['remocoes-retidas-neutro'].startsWith('Algumas diferenças em relação ao progresso anterior'))
})

test('R21/Dec-95: index.ts carrega e expõe a API pública', () => {
  for (const name of ['load', 'setStatus', 'dismiss', 'visibleNotices', 'moduleView', 'counter', 'globalSummary', 'classifyV1', 'classifyV2', 'migrate', 'reconcile', 'canonical', 'contentId']) {
    assert.equal(typeof api[name], 'function', name)
  }
  assert.equal(api.LIMIT, Number.MAX_SAFE_INTEGER - 1)
})

// ------------------------------------------------------------------ R2, R10, R14 (funções puras)

test('R2: chave ambígua com valor inválido → ambiguous-module, com o valor original', () => {
  const m = buildMaps([legacyModule('a1', [['comum', 'demo:x']]), legacyModule('b1', [['comum', 'demo:y']])])
  const c = convert({ comum: { o: 1 } }, m)
  assert.deepEqual(c.unmapped, [{ reason: 'ambiguous-module', v1Key: 'comum', value: { o: 1 } }])
  assert.equal(Object.keys(c.converted).length, 0)
})

test('R14: contador 0 com chaves especiais', () => {
  const env = start('{"__proto__":"mastered","constructor":"learning","toString":"mastered"}')
  assert.equal(counter(env.entries, X1), 0)
})

test('R10/F12: v1Key é a chave mantida pela F5 com o sujeito presente e a menor do mapa com ele ausente', () => {
  const x = legacyModule('x1', [['alpha', 'demo:alpha'], ['alpha-old', 'demo:alpha'], ['beta', 'demo:beta']])
  const mx = buildMaps([x])
  let env = migrate(readV1('{"beta":"learning"}'), mx, T0, null).env
  env = reconcile(env, readV1('{"beta":"learning","alpha-old":"mastered","alpha":"learning"}'), mx, T1).env
  assert.equal(env.incorporated.find((i) => i.entryKey === A)?.v1Key, 'alpha-old') // F5: o mais avançado
  env = reconcile(env, readV1('{"beta":"learning"}'), mx, T2).env // remoção com continuidade
  const rem = env.incorporated.find((i) => i.entryKey === A && i.to === 'new')
  assert.equal(rem?.v1Key, 'alpha') // menor chave do mapa
})

test('R10/F6: colisão simulada em quarantine → -2, sem descartar o item existente; o mesmo texto reutiliza', () => {
  const env = start('{"alpha":"learning"}')
  const cid = contentId('{x')
  env.quarantine.push({ at: T0, contentId: cid, raw: 'outro texto com o mesmo FNV-1a (simulado)', source: 'v1' })
  const before = canonical(env.quarantine[0])
  assert.deepEqual(quarantineId(env, '{x'), { id: cid + '-2', exists: false })
  const after = step(env, '{x')
  assert.equal(canonical(after.quarantine[0]), before)
  assert.equal(after.quarantine[1]?.contentId, cid + '-2')
  assert.deepEqual(quarantineId(after, '{x'), { id: cid + '-2', exists: true })
})

test('R7 (r)/Dec-51: colisão simulada em falha-copia-v1 → <id> e <id>-2, cada item com o seu raw', () => {
  const raw = '{"alpha":"learning"}'
  const cid = contentId(raw)
  const env = start(raw)
  env.notices.push({ at: T0, contentId: cid, raw: 'outro texto (simulado)', reason: 'QuotaExceededError', type: 'falha-copia-v1' })
  assert.equal(copyNoticeId(env, raw), cid + '-2')
  env.notices.push({ at: T0, contentId: cid + '-2', raw, reason: 'QuotaExceededError', type: 'falha-copia-v1' })
  assert.equal(copyNoticeId(env, raw), cid + '-2')
})

// ------------------------------------------------------------------ R8/N8 e R9 (j)–(l)

test('R8/N8: a v1 alcança a v2 → só as bases e a sincronização mudam; nenhum item', () => {
  let env = start('{"alpha":"learning","beta":"learning"}')
  env.entries[A] = 'mastered'
  const before = JSON.parse(JSON.stringify(env))
  env = step(env, '{"alpha":"mastered","beta":"learning"}')
  for (const l of ['unmapped', 'quarantine', 'conflicts', 'incorporated', 'heldRemovals', 'notices', 'displaced']) assert.deepEqual(env[l], before[l], l)
  assert.deepEqual(env.entries, before.entries)
  assert.equal(env.sync.baseV1[A], 'mastered')
  assert.equal(env.sync.baseV2[A], 'mastered')
  assert.equal(env.sync.seq, before.sync.seq + 1)
})

test('R9 (j): observação anterior ilegível → mudança dos mapas não é detectada', () => {
  const y1 = legacyModule('y1', [['alpha', 'demo:outro']])
  let env = start('{"alpha":"mastered"}')
  env = step(env, '{x')
  const seq = env.sync.seq
  env = step(env, '{x', T2, buildMaps([X1, y1]))
  assert.equal(env.sync.seq, seq)
  assert.equal(env.heldRemovals.length, 0)
})

test('R9 (j): alternância entre dois mapas em cinco cargas → cinco seq, entries sem mudança', () => {
  const y1 = legacyModule('y1', [['alpha', 'demo:outro']])
  const m2 = buildMaps([X1, y1])
  let env = start('{"alpha":"mastered","beta":"learning"}')
  const entries = JSON.stringify(env.entries)
  for (let i = 0; i < 5; i++) env = step(env, '{"alpha":"mastered","beta":"learning"}', T1, i % 2 === 0 ? m2 : maps)
  assert.equal(env.sync.seq, 5)
  assert.equal(JSON.stringify(env.entries), entries)
})

test('R9 (j): acréscimo vindo dos mapas com a v2 em new → conflicts mapas, sem valor novo em entries', () => {
  const xNew = legacyModule('x1', [['alpha', 'demo:alpha'], ['beta', 'demo:beta'], ['gamma', 'demo:gamma'], ['zz', 'demo:zz']])
  let env = start('{"alpha":"learning","zz":"mastered"}')
  env = step(env, '{"alpha":"learning","zz":"mastered"}', T1, buildMaps([xNew]))
  assert.equal(env.entries['demo:zz@x1'], undefined)
  assert.deepEqual(env.conflicts.map((c) => [c.kind, c.entryKey, c.v1, c.v2]), [['mapas', 'demo:zz@x1', 'mastered', 'new']])
  assert.ok(env.notices.some((n) => n.type === 'remocoes-retidas-mapas'))
})

test('R9 (j): texto da v1 mudado na mesma carga → efeitos da v1 sobre a base dos mapas atuais', () => {
  const y1 = legacyModule('y1', [['alpha', 'demo:outro']])
  let env = start('{"alpha":"mastered","beta":"learning"}')
  env = step(env, '{"alpha":"mastered","beta":"mastered"}', T1, buildMaps([X1, y1]))
  assert.equal(env.entries[B], 'mastered')
  assert.ok(env.incorporated.some((i) => i.entryKey === B && i.to === 'mastered'))
  assert.ok(env.heldRemovals.some((h) => h.entryKey === A && h.cause === 'mapas'))
  assert.equal(env.sync.seq, 1)
})

test('R9 (j): volta ao mapa anterior com a conversão igual a entries → só seq soma', () => {
  const y1 = legacyModule('y1', [['alpha', 'demo:outro']])
  let env = start('{"alpha":"mastered","beta":"learning"}')
  env = step(env, '{"alpha":"mastered","beta":"learning"}', T1, buildMaps([X1, y1]))
  const n = { c: env.conflicts.length, h: env.heldRemovals.length, i: env.incorporated.length, no: env.notices.length }
  env = step(env, '{"alpha":"mastered","beta":"learning"}', T2, maps)
  assert.equal(env.sync.seq, 2)
  assert.deepEqual({ c: env.conflicts.length, h: env.heldRemovals.length, i: env.incorporated.length, no: env.notices.length }, n)
})

test('R9 (k): redução sem continuidade não se repete; aumento na mesma carga é aplicado; com continuidade, aplicada', () => {
  let env = start('{"alpha":"mastered","beta":"learning"}')
  env = step(env, null)
  env = step(env, '{"alpha":"learning","beta":"mastered"}', T2)
  assert.equal(env.entries[A], 'mastered')
  assert.equal(env.entries[B], 'mastered')
  assert.equal(env.conflicts.filter((c) => c.kind === 'reducao').length, 1)
  const again = step(env, '{"alpha":"learning","beta":"mastered","zz":"x"}', T3)
  assert.equal(again.conflicts.filter((c) => c.kind === 'reducao').length, 1)
  // continuidade
  let c = start('{"alpha":"mastered","gamma":"learning"}')
  c = step(c, '{"alpha":"learning","gamma":"learning"}')
  assert.equal(c.entries[A], 'learning')
})

test('R9 (k): remoção na mesma descontinuidade → cause indeterminada', () => {
  let env = start('{"alpha":"mastered","beta":"learning"}')
  env = step(env, null)
  env = step(env, '{"alpha":"mastered"}', T2)
  assert.deepEqual(env.heldRemovals.map((h) => [h.entryKey, h.cause]), [[B, 'indeterminada']])
})

test('R9 (l): esvaziamento com mudança dos mapas → seq soma 1 e os dois avisos', () => {
  const y1 = legacyModule('y1', [['alpha', 'demo:outro']])
  let env = start('{"alpha":"mastered","beta":"learning"}')
  env = step(env, '{}', T1, buildMaps([X1, y1]))
  assert.equal(env.sync.seq, 1)
  assert.deepEqual(env.notices.map((n) => n.type).sort(), ['remocoes-retidas', 'remocoes-retidas-mapas'])
})

// ------------------------------------------------------------------ R13 (j), (k)

test('R13 (j): numeração na recuperação (Dec-33, Dec-41)', () => {
  const rec = (raw) => {
    const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: raw })
    load(st, MODS, T0)
    return v2(st).sync.seq
  }
  assert.equal(rec('{"version":2,"sync":{"seq":1},"dismissedNotices":["{\\"seq\\":5,\\"type\\":\\"remocoes-retidas\\"}"]}'), 6)
  assert.equal(rec('{"version":2,"sync":{"seq":2}}'), 3)
  assert.equal(rec('{"version":2,"sync":{"seq":"x"}}'), 0)
  // aviso da carga de recuperação recebe o número seguinte ao fechado e aparece
  const closed = '{"contentId":"4b222f43","seq":3,"source":"v1","type":"dados-ilegiveis"}'
  const st = memStorage({ [V1]: '{quebrado', [V2]: `{"version":2,"sync":{"seq":"x"},"dismissedNotices":[${JSON.stringify(closed)}]}` })
  const s = load(st, MODS, T0)
  const n = v2(st).notices.find((x) => x.source === 'v1')
  assert.equal(n?.seq, 4)
  assert.ok(types(s).includes('dados-ilegiveis'))
})

test('R13 (k): seq LIMITE + 1 ou 9007199254740993 → v2 inválida; recuperado acima do limite ignorado', () => {
  const st0 = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st0, MODS, T0)
  for (const n of [String(LIMIT + 1), '9007199254740993']) {
    const text = st0.data.get(V2).replace('"seq":0', `"seq":${n}`)
    const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: text })
    load(st, MODS, T1)
    assert.equal(st.data.get(`nexlabs.progress.v2.corrupt.${contentId(text)}`), text, n)
    assert.equal(v2(st).sync.seq, 0, n)
  }
})

test('R13 (k): maior recuperado igual a LIMITE → começa em LIMITE, sem aviso de limite; v1 ilegível em quarantine', () => {
  const bad = `{"version":2,"sync":{"seq":${LIMIT}}}`
  let st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: bad })
  let s = load(st, MODS, T0)
  assert.equal(v2(st).sync.seq, LIMIT)
  assert.ok(!types(s).includes('limite-sequencia'))
  st = memStorage({ [V1]: '{q', [V2]: bad })
  s = load(st, MODS, T0)
  assert.equal(v2(st).quarantine[0]?.raw, '{q')
  assert.equal(v2(st).notices.filter((n) => n.source === 'v1').length, 0)
  assert.ok(types(s).includes('dados-ilegiveis'))
  assert.ok(!types(s).includes('limite-sequencia'))
})

// ------------------------------------------------------------------ R4, R7 (n), (q): limite de chaves de cópia

test('R4/R7 (n), (q): três leituras divergentes, quarta carga sem gravação; aviso fechado não volta nem cria item', () => {
  const raw = '{"alpha":"learning"}'
  const st = memStorage({ [V1]: raw })
  st.mangle = (k, v) => (k.includes('backup-v1') ? v + ' ' : v)
  let s = load(st, MODS, T0)
  dismiss(s, 'falha-copia-v1', notice(visibleNotices(s), 'falha-copia-v1').ids, T0)
  const notices0 = JSON.stringify(v2(st).notices)
  const backup0 = JSON.stringify(v2(st).backup)
  for (const t of [T1, T2]) {
    s = load(st, MODS, t)
    assert.ok(!types(s).includes('falha-copia-v1'))
  }
  assert.deepEqual([1, 2, 3].map((n) => st.data.get(keyOf(raw, n))), [raw + ' ', raw + ' ', raw + ' '])
  assert.equal(JSON.stringify(v2(st).notices), notices0)
  assert.equal(JSON.stringify(v2(st).backup), backup0)
  const snap = JSON.stringify(st.snapshot())
  st.log.length = 0
  s = load(st, MODS, T3)
  assert.deepEqual(st.sets(), [])
  assert.equal(JSON.stringify(st.snapshot()), snap)
  assert.ok(!types(s).includes('falha-copia-v1'))
})

test('R7 (q): com o aviso aberto, o texto passa ao da Dec-36 na carga em que a terceira chave diverge, mesma identidade', () => {
  const raw = '{"alpha":"learning"}'
  const st = memStorage({ [V1]: raw })
  st.mangle = (k, v) => (k.includes('backup-v1') ? v + ' ' : v)
  let s = load(st, MODS, T0)
  const first = notice(visibleNotices(s), 'falha-copia-v1')
  assert.equal(first.text, SINCE_TEXT)
  s = load(st, MODS, T1)
  assert.equal(notice(visibleNotices(s), 'falha-copia-v1').text, SINCE_TEXT)
  s = load(st, MODS, T2)
  const third = notice(visibleNotices(s), 'falha-copia-v1')
  assert.equal(third.text, EXHAUSTED_TEXT)
  assert.deepEqual(third.ids, first.ids)
  assert.equal(v2(st).notices.filter((n) => n.type === 'falha-copia-v1').length, 1)
})

// ------------------------------------------------------------------ R7 (f), (m), (r)

test('R7 (f)/Dec-17: cópia que passa a dar certo → done e aviso ausente mesmo sem fechar; o item continua', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  st.fail.set = (k) => (k.includes('backup-v1') ? err('QuotaExceededError') : null)
  let s = load(st, MODS, T0)
  assert.ok(types(s).includes('falha-copia-v1'))
  st.fail.set = () => null
  s = load(st, MODS, T1)
  assert.equal(v2(st).backup.status, 'done')
  assert.ok(!types(s).includes('falha-copia-v1'))
  assert.equal(v2(st).notices.filter((n) => n.type === 'falha-copia-v1').length, 1)
})

test('R7 (m)/Dec-25: failed e depois a v1 apagada ou vazia → nenhuma tentativa, backup e notices iguais, aviso ausente', () => {
  for (const v1 of [null, '{}']) {
    const st = memStorage({ [V1]: '{"alpha":"learning"}' })
    st.fail.set = (k) => (k.includes('backup-v1') ? err('QuotaExceededError') : null)
    load(st, MODS, T0)
    const copyItems = () => JSON.stringify(v2(st).notices.filter((x) => x.type === 'falha-copia-v1'))
    const b = JSON.stringify(v2(st).backup)
    const n = copyItems()
    if (v1 === null) st.data.delete(V1)
    else st.data.set(V1, v1)
    st.log.length = 0
    const s = load(st, MODS, T1)
    assert.ok(!st.sets().some((k) => k.includes('backup-v1')), String(v1))
    assert.equal(JSON.stringify(v2(st).backup), b)
    assert.equal(copyItems(), n)
    assert.ok(!types(s).includes('falha-copia-v1'), String(v1))
  }
})

test('R7 (m): a v1 apagada no meio da sessão, com falha-copia-v1 visível → aviso ausente depois da carga refeita', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  st.fail.set = (k) => (k.includes('backup-v1') || k === V2 ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T0)
  assert.ok(types(s).includes('falha-copia-v1'))
  st.fail.set = () => null
  st.data.delete(V1)
  setStatus(s, B, 'learning', T1)
  assert.ok(!types(s).includes('falha-copia-v1'))
})

test('R7 (m), (r): v1 de volta com o mesmo texto e motivo → since igual, aviso só se aberto; outro texto → item e aviso', () => {
  const raw = '{"alpha":"learning"}'
  const st = memStorage({ [V1]: raw })
  st.fail.set = (k) => (k.includes('backup-v1') ? err('QuotaExceededError') : null)
  let s = load(st, MODS, T0)
  dismiss(s, 'falha-copia-v1', notice(visibleNotices(s), 'falha-copia-v1').ids, T0)
  st.data.set(V1, '{}')
  load(st, MODS, T1)
  st.data.set(V1, raw)
  s = load(st, MODS, T2)
  assert.equal(v2(st).backup.since, T0)
  assert.ok(!types(s).includes('falha-copia-v1'))
  for (const t of [T3, T0, T1, T2, T3, T0, T1, T2]) load(st, MODS, t)
  assert.equal(v2(st).notices.filter((n) => n.type === 'falha-copia-v1').length, 1)
  // texto novo com a mesma falha: reason e since iguais, item novo com o contentId do texto novo, aviso visível
  const raw2 = '{"alpha":"mastered"}'
  st.data.set(V1, raw2)
  s = load(st, MODS, T3)
  const b = v2(st).backup
  assert.deepEqual([b.reason, b.since], ['QuotaExceededError', T0])
  assert.ok(v2(st).notices.some((n) => n.type === 'falha-copia-v1' && n.contentId === contentId(raw2)))
  assert.ok(types(s).includes('falha-copia-v1'))
})

test('R7 (r)/Dec-53: sem espaço para o item → falha-gravacao-v2, e a carga seguinte calcula o item de novo', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  st.fail.set = (k) => (k.includes('backup-v1') || k === V2 ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T0)
  assert.ok(types(s).includes('falha-gravacao-v2'))
  assert.equal(st.data.get(V2), undefined)
  st.fail.set = (k) => (k.includes('backup-v1') ? err('QuotaExceededError') : null)
  load(st, MODS, T1)
  assert.equal(v2(st).notices.filter((n) => n.type === 'falha-copia-v1').length, 1)
})

// ------------------------------------------------------------------ R4: zero gravações depois da chave held-v1e

test('R4: no limite, com a chave held-v1e feita, a carga seguinte não grava nada', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st, MODS, T0)
  const env = v2(st)
  env.sync.seq = LIMIT
  st.data.set(V2, canonical(env))
  st.data.set(V1, '{"alpha":"mastered"}')
  load(st, MODS, T1)
  const snap = JSON.stringify(st.snapshot())
  st.log.length = 0
  load(st, MODS, T2)
  assert.deepEqual(st.sets(), [])
  assert.equal(JSON.stringify(st.snapshot()), snap)
})

// ------------------------------------------------------------------ R5: leituras antes das gravações, W4/W5, G1 fora da carga refeita

test('R5: na carga, todas as leituras L antes da primeira gravação; W4 grava written e W5 complete', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: BAD })
  const states = []
  st.afterSet = (k, v) => {
    if (k === V2) states.push(JSON.parse(v).state)
  }
  load(st, MODS, T0)
  const firstSet = st.log.findIndex((l) => l[0] === 'set')
  const lastL = st.log.findLastIndex((l, i) => i < firstSet && l[0] === 'get' && (l[1] === V1 || l[1]?.includes('backup-v1') || l[1]?.includes('.corrupt.')))
  assert.ok(lastL >= 0 && lastL < firstSet)
  assert.deepEqual(states, ['written', 'complete'])
})

test('R5: a carga refeita nunca grava chave corrupt (G1); a W1 relê a v2 antes da v1', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  st.fail.set = (k) => (k === V2 ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T0)
  st.fail.set = () => null
  st.data.set(V1, '{"alpha":"mastered"}')
  st.log.length = 0
  setStatus(s, B, 'learning', T1)
  assert.ok(!st.sets().some((k) => k.includes('.corrupt.')))
  const g2 = st.log.findIndex((l) => l[0] === 'get' && l[1] === V2)
  const g1 = st.log.findIndex((l) => l[0] === 'get' && l[1] === V1)
  assert.ok(g2 >= 0 && g2 < g1)
  assert.equal(v2(st).entries[A], 'mastered')
})

// ------------------------------------------------------------------ R5/R6 (n), Dec-86: exceção só na leitura de volta da chave gravada

/** A leitura de volta da n-ésima gravação lança exceção uma vez; as demais leituras funcionam. */
function throwOnReadback(st, n) {
  let count = 0
  let armed = null
  st.afterSet = (k) => {
    if (++count === n) armed = k
  }
  const real = st.getItem.bind(st)
  st.getItem = (k) => {
    if (armed !== null && k === armed) {
      armed = null
      st.log.push(['get', k])
      throw err('SecurityError')
    }
    return real(k)
  }
  const realNames = Object.getOwnPropertyDescriptor(st, 'length').get
  Object.defineProperty(st, 'length', {
    get: () => {
      if (armed !== null && armed.startsWith(HELD)) {
        armed = null
        throw err('SecurityError')
      }
      return realNames()
    },
  })
}

test('Dec-86/R6 (n): exceção só na leitura de volta de cada gravação → nenhuma gravação depois, em cada etapa', () => {
  const scenarios = {
    'corrupt, cópia da v1, W4, W5': () => memStorage({ [V1]: '{"alpha":"learning"}', [V2]: BAD }),
    'held-v1e, cópia, W4, W5': () => {
      const st = memStorage({ [V1]: '{"alpha":"learning"}' })
      load(st, MODS, T0)
      const env = v2(st)
      env.sync.seq = LIMIT
      env.backup = { reason: 'QuotaExceededError', since: T0, status: 'failed' }
      st.data.set(V2, canonical(env))
      st.data.set(V1, '{"alpha":"mastered","zz":"x"}')
      return st
    },
  }
  for (const [name, make] of Object.entries(scenarios)) {
    const probe = make()
    probe.log.length = 0
    load(probe, MODS, T1)
    const total = probe.sets().length
    for (let n = 1; n <= total; n++) {
      const st = make()
      st.log.length = 0
      throwOnReadback(st, n)
      const s = load(st, MODS, T1)
      assert.equal(st.sets().length, n, `${name}: exceção na leitura de volta ${n}`)
      assert.ok(types(s).includes('falha-leitura-storage'), `${name}: ${n}`)
      st.log.length = 0
      setStatus(s, B, 'mastered', T2)
      assert.deepEqual(st.sets(), [], `${name}: sessão depois da exceção ${n}`)
    }
  }
})

// ------------------------------------------------------------------ R6 (j), (k), (l), (m)

test('R6 (j): exceção numa chave corrupt na carga → visão em memória, zero gravações; carga seguinte normal', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: BAD })
  st.fail.get = (k) => (k.includes('.corrupt.') ? err('SecurityError') : null)
  const s = load(st, MODS, T0)
  assert.deepEqual(st.sets(), [])
  assert.deepEqual(types(s), ['falha-leitura-storage', 'dados-ilegiveis'])
  assert.equal(s.env.entries[A], 'learning')
  st.fail.get = () => null
  const s2 = load(st, MODS, T1)
  assert.ok(st.data.get(`nexlabs.progress.v2.corrupt.${contentId(BAD)}`))
  assert.deepEqual(types(s2), ['dados-ilegiveis'])
})

test('R6 (k): fechamento reaplicado pela fila grava só as identidades guardadas no clique', () => {
  const st = memStorage({ [V1]: '{x' })
  const s = load(st, MODS, T0)
  const ids = notice(visibleNotices(s), 'dados-ilegiveis').ids
  st.fail.set = (k) => (k === V2 ? err('QuotaExceededError') : null)
  dismiss(s, 'dados-ilegiveis', ids, T1)
  st.fail.set = () => null
  st.data.set(V1, '{y') // outra aba/carga: novo texto ilegível
  load(st, MODS, T2) // grava o novo aviso
  setStatus(s, B, 'learning', T3)
  const env = v2(st)
  assert.deepEqual(env.dismissedNotices, ids)
  assert.equal(env.notices.filter((n) => n.type === 'dados-ilegiveis').length, 2)
})

test('R6 (l): exceção na releitura da v1 pela carga refeita → modo de falha de leitura; carga seguinte normal', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  st.fail.set = (k) => (k === V2 ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T0)
  st.fail.set = () => null
  st.fail.get = (k) => (k === V1 ? err('SecurityError') : null)
  st.log.length = 0
  setStatus(s, B, 'learning', T1)
  assert.deepEqual(st.sets(), [])
  assert.deepEqual(types(s), ['falha-leitura-storage'])
  assert.equal(s.env.entries[B], 'learning')
  st.fail.get = () => null
  const s2 = load(st, MODS, T2)
  assert.deepEqual(types(s2), [])
  assert.equal(v2(st).entries[A], 'learning')
})

test('R6 (m): texto divergente na leitura de volta do W4 fica no armazenamento e é classificado na carga seguinte', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  const s = load(st, MODS, T0)
  st.mangle = (k, v) => (k === V2 ? v.slice(0, -1) : v)
  setStatus(s, B, 'learning', T1)
  const left = st.data.get(V2)
  st.mangle = null
  load(st, MODS, T2)
  assert.equal(st.data.get(`nexlabs.progress.v2.corrupt.${contentId(left)}`), left)
})

// ------------------------------------------------------------------ R11, R12

test('R11: fechamentos de duas abas e cópias de textos diferentes ficam', () => {
  const st = memStorage({ [V1]: '{x' })
  const a = load(st, MODS, T0)
  st.data.set(V1, '{y')
  const b = load(st, MODS, T1)
  const idA = notice(visibleNotices(a), 'dados-ilegiveis').ids
  const idB = notice(visibleNotices(b), 'dados-ilegiveis').ids
  dismiss(a, 'dados-ilegiveis', idA, T2)
  dismiss(b, 'dados-ilegiveis', idB, T2)
  const d = v2(st).dismissedNotices
  for (const i of [...idA, ...idB]) assert.ok(d.includes(i), i)
  // cópias de textos diferentes: duas chaves, as duas preservadas
  const st2 = memStorage({ [V1]: '{"alpha":"learning"}' })
  st2.fail.set = (k) => (k === V2 ? err('QuotaExceededError') : null)
  load(st2, MODS, T0)
  st2.fail.set = () => null
  st2.data.set(V1, '{"alpha":"mastered"}')
  load(st2, MODS, T1)
  assert.equal(st2.data.get(keyOf('{"alpha":"learning"}')), '{"alpha":"learning"}')
  assert.equal(st2.data.get(keyOf('{"alpha":"mastered"}')), '{"alpha":"mastered"}')
})

test('R12/TR35: no máximo quatro itens em displaced, gravados junto com o novo backup', () => {
  const st = memStorage({ [V1]: '{}' })
  load(st, MODS, T0)
  const env = v2(st)
  Object.assign(env.backup, { at: 'a?', key: 'k?', reason: 'r?', since: 's?' })
  st.data.set(V2, canonical(env))
  st.data.set(V1, '{"alpha":"learning"}')
  st.fail.set = (k) => (k.includes('backup-v1') ? err('QuotaExceededError') : null)
  load(st, MODS, T1)
  assert.deepEqual(v2(st).displaced.map((d) => d.path).sort(), ['backup.reason', 'backup.since'])
  st.fail.set = () => null
  const written = []
  st.afterSet = (k, v) => {
    if (k === V2) written.push(JSON.parse(v))
  }
  load(st, MODS, T2)
  const out = v2(st)
  assert.equal(out.displaced.length, 4)
  assert.equal(out.backup.status, 'done')
  assert.ok(written.every((w) => w.displaced.length === 4 && w.backup.status === 'done'))
})

test('R7 (m)/Dec-25: falha-copia-v1 registrado e a v1 apagada no meio da sessão → aviso ausente na carga refeita', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  let v2Writes = 0
  st.fail.set = (k) => (k.includes('backup-v1') ? err('QuotaExceededError') : k === V2 && ++v2Writes === 2 ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T0) // v2 fica written, com o item falha-copia-v1; a carga fica na fila
  assert.equal(v2(st).state, 'written')
  assert.ok(types(s).includes('falha-copia-v1'))
  st.data.delete(V1)
  setStatus(s, B, 'learning', T1)
  assert.equal(v2(st).backup.status, 'failed')
  assert.ok(v2(st).notices.some((n) => n.type === 'falha-copia-v1'))
  assert.ok(!types(s).includes('falha-copia-v1'))
})
