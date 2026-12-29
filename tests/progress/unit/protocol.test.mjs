// R5 (paradas, ordem normativa e exceção em cada leitura de volta), R6 (f) e (h), R11 no limite e R12.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { load, setStatus, dismiss } from '../../../src/progress/session.ts'
import { visibleNotices } from '../../../src/progress/notices.ts'
import { canonical, contentId } from '../../../src/progress/json.ts'
import { classifyV1, classifyV2, LIMIT } from '../../../src/progress/classify.ts'
import { identity } from '../../../src/progress/items.ts'
import { memStorage, err, T0, T1, T2, T3, X1, v2, types, SPEC_TEXTS } from './helpers.mjs'

const MODS = [X1]
const V1 = 'nexlabs.progress.v1'
const V2 = 'nexlabs.progress.v2'
const HELD = 'nexlabs.progress.v2.held-v1e.' // família nova; `startsWith(HELD)` não casa com a antiga `held-v1.` (a antiga não termina o prefixo com `e.`)
/** Nome esperado sem o codificador de produção: unidade UTF-16 fora de 0x20–0x7E ou `\` vira `\u` + 4 hex minúsculos (regex sem `/u`). */
const nameFor = (text) => HELD + text.replace(/[^ -\[\]-~]/g, (c) => '\\u' + (0x10000 + c.charCodeAt(0)).toString(16).slice(1))
const BAD = '{"version":2,"entries":{'

/** Chaves de progresso, com `at` e `since` normalizados (o horário da carga que conclui pode ser outro). */
function state(st) {
  const out = {}
  for (const [k, v] of [...st.data].sort()) {
    if (!k.startsWith('nexlabs.progress.v2')) continue
    out[k] = k === V2 ? v.replace(/"(at|since)":"[^"]*"/g, '"$1":"T"') : v
  }
  return JSON.stringify(out)
}

/** Grupo da gravação na ordem normativa (Dec-86). */
function group(k) {
  if (k.includes('.corrupt.')) return 1
  if (k.startsWith(HELD)) return 2
  if (k.includes('.backup-v1.')) return 3
  if (k === V2) return 4
  throw new Error('chave inesperada ' + k)
}

function atLimitStorage(v1, backup) {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st, MODS, T0)
  const env = v2(st)
  env.sync.seq = LIMIT
  if (backup) env.backup = backup
  st.data.set(V2, canonical(env))
  st.data.set(V1, v1)
  return st
}

const FAILED = { reason: 'QuotaExceededError', since: T0, status: 'failed' }

/** Cenários da R5: armazenamento inicial e ação a interromper. */
const SCENARIOS = {
  'migração com cópia corrupt e cópia da v1': () => ({ st: memStorage({ [V1]: '{"alpha":"learning","zz":5}', [V2]: BAD }), act: (st) => load(st, MODS, T1) }),
  sincronização: () => {
    const st = memStorage({ [V1]: '{"alpha":"learning"}' })
    load(st, MODS, T0)
    st.data.set(V1, '{"alpha":"mastered","beta":"learning"}')
    return { st, act: (x) => load(x, MODS, T1) }
  },
  'operação de status': () => {
    const st = memStorage({ [V1]: '{"alpha":"learning"}' })
    load(st, MODS, T0)
    return { st, act: (x) => setStatus(load(x, MODS, T1), 'demo:beta@x1', 'mastered', T1) }
  },
  'fechamento de aviso': () => {
    const st = memStorage({ [V1]: '{x' })
    load(st, MODS, T0)
    return {
      st,
      act: (x) => {
        const s = load(x, MODS, T1)
        dismiss(s, 'dados-ilegiveis', (visibleNotices(s)[0] ?? { ids: [] }).ids, T1)
      },
    }
  },
  'limite com held-v1e e cópia da v1': () => ({ st: atLimitStorage('{"alpha":"mastered","zz":"x"}', FAILED), act: (x) => load(x, MODS, T1) }),
}

