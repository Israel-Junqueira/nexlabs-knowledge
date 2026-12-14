// R8, R9, R10 (repetições), R15 parcial e TR36 (a): sincronização em três vias, continuidade da v1,
// mudança dos mapas e limite da numeração, sobre a função pura de reconciliação.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildMaps } from '../../../src/progress/convert.ts'
import { migrate, readV1, reconcile } from '../../../src/progress/reconcile.ts'
import { identity } from '../../../src/progress/items.ts'
import { LIMIT } from '../../../src/progress/classify.ts'
import { legacyModule, T0, T1, T2, T3, X1 } from './helpers.mjs'

const maps = buildMaps([X1])
const A = 'demo:alpha@x1'
const B = 'demo:beta@x1'
const start = (raw) => migrate(readV1(raw), maps, T0, null).env
const step = (env, raw, now = T1, m = maps) => reconcile(env, readV1(raw), m, now)
const ids = (env, list) => env[list].map((i) => identity(list, i))

test('R8: só a v1 mudou → incorporated; conflito → mantém v2; depois do conflito, só a v1 → incorpora', () => {
  let env = start('{"alpha":"learning","beta":"learning"}')
  env = step(env, '{"alpha":"mastered","beta":"learning"}').env
  assert.equal(env.entries[A], 'mastered')
  assert.deepEqual(ids(env, 'incorporated'), ['{"entryKey":"demo:alpha@x1","from":"learning","seq":1,"to":"mastered","v1Key":"alpha"}'])
  // v2 muda (clique) e v1 muda para outro valor → conflito
  env.entries[B] = 'mastered'
  env = step(env, '{"alpha":"mastered"}', T2).env
  assert.equal(env.entries[B], 'mastered')
  assert.deepEqual(ids(env, 'conflicts'), ['{"b1":"learning","b2":"learning","entryKey":"demo:beta@x1","kind":"sync","seq":2,"v1":"new","v1Key":"beta","v2":"mastered"}'])
  // depois do conflito, só a v1 muda naquele sujeito → incorporado, sem novo conflito
  env = step(env, '{"alpha":"mastered","beta":"learning"}', T3).env
  assert.equal(env.entries[B], 'learning')
  assert.equal(env.conflicts.length, 1)
  assert.equal(env.incorporated.at(-1)?.seq, 3)
})

test('R8: a v1 alcança a v2 → só as bases mudam (N8); remoção parcial legítima é aplicada', () => {
  let env = start('{"alpha":"learning","beta":"learning"}')
  env.entries[A] = 'mastered'
  env = step(env, '{"alpha":"mastered","beta":"learning"}').env
  assert.equal(env.incorporated.length, 0)
  assert.equal(env.sync.baseV1[A], 'mastered')
  env = step(env, '{"alpha":"mastered"}', T2).env
  assert.equal(env.entries[B], undefined)
  assert.equal(env.incorporated.at(-1)?.to, 'new')
})

test('R10: new→mastered→new→mastered com continuidade gera três incorporated com seq distintos; dez cargas não repetem', () => {
  let env = start('{"gamma":"learning"}')
  for (const raw of ['{"gamma":"learning","alpha":"mastered"}', '{"gamma":"learning"}', '{"gamma":"learning","alpha":"mastered"}']) env = step(env, raw).env
  const inc = env.incorporated.filter((i) => i.entryKey === A)
  assert.equal(inc.length, 3)
  assert.equal(new Set(inc.map((i) => i.seq)).size, 3)
  const before = JSON.stringify(env)
  for (let i = 0; i < 10; i++) env = step(env, '{"gamma":"learning","alpha":"mastered"}', T3).env
  assert.equal(JSON.stringify(env), before)
})

test('R9 (a): v1 apagada depois da migração → entries inalterado, seq soma', () => {
  let env = start('{"alpha":"learning"}')
  env = step(env, null).env
  assert.equal(env.entries[A], 'learning')
  assert.equal(env.sync.v1Status, 'absent')
  assert.equal(env.sync.seq, 1)
})

