// 5.1b, etapa 1: `ProgressModule` montado a partir do catálogo (P4, Dec-18). O M01 real só aparece aqui, nos testes (P6).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { progressModule, progressModules, ProgressModuleError } from '../../../src/progress/modules.ts'
import { buildMaps } from '../../../src/progress/convert.ts'
import { load } from '../../../src/progress/session.ts'
import { counter, moduleView } from '../../../src/progress/view.ts'
import { adaptModule } from '../../../src/knowledge/adapter.ts'
import { loadCatalog, m01, memStorage, T0 } from './helpers.mjs'

const catalog = loadCatalog()
const bySubject = (a, b) => (a.subject < b.subject ? -1 : a.subject > b.subject ? 1 : 0)

test('M01 real: chave, 95 entradas do legacy-ids.json e 95 itens, uma classe por item (P4)', () => {
  const mod = progressModule(catalog, 'm01')
  const { entries } = m01()
  assert.equal(mod.key, 'm01')
  assert.equal(mod.legacy?.length, 95)
  assert.deepEqual(mod.legacy, entries.map((e) => ({ legacyKey: e.legacyKey, target: e.target })))
  assert.equal(mod.items.length, 95)
  const count = {}
  for (const i of mod.items) count[i.kind] = (count[i.kind] ?? 0) + 1
  assert.deepEqual(count, { structure: 6, topic: 24, entity: 65 })
})

test('M01 real: itens iguais aos derivados do legacy-ids.json (id exibido = chave antiga, classe = class)', () => {
  const mod = progressModule(catalog, 'm01')
  const ref = m01().module.items.slice().sort(bySubject)
  assert.deepEqual(mod.items.slice().sort(bySubject), ref)
})

test('M01 real: os ids exibidos são exatamente os nós do adaptador, sem repetição', () => {
  const mod = progressModule(catalog, 'm01')
  const nodes = adaptModule(catalog, 'm01').nodes.map((n) => n.id)
  assert.equal(new Set(mod.items.map((i) => i.displayId)).size, mod.items.length)
  assert.deepEqual(mod.items.map((i) => i.displayId).sort(), nodes.slice().sort())
})

test('M01 real: buildMaps aceita o módulo e cobre as 95 chaves antigas (Dec-18)', () => {
  const maps = buildMaps([progressModule(catalog, 'm01')])
  assert.equal(maps.targets.size, 95)
  assert.equal(maps.perModule.get('m01').size, 95)
  assert.deepEqual(maps.targets.get('regions'), ['aws:region@m01'])
})

test('M01 real: v1 convertida pela carga usa os módulos montados do catálogo (sem gravar na v1, R3)', () => {
  const mod = progressModule(catalog, 'm01')
  const st = memStorage({ 'nexlabs.progress.v1': JSON.stringify({ regions: 'mastered', 'us-east-1': 'learning' }) })
  const s = load(st, [mod], T0)
  assert.deepEqual({ ...moduleView(s.env.entries, mod) }, { regions: 'mastered', 'us-east-1': 'learning' })
  assert.equal(counter(s.env.entries, mod), 2)
  assert.equal(s.env.entries['aws:region@m01'], 'mastered')
})

// ------------------------------------------------------------------ módulos sem legacyId e erros

function demo({ legacyId, legacyIds = null, appearances = [{ entity: 'demo:e1' }, { entity: 'demo:sk' }], topics = [{ id: 'd1/t1' }] } = {}) {
  const c = {
    'modules/d1/module.json': { key: 'd1', ...(legacyId ? { legacyId } : {}), structure: [{ id: 'd1/root' }, { id: 'd1/g1' }] },
    'modules/d1/topics.json': { topics },
    'modules/d1/appearances.json': { appearances },
    'entities/e1.json': { id: 'demo:e1' },
    'entities/sk.json': { id: 'demo:sk', presence: 'sketch' },
  }
  if (legacyIds) c['modules/d1/legacy-ids.json'] = { module: 'd1', entries: legacyIds }
  return c
}

test('módulo sem legacyId: legacy nulo, id exibido = sujeito, sketch pela presença da entidade (P4)', () => {
  const mod = progressModule(demo(), 'd1')
  assert.equal(mod.key, 'd1')
  assert.equal(mod.legacy, null)
  assert.deepEqual(mod.items, [
    { displayId: 'd1/root', subject: 'd1/root', kind: 'structure' },
    { displayId: 'd1/g1', subject: 'd1/g1', kind: 'structure' },
    { displayId: 'd1/t1', subject: 'd1/t1', kind: 'topic' },
    { displayId: 'demo:e1', subject: 'demo:e1', kind: 'entity' },
    { displayId: 'demo:sk', subject: 'demo:sk', kind: 'sketch' },
  ])
  assert.equal(buildMaps([mod]).perModule.size, 0)
})

test('módulo com legacyId: id exibido = chave antiga; legacy repassado como está', () => {
  const ids = [['r', 'd1/root'], ['g', 'd1/g1'], ['t', 'd1/t1'], ['e', 'demo:e1'], ['s', 'demo:sk']].map(([legacyKey, target]) => ({ legacyKey, target }))
  const mod = progressModule(demo({ legacyId: 'x', legacyIds: ids }), 'd1')
  assert.deepEqual(mod.legacy, ids)
  assert.deepEqual(mod.items.map((i) => i.displayId), ['r', 'g', 't', 'e', 's'])
  assert.deepEqual(mod.items.map((i) => i.subject), ['d1/root', 'd1/g1', 'd1/t1', 'demo:e1', 'demo:sk'])
})

test('dado inconsistente interrompe a montagem: nenhum módulo incompleto', () => {
  const ids = [{ legacyKey: 'r', target: 'd1/root' }]
  const cases = [
    ['módulo inexistente', () => progressModule(demo(), 'zz')],
    ['legacyId sem legacy-ids.json', () => progressModule(demo({ legacyId: 'x' }), 'd1')],
    ['sujeito sem chave antiga', () => progressModule(demo({ legacyId: 'x', legacyIds: ids }), 'd1')],
    ['entidade ausente do catálogo', () => progressModule(demo({ appearances: [{ entity: 'demo:nao' }] }), 'd1')],
    ['item repetido', () => progressModule(demo({ topics: [{ id: 'd1/g1' }] }), 'd1')],
  ]
  for (const [nome, f] of cases) assert.throws(f, (e) => e instanceof ProgressModuleError, nome)
})

test('progressModules devolve os módulos na ordem das chaves e não altera o catálogo', () => {
  const before = JSON.stringify(catalog)
  const c = { ...catalog, ...demo() }
  assert.deepEqual(progressModules(c, ['d1', 'm01']).map((m) => m.key), ['d1', 'm01'])
  assert.deepEqual(progressModules(c, []), [])
  assert.equal(JSON.stringify(catalog), before)
})
