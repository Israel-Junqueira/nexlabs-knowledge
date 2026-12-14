// R27 (a) a (i), partes de unidade: chaves `held-v1` no limite (F14, Dec-63 a Dec-104), com armazenamento simulado.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { load, setStatus } from '../../../src/progress/session.ts'
import { visibleNotices } from '../../../src/progress/notices.ts'
import { canonical } from '../../../src/progress/json.ts'
import { LIMIT } from '../../../src/progress/classify.ts'
import { memStorage, err, T0, T1, T2, X1, v2 } from './helpers.mjs'

const MODS = [X1]
const V1 = 'nexlabs.progress.v1'
const V2 = 'nexlabs.progress.v2'
const HELD = 'nexlabs.progress.v2.held-v1.'
const BASE = '{"alpha":"learning"}'
const EFFECT = '{"alpha":"mastered"}' // mudaria `entries`: efeito real
const NO_EFFECT = '{ "alpha":"learning"}' // texto diferente, mesmo conteúdo: sem efeito real
const types = (s) => visibleNotices(s).map((n) => n.type)
const heldSets = (st) => st.sets().filter((k) => k.startsWith(HELD))

/** v2 válida no limite, com `v1Raw` = BASE, e a v1 atual trocada por `v1` (null: apagada). */
function atLimit(v1, backup) {
  const st = memStorage({ [V1]: BASE })
  load(st, MODS, T0)
  const env = v2(st)
  env.sync.seq = LIMIT
  if (backup) env.backup = backup
  st.data.set(V2, canonical(env))
  if (v1 === null) st.data.delete(V1)
  else st.data.set(V1, v1)
  st.log.length = 0
  return st
}

/**
 * Sessão com `falha-preservacao-v1` visível de uma tentativa anterior com efeito real (chave ausente na leitura
 * de volta), e a carga na fila (gravação da v2 falhou), para que a próxima operação refaça a carga (TR16).
 */
function withPreviousNotice() {
  const raw = '{"alpha":"mastered","zz":"x"}' // efeito real e um item de `unmapped`, que exige gravar a v2
  const st = atLimit(raw)
  st.fail.set = (k) => (k.startsWith(HELD) || k === V2 ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T1)
  assert.deepEqual(types(s), ['falha-gravacao-v2', 'limite-sequencia', 'falha-preservacao-v1'])
  assert.equal(s.queue[0]?.kind, 'load')
  st.fail.set = () => null
  st.log.length = 0
  return { st, s, name: HELD + raw }
}

test('R27 (a): nome igual → existe, nada gravado; ausente → gravado ""; divergente → nada gravado, sem aviso', () => {
  let st = atLimit(EFFECT)
  st.data.set(HELD + EFFECT, '')
  let s = load(st, MODS, T1)
  assert.deepEqual(heldSets(st), [])
  assert.ok(!types(s).includes('falha-preservacao-v1'))

  st = atLimit(EFFECT)
  s = load(st, MODS, T1)
  assert.deepEqual(heldSets(st), [HELD + EFFECT])
  assert.equal(st.data.get(HELD + EFFECT), '')

  st = atLimit(EFFECT)
  st.data.set(HELD + EFFECT, '')
  st.keyName = (n) => (n === HELD + EFFECT ? n + '\u0000' : n)
  s = load(st, MODS, T1)
  assert.deepEqual(heldSets(st), [])
  assert.equal(st.log.filter((l) => l[0] === 'length').length, 2) // passo 3: nomes relidos
  assert.deepEqual(types(s), ['limite-sequencia'])

  // nome exato lido, mas getItem(nome) === null → ausente, gravada (passo 4)
  st = atLimit(EFFECT)
  const real = st.getItem.bind(st)
  st.data.set(HELD + EFFECT, '')
  st.getItem = (k) => (k === HELD + EFFECT && !st.sets().includes(k) ? (st.log.push(['get', k]), null) : real(k))
  load(st, MODS, T1)
  assert.deepEqual(heldSets(st), [HELD + EFFECT])
})

test('R27 (a): divergência na leitura de volta → nada mais gravado, cópia não feita, sem falha-preservacao-v1', () => {
  const st = atLimit(EFFECT)
  st.keyName = (n) => (n === HELD + EFFECT ? n + 'x' : n)
  const s = load(st, MODS, T1)
  assert.deepEqual(heldSets(st), [HELD + EFFECT])
  assert.ok(!types(s).includes('falha-preservacao-v1'))
})

