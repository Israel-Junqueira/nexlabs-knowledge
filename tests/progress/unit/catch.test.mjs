// Cobertura do bloco da TR34 na carga refeita (quarta rodada, lacunas da auditoria final):
// retenção calculada só na carga refeita, aviso de limite, avisos da v1 só em memória, somente itens criados pela
// carga refeita entram na visão da aba (nem de outra aba, nem duplicados) e avisos em memória já visíveis continuam.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { load, setStatus } from '../../../src/progress/session.ts'
import { visibleNotices } from '../../../src/progress/notices.ts'
import { LIMIT } from '../../../src/progress/classify.ts'
import { canonical, contentId } from '../../../src/progress/json.ts'
import { memStorage, err, notice, T0, T1, X1, v2, types, SPEC_TEXTS } from './helpers.mjs'

const V1 = 'nexlabs.progress.v1'
const V2 = 'nexlabs.progress.v2'
const MODS = [X1]
const B = 'demo:beta@x1'

/** Depois da primeira gravação da v2, a leitura dela lança exceção (leitura de volta da W4). */
function failV2ReadBack(st) {
  let armed = false
  st.fail.set = (k) => {
    if (k === V2) armed = true
    return null
  }
  st.fail.get = (k) => (armed && k === V2 ? err('SecurityError') : null)
}

/** Sessão cuja carga ficou na fila: a gravação da v2 falhou. */
function queuedLoad(v1 = '{"alpha":"learning"}') {
  const st = memStorage({ [V1]: v1 })
  st.fail.set = (k) => (k === V2 ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T0)
  assert.equal(s.queue[0]?.kind, 'load')
  st.fail.set = () => null
  st.log.length = 0
  return { st, s }
}

/** v2 válida de outra aba, já no limite da numeração, com campos extras opcionais. */
function otherTabAtLimit(extra = {}) {
  const st2 = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st2, MODS, T0)
  const env = v2(st2)
  env.sync.seq = LIMIT
  return canonical({ ...env, ...extra })
}

test('Achado 1: retenção que só a carga refeita calcula (v1 esvaziada) vale quando a leitura de volta da W4 lança', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st, MODS, T0) // v2 gravada com alpha
  st.data.set(V1, '{"alpha":"learning","gamma":"learning"}') // novidade: a v2 precisa ser regravada
  st.fail.set = (k) => (k === V2 ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T1) // sem retenção; a gravação falha e a carga fica na fila
  assert.equal(s.queue[0]?.kind, 'load')
  assert.deepEqual(types(s), ['falha-gravacao-v2'])
  st.data.set(V1, '{}') // a v1 foi esvaziada depois: só a carga refeita enxerga
  failV2ReadBack(st)
  setStatus(s, B, 'learning', T1)
  assert.deepEqual(types(s), ['falha-leitura-storage', 'remocoes-retidas'])
  assert.equal(notice(visibleNotices(s), 'remocoes-retidas').text, SPEC_TEXTS['remocoes-retidas'])
  assert.equal(s.env.heldRemovals.length, 1) // o item criado pela carga refeita entrou na visão
  assert.equal(s.env.entries['demo:alpha@x1'], 'learning') // e a retenção não mudou o status
})

test('Aviso de limite provado pela carga refeita continua visível depois da exceção da W4', () => {
  const { st, s } = queuedLoad()
  st.data.set(V2, otherTabAtLimit())
  st.data.set(V1, '{"alpha":"mastered","zz":"x"}') // sincronização omitida com efeito real
  failV2ReadBack(st)
  setStatus(s, B, 'learning', T1)
  assert.deepEqual(types(s), ['falha-leitura-storage', 'limite-sequencia'])
})

test('Aviso da v1 só em memória (no limite) provado pela carga refeita continua visível depois da exceção da W4', () => {
  const { st, s } = queuedLoad()
  st.data.set(V2, otherTabAtLimit())
  st.data.set(V1, '{x')
  failV2ReadBack(st)
  setStatus(s, B, 'learning', T1)
  assert.deepEqual(types(s), ['falha-leitura-storage', 'dados-ilegiveis'])
  const ids = notice(visibleNotices(s), 'dados-ilegiveis').ids
  assert.equal(ids.length, 1)
  assert.match(ids[0], /"source":"v1"/)
})

test('Só os itens criados pela carga refeita entram na visão: o aviso de outra aba não aparece', () => {
  const { st, s } = queuedLoad()
  const stranger = { at: T0, contentId: 'deadbeef', source: 'v2', type: 'dados-ilegiveis' }
  const st2 = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st2, MODS, T0)
  st.data.set(V2, canonical({ ...v2(st2), notices: [stranger] })) // outra aba gravou um aviso
  failV2ReadBack(st)
  setStatus(s, B, 'learning', T1)
  assert.deepEqual(types(s), ['falha-leitura-storage'])
  assert.equal((s.env.notices ?? []).some((n) => n.contentId === 'deadbeef'), false)
})

test('Um item criado pela carga refeita que a visão da aba já tem não é duplicado', () => {
  const st = memStorage({ [V1]: '{x' })
  st.fail.set = (k) => (k === V2 ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T0) // a visão já tem a quarentena e o aviso da v1; a carga fica na fila
  assert.deepEqual(types(s), ['falha-gravacao-v2', 'dados-ilegiveis'])
  assert.equal(s.env.notices.length, 1)
  st.fail.set = () => null
  failV2ReadBack(st)
  setStatus(s, B, 'learning', T1)
  assert.deepEqual(types(s), ['falha-leitura-storage', 'dados-ilegiveis'])
  assert.equal(s.env.notices.filter((n) => n.type === 'dados-ilegiveis').length, 1)
  assert.equal(s.env.quarantine.length, 1)
})

test('I-2/TR34: o dados-ilegiveis da v2 já visível em memória continua, ao lado do que a W1 acabou de provar', () => {
  const BAD = '{"version":2,"entries":{'
  const BAD2 = BAD + '  '
  const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: BAD })
  st.fail.set = (k) => (k.startsWith('nexlabs.progress.v2.corrupt.') ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T0)
  assert.equal(s.mode, 'mem-corrupt')
  const id = (raw) => canonical({ contentId: contentId(raw), source: 'v2', type: 'dados-ilegiveis' })
  assert.deepEqual(notice(visibleNotices(s), 'dados-ilegiveis').ids, [id(BAD)])
  st.data.set(V2, BAD2) // outra aba trocou por outra v2 ilegível; agora a cópia corrupt funciona
  failV2ReadBack(st)
  setStatus(s, B, 'learning', T1)
  assert.deepEqual(types(s), ['falha-leitura-storage', 'dados-ilegiveis'])
  const ids = notice(visibleNotices(s), 'dados-ilegiveis').ids
  assert.deepEqual([...ids].sort(), [id(BAD), id(BAD2)].sort())
})
