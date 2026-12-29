// R27 (a) a (i), partes de unidade: chaves `held-v1e` no limite (família nova, Dec-198) (F14, Dec-63 a Dec-104), com armazenamento simulado.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { load, setStatus } from '../../../src/progress/session.ts'
import { visibleNotices } from '../../../src/progress/notices.ts'
import { canonical } from '../../../src/progress/json.ts'
import { LIMIT } from '../../../src/progress/classify.ts'
import { memStorage, err, T0, T1, T2, X1, v2, types, SPEC_TEXTS } from './helpers.mjs'

const MODS = [X1]
const V1 = 'nexlabs.progress.v1'
const V2 = 'nexlabs.progress.v2'
const HELD = 'nexlabs.progress.v2.held-v1e.' // família nova (I3/I4); o preditor `startsWith(HELD)` não casa com a antiga `held-v1.`
const HELD_OLD = 'nexlabs.progress.v2.held-v1.' // família antiga, inerte (Dec-198 (6))
/** Nome esperado, calculado sem o codificador de produção: unidade UTF-16 fora de 0x20–0x7E ou `\` vira `\u` + 4 hex minúsculos (regex sem `/u`). */
const nameFor = (text) => HELD + text.replace(/[^ -\[\]-~]/g, (c) => '\\u' + (0x10000 + c.charCodeAt(0)).toString(16).slice(1))
const BASE = '{"alpha":"learning"}'
const EFFECT = '{"alpha":"mastered"}' // mudaria `entries`: efeito real
const NO_EFFECT = '{ "alpha":"learning"}' // texto diferente, mesmo conteúdo: sem efeito real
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
  return { st, s, name: nameFor(raw) }
}

test('R27 (a): nome igual → existe, nada gravado; ausente → gravado ""; divergente → nada gravado, sem aviso', () => {
  let st = atLimit(EFFECT)
  st.data.set(nameFor(EFFECT), '')
  let s = load(st, MODS, T1)
  assert.deepEqual(heldSets(st), [])
  assert.ok(!types(s).includes('falha-preservacao-v1'))

  st = atLimit(EFFECT)
  s = load(st, MODS, T1)
  assert.deepEqual(heldSets(st), [nameFor(EFFECT)])
  assert.equal(st.data.get(nameFor(EFFECT)), '')

  st = atLimit(EFFECT)
  st.data.set(nameFor(EFFECT), '')
  st.keyName = (n) => (n === nameFor(EFFECT) ? n + '\u0000' : n)
  s = load(st, MODS, T1)
  assert.deepEqual(heldSets(st), [])
  assert.equal(st.log.filter((l) => l[0] === 'length').length, 2) // passo 3: nomes relidos
  assert.deepEqual(types(s), ['limite-sequencia'])

  // nome exato lido, mas getItem(nome) === null → ausente, gravada (passo 4)
  st = atLimit(EFFECT)
  const real = st.getItem.bind(st)
  st.data.set(nameFor(EFFECT), '')
  st.getItem = (k) => (k === nameFor(EFFECT) && !st.sets().includes(k) ? (st.log.push(['get', k]), null) : real(k))
  load(st, MODS, T1)
  assert.deepEqual(heldSets(st), [nameFor(EFFECT)])
})

test('R27 (a): divergência na leitura de volta → nada mais gravado, cópia não feita, sem falha-preservacao-v1', () => {
  const st = atLimit(EFFECT)
  st.keyName = (n) => (n === nameFor(EFFECT) ? n + 'x' : n)
  const s = load(st, MODS, T1)
  assert.deepEqual(heldSets(st), [nameFor(EFFECT)])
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
  assert.deepEqual(st.sets(), [nameFor(EFFECT)])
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
  assert.deepEqual(st.sets(), [nameFor(EFFECT)])
})

test('R27 (d): v1 vazia no limite → nenhuma chave (Dec-76)', () => {
  const st = atLimit('{}')
  load(st, MODS, T1)
  assert.deepEqual(heldSets(st), [])
})