test('R27 (b): exceção na leitura dos nomes ou da chave na carga → TR2, nenhuma gravação', () => {
  for (const where of ['length', 'key', 'getItem']) {
    const st = atLimit(EFFECT)
    if (where === 'getItem') st.fail.get = (k) => (k.startsWith(HELD) ? err('SecurityError') : null)
    else {
      const desc = Object.getOwnPropertyDescriptor(st, 'length')
      if (where === 'length') Object.defineProperty(st, 'length', { get: () => { throw err('SecurityError') } })
      else st.key = () => { throw err('SecurityError') }
    }
    const s = load(st, MODS, T1)
    assert.deepEqual(st.sets(), [], where)
    assert.ok(types(s).includes('falha-leitura-storage'), where)
    assert.ok(!types(s).includes('falha-preservacao-v1'), where)
    assert.equal(s.env.entries['demo:alpha@x1'], 'learning', where) // visão: v2 reconciliada em memória
  }
})

test('R27 (b), Dec-87: no limite sem texto a guardar, length e key não são chamados', () => {
  for (const v1 of [BASE, '{}', '{x', null]) {
    const st = atLimit(v1)
    st.fail.names = () => err('SecurityError')
    const s = load(st, MODS, T1)
    assert.equal(st.namesRead(), false, String(v1))
    assert.ok(!types(s).includes('falha-leitura-storage'), String(v1))
    assert.deepEqual(heldSets(st), [])
  }
})

test('R27 (c), Dec-68: gravação com exceção e leitura de confirmação com exceção → os dois avisos; nada depois', () => {
  const st = atLimit(EFFECT)
  let tried = false
  st.fail.set = (k) => (k.startsWith(HELD) ? ((tried = true), err('QuotaExceededError')) : null)
  st.fail.names = () => (tried ? err('SecurityError') : null)
  const s = load(st, MODS, T1)
  const t = types(s)
  assert.ok(t.includes('falha-leitura-storage'))
  assert.ok(t.includes('falha-preservacao-v1'))
  assert.deepEqual(st.sets(), [HELD + EFFECT])
  // TR34 na carga: a visão é a v2 reconciliada em memória (no limite, sem a mudança da v1)
  assert.equal(s.env.entries['demo:alpha@x1'], 'learning')
  assert.ok(t.includes('limite-sequencia'))
  // sem efeito real: só falha-leitura-storage (Dec-77)
  const st2 = atLimit(NO_EFFECT)
  let tried2 = false
  st2.fail.set = (k) => (k.startsWith(HELD) ? ((tried2 = true), err('QuotaExceededError')) : null)
  st2.fail.names = () => (tried2 ? err('SecurityError') : null)
  const s2 = load(st2, MODS, T1)
  assert.ok(types(s2).includes('falha-leitura-storage'))
  assert.ok(!types(s2).includes('falha-preservacao-v1'))
})

test('R27 (c), Dec-71: gravação sem exceção e confirmação impossível → só falha-leitura-storage', () => {
  const st = atLimit(EFFECT)
  let wrote = false
  st.afterSet = (k) => {
    if (k.startsWith(HELD)) wrote = true
  }
  st.fail.get = (k) => (wrote && k.startsWith(HELD) ? err('SecurityError') : null)
  const s = load(st, MODS, T1)
  assert.ok(types(s).includes('falha-leitura-storage'))
  assert.ok(!types(s).includes('falha-preservacao-v1'))
  assert.ok(!types(s).includes('falha-gravacao-v2'))
  assert.deepEqual(st.sets(), [HELD + EFFECT])
})

test('R27 (d): v1 vazia no limite → nenhuma chave (Dec-76)', () => {
  const st = atLimit('{}')
  load(st, MODS, T1)
  assert.deepEqual(heldSets(st), [])
})

test('R27 (e), H4: sem efeito real a chave é tentada; na falha, sem falha-preservacao-v1 nem limite-sequencia', () => {
  let st = atLimit(NO_EFFECT)
  let s = load(st, MODS, T1)
  assert.deepEqual(heldSets(st), [HELD + NO_EFFECT])
  assert.deepEqual(types(s), [])
  st = atLimit(NO_EFFECT)
  st.fail.set = (k) => (k.startsWith(HELD) ? err('QuotaExceededError') : null)
  s = load(st, MODS, T1)
  assert.deepEqual(heldSets(st), [HELD + NO_EFFECT])
  assert.deepEqual(types(s), [])
})

