// R3, R4, R5, R6, R7, R11, R12, R13, R26 e TR2/TR34: protocolo de gravação, fila, cópias e modos sem gravação.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { load, setStatus, dismiss } from '../../../src/progress/session.ts'
import { visibleNotices } from '../../../src/progress/notices.ts'
import { contentId, canonical } from '../../../src/progress/json.ts'
import { LIMIT } from '../../../src/progress/classify.ts'
import { memStorage, err, T0, T1, T2, T3, X1, v2, notice, types, SPEC_TEXTS } from './helpers.mjs'

const MODS = [X1]
const A = 'demo:alpha@x1'
const B = 'demo:beta@x1'
const V1 = 'nexlabs.progress.v1'
const V2 = 'nexlabs.progress.v2'
const HELD = 'nexlabs.progress.v2.held-v1e.' // família nova; `startsWith(HELD)` não casa com a antiga `held-v1.` (a antiga não termina o prefixo com `e.`)
/** Nome esperado sem o codificador de produção: unidade UTF-16 fora de 0x20–0x7E ou `\` vira `\u` + 4 hex minúsculos (regex sem `/u`). */
const nameFor = (text) => HELD + text.replace(/[^ -\[\]-~]/g, (c) => '\\u' + (0x10000 + c.charCodeAt(0)).toString(16).slice(1))
const progressKeys = (st) => Object.fromEntries([...st.data].filter(([k]) => k.startsWith('nexlabs.progress.v2')))

test('R3/R4: migração inicial grava cópia e v2; segunda carga com outro horário não grava; v1 intacta', () => {
  const raw = '{"alpha":"learning"}'
  const st = memStorage({ [V1]: raw })
  load(st, MODS, T0)
  assert.deepEqual(st.sets(), [`nexlabs.progress.v2.backup-v1.${contentId(raw)}`, V2, V2])
  const env = v2(st)
  assert.equal(env.state, 'complete')
  assert.equal(env.backup.status, 'done')
  assert.equal(env.entries[A], 'learning')
  const snap = JSON.stringify(progressKeys(st))
  st.log.length = 0
  load(st, MODS, T1)
  assert.deepEqual(st.sets(), [])
  assert.equal(JSON.stringify(progressKeys(st)), snap)
  assert.equal(st.data.get(V1), raw)
})

test('F1: o envelope gravado é JSON canônico', () => {
  const st = memStorage({ [V1]: '{"beta":"mastered","alpha":"learning"}' })
  load(st, MODS, T0)
  const text = st.data.get(V2)
  assert.equal(text, canonical(JSON.parse(text)))
})

test('R5: interrupção depois de cada gravação chega ao mesmo estado final, com a ordem G3, G4, G5', () => {
  const raw = '{"alpha":"learning","zz":5}'
  const ref = memStorage({ [V1]: raw })
  load(ref, MODS, T0)
  const final = JSON.stringify(progressKeys(ref))
  for (let n = 1; n <= 3; n++) {
    const run = memStorage({ [V1]: raw })
    run.snapAt = n
    load(run, MODS, T0)
    const st = memStorage(run.snap)
    load(st, MODS, T1)
    const after = progressKeys(st)
    // o `at` dos itens da carga interrompida pode ser o primeiro horário; o resto é igual
    assert.equal(JSON.stringify(after).replaceAll(T1, T0), final, `parada ${n}`)
    if (n === 2) assert.deepEqual(st.sets(), [V2]) // de written: só o W5 (N14)
  }
})

test('R5: v2 complete igual não é regravada; status grava W4 e W5 na ordem', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  const s = load(st, MODS, T0)
  st.log.length = 0
  setStatus(s, B, 'mastered', T1)
  assert.deepEqual(st.sets(), [V2, V2])
  assert.equal(v2(st).entries[B], 'mastered')
  st.log.length = 0
  setStatus(s, B, 'mastered', T2)
  assert.deepEqual(st.sets(), [])
  // nenhuma gravação na v1 em toda a sessão (R3)
  assert.ok(!st.log.some((l) => l[0] === 'set' && l[1] === V1))
})