test('R27 (e), H4: sem efeito real a chave é tentada; na falha, sem falha-preservacao-v1 nem limite-sequencia', () => {
  let st = atLimit(NO_EFFECT)
  let s = load(st, MODS, T1)
  assert.deepEqual(heldSets(st), [nameFor(NO_EFFECT)])
  assert.deepEqual(types(s), [])
  st = atLimit(NO_EFFECT)
  st.fail.set = (k) => (k.startsWith(HELD) ? err('QuotaExceededError') : null)
  s = load(st, MODS, T1)
  assert.deepEqual(heldSets(st), [nameFor(NO_EFFECT)])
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
  assert.deepEqual(heldSets(st), [nameFor(EFFECT)])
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

test('R27 (h): no limite, exceção numa chave de cópia → nomes e chave held-v1e não lidos, nenhuma gravação', () => {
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

test('F14: chave held-v1e encontrada existente nunca é gravada nem apagada; textos diferentes, chaves diferentes', () => {
  const st = atLimit(EFFECT)
  st.data.set(nameFor(EFFECT), 'valor de outro programa')
  load(st, MODS, T1)
  assert.equal(st.data.get(nameFor(EFFECT)), 'valor de outro programa')
  st.data.set(V1, '{"alpha":"mastered","beta":"learning"}')
  load(st, MODS, T2)
  assert.equal(st.data.get(nameFor(EFFECT)), 'valor de outro programa')
  assert.equal(st.data.get(nameFor('{"alpha":"mastered","beta":"learning"}')), '')
  assert.equal(v2(st).entries['demo:alpha@x1'], 'learning') // H1: nunca reaplicado
})

test('Dec-85: carga refeita sem efeito real cuja tentativa falha → o aviso anterior some; com efeito real, continua', () => {
  for (const [v1, expected] of [[NO_EFFECT, false], ['{"alpha":"mastered","zz":"y"}', true]]) {
    const { st, s } = withPreviousNotice()
    st.data.set(V1, v1)
    st.fail.set = (k) => (k.startsWith(HELD) ? err('QuotaExceededError') : null)
    setStatus(s, 'demo:beta@x1', 'learning', T2)
    assert.equal(types(s).includes('falha-preservacao-v1'), expected, v1)
    assert.ok(heldSets(st).includes(nameFor(v1)), v1)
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

test('Dec-86: ordem normativa — held-v1e, depois a cópia da v1, depois a v2 (written, complete)', () => {
  const st = atLimit(EFFECT, { reason: 'QuotaExceededError', since: T0, status: 'failed' })
  load(st, MODS, T1)
  const sets = st.sets()
  assert.equal(sets[0], nameFor(EFFECT))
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

// ------------------------------------------------------------------ I4: família `held-v1e.` (Dec-198; três casos novos)

// Texto com unidade não ASCII, `\` (de um escape JSON `\u0041` literal) e o prefixo antigo dentro do valor.
const TRICKY = '{"alpha":"mastered","zz":"é\\u0041 held-v1."}'
// Nome esperado escrito à mão, sem função alguma: `é` → `\u00e9`, a barra → `\u005c`.
const TRICKY_NAME = 'nexlabs.progress.v2.held-v1e.{"alpha":"mastered","zz":"\\u00e9\\u005cu0041 held-v1."}'
const reopen = (st) => memStorage(Object.fromEntries(st.data)) // mesmo conteúdo, armazenamento novo (reabertura simulada)

test('I4 (oráculo): o nome esperado do teste coincide com o escrito à mão', () => {
  assert.equal(nameFor(TRICKY), TRICKY_NAME)
  assert.notEqual(TRICKY_NAME, HELD + TRICKY) // a codificação mudou o texto: o teste não confunde literal com codificado
})

test('I4 caso 1 (reabertura): nome lido depois de reabrir é o gravado, com valor ""; se a gravação falha, é null', () => {
  // gravação com sucesso
  const st = atLimit(TRICKY)
  load(st, MODS, T1)
  assert.deepEqual(heldSets(st), [TRICKY_NAME])
  assert.ok(!st.sets().some((k) => k.startsWith(HELD_OLD)), 'nenhuma chave da família antiga gravada')
  const reopened = reopen(st)
  assert.equal(reopened.getItem(TRICKY_NAME), '')
  assert.equal(reopened.getItem(HELD_OLD + TRICKY), null)
  const names = []
  for (let i = 0; i < reopened.length; i++) names.push(reopened.key(i))
  assert.ok(names.includes(TRICKY_NAME), 'o nome lido por key(i) é o gravado')
  assert.deepEqual(names.filter((k) => k.startsWith(HELD)), [TRICKY_NAME])

  // gravação falha (efeito real): nada fica guardado e o aviso aparece
  const stF = atLimit(TRICKY)
  stF.fail.set = (k) => (k.startsWith(HELD) ? err('QuotaExceededError') : null)
  const s = load(stF, MODS, T1)
  assert.ok(types(s).includes('falha-preservacao-v1'))
  const reopenedF = reopen(stF)
  assert.equal(reopenedF.getItem(TRICKY_NAME), null)
  assert.deepEqual([...reopenedF.data.keys()].filter((k) => k.startsWith(HELD) || k.startsWith(HELD_OLD)), [])

  // controle negativo: falha injetada só na família antiga não atinge a gravação nova (o preditor distingue as famílias)
  const stO = atLimit(TRICKY)
  stO.fail.set = (k) => (k.startsWith(HELD_OLD) ? err('QuotaExceededError') : null)
  const sO = load(stO, MODS, T1)
  assert.deepEqual(heldSets(stO), [TRICKY_NAME])
  assert.ok(!types(sO).includes('falha-preservacao-v1'))
})

test('I4 caso 2 (chave antiga): held-v1.<texto> já existente é ignorada — não lida como cópia, não apagada, não gravada', () => {
  const oldKey = HELD_OLD + EFFECT
  const st = atLimit(EFFECT)
  st.data.set(oldKey, 'valor de outro programa')
  const s = load(st, MODS, T1)
  assert.equal(st.data.get(oldKey), 'valor de outro programa')
  assert.ok(!st.sets().includes(oldKey), 'não gravada')
  assert.ok(!st.log.some((l) => l[0] === 'remove' || l[0] === 'clear'), 'não apagada')
  assert.ok(!st.log.some((l) => l[0] === 'get' && l[1] === oldKey), 'não lida como cópia')
  // a cópia nova é feita normalmente: se a antiga fosse tomada como cópia, nada seria gravado
  assert.deepEqual(heldSets(st), [nameFor(EFFECT)])
  assert.equal(st.data.get(nameFor(EFFECT)), '')
  assert.ok(!types(s).includes('falha-preservacao-v1'))
  // a antiga presente também não faz a nova parecer "existente" na carga seguinte, e continua intacta
  st.log.length = 0
  load(st, MODS, T2)
  assert.deepEqual(st.sets(), [])
  assert.equal(st.data.get(oldKey), 'valor de outro programa')
})

test('I4 caso 3 (segunda carga): depois da cópia feita, a carga seguinte não grava nada (nem depois de reabrir)', () => {
  const st = atLimit(TRICKY)
  load(st, MODS, T1)
  assert.deepEqual(heldSets(st), [TRICKY_NAME]) // controle: a primeira carga gravou
  st.log.length = 0
  load(st, MODS, T2)
  assert.deepEqual(st.sets(), [])
  const reopened = reopen(st)
  load(reopened, MODS, T2)
  assert.deepEqual(reopened.sets(), [])
})

test('I4 (preditores): startsWith exato distingue as famílias; includes(\'held-v1\') casaria as duas', () => {
  assert.ok((HELD + 'x').startsWith(HELD))
  assert.ok(!(HELD_OLD + 'x').startsWith(HELD))
  assert.ok(!(HELD + 'x').startsWith(HELD_OLD))
  assert.ok((HELD + 'x').includes('held-v1')) // o perigo: este preditor casa com a família nova, e não distingue
  assert.ok((HELD_OLD + 'x').includes('held-v1'))
  // a falha injetada na família nova é de fato alcançada (preditor positivo)
  const st = atLimit(EFFECT)
  let tried = false
  st.fail.set = (k) => (k.startsWith(HELD) ? ((tried = true), err('QuotaExceededError')) : null)
  const s = load(st, MODS, T1)
  assert.ok(tried)
  assert.ok(types(s).includes('falha-preservacao-v1'))
})