test('Falha com efeito real e chave ausente na leitura de volta → falha-preservacao-v1; carga seguinte tenta de novo', () => {
  const st = atLimit(EFFECT)
  st.fail.set = (k) => (k.startsWith(HELD) ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T1)
  assert.deepEqual(types(s), ['limite-sequencia', 'falha-preservacao-v1'])
  assert.equal((visibleNotices(s)[1] ?? { ids: [] }).text, 'Não foi possível guardar uma cópia do progresso anterior que não pôde ser registrado. A tentativa não alterou os dados originais, mas eles poderão deixar de estar disponíveis se forem modificados antes da próxima tentativa. Uma nova tentativa será feita na próxima abertura.')
  st.fail.set = () => null
  st.log.length = 0
  const s2 = load(st, MODS, T2)
  assert.deepEqual(heldSets(st), [HELD + EFFECT])
  assert.deepEqual(types(s2), ['limite-sequencia'])
})

test('R27 (f), Dec-81/Dec-88: divergência na carga refeita → aviso anterior some, nada gravado, sem falha de leitura', () => {
  for (const variant of ['divergente', 'exato-na-releitura']) {
    const { st, s, name } = withPreviousNotice()
    st.data.set(name, '')
    let lengthReads = 0
    const realLength = Object.getOwnPropertyDescriptor(st, 'length').get
    Object.defineProperty(st, 'length', { get: () => (lengthReads++, realLength()) })
    st.keyName = (n) => (n === name && (variant === 'divergente' || lengthReads < 2) ? n + 'x' : n)
    setStatus(s, 'demo:beta@x1', 'learning', T2)
    assert.deepEqual(heldSets(st), [], variant)
    const t = types(s)
    assert.ok(!t.includes('falha-preservacao-v1'), variant)
    assert.ok(!t.includes('falha-leitura-storage'), variant)
    assert.deepEqual(t, ['limite-sequencia'], variant)
    assert.equal(lengthReads, 2, variant)
  }
})

test('R27 (g), Dec-99/Dec-104: exceção nos nomes, na releitura do passo 3 ou no getItem(nome) na carga refeita', () => {
  for (const where of ['nomes', 'releitura', 'getItem']) {
    const { st, s, name } = withPreviousNotice()
    if (where === 'nomes') st.fail.names = () => err('SecurityError')
    if (where === 'getItem') st.fail.get = (k) => (k === name ? err('SecurityError') : null)
    if (where === 'releitura') {
      st.data.set(name, '')
      st.keyName = (n) => (n === name ? n + 'x' : n)
      let lengthReads = 0
      const realLength = Object.getOwnPropertyDescriptor(st, 'length').get
      Object.defineProperty(st, 'length', {
        get: () => {
          if (++lengthReads === 2) throw err('SecurityError')
          return realLength()
        },
      })
    }
    setStatus(s, 'demo:beta@x1', 'learning', T2)
    const t = types(s)
    assert.ok(t.includes('falha-preservacao-v1'), where)
    assert.ok(t.includes('falha-leitura-storage'), where)
    assert.deepEqual(st.sets(), [], where)
    assert.equal(s.env.entries['demo:beta@x1'], 'learning', where)
  }
})

test('R27 (h): no limite, exceção numa chave de cópia → nomes e chave held-v1 não lidos, nenhuma gravação', () => {
  const st = atLimit(EFFECT, { reason: 'QuotaExceededError', since: T0, status: 'failed' })
  st.fail.get = (k) => (k.includes('backup-v1') ? err('SecurityError') : null)
  const s = load(st, MODS, T1)
  assert.equal(st.namesRead(), false)
  assert.ok(!st.log.some((l) => l[1] && String(l[1]).startsWith(HELD)))
  assert.deepEqual(st.sets(), [])
  assert.deepEqual(types(s), ['falha-leitura-storage', 'limite-sequencia'])
})