test('R6 (a), (c), (d): falha no W4 do clique em a, depois b gravado com a e b em ordem', () => {
  const st = memStorage({ [V1]: '{"gamma":"learning"}' })
  const s = load(st, MODS, T0)
  st.fail.set = (k) => (k === V2 ? err('QuotaExceededError') : null)
  setStatus(s, A, 'mastered', T1)
  assert.equal(s.queue.length, 1)
  assert.ok(types(s).includes('falha-gravacao-v2'))
  assert.equal(s.env.entries[A], 'mastered')
  assert.equal(v2(st).entries[A], undefined)
  st.fail.set = () => null
  setStatus(s, B, 'learning', T2)
  assert.equal(v2(st).entries[A], 'mastered')
  assert.equal(v2(st).entries[B], 'learning')
  assert.equal(s.queue.length, 0)
  assert.ok(!types(s).includes('falha-gravacao-v2'))
  // avisos só em memória nunca entram na v2 (Dec-2), nem como item nem como campo
  assert.deepEqual(v2(st).notices, [])
  assert.ok(!st.data.get(V2).includes('falha-gravacao-v2'))
})

test('R6 (b): falha no W5 deixa a v2 written, que a carga seguinte conclui (TR6)', () => {
  const st = memStorage({ [V1]: '{"gamma":"learning"}' })
  const s = load(st, MODS, T0)
  let n = 0
  st.fail.set = (k) => (k === V2 && ++n === 2 ? err('QuotaExceededError') : null)
  setStatus(s, A, 'mastered', T1)
  assert.equal(v2(st).state, 'written')
  assert.equal(v2(st).entries[A], 'mastered')
  st.fail.set = () => null
  st.log.length = 0
  load(st, MODS, T2)
  assert.deepEqual(st.sets(), [V2])
  assert.equal(v2(st).state, 'complete')
})

test('R6 (b): leitura de volta divergente no W4 é falha de gravação', () => {
  const st = memStorage({ [V1]: '{"gamma":"learning"}' })
  const s = load(st, MODS, T0)
  st.mangle = (k, v) => (k === V2 ? v.slice(0, -1) : v)
  setStatus(s, A, 'mastered', T1)
  assert.ok(types(s).includes('falha-gravacao-v2'))
  assert.equal(s.queue.length, 1)
})

test('R6 (g): falha na gravação da carga → carga é a primeira da fila e é refeita antes da mudança', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  st.fail.set = (k) => (k === V2 ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T0)
  assert.equal(s.queue[0]?.kind, 'load')
  assert.ok(types(s).includes('falha-gravacao-v2'))
  st.fail.set = () => null
  st.data.set(V1, '{"alpha":"mastered"}') // (i) v1 mudou entre a falha e a nova tentativa
  setStatus(s, B, 'learning', T1)
  const env = v2(st)
  assert.equal(env.entries[A], 'mastered')
  assert.equal(env.entries[B], 'learning')
  assert.equal(s.queue.length, 0)
})

test('R6 (e): fechamento de aviso durante a falha entra na fila e é gravado depois', () => {
  const st = memStorage({ [V1]: '{x' })
  const s = load(st, MODS, T0)
  assert.deepEqual(types(s), ['dados-ilegiveis'])
  st.fail.set = (k) => (k === V2 ? err('QuotaExceededError') : null)
  const n = notice(visibleNotices(s), 'dados-ilegiveis')
  dismiss(s, 'dados-ilegiveis', n.ids, T1)
  assert.equal(s.queue.length, 1)
  assert.ok(!types(s).includes('dados-ilegiveis'))
  st.fail.set = () => null
  setStatus(s, A, 'learning', T2)
  assert.deepEqual(v2(st).dismissedNotices, n.ids)
  const s2 = load(st, MODS, T3)
  assert.ok(!types(s2).includes('dados-ilegiveis'))
})