for (const [name, make] of Object.entries(SCENARIOS)) {
  test(`R5: parada depois de cada gravação (${name}) chega ao mesmo estado final, na ordem G1 a G5`, () => {
    const ref = make()
    const before = ref.st.writes
    ref.st.log.length = 0
    ref.act(ref.st)
    const sets = ref.st.sets()
    const total = ref.st.writes - before
    assert.ok(total >= 2, `${name}: ${total} gravações`)
    const groups = sets.map(group)
    assert.deepEqual(groups, [...groups].sort((a, b) => a - b), `${name}: ordem ${sets}`)
    load(ref.st, MODS, T2)
    const final = state(ref.st)
    for (let n = 1; n <= total; n++) {
      const run = make()
      run.st.snapAt = run.st.writes + n
      run.act(run.st)
      const st = memStorage(run.st.snap)
      load(st, MODS, T2)
      assert.equal(state(st), final, `${name}: parada ${n}`)
    }
  })

  test(`R5/Dec-86: exceção na leitura de volta de cada gravação (${name}) → nenhuma gravação posterior`, () => {
    const probe = make()
    const before = probe.st.writes
    probe.act(probe.st)
    const total = probe.st.writes - before
    for (let n = 1; n <= total; n++) {
      const run = make()
      const start = run.st.writes
      run.st.afterSet = () => {
        if (run.st.writes + 1 - start === n) {
          run.st.fail.get = () => err('SecurityError')
          run.st.fail.names = () => err('SecurityError')
        }
      }
      run.st.log.length = 0
      run.act(run.st)
      assert.equal(run.st.sets().length, n, `${name}: exceção depois da gravação ${n}`)
    }
  })
}

test('R5/TR16: na carga refeita, W1 e o início da W2 antes das leituras; gravações na ordem G2, G3, G4, G5', () => {
  const st = atLimitStorage('{"alpha":"mastered","zz":"x"}', FAILED)
  st.fail.set = (k) => (k === V2 || k.startsWith(HELD) || k.includes('backup-v1') ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T1)
  assert.equal(s.queue[0]?.kind, 'load')
  st.fail.set = () => null
  st.log.length = 0
  setStatus(s, 'demo:beta@x1', 'learning', T2)
  assert.deepEqual(st.sets().map(group), [2, 3, 4, 4])
  const firstV2 = st.log.findIndex((l) => l[0] === 'get' && l[1] === V2)
  const firstV1 = st.log.findIndex((l) => l[0] === 'get' && l[1] === V1)
  assert.ok(firstV2 < firstV1)
  assert.equal(v2(st).entries['demo:beta@x1'], 'learning')
})

test('R6 (f)/P12: envelope inválido na W3 nunca é gravado (operação inválida posta à força na fila)', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  const s = load(st, MODS, T0)
  st.log.length = 0
  // a API recusa a entrada inválida (item 4); a W3 continua protegendo contra um envelope inválido
  s.queue.push({ kind: 'status', entryKey: 'sem-arroba', value: 'mastered' })
  setStatus(s, 'demo:beta@x1', 'mastered', T1)
  assert.deepEqual(st.sets(), [])
  assert.ok(types(s).includes('falha-gravacao-v2'))
  assert.equal(v2(st).entries['sem-arroba'], undefined)
})

test('R6 (h): v2 trocada por texto ilegível entre operações → cópia corrupt e v2 refeita com a operação', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  const s = load(st, MODS, T0)
  st.data.set(V2, BAD)
  setStatus(s, 'demo:beta@x1', 'mastered', T1)
  assert.equal(st.data.get(`nexlabs.progress.v2.corrupt.${contentId(BAD)}`), BAD)
  const env = v2(st)
  assert.equal(env.entries['demo:alpha@x1'], 'learning')
  assert.equal(env.entries['demo:beta@x1'], 'mastered')
  assert.ok(env.notices.some((n) => n.type === 'dados-ilegiveis' && n.source === 'v2'))
})

test('R6 (h): exceção na releitura da v2 na W1 → falha-leitura-storage, nunca falha-gravacao-v2', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  const s = load(st, MODS, T0)
  st.fail.get = (k) => (k === V2 ? err('SecurityError') : null)
  setStatus(s, 'demo:beta@x1', 'mastered', T1)
  assert.deepEqual(types(s), ['falha-leitura-storage'])
  assert.equal(s.env.entries['demo:beta@x1'], 'mastered')
})

