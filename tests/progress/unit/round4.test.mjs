// Quarta rodada de correções da 5.1a (decisões de 2026-12-14, terceira auditoria).
// Achado 1: avisos calculados na carga refeita valem se a leitura de volta da W4 lança exceção.
// Achado 2: a confirmação da W1 prevalece sobre avisos anteriores.
// Lacunas de teste do revisor C: status `new`, analisador JSON, recuperação, textos de esgotamento, cópia corrupt
// existente e ordem F11 na carga refeita.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { load, setStatus } from '../../../src/progress/session.ts'
import { visibleNotices } from '../../../src/progress/notices.ts'
import { classifyV2 } from '../../../src/progress/classify.ts'
import { canonical, contentId, scan } from '../../../src/progress/json.ts'
import { memStorage, err, notice, T0, T1, X1, v2, types, SPEC_TEXTS } from './helpers.mjs'

const V1 = 'nexlabs.progress.v1'
const V2 = 'nexlabs.progress.v2'
const MODS = [X1]
const B = 'demo:beta@x1'
const A = 'demo:alpha@x1'
const BAD = '{"version":2,"entries":{'
const isBackup = (k) => k.startsWith('nexlabs.progress.v2.backup-v1.')
const isCorrupt = (k) => k.startsWith('nexlabs.progress.v2.corrupt.')
const corruptKey = (raw) => `nexlabs.progress.v2.corrupt.${contentId(raw)}`
const backupKey = (raw) => `nexlabs.progress.v2.backup-v1.${contentId(raw)}`

/** Depois de uma tentativa de gravação numa chave que satisfaz `match`, a leitura dela lança exceção. */
function failReadBack(st, match, writeError = null) {
  let armed = false
  st.fail.set = (k) => {
    if (!match(k)) return null
    armed = true
    return writeError
  }
  st.fail.get = (k) => (armed && match(k) ? err('SecurityError') : null)
}

/** Sessão com a carga na fila (a gravação da v2 falhou), partindo de uma v1 vazia (cópia não necessária). */
function queuedLoad() {
  const st = memStorage({ [V1]: '{}' })
  st.fail.set = (k) => (k === V2 ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T0)
  assert.equal(s.queue[0]?.kind, 'load')
  st.fail.set = () => null
  st.log.length = 0
  return { st, s }
}

// ------------------------------------------------------------------ achado 1

test('Achado 1: aviso dados-ilegiveis da v1 calculado na carga refeita vale se a leitura de volta da W4 lança', () => {
  const { st, s } = queuedLoad()
  st.data.set(V1, '{x') // a v1 ficou ilegível
  failReadBack(st, (k) => k === V2)
  setStatus(s, B, 'learning', T1)
  assert.deepEqual(types(s), ['falha-leitura-storage', 'dados-ilegiveis'])
  assert.equal(notice(visibleNotices(s), 'dados-ilegiveis').ids.length, 1)
  assert.equal(s.env.entries[B], 'learning') // a visão continua a da aba, com a operação
  assert.deepEqual(st.sets(), [backupKey('{x'), V2]) // cópia da v1 e W4; nada depois da exceção (TR34)
})

test('Achado 1: retenção calculada na carga refeita vale, com o texto da sua causa', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st, MODS, T0)
  st.data.set(V1, '{}') // esvaziamento: retenção de causa v1 (P17)
  st.fail.set = (k) => (k === V2 ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T1)
  assert.equal(s.queue[0]?.kind, 'load')
  st.fail.set = () => null
  st.log.length = 0
  st.data.set(V1, '{}')
  failReadBack(st, (k) => k === V2)
  setStatus(s, B, 'learning', T1)
  assert.ok(types(s).includes('falha-leitura-storage'))
  assert.equal(v2(st).heldRemovals.length, 1) // o que a W4 gravou antes da exceção
  assert.deepEqual(types(s), ['falha-leitura-storage', 'remocoes-retidas'])
  assert.equal(notice(visibleNotices(s), 'remocoes-retidas').text, SPEC_TEXTS['remocoes-retidas'])
})

// ------------------------------------------------------------------ achado 2