test('R6 (h): v2 trocada por versão futura entre operações → modo de versão futura, sem gravação', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  const s = load(st, MODS, T0)
  st.data.set(V2, '{"version":3}')
  st.log.length = 0
  setStatus(s, B, 'mastered', T1)
  assert.deepEqual(st.sets(), [])
  assert.deepEqual(types(s), ['versao-futura'])
  assert.equal(s.env.entries[B], 'mastered')
})

test('R6 (h): v2 apagada entre operações → carga refeita uma vez, depois a operação', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  const s = load(st, MODS, T0)
  st.data.delete(V2)
  setStatus(s, B, 'mastered', T1)
  assert.equal(v2(st).entries[A], 'learning')
  assert.equal(v2(st).entries[B], 'mastered')
})

test('R6 (j), TR2: leitura com exceção na carga → nenhuma gravação, falha-leitura-storage', () => {
  const base = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(base, MODS, T0)
  const cases = [
    [(k) => k === V1, A, 'learning'],
    [(k) => k === V2, A, 'learning'],
    [(k) => k === V1 || k === V2, A, undefined],
  ]
  for (const [pred, key, val] of cases) {
    const st = memStorage(Object.fromEntries(base.data))
    st.fail.get = (k) => (pred(k) ? err('SecurityError') : null)
    const s = load(st, MODS, T1)
    assert.deepEqual(st.sets(), [])
    assert.deepEqual(types(s), ['falha-leitura-storage'])
    assert.equal(s.env.entries[key], val)
    setStatus(s, B, 'mastered', T2)
    assert.deepEqual(st.sets(), [])
    assert.ok(!types(s).includes('falha-gravacao-v2'))
  }
  // chave de cópia com exceção: reconciliação em memória, falha-copia-v1 não aparece (Dec-45)
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  st.fail.get = (k) => (k.includes('backup-v1') ? err('SecurityError') : null)
  const s = load(st, MODS, T1)
  assert.deepEqual(st.sets(), [])
  assert.deepEqual(types(s), ['falha-leitura-storage'])
  assert.equal(s.env.entries[A], 'learning')
})

test('Dec-21: versão futura com a v1 inacessível → só versao-futura, nenhuma gravação', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: '{"version":3,"entries":{"demo:beta@x1":"mastered"},"x":1e400}' })
  st.fail.get = (k) => (k === V1 ? err('SecurityError') : null)
  const s = load(st, MODS, T0)
  assert.deepEqual(types(s), ['versao-futura'])
  assert.equal(s.env.entries[B], 'mastered')
  assert.deepEqual(st.sets(), [])
})

test('R26: versão futura — zero gravações, texto idêntico, cliques só em memória, sem falha-gravacao-v2', () => {
  const fut = '{"version":3,"entries":{"demo:alpha@x1":"learning"},"novo":{"a":1}}'
  const st = memStorage({ [V1]: '{"beta":"learning"}', [V2]: fut })
  const s = load(st, MODS, T0)
  setStatus(s, A, 'mastered', T1)
  assert.deepEqual(st.sets(), [])
  assert.equal(st.data.get(V2), fut)
  assert.equal(s.env.entries[A], 'mastered')
  assert.deepEqual(visibleNotices(s).map((n) => n.text), ['O progresso salvo neste navegador foi criado por uma versão mais nova do app. Ele foi mantido sem alteração, e as mudanças feitas nesta versão não serão salvas.'])
  const odd = load(memStorage({ [V2]: '{"version":3,"entries":[1]}' }), MODS, T0)
  assert.deepEqual(odd.env.entries, {})
})

test('TR34: exceção na leitura de volta da v2 → modo de falha de leitura, nenhuma gravação posterior', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  const s = load(st, MODS, T0)
  let reads = 0
  st.fail.get = (k) => (k === V2 && ++reads === 2 ? err('SecurityError') : null)
  setStatus(s, B, 'mastered', T1)
  assert.deepEqual(types(s), ['falha-leitura-storage'])
  st.fail.get = () => null
  st.log.length = 0
  setStatus(s, A, 'mastered', T2)
  assert.deepEqual(st.sets(), [])
  assert.equal(s.env.entries[A], 'mastered')
})