test('R11 no limite: duas abas com o mesmo texto → uma chave, sem aviso; sucesso de outra aba antes da leitura de volta → sem aviso', () => {
  const raw = '{"alpha":"mastered"}'
  const st = atLimitStorage(raw)
  let other = false
  st.afterSet = (k) => {
    if (!other && k.startsWith(HELD)) {
      other = true
      load(st, MODS, T1)
    }
  }
  const s = load(st, MODS, T1)
  assert.deepEqual([...st.data.keys()].filter((k) => k.startsWith(HELD)), [nameFor(raw)])
  assert.equal(st.data.get(nameFor(raw)), '')
  assert.ok(!types(s).includes('falha-preservacao-v1'))

  const st2 = atLimitStorage(raw)
  st2.fail.set = (k) => {
    if (k.startsWith(HELD)) {
      st2.data.set(k, '') // a outra aba gravou antes da leitura de volta
      return err('QuotaExceededError')
    }
    return null
  }
  const s2 = load(st2, MODS, T1)
  assert.ok(!types(s2).includes('falha-preservacao-v1'))

  // textos diferentes: duas chaves, nenhuma alterada pela outra
  const st3 = atLimitStorage(raw)
  load(st3, MODS, T1)
  st3.data.set(V1, '{"alpha":"mastered","gamma":"learning"}')
  load(st3, MODS, T2)
  assert.deepEqual([...st3.data.keys()].filter((k) => k.startsWith(HELD)).sort(), [nameFor(raw), nameFor('{"alpha":"mastered","gamma":"learning"}')].sort())
})

test('R12/F9: item lido com propriedade a mais não é repetido; propriedade de outra variante fica fora da identidade', () => {
  const st = memStorage({ [V1]: '{"zz":"x"}' })
  load(st, MODS, T0)
  const env = v2(st)
  env.unmapped[0].extra = 1
  env.notices.push({ at: T0, contentId: 'abcdef01', seq: 7, source: 'v2', type: 'dados-ilegiveis' })
  st.data.set(V2, canonical(env))
  st.data.set(V1, '{"zz":"x","alpha":"learning"}')
  load(st, MODS, T1)
  const out = v2(st)
  assert.equal(out.unmapped.filter((u) => u.v1Key === 'zz').length, 1)
  assert.equal(out.unmapped.find((u) => u.v1Key === 'zz')?.extra, 1)
  assert.equal(out.notices.find((n) => n.source === 'v2')?.seq, 7)
})

test('R12: valor fora de vocabulário fechado → v2 inválida, preservada em corrupt', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st, MODS, T0)
  const env = v2(st)
  env.backup.status = 'outro'
  const bad = canonical(env)
  st.data.set(V2, bad)
  load(st, MODS, T1)
  assert.equal(st.data.get(`nexlabs.progress.v2.corrupt.${contentId(bad)}`), bad)
  assert.equal(v2(st).backup.status, 'done')
})

test('R13 (a): a mesma v2 ilegível em cinco cargas → uma única chave corrupt', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  for (const t of [T0, T1, T2, T3, T0]) {
    st.data.set(V2, BAD)
    load(st, MODS, t)
  }
  assert.equal([...st.data.keys()].filter((k) => k.includes('.corrupt.')).length, 1)
})

/** Troca o texto da v2 logo antes da n-ésima leitura dela (simula outra aba entre L e a W1). */
function swapV2Before(st, n, text) {
  const real = st.getItem.bind(st)
  let reads = 0
  st.getItem = (k) => {
    if (k === V2 && ++reads === n) {
      if (text === null) st.data.delete(V2)
      else st.data.set(V2, text)
    }
    return real(k)
  }
}

test('I-1/P21: v2 que fica ilegível entre L e a W1 da carga → cópia corrupt conferida antes de gravar a v2', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st, MODS, T0)
  st.data.set(V1, '{"alpha":"mastered"}')
  st.log.length = 0
  swapV2Before(st, 2, BAD)
  const s = load(st, MODS, T1)
  const ck = `nexlabs.progress.v2.corrupt.${contentId(BAD)}`
  assert.equal(st.data.get(ck), BAD)
  const sets = st.sets()
  assert.ok(sets.indexOf(ck) >= 0 && sets.indexOf(ck) < sets.indexOf(V2), sets.join(' '))
  const env = v2(st)
  assert.equal(env.entries['demo:alpha@x1'], 'mastered')
  assert.ok(env.notices.some((n) => n.type === 'dados-ilegiveis' && n.source === 'v2' && n.contentId === contentId(BAD)))
  assert.deepEqual(types(s), ['dados-ilegiveis'])
})