test('Achado 2: a W1 confirma a v2 ausente e a leitura da v1 lança → o aviso da v2 desmentido não volta', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: BAD })
  st.fail.set = (k) => (isCorrupt(k) ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T0)
  assert.deepEqual(types(s), ['falha-gravacao-v2', 'dados-ilegiveis'])
  st.data.delete(V2)
  st.fail.set = () => null
  st.fail.get = (k) => (k === V1 ? err('SecurityError') : null)
  st.log.length = 0
  setStatus(s, B, 'learning', T1)
  assert.deepEqual(types(s), ['falha-leitura-storage'])
  assert.deepEqual(st.sets(), [])
})

test('Achado 2: sem confirmação da W1 (a própria releitura da v2 lança), o aviso anterior continua', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: BAD })
  st.fail.set = (k) => (isCorrupt(k) ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T0)
  st.fail.set = () => null
  st.fail.get = (k) => (k === V2 ? err('SecurityError') : null)
  setStatus(s, B, 'learning', T1)
  assert.deepEqual(types(s), ['falha-leitura-storage', 'dados-ilegiveis'])
})

// ------------------------------------------------------------------ revisor C: status new

test('Status de volta para new: a chave sai de entries, é gravada e as operações seguintes continuam gravando', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  const s = load(st, MODS, T0)
  assert.equal(v2(st).entries[A], 'learning')
  assert.equal(setStatus(s, A, 'new', T1), true)
  assert.equal(Object.hasOwn(v2(st).entries, A), false)
  assert.deepEqual(s.queue, [])
  assert.deepEqual(types(s), [])
  assert.equal(setStatus(s, B, 'mastered', T1), true)
  assert.equal(v2(st).entries[B], 'mastered')
  assert.deepEqual(s.queue, [])
  assert.deepEqual(types(s), [])
  // new de uma chave que nem existe: nada quebra
  assert.equal(setStatus(s, 'demo:gamma@x1', 'new', T1), true)
  assert.equal(Object.hasOwn(v2(st).entries, 'demo:gamma@x1'), false)
  assert.deepEqual(types(s), [])
})

// ------------------------------------------------------------------ revisor C: analisador JSON

test('Analisador: caractere de controle cru, lixo depois do texto e escape \\/', () => {
  assert.equal(scan('{"a":"x\u0001y"}'), null) // controle cru dentro de texto
  assert.equal(scan('{"a":"x\ny"}'), null)
  assert.equal(scan('{"a":1} x'), null)
  assert.equal(scan('{"a":1}{"b":2}'), null)
  assert.equal(scan('{"a":1}\n ')?.t, 'obj')
  const n = scan('{"a":"x\\/y"}')
  assert.equal(n?.t, 'obj')
  assert.equal(n.entries[0][1].v, 'x/y')
})

test('Recuperação só vem de texto JSON válido (P11): controle cru ou lixo no fim → nada recuperado', () => {
  const none = { kind: 'invalid', recovery: { dismissed: [], max: null } }
  assert.deepEqual(classifyV2('{"version":2,"sync":{"seq":41},"x":"a\u0001b"}'), none)
  assert.deepEqual(classifyV2('{"version":2,"sync":{"seq":41}} lixo'), none)
})

test('Uma v2 válida com o escape \\/ num campo desconhecido continua válida e sem cópia corrupt', () => {
  const st0 = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st0, MODS, T0)
  const text = st0.data.get(V2).replace('"version":2', '"version":2,"x":"a\\/b"')
  assert.equal(classifyV2(text).kind, 'valid')
  const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: text })
  load(st, MODS, T1)
  assert.deepEqual(st.sets(), [])
  assert.equal([...st.data.keys()].filter(isCorrupt).length, 0)
})

// ------------------------------------------------------------------ revisor C: recuperação

test('Recuperação: identidade repetida em dismissedNotices entra uma vez (Dec-33)', () => {
  const id = '{"seq":7,"type":"remocoes-retidas"}'
  const text = '{"version":2,"dismissedNotices":[' + [id, id, id].map((x) => JSON.stringify(x)).join(',') + '],"x":'
  assert.equal(classifyV2(text + '1}').kind, 'invalid')
  assert.deepEqual(classifyV2(text + '1}').recovery, { dismissed: [id], max: 7 })
})