test('R7 (a), (b): falha da cópia → v2 gravada, failed com since; mesma falha não grava a v2', () => {
  const raw = '{"alpha":"learning"}'
  const st = memStorage({ [V1]: raw })
  st.fail.set = (k) => (k.includes('backup-v1') ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T0)
  const env = v2(st)
  assert.deepEqual(env.backup, { reason: 'QuotaExceededError', since: T0, status: 'failed' })
  assert.deepEqual(types(s), ['falha-copia-v1'])
  assert.equal((visibleNotices(s)[0] ?? { ids: [] }).text, 'Não foi possível criar a cópia de segurança do progresso anterior. Os dados originais continuam guardados sem alteração, e uma nova tentativa será feita na próxima abertura.')
  assert.equal(st.data.get(V1), raw)
  st.log.length = 0
  load(st, MODS, T1)
  assert.deepEqual(st.sets(), [`nexlabs.progress.v2.backup-v1.${contentId(raw)}`])
  assert.equal(v2(st).backup.since, T0)
})

test('R7 (c), (f), (g): motivo diferente gera aviso; cópia que dá certo → done e aviso some; A→B→A', () => {
  const raw = '{"alpha":"learning"}'
  const st = memStorage({ [V1]: raw })
  st.fail.set = (k) => (k.includes('backup-v1') ? err('QuotaExceededError') : null)
  let s = load(st, MODS, T0)
  dismiss(s, 'falha-copia-v1', (visibleNotices(s)[0] ?? { ids: [] }).ids, T0)
  st.fail.set = (k) => (k.includes('backup-v1') ? err('SecurityError') : null)
  s = load(st, MODS, T1)
  assert.deepEqual(types(s), ['falha-copia-v1'])
  assert.equal(v2(st).backup.since, T1)
  dismiss(s, 'falha-copia-v1', (visibleNotices(s)[0] ?? { ids: [] }).ids, T1)
  st.fail.set = (k) => (k.includes('backup-v1') ? err('QuotaExceededError') : null)
  s = load(st, MODS, T2)
  assert.deepEqual(types(s), []) // volta a A: limitação da Dec-17
  assert.deepEqual(v2(st).backup, { reason: 'QuotaExceededError', since: T2, status: 'failed' })
  st.fail.set = () => null
  s = load(st, MODS, T3)
  assert.equal(v2(st).backup.status, 'done')
  assert.deepEqual(types(s), [])
  assert.equal(v2(st).notices.filter((n) => n.type === 'falha-copia-v1').length, 2)
})

test('R7 (e): ausente → {} → com conteúdo → mudada: cópia só no terceiro passo', () => {
  const st = memStorage()
  load(st, MODS, T0)
  assert.equal(v2(st).backup.status, 'not-needed')
  st.data.set(V1, '{}')
  load(st, MODS, T1)
  assert.equal(v2(st).backup.status, 'not-needed')
  st.data.set(V1, '{"alpha":"learning"}')
  load(st, MODS, T2)
  const done = v2(st).backup
  assert.equal(done.status, 'done')
  st.data.set(V1, '{"alpha":"mastered"}')
  load(st, MODS, T3)
  assert.deepEqual(v2(st).backup, done)
})

test('R7 (h): cópia divergente → leitura-divergente; nova tentativa na chave -2; três ocupadas sem gravação', () => {
  const raw = '{"alpha":"learning"}'
  const k = `nexlabs.progress.v2.backup-v1.${contentId(raw)}`
  const st = memStorage({ [V1]: raw })
  st.mangle = (key, v) => (key === k ? v + ' ' : v)
  let s = load(st, MODS, T0)
  assert.equal(v2(st).backup.reason, 'leitura-divergente')
  assert.equal(st.data.get(k), raw + ' ')
  st.mangle = null
  load(st, MODS, T1)
  assert.deepEqual(v2(st).backup.key, `${k}-2`)
  // três chaves ocupadas
  const st3 = memStorage({ [V1]: raw, [k]: 'a', [`${k}-2`]: 'b', [`${k}-3`]: 'c' })
  s = load(st3, MODS, T0)
  assert.ok(!st3.sets().some((x) => x.includes('backup-v1')))
  assert.equal(v2(st3).backup.reason, 'leitura-divergente')
  assert.equal((visibleNotices(s)[0] ?? { ids: [] }).text, 'Não foi possível criar uma nova cópia de segurança do progresso anterior. Os dados originais e as cópias já existentes continuam guardados sem alteração, e não há espaço disponível para uma nova tentativa automática nesta situação.')
})