test('I-1/TR8: na mesma situação, com a cópia corrupt falhando → a v2 ilegível fica intacta, modo só memória', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st, MODS, T0)
  st.data.set(V1, '{"alpha":"mastered"}')
  st.fail.set = (k) => (k.includes('.corrupt.') ? err('QuotaExceededError') : null)
  st.log.length = 0
  swapV2Before(st, 2, BAD)
  const s = load(st, MODS, T1)
  assert.equal(st.data.get(V2), BAD)
  assert.ok(!st.sets().includes(V2))
  assert.equal(s.mode, 'mem-corrupt')
  assert.deepEqual(types(s), ['falha-gravacao-v2', 'dados-ilegiveis'])
  assert.equal(s.env.entries['demo:alpha@x1'], 'mastered')
  // a cópia passa a funcionar: a operação seguinte copia e refaz a v2
  st.fail.set = () => null
  setStatus(s, 'demo:beta@x1', 'learning', T2)
  assert.equal(st.data.get(`nexlabs.progress.v2.corrupt.${contentId(BAD)}`), BAD)
  assert.equal(v2(st).entries['demo:beta@x1'], 'learning')
})

test('I-1/TR15: v2 apagada entre L e a W1 → migração; trocada por versão futura → nenhuma gravação', () => {
  let st = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st, MODS, T0)
  st.data.set(V1, '{"alpha":"mastered"}')
  swapV2Before(st, 2, null)
  load(st, MODS, T1)
  assert.equal(v2(st).entries['demo:alpha@x1'], 'mastered')
  assert.equal(v2(st).sync.seq, 0)

  st = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st, MODS, T0)
  st.data.set(V1, '{"alpha":"mastered"}')
  st.log.length = 0
  const fut = '{"version":3,"entries":{"demo:gamma@x1":"learning"}}'
  swapV2Before(st, 2, fut)
  const s = load(st, MODS, T1)
  assert.deepEqual(st.sets(), [])
  assert.equal(st.data.get(V2), fut)
  assert.deepEqual(types(s), ['versao-futura'])
})

test('M-2: exceção na leitura de volta da W4 da carga → a visão é o envelope calculado, com os avisos da carga', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: BAD })
  st.fail.set = (k) => (k.includes('backup-v1') ? err('QuotaExceededError') : null)
  let wrote = false
  st.afterSet = (k) => {
    if (k === V2) wrote = true
  }
  st.fail.get = (k) => (wrote && k === V2 ? err('SecurityError') : null)
  const s = load(st, MODS, T0)
  assert.deepEqual(types(s), ['falha-leitura-storage', 'dados-ilegiveis', 'falha-copia-v1'])
  assert.equal(s.env.backup.status, 'failed')
  assert.equal(s.env.entries['demo:alpha@x1'], 'learning')
  assert.equal(st.sets().filter((k) => k === V2).length, 1)
})

test('I-5/F11 na sessão: avisos da v1, da v2 e da cópia criados na mesma carga em ordem de identidade', () => {
  const st = memStorage({ [V1]: '{x', [V2]: BAD })
  st.fail.set = (k) => (k.includes('backup-v1') ? err('QuotaExceededError') : null)
  load(st, MODS, T0)
  const ids = v2(st).notices.map((n) => identity('notices', n))
  assert.equal(ids.length, 3)
  assert.deepEqual(ids, [...ids].sort())
})

const deep = (n) => '['.repeat(n) + ']'.repeat(n)

test('M-3, F-3/P9: v1 profunda é classificada pela forma (legível), sem exceção e sem depender da pilha', () => {
  const raw = '{"alpha":"learning","zeta":' + deep(200000) + '}'
  assert.doesNotThrow(() => classifyV1(raw))
  assert.equal(classifyV1(raw).status, 'readable')
  // o mesmo resultado chamado de dentro de uma pilha já funda
  const nested = (k) => (k === 0 ? classifyV1(raw).status : nested(k - 1))
  assert.equal(nested(3000), 'readable')
  const st = memStorage({ [V1]: raw })
  let s
  assert.doesNotThrow(() => (s = load(st, MODS, T0)))
  const env = v2(st)
  assert.equal(env.entries['demo:alpha@x1'], 'learning')
  assert.equal(env.quarantine.length, 0)
  assert.equal(env.unmapped.length, 1)
  assert.equal(env.unmapped[0]?.v1Key, 'zeta')
  assert.equal(canonical(env.unmapped[0]?.value), deep(200000)) // valor preservado inteiro
  assert.deepEqual(types(s), [])
  assert.equal(st.data.get(V1), raw)
  // F-3: a carga seguinte, sem novidade, não grava nada e não acusa mudança dos mapas
  st.log.length = 0
  let s2
  assert.doesNotThrow(() => (s2 = load(st, MODS, T1)))
  assert.deepEqual(st.sets(), [])
  assert.equal(v2(st).heldRemovals.length, 0)
  assert.deepEqual(types(s2), [])
})