test('Recuperação: caminho repetido (sync, seq, dismissedNotices) não recupera nada (Dec-41)', () => {
  const id = JSON.stringify('{"seq":7,"type":"remocoes-retidas"}')
  const none = { dismissed: [], max: null }
  assert.deepEqual(classifyV2('{"version":2,"sync":{"seq":41},"sync":{"seq":3}}').recovery, none)
  assert.deepEqual(classifyV2('{"version":2,"sync":{"seq":41,"seq":3}}').recovery, none)
  assert.deepEqual(classifyV2(`{"version":2,"dismissedNotices":[${id}],"dismissedNotices":[]}`).recovery, none)
  // um caminho repetido não impede a recuperação dos outros
  assert.deepEqual(classifyV2(`{"version":2,"sync":{"seq":41},"dismissedNotices":[${id}],"dismissedNotices":[]}`).recovery, { dismissed: [], max: 41 })
})

// ------------------------------------------------------------------ revisor C: textos de esgotamento

test('Dec-36 na TR34: com as três chaves comprovadamente ocupadas na carga refeita, o texto é o sem chave livre', () => {
  const { st, s } = queuedLoad()
  const raw = '{"alpha":"learning"}'
  const k = backupKey(raw)
  st.data.set(V1, raw)
  st.data.set(`${k}-2`, 'outro')
  st.data.set(`${k}-3`, 'outro')
  st.mangle = (key, v) => (key === k ? v + ' ' : v) // a primeira chave grava e lê um texto diferente
  let armed = false
  st.fail.set = (key) => (key === V2 && (armed = true) && null) || null
  st.fail.get = (key) => (armed && key === V2 ? err('SecurityError') : null)
  setStatus(s, B, 'learning', T1)
  assert.deepEqual(types(s), ['falha-leitura-storage', 'falha-copia-v1'])
  assert.equal(notice(visibleNotices(s), 'falha-copia-v1').text, SPEC_TEXTS['falha-copia-v1-sem-chave'])
})

test('Dec-3 na carga: exceção na gravação da cópia e na leitura de volta → texto com nova tentativa, não o sem chave livre', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  failReadBack(st, isBackup, err('QuotaExceededError'))
  const s = load(st, MODS, T0)
  assert.deepEqual(types(s), ['falha-leitura-storage', 'falha-copia-v1'])
  assert.equal(notice(visibleNotices(s), 'falha-copia-v1').text, SPEC_TEXTS['falha-copia-v1'])
})

// ------------------------------------------------------------------ revisor C: cópia corrupt existente

test('P21: a cópia corrupt que já existe com o mesmo texto é reaproveitada, sem nova gravação nem modo só memória', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: BAD, [corruptKey(BAD)]: BAD })
  st.fail.set = (k) => (isCorrupt(k) ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T0)
  assert.ok(!st.sets().some(isCorrupt))
  assert.equal(s.mode, 'normal')
  assert.deepEqual(types(s), ['dados-ilegiveis'])
  assert.equal(v2(st).version, 2)
  assert.equal(st.data.get(corruptKey(BAD)), BAD)
})

// ------------------------------------------------------------------ revisor C: F11 na carga refeita

test('F11: os itens criados pela carga refeita e pelo aviso da v2 saem em ordem de identidade', () => {
  const bad = '{"version":2,"entries":{' + ' '.repeat(11) // a identidade do aviso da v2 vem antes da do falha-copia-v1
  const { st, s } = queuedLoad()
  st.data.set(V1, '{"alpha":"learning"}')
  st.data.set(V2, bad)
  st.fail.set = (k) => (isBackup(k) ? err('QuotaExceededError') : null)
  setStatus(s, B, 'learning', T1)
  const kinds = v2(st).notices.map((n) => n.type)
  assert.deepEqual([...kinds].sort(), ['dados-ilegiveis', 'falha-copia-v1'])
  const ids = v2(st).notices.map((n) => canonical({ contentId: n.contentId, ...(n.source ? { source: n.source } : { reason: n.reason }), type: n.type }))
  assert.deepEqual(ids, [...ids].sort())
  assert.equal(v2(st).notices[0]?.type, 'dados-ilegiveis')
})