test('R7 (i), (j): cópia interrompida reconhecida sem gravar; done definitivo', () => {
  const raw = '{"alpha":"learning"}'
  const k = `nexlabs.progress.v2.backup-v1.${contentId(raw)}`
  const st = memStorage({ [V1]: raw, [k]: raw })
  load(st, MODS, T0)
  assert.ok(!st.sets().includes(k))
  assert.equal(v2(st).backup.key, k)
  st.data.delete(V1)
  load(st, MODS, T1)
  assert.equal(v2(st).backup.key, k)
})

test('R7 (k), R12: troca de variante guarda desconhecida em displaced; campos desconhecidos preservados', () => {
  const raw = '{"alpha":"learning"}'
  const st = memStorage({ [V1]: raw })
  st.fail.set = (k) => (k.includes('backup-v1') ? err('QuotaExceededError') : null)
  load(st, MODS, T0)
  const env = v2(st)
  env.backup.at = 'valor-desconhecido'
  env.extra = { z: [1, 2] }
  env.unmapped.push({ at: T0, reason: 'valor-new', v1Key: 'q', value: 'new', more: true })
  st.data.set(V2, canonical(env))
  st.fail.set = () => null
  const s = load(st, MODS, T1)
  const out = v2(st)
  assert.deepEqual(Object.keys(out.backup).sort(), ['at', 'key', 'status'])
  assert.deepEqual(out.displaced.map((d) => [d.path, d.reason, d.value]), [['backup.at', 'troca-de-variante', 'valor-desconhecido']])
  assert.deepEqual(out.extra, { z: [1, 2] })
  assert.equal(out.unmapped.at(-1)?.more, true)
  setStatus(s, B, 'learning', T2)
  assert.deepEqual(v2(st).extra, { z: [1, 2] })
})

test('R12: registros de módulo ausente e de sujeito inexistente são preservados e ficam fora da visão', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st, MODS, T0)
  const env = v2(st)
  env.entries['demo:antigo@x1'] = 'mastered'
  env.entries['demo:alpha@modulo-retirado'] = 'learning'
  st.data.set(V2, canonical(env))
  const s = load(st, MODS, T1)
  setStatus(s, B, 'learning', T2)
  assert.equal(v2(st).entries['demo:antigo@x1'], 'mastered')
  assert.equal(v2(st).entries['demo:alpha@modulo-retirado'], 'learning')
})

test('R13 (a), (b), (h): v2 ilegível copiada uma vez; recuperação sem as propriedades desconhecidas', () => {
  const bad = '{"version":2,"entries":{'
  const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: bad })
  const s = load(st, MODS, T0)
  const ck = `nexlabs.progress.v2.corrupt.${contentId(bad)}`
  assert.equal(st.data.get(ck), bad)
  assert.deepEqual(st.sets().slice(0, 1), [ck])
  const env = v2(st)
  assert.equal(env.entries[A], 'learning')
  assert.deepEqual(env.notices.map((n) => [n.type, n.source, n.contentId]), [['dados-ilegiveis', 'v2', contentId(bad)]])
  assert.deepEqual(types(s), ['dados-ilegiveis'])
  // mesma corrupção de novo: uma única chave
  st.data.set(V2, bad)
  load(st, MODS, T1)
  assert.equal([...st.data.keys()].filter((k) => k.includes('.corrupt.')).length, 1)
})