test('R9 (b): v1 corrompida → {} → nenhuma remoção, heldRemovals indeterminada e aviso', () => {
  let env = start('{"alpha":"learning","beta":"mastered"}')
  env = step(env, '{quebrado').env
  assert.equal(env.quarantine.length, 1)
  assert.equal(env.notices[0]?.type, 'dados-ilegiveis')
  env = step(env, '{}', T2).env
  assert.equal(env.entries[A], 'learning')
  assert.equal(env.entries[B], 'mastered')
  assert.deepEqual(env.heldRemovals.map((h) => h.cause), ['indeterminada', 'indeterminada'])
  assert.ok(env.heldRemovals.every((h) => h.v2 === 'learning' || h.v2 === 'mastered'))
  assert.deepEqual(env.notices.at(-1), { seq: 2, type: 'remocoes-retidas', at: T2 })
})

test('R9 (c), (i): esvaziamento total com observação legível → cause v1; chave sem registro também', () => {
  for (const raw of ['{}', '{"orfa":"mastered"}']) {
    let env = start('{"alpha":"learning"}')
    env = step(env, raw).env
    assert.equal(env.entries[A], 'learning', raw)
    assert.equal(env.heldRemovals[0]?.cause, 'v1')
    assert.equal(env.notices.at(-1)?.type, 'remocoes-retidas')
  }
})

test('R9 (e), (f): sem continuidade, sujeito já em new não é retido; sincronização seguinte não repete', () => {
  let env = start('{"alpha":"learning","beta":"learning"}')
  delete env.entries[B] // clique em Novo
  env = step(env, null).env
  env = step(env, '{"gamma":"learning"}', T2).env
  assert.deepEqual(env.heldRemovals.map((h) => h.entryKey), [A])
  const n = { held: env.heldRemovals.length, inc: env.incorporated.length, conf: env.conflicts.length }
  env = step(env, '{"gamma":"learning","x":1}', T3).env
  assert.deepEqual({ held: env.heldRemovals.length, inc: env.incorporated.length, conf: env.conflicts.length }, n)
})

test('R9 (e): todos os que sumiram já em new → nenhum aviso remocoes-retidas', () => {
  let env = start('{"alpha":"learning"}')
  delete env.entries[A]
  env = step(env, null).env
  env = step(env, '{"gamma":"learning"}', T2).env
  assert.equal(env.heldRemovals.length, 0)
  assert.ok(!env.notices.some((n) => n.type === 'remocoes-retidas'))
})

test('Dec-34: redução numa descontinuidade fica em conflicts reducao com reducoes-retidas', () => {
  let env = start('{"alpha":"mastered"}')
  env = step(env, null).env
  env = step(env, '{"alpha":"learning"}', T2).env
  assert.equal(env.entries[A], 'mastered')
  assert.deepEqual(ids(env, 'conflicts'), ['{"b1":"mastered","entryKey":"demo:alpha@x1","kind":"reducao","seq":2,"v1":"learning","v1Key":"alpha","v2":"mastered"}'])
  assert.equal(env.notices.at(-1)?.type, 'reducoes-retidas')
})

test('R9 (g): v1 ilegível numa sincronização — seis formas e número não finito', () => {
  for (const raw of ['{x', 'null', '[]', '5', '"t"', 'true', '{"alpha":1e400}']) {
    let env = start('{"alpha":"learning"}')
    env = step(env, raw).env
    assert.equal(env.entries[A], 'learning', raw)
    assert.equal(env.sync.baseV1[A], 'learning')
    assert.equal(env.quarantine[0]?.raw, raw)
    assert.equal(env.sync.v1Status, 'unreadable')
  }
})

test('R9 (h): chave mapeada com new ou inválida numa descontinuidade conta como ausente', () => {
  let env = start('{"alpha":"learning","gamma":"learning"}')
  env = step(env, null).env
  env = step(env, '{"alpha":"new","gamma":"learning"}', T2).env
  assert.equal(env.entries[A], 'learning')
  assert.equal(env.heldRemovals[0]?.entryKey, A)
  assert.equal(env.heldRemovals[0]?.v1Key, 'alpha')
})