test('M-3, F-3/R12: v2 válida com campo desconhecido profundo é válida e o campo é preservado', () => {
  const st0 = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st0, MODS, T0)
  const text = st0.data.get(V2).replace('"version":2', '"version":2,"x":' + deep(60000))
  assert.doesNotThrow(() => classifyV2(text))
  assert.equal(classifyV2(text).kind, 'valid')
  const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: text })
  let s
  assert.doesNotThrow(() => (s = load(st, MODS, T1)))
  assert.deepEqual(st.sets(), []) // nada novo: zero gravações (R4)
  assert.deepEqual(types(s), [])
  setStatus(s, 'demo:beta@x1', 'learning', T1)
  assert.equal(canonical(v2(st).x), deep(60000))
  assert.equal(v2(st).entries['demo:beta@x1'], 'learning')
})

test('F-1/Dec-30: version repetida na raiz de um texto profundo → ilegível, cópia corrupt idêntica, nada recuperado', () => {
  for (const head of ['{"version":3,"version":3,', '{"version":2,"version":3,']) {
    const text = head + '"entries":{},"x":' + deep(60000) + '}'
    assert.doesNotThrow(() => classifyV2(text))
    const c = classifyV2(text)
    assert.equal(c.kind, 'invalid')
    assert.deepEqual(c.recovery, { dismissed: [], max: null })
    const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: text })
    let s
    assert.doesNotThrow(() => (s = load(st, MODS, T0)))
    assert.equal(st.data.get(`nexlabs.progress.v2.corrupt.${contentId(text)}`), text)
    assert.ok(!types(s).includes('versao-futura'))
    assert.ok(types(s).includes('dados-ilegiveis'))
    assert.equal(v2(st).version, 2)
  }
})

test('F-2/P11, Dec-33, Dec-41: v2 inválida e profunda ainda recupera sync.seq e as identidades fechadas', () => {
  const id = '{"seq":7,"type":"remocoes-retidas"}'
  const text = '{"version":2,"dismissedNotices":[' + JSON.stringify(id) + '],"sync":{"seq":41},"junk":' + deep(60000) + '}'
  assert.deepEqual(classifyV2(text), { kind: 'invalid', recovery: { dismissed: [id], max: 41 } })
  const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: text })
  assert.doesNotThrow(() => load(st, MODS, T0))
  assert.equal(st.data.get(`nexlabs.progress.v2.corrupt.${contentId(text)}`), text)
  assert.deepEqual(v2(st).dismissedNotices, [id])
  assert.equal(v2(st).sync.seq, 42)
})

test('M-3/Dec-5: versão futura profunda demais continua versão futura, sem nenhuma gravação', () => {
  const text = '{"version":3,"entries":{"demo:alpha@x1":"mastered"},"x":' + deep(60000) + '}'
  assert.doesNotThrow(() => classifyV2(text))
  assert.equal(classifyV2(text).kind, 'future')
  const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: text })
  let s
  assert.doesNotThrow(() => (s = load(st, MODS, T0)))
  assert.deepEqual(st.sets(), [])
  assert.deepEqual(types(s), ['versao-futura'])
  assert.equal(s.env.entries['demo:alpha@x1'], 'mastered')
})

test('F-3/Dec-12: número não finito no fundo de um texto profundo → v1 ilegível e v2 inválida', () => {
  const inner = (n, x) => '['.repeat(n) + x + ']'.repeat(n)
  const raw = '{"alpha":"learning","zeta":' + inner(200000, '1e400') + '}'
  assert.equal(classifyV1(raw).status, 'unreadable')
  assert.equal(classifyV1('{"alpha":"learning","zeta":' + inner(200000, '1e300') + '}').status, 'readable')
  const st0 = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st0, MODS, T0)
  const text = st0.data.get(V2).replace('"version":2', '"version":2,"x":' + inner(200000, '-1e400'))
  assert.equal(classifyV2(text).kind, 'invalid')
})