test('R13 (c): colisão de identificador usa -2 sem sobrescrever', () => {
  const bad = '{"version":2,"x":'
  const ck = `nexlabs.progress.v2.corrupt.${contentId(bad)}`
  const st = memStorage({ [V2]: bad, [ck]: 'outro conteúdo' })
  load(st, MODS, T0)
  assert.equal(st.data.get(ck), 'outro conteúdo')
  assert.equal(st.data.get(`${ck}-2`), bad)
})

test('R13 (d), (e): falha da cópia corrupt → v2 intacta, só memória, migração da v1 visível, cópia da v1 feita', () => {
  const bad = '{"version":2,"entries":{'
  const raw = '{"alpha":"learning"}'
  const st = memStorage({ [V1]: raw, [V2]: bad })
  st.fail.set = (k) => (k.includes('.corrupt.') ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T0)
  assert.equal(st.data.get(V2), bad)
  assert.deepEqual(types(s), ['falha-gravacao-v2', 'dados-ilegiveis'])
  assert.equal(s.env.entries[A], 'learning')
  assert.equal(st.data.get(`nexlabs.progress.v2.backup-v1.${contentId(raw)}`), raw)
  st.fail.set = () => null
  setStatus(s, B, 'mastered', T1)
  const env = v2(st)
  assert.equal(env.entries[A], 'learning')
  assert.equal(env.entries[B], 'mastered')
  assert.equal(env.backup.status, 'done')
  assert.deepEqual(types(s), ['dados-ilegiveis'])
})

test('R13 (f), Dec-41: recuperação de dismissedNotices e seq; aviso da carga com número maior', () => {
  const id = '{"seq":3,"type":"remocoes-retidas"}'
  const bad = `{"version":2,"dismissedNotices":[${JSON.stringify(id)}],"sync":{"seq":1},"lixo":true}`
  const st = memStorage({ [V1]: '{x', [V2]: bad })
  load(st, MODS, T0)
  const env = v2(st)
  assert.deepEqual(env.dismissedNotices, [id])
  assert.equal(env.sync.seq, 4)
  assert.equal(env.notices.find((n) => n.source === 'v1')?.seq, 4)
  assert.equal(env.lixo, undefined)
})

test('R13 (g): número não finito na v2 → cópia corrupt idêntica, nunca regravada com null', () => {
  const st0 = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st0, MODS, T0)
  const bad = st0.data.get(V2).replace('"version":2', '"version":2,"n":1e400')
  const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: bad })
  load(st, MODS, T1)
  assert.equal(st.data.get(`nexlabs.progress.v2.corrupt.${contentId(bad)}`), bad)
  assert.ok(!/null|Infinity/.test(st.data.get(V2).replace(/"v1Raw":null/g, '')))
})

test('R11: duas abas intercaladas mantêm itens e cliques em sujeitos diferentes', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  const a = load(st, MODS, T0)
  const b = load(st, MODS, T0)
  setStatus(a, A, 'mastered', T1)
  setStatus(b, B, 'learning', T1)
  st.data.set(V1, '{"alpha":"learning","zz":1}')
  load(st, MODS, T2)
  setStatus(a, 'demo:gamma@x1', 'learning', T3)
  const env = v2(st)
  assert.equal(env.entries[A], 'mastered')
  assert.equal(env.entries[B], 'learning')
  assert.equal(env.entries['demo:gamma@x1'], 'learning')
  assert.equal(env.unmapped.length, 1)
})

test('R11: duas abas com a mesma v1 gravam a mesma chave de cópia', () => {
  const raw = '{"alpha":"learning"}'
  const st = memStorage({ [V1]: raw })
  let other = false
  st.afterSet = (k, v) => {
    if (!other && k.includes('backup-v1')) {
      other = true
      load(st, MODS, T0)
    }
  }
  load(st, MODS, T0)
  assert.equal([...st.data.keys()].filter((k) => k.includes('backup-v1')).length, 1)
  assert.equal(v2(st).backup.status, 'done')
})