test('R9 (j): mudança dos mapas — chave que passa a ser ambígua (Dec-22, TR33)', () => {
  const y1 = legacyModule('y1', [['alpha', 'demo:outro']])
  const maps2 = buildMaps([X1, y1])
  let env = start('{"alpha":"mastered","beta":"learning"}')
  const r = step(env, '{"alpha":"mastered","beta":"learning"}', T1, maps2)
  env = r.env
  assert.equal(env.entries[A], 'mastered')
  assert.deepEqual(ids(env, 'heldRemovals'), ['{"b1":"mastered","cause":"mapas","entryKey":"demo:alpha@x1","seq":1,"v1Key":"alpha","v2":"mastered"}'])
  assert.deepEqual(env.notices.map((n) => n.type), ['remocoes-retidas-mapas'])
  // carga seguinte com os mesmos mapas: nada novo
  const again = step(env, '{"alpha":"mastered","beta":"learning"}', T2, maps2).env
  assert.equal(JSON.stringify(again), JSON.stringify(env))
})

test('Dec-29: valor menor vindo de outra chave pela mudança dos mapas → conflicts mapas', () => {
  const x = legacyModule('x1', [['alpha', 'demo:alpha'], ['alpha-b', 'demo:beta']])
  const xNew = legacyModule('x1', [['alpha', 'demo:alpha'], ['alpha-b', 'demo:alpha']])
  const y1 = legacyModule('y1', [['alpha', 'demo:z']])
  let env = migrate(readV1('{"alpha":"mastered","alpha-b":"learning"}'), buildMaps([x]), T0, null).env
  env = reconcile(env, readV1('{"alpha":"mastered","alpha-b":"learning"}'), buildMaps([xNew, y1]), T1).env
  assert.equal(env.entries[A], 'mastered')
  const mapas = env.conflicts.filter((c) => c.kind === 'mapas')
  assert.equal(mapas.length, 1)
  assert.equal(identity('conflicts', mapas[0]), '{"b1":"mastered","entryKey":"demo:alpha@x1","kind":"mapas","seq":1,"v1":"learning","v1Key":"alpha","v2":"mastered"}')
  assert.ok(env.notices.some((n) => n.type === 'remocoes-retidas-mapas'))
  assert.ok(!env.notices.some((n) => n.type === 'remocoes-retidas'))
})

test('Esvaziamento na mesma carga da mudança dos mapas: nenhum sujeito retido duas vezes', () => {
  const y1 = legacyModule('y1', [['alpha', 'demo:outro']])
  let env = start('{"alpha":"mastered","beta":"learning"}')
  env = step(env, '{}', T1, buildMaps([X1, y1])).env
  const keys = env.heldRemovals.map((h) => h.entryKey)
  assert.equal(new Set(keys).size, keys.length)
  assert.deepEqual(env.heldRemovals.map((h) => [h.entryKey, h.cause]).sort(), [[A, 'mapas'], [B, 'v1']])
})

test('F12/Dec-84: retenção sem chave que leve ao sujeito tem v1Key ""', () => {
  let env = start('{"alpha":"learning","gamma":"learning"}')
  env = step(env, null).env
  const y1 = legacyModule('y1', [['alpha', 'demo:outro']])
  const m2 = buildMaps([X1, y1])
  assert.doesNotThrow(() => step(env, '{"gamma":"learning"}', T2, m2)) // Dec-84: nunca lança
  env = step(env, '{"gamma":"learning"}', T2, m2).env
  assert.equal(env.heldRemovals[0]?.v1Key, '')
})

test('TR36 (a): no limite, nada numerado é aplicado; aviso só com efeito real; v1 ilegível só em memória', () => {
  let env = start('{"alpha":"learning"}')
  env.sync.seq = LIMIT
  const frozen = JSON.stringify(env)
  let r = step(env, '{"alpha":"mastered"}')
  assert.equal(r.limitNotice, true)
  assert.equal(r.env.entries[A], 'learning')
  assert.equal(r.env.sync.seq, LIMIT)
  assert.equal(r.env.incorporated.length, 0)
  r = step(env, null)
  assert.equal(r.limitNotice, false)
  assert.equal(JSON.stringify(r.env), frozen)
  r = step(env, '{"alpha":"learning","zz":"mastered"}')
  assert.equal(r.limitNotice, false) // só unmapped, sem número
  assert.equal(r.env.unmapped.length, 1)
  r = step(env, '{x')
  assert.equal(r.limitNotice, false)
  assert.ok(r.memIllegibleV1)
  assert.equal(r.env.quarantine.length, 1)
  assert.equal(r.env.notices.length, 0)
})