test('R27 (i), Dec-97: nova tentativa da fila lê os nomes só com texto a guardar, e por último', () => {
  // sem texto a guardar (v1 igual a v1Raw): a carga falha ao gravar por um item novo de `unmapped`? Não há:
  // usamos uma v2 `written` para forçar a gravação da carga, e a nova tentativa não lê os nomes.
  const st = atLimit(BASE)
  const env = v2(st)
  env.state = 'written'
  st.data.set(V2, canonical(env))
  st.fail.set = (k) => (k === V2 ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T1)
  assert.equal(s.queue[0]?.kind, 'load')
  st.fail.set = () => null
  st.log.length = 0
  setStatus(s, 'demo:beta@x1', 'learning', T2)
  assert.equal(st.namesRead(), false)
  // com texto a guardar: os nomes são lidos depois da v1 e das chaves de cópia
  const { st: st2, s: s2 } = withPreviousNotice()
  setStatus(s2, 'demo:beta@x1', 'learning', T2)
  const firstName = st2.log.findIndex((l) => l[0] === 'length')
  const lastOther = st2.log.findLastIndex((l, i) => i < st2.log.findIndex((x) => x[0] === 'set') && l[0] === 'get' && !String(l[1]).startsWith(HELD))
  assert.ok(firstName > lastOther)
  assert.ok(st2.log.findIndex((l) => l[0] === 'get' && l[1] === V1) < firstName)
})

test('F14: chave held-v1 encontrada existente nunca é gravada nem apagada; textos diferentes, chaves diferentes', () => {
  const st = atLimit(EFFECT)
  st.data.set(HELD + EFFECT, 'valor de outro programa')
  load(st, MODS, T1)
  assert.equal(st.data.get(HELD + EFFECT), 'valor de outro programa')
  st.data.set(V1, '{"alpha":"mastered","beta":"learning"}')
  load(st, MODS, T2)
  assert.equal(st.data.get(HELD + EFFECT), 'valor de outro programa')
  assert.equal(st.data.get(HELD + '{"alpha":"mastered","beta":"learning"}'), '')
  assert.equal(v2(st).entries['demo:alpha@x1'], 'learning') // H1: nunca reaplicado
})

test('Dec-85: carga refeita sem efeito real cuja tentativa falha → o aviso anterior some; com efeito real, continua', () => {
  for (const [v1, expected] of [[NO_EFFECT, false], ['{"alpha":"mastered","zz":"y"}', true]]) {
    const { st, s } = withPreviousNotice()
    st.data.set(V1, v1)
    st.fail.set = (k) => (k.startsWith(HELD) ? err('QuotaExceededError') : null)
    setStatus(s, 'demo:beta@x1', 'learning', T2)
    assert.equal(types(s).includes('falha-preservacao-v1'), expected, v1)
    assert.ok(heldSets(st).includes(HELD + v1), v1)
  }
})

test('Dec-92: carga refeita sem tentativa necessária (v1 igual a v1Raw, vazia, ilegível ou apagada) → aviso continua', () => {
  for (const v1 of [BASE, '{}', '{x', null]) {
    const { st, s } = withPreviousNotice()
    if (v1 === null) st.data.delete(V1)
    else st.data.set(V1, v1)
    setStatus(s, 'demo:beta@x1', 'learning', T2)
    assert.ok(types(s).includes('falha-preservacao-v1'), String(v1))
    assert.equal(st.namesRead(), false, String(v1))
  }
})

test('Dec-86: ordem normativa — held-v1, depois a cópia da v1, depois a v2 (written, complete)', () => {
  const st = atLimit(EFFECT, { reason: 'QuotaExceededError', since: T0, status: 'failed' })
  load(st, MODS, T1)
  const sets = st.sets()
  assert.equal(sets[0], HELD + EFFECT)
  assert.ok(sets[1]?.startsWith('nexlabs.progress.v2.backup-v1.'))
  assert.deepEqual(sets.slice(2), [V2, V2])
})

test('Dec-73: carga refeita com gravação sem exceção e confirmação impossível → o aviso anterior some', () => {
  const { st, s, name } = withPreviousNotice()
  let wrote = false
  st.afterSet = (k) => {
    if (k === name) wrote = true
  }
  st.fail.names = () => (wrote ? err('SecurityError') : null)
  setStatus(s, 'demo:beta@x1', 'learning', T2)
  const t = types(s)
  assert.ok(t.includes('falha-leitura-storage'))
  assert.ok(!t.includes('falha-preservacao-v1'))
  assert.deepEqual(heldSets(st), [name])
})