test('F14/TR36: no limite, a chave held-v1e é gravada antes da cópia e da v2, uma vez por texto', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st, MODS, T0)
  const env = v2(st)
  env.sync.seq = LIMIT
  st.data.set(V2, canonical(env))
  const raw2 = '{"alpha":"mastered"}'
  st.data.set(V1, raw2)
  st.log.length = 0
  const s = load(st, MODS, T1)
  const name = nameFor(raw2)
  assert.equal(st.data.get(name), '')
  assert.equal(st.sets()[0], name)
  assert.deepEqual(types(s), ['limite-sequencia'])
  assert.equal(v2(st).entries[A], 'learning')
  st.log.length = 0
  load(st, MODS, T2)
  assert.ok(!st.sets().includes(name))
})

test('F14: falha ao guardar a chave com efeito real → falha-preservacao-v1; sem efeito real, não', () => {
  const mk = (raw2) => {
    const st = memStorage({ [V1]: '{"alpha":"learning"}' })
    load(st, MODS, T0)
    const env = v2(st)
    env.sync.seq = LIMIT
    st.data.set(V2, canonical(env))
    st.data.set(V1, raw2)
    st.fail.set = (k) => (k.startsWith(HELD) ? err('QuotaExceededError') : null)
    return st
  }
  let st = mk('{"alpha":"mastered"}')
  let s = load(st, MODS, T1)
  assert.deepEqual(types(s), ['limite-sequencia', 'falha-preservacao-v1'])
  st.log.length = 0
  load(st, MODS, T2)
  assert.ok(st.sets().some((k) => k.startsWith(HELD)))
  st = mk('{"alpha":"learning","zz":"x"}') // só unmapped: sem efeito real
  s = load(st, MODS, T1)
  assert.ok(st.sets().some((k) => k.startsWith(HELD)))
  assert.ok(!types(s).includes('falha-preservacao-v1'))
})

test('F14: gravação sem exceção e confirmação impossível → só falha-leitura-storage (Dec-71)', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st, MODS, T0)
  const env = v2(st)
  env.sync.seq = LIMIT
  st.data.set(V2, canonical(env))
  st.data.set(V1, '{"alpha":"mastered"}')
  let wrote = false
  st.afterSet = (k) => {
    if (k.startsWith(HELD)) wrote = true
  }
  st.fail.names = () => (wrote ? err('SecurityError') : null)
  st.log.length = 0
  const s = load(st, MODS, T1)
  assert.ok(types(s).includes('falha-leitura-storage'))
  assert.ok(!types(s).includes('falha-preservacao-v1'))
  assert.ok(!st.sets().some((k) => k === V2 || k.includes('backup-v1')))
})

test('I-2/TR34: um falha-copia-v1 visível continua quando a carga refeita encontra exceção numa chave de cópia', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  st.fail.set = (k) => (k.includes('backup-v1') || k === V2 ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T0)
  assert.deepEqual(types(s), ['falha-gravacao-v2', 'falha-copia-v1'])
  assert.equal(s.queue[0]?.kind, 'load')
  st.fail.set = () => null
  st.data.set(V1, '{"alpha":"mastered"}') // o build antigo mudou a v1
  st.fail.get = (k) => (k.includes('backup-v1') ? err('SecurityError') : null)
  st.log.length = 0
  setStatus(s, B, 'learning', T1)
  assert.deepEqual(types(s), ['falha-leitura-storage', 'falha-copia-v1'])
  assert.deepEqual(st.sets(), [])
  assert.equal(s.env.entries[B], 'learning')
})

test('I-3/TR15→TR8: v2 ilegível no meio da sessão com a cópia corrupt falhando → dados-ilegiveis e falha-gravacao-v2', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  const s = load(st, MODS, T0)
  const bad = '{"version":2,"entries":{'
  st.data.set(V2, bad)
  st.fail.set = (k) => (k.includes('.corrupt.') ? err('QuotaExceededError') : null)
  st.log.length = 0
  setStatus(s, B, 'mastered', T1)
  assert.deepEqual(types(s), ['falha-gravacao-v2', 'dados-ilegiveis'])
  assert.equal(st.data.get(V2), bad)
  assert.ok(!st.sets().includes(V2))
  assert.equal(s.env.entries[B], 'mastered')
})