test('Dec-84: retenção pela mudança dos mapas sem chave do texto que leve ao sujeito → v1Key ""', () => {
  const xNew = legacyModule('x1', [['beta', 'demo:beta'], ['gamma', 'demo:gamma']])
  let env = start('{"alpha":"mastered","beta":"learning"}')
  const mNew = buildMaps([xNew])
  assert.doesNotThrow(() => step(env, '{"alpha":"mastered","beta":"learning"}', T1, mNew)) // Dec-84: nunca lança
  env = step(env, '{"alpha":"mastered","beta":"learning"}', T1, mNew).env
  assert.equal(env.entries[A], 'mastered')
  assert.deepEqual(ids(env, 'heldRemovals'), ['{"b1":"mastered","cause":"mapas","entryKey":"demo:alpha@x1","seq":1,"v1Key":"","v2":"mastered"}'])
})

test('R2: valores alternados A→B→A numa chave sem correspondência → um item por combinação distinta', () => {
  let env = start('{"zz":"x"}')
  env = step(env, '{"zz":"y"}').env
  env = step(env, '{"zz":"x"}', T2).env
  assert.deepEqual(env.unmapped.map((u) => u.value), ['x', 'y'])
})

test('R2: números finitos em unmapped com valor-invalido; não finitos em qualquer nível tornam a v1 ilegível', () => {
  const env = start('{"alpha":5,"beta":-2.5,"gamma":1e3,"zz":null,"yy":{"o":1}}')
  const by = Object.fromEntries(env.unmapped.map((u) => [u.v1Key, [u.reason, u.value]]))
  assert.deepEqual(by, {
    alpha: ['valor-invalido', 5],
    beta: ['valor-invalido', -2.5],
    gamma: ['valor-invalido', 1000],
    yy: ['sem-correspondencia', { o: 1 }],
    zz: ['sem-correspondencia', null],
  })
  for (const raw of ['{"alpha":-1e400}', '{"zz":1e400}', '{"zz":{"a":[1,-1e400]}}']) {
    const e = start(raw)
    assert.equal(e.unmapped.length, 0, raw)
    assert.equal(e.quarantine[0]?.raw, raw)
    assert.equal(e.notices[0]?.type, 'dados-ilegiveis')
  }
})

/** F11: os itens novos de cada lista estão em ordem crescente do texto da identidade. */
function assertFreshSorted(before, after) {
  for (const l of ['unmapped', 'quarantine', 'conflicts', 'incorporated', 'heldRemovals', 'notices', 'displaced']) {
    const fresh = after[l].slice(before ? before[l].length : 0).map((i) => identity(l, i))
    assert.deepEqual(fresh, [...fresh].sort(), l)
  }
}

test('I-5/F11: merge e sync criados na mesma carga entram juntos, em ordem de identidade', () => {
  const x = legacyModule('x1', [['alpha', 'demo:alpha'], ['alpha-old', 'demo:alpha'], ['beta', 'demo:beta']])
  const mx = buildMaps([x])
  let env = migrate(readV1('{"alpha":"learning","beta":"learning"}'), mx, T0, null).env
  env.entries['demo:beta@x1'] = 'mastered' // clique na v2
  const before = JSON.parse(JSON.stringify(env))
  env = reconcile(env, readV1('{"alpha":"learning","alpha-old":"mastered","beta":"new"}'), mx, T1).env
  const kinds = env.conflicts.slice(before.conflicts.length).map((c) => c.kind)
  assert.deepEqual(kinds.sort(), ['merge', 'sync'])
  assertFreshSorted(before, env)
  assert.equal(env.conflicts.at(-2)?.kind, 'sync') // '{"b1"' < '{"entryKey"'
})