test('I-4/Dec-16: fechar o dados-ilegiveis da v2 no modo só memória entra na fila e é gravado com a cópia', () => {
  const bad = '{"version":2,"entries":{'
  const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: bad })
  st.fail.set = (k) => (k.includes('.corrupt.') ? err('QuotaExceededError') : null)
  let s = load(st, MODS, T0)
  const n = notice(visibleNotices(s), 'dados-ilegiveis')
  dismiss(s, 'dados-ilegiveis', n.ids, T0)
  assert.ok(!types(s).includes('dados-ilegiveis'))
  st.fail.set = () => null
  setStatus(s, B, 'learning', T1)
  assert.ok(!types(s).includes('dados-ilegiveis'))
  const env = v2(st)
  assert.ok(env.notices.some((x) => x.type === 'dados-ilegiveis' && x.source === 'v2'))
  assert.deepEqual(env.dismissedNotices, n.ids)
  s = load(st, MODS, T2)
  assert.ok(!types(s).includes('dados-ilegiveis'))
})

test('I-4: aba em modo só memória depois que outra aba recuperou a v2 → o fechamento tem efeito e é gravado', () => {
  const bad = '{"version":2,"entries":{'
  const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: bad })
  st.fail.set = (k) => (k.includes('.corrupt.') ? err('QuotaExceededError') : null)
  const a = load(st, MODS, T0)
  st.fail.set = () => null
  load(st, MODS, T1) // aba B copia e refaz a v2
  setStatus(a, B, 'learning', T2) // aba A: W1 encontra a v2 válida
  const n = notice(visibleNotices(a), 'dados-ilegiveis')
  assert.equal(n.ids.length, 1)
  dismiss(a, 'dados-ilegiveis', n.ids, T2)
  assert.ok(!types(a).includes('dados-ilegiveis'))
  assert.deepEqual(v2(st).dismissedNotices, n.ids)
})

test('M-1/Dec-36, Dec-43: a primeira chave livre diverge e as outras duas estão ocupadas → texto sem chave livre', () => {
  const raw = '{"alpha":"learning"}'
  const k = `nexlabs.progress.v2.backup-v1.${contentId(raw)}`
  const st = memStorage({ [V1]: raw, [`${k}-2`]: 'outro', [`${k}-3`]: 'outro' })
  st.mangle = (key, v) => (key === k ? v + ' ' : v)
  const s = load(st, MODS, T0)
  const n = notice(visibleNotices(s), 'falha-copia-v1')
  assert.equal(n.text, 'Não foi possível criar uma nova cópia de segurança do progresso anterior. Os dados originais e as cópias já existentes continuam guardados sem alteração, e não há espaço disponível para uma nova tentativa automática nesta situação.')
  // com uma chave ainda livre depois da tentativa, o texto é o da nova tentativa
  const st2 = memStorage({ [V1]: raw, [`${k}-3`]: 'outro' })
  st2.mangle = (key, v) => (key === k ? v + ' ' : v)
  const s2 = load(st2, MODS, T0)
  assert.equal(notice(visibleNotices(s2), 'falha-copia-v1').text, 'Não foi possível criar a cópia de segurança do progresso anterior. Os dados originais continuam guardados sem alteração, e uma nova tentativa será feita na próxima abertura.')
})

test('I-4: v2 relida válida e sem o aviso → o dados-ilegiveis da v2 que só existia em memória deixa de aparecer', () => {
  const bad = '{"version":2,"entries":{'
  const st0 = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st0, MODS, T0)
  const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: bad })
  st.fail.set = (k) => (k.includes('.corrupt.') ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T0)
  assert.ok(types(s).includes('dados-ilegiveis'))
  st.fail.set = () => null
  st.data.set(V2, st0.data.get(V2)) // outra instância grava uma v2 válida, sem aviso
  setStatus(s, B, 'learning', T1)
  assert.deepEqual(types(s), [])
  assert.equal(v2(st).entries[B], 'learning')
})
