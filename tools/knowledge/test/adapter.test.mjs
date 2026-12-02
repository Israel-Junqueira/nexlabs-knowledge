// A3.3 — Adaptador do catálogo (src/knowledge/adapter.ts): equivalência com o M01 atual e com a
// fotografia de referência, genericidade (módulo fictício d01) e erros claros.
// Regra de comparação (P3): só `undefined` é tratado como ausência (o transporte em JSON já o remove);
// null não é convertido, arrays não são reordenados e `flow` não é normalizado.
// A fotografia é fixa: este arquivo só a lê; nunca a regenera.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { loadTree } from '../src/load.mjs'
import { BASE, REPO, mutate, run } from './helpers.mjs'

const tsFlag = () => {
  const [major, minor] = process.versions.node.split('.').map(Number)
  return major < 23 || (major === 23 && minor < 6) ? ['--experimental-strip-types', '--no-warnings'] : []
}
const node = (script, input) => {
  const out = spawnSync(process.execPath, [...tsFlag(), join(REPO, script)], { input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (out.status !== 0) throw new Error(`${script}: ${out.stderr}`)
  return JSON.parse(out.stdout)
}
const adapt = (catalog, key) => node('tools/knowledge/test/adapt-cli.mjs', JSON.stringify({ catalog, key }))

const GOLDEN = join(REPO, 'tools/knowledge/test/golden/m01-knowledge-module.json')
const goldenText = readFileSync(GOLDEN, 'utf8').replace(/\r\n/g, '\n') // checkout do Windows pode trazer CRLF
const golden = JSON.parse(goldenText)
const K = loadTree(join(REPO, 'knowledge'))
const M = 'modules/m01-infra-global'
const m01 = adapt(K, 'm01')
const legacyRaw = node('tools/knowledge/migration/read-legacy.mjs', '')
const legacy = {
  id: legacyRaw.module.id, area: legacyRaw.module.area, title: legacyRaw.module.title, tagline: legacyRaw.module.tagline,
  rootId: legacyRaw.module.rootId, groups: legacyRaw.groups, nodes: legacyRaw.nodes, relations: legacyRaw.relations, content: legacyRaw.content,
}

test('a fotografia de referência está intacta (SHA-256 registrado)', () => {
  const recorded = readFileSync(`${GOLDEN}.sha256`, 'utf8').trim().split(/\s+/)[0]
  assert.equal(createHash('sha256').update(goldenText).digest('hex'), recorded)
})

test('a fotografia é igual ao KnowledgeModule do código antigo', () => {
  assert.deepStrictEqual(legacy, golden)
})

test('catálogo válido antes de adaptar', () => {
  const r = run(K)
  assert.deepEqual([...r.errors, ...r.pending], [])
})

test('A1/A2: o adaptador devolve exatamente a fotografia do M01', () => {
  assert.equal(m01.ok, true, m01.error)
  assert.deepStrictEqual(m01.module, golden)
})

test('A1: igual também ao M01 lido agora do código antigo', () => {
  assert.deepStrictEqual(m01.module, legacy)
})

test('A1: ordem dos 95 nós, das 36 arestas e dos 5 grupos, ids antigos e flow', () => {
  const m = m01.module
  assert.deepStrictEqual(m.nodes.map((n) => n.id), golden.nodes.map((n) => n.id))
  assert.deepStrictEqual(m.relations.map((r) => r.id), golden.relations.map((r) => r.id))
  assert.deepStrictEqual(m.relations.map((r) => r.flow), golden.relations.map((r) => r.flow))
  assert.deepStrictEqual(m.groups.map((g) => g.id), golden.groups.map((g) => g.id))
  assert.equal(m.nodes.length, 95)
  assert.equal(m.relations.length, 36)
  assert.equal(Object.keys(m.content).length, 95)
  assert.equal(m.relations.filter((r) => r.flow === true).length, 14)
})

test('A4: o que não aparece hoje continua fora do objeto', () => {
  const m = m01.module
  const ids = new Set(m.nodes.map((n) => n.id))
  for (const s of ['aws:application-load-balancer', 'aws:network-load-balancer', 'aws:ebs', 'aws:rds', 'aws:dynamodb']) assert.ok(!ids.has(s), s)
  const text = JSON.stringify(m)
  for (const word of ['represents', 'presentationIssue', 'relatedEntities', 'validation', 'nx:universe', 'serves-as', 'points-to']) assert.ok(!text.includes(word), word)
  assert.ok(!m.relations.some((r) => r.source === 'edge-cache' || r.target === 'edge-cache'))
})

const differs = (name, ops) =>
  test(`A3: o teste pega a diferença — ${name}`, () => {
    const r = adapt(mutate(K, ops), 'm01')
    assert.equal(r.ok, true, r.error)
    assert.notDeepStrictEqual(r.module, golden)
  })
differs('dois irmãos com a ordem trocada', [
  { op: 'set', file: `${M}/appearances.json`, path: ['appearances', { entity: 'aws:region-us-east-1' }, 'order'], value: 2 },
  { op: 'set', file: `${M}/appearances.json`, path: ['appearances', { entity: 'aws:region-sa-east-1' }, 'order'], value: 1 },
])
differs('rótulo de exibição alterado', [{ op: 'set', file: `${M}/appearances.json`, path: ['appearances', { entity: 'aws:multi-az' }, 'display', 'label'], value: 'Multi-AZ' }])
differs('tipo visual alterado', [{ op: 'set', file: `${M}/appearances.json`, path: ['appearances', { entity: 'aws:route53' }, 'display', 'nodeKind'], value: 'concept' }])
differs('flow de uma relação do catálogo removido', [{ op: 'delete', file: 'relations/catalog.json', path: ['relations', { id: 'aws:cloudfront>uses>aws:edge-location' }, 'flow'] }])
differs('texto de conteúdo alterado', [{ op: 'set', file: `${M}/content/aws-route53.json`, path: ['essence'], value: 'outro texto' }])
differs('ordem de duas arestas trocada', [
  { op: 'set', file: `${M}/relations.json`, path: ['relations', 0], value: { ref: 'aws:elastic-load-balancing>connects>aws:availability-zone' } },
  { op: 'set', file: `${M}/relations.json`, path: ['relations', 1], value: { ref: 'aws:region>contains>aws:availability-zone' } },
])

const same = (name, ops) =>
  test(`A4: não muda o objeto — ${name}`, () => {
    const r = adapt(mutate(K, ops), 'm01')
    assert.equal(r.ok, true, r.error)
    assert.deepStrictEqual(r.module, golden)
  })
same('represents alterado', [{ op: 'set', file: `${M}/relations.json`, path: ['relations', 13, 'represents'], value: ['aws:global-accelerator>routes>aws:global-accelerator-endpoint'] }])
same('presentationIssue removido', [{ op: 'delete', file: `${M}/relations.json`, path: ['relations', 21, 'presentationIssue'] }])
same('relatedEntities alterado', [{ op: 'set', file: `${M}/topics.json`, path: ['topics', { id: 'm01/edge-cache' }, 'relatedEntities'], value: ['aws:edge-location', 'concept:cache-na-borda'] }])
same('nova relação no catálogo que o módulo não lista', [{ op: 'push', file: 'relations/catalog.json', path: ['relations'], value: { id: 'aws:ec2>uses>aws:vpc', source: 'aws:ec2', target: 'aws:vpc', verb: 'uses', label: 'x', explain: 'x', validation: 'proposed' } }])
same('universo de uma entidade alterado', [{ op: 'set', file: 'entities/computacao-aws/aws-ec2.json', path: ['secondaryUniverses'], value: ['nx:universe/redes-aws'] }])

// Na fixture, concept:levain é sketch e aparece no módulo; sketch não tem ícone nem resumo próprios,
// então a aparição traz display.icon e display.summary (tarefa 3.8). O validador e o adaptador recusam
// a aparição sem eles — ver A6, com os campos removidos só em cópias em memória da fixture.
const D01 = 'modules/d01-cozinha-teste'
const LEVAIN_DISPLAY = ['appearances', { entity: 'concept:levain' }, 'display']

test('A5: o mesmo adaptador monta o módulo fictício d01 (fora da AWS)', () => {
  const tree = loadTree(BASE)
  const v = run(tree)
  assert.equal(v.errors.length + v.pending.length, 0, 'a fixture d01 tem que ser válida no validador')
  const r = adapt(tree, 'd01')
  assert.equal(r.ok, true, r.error)
  const m = r.module
  assert.equal(m.id, 'nx:module/d01-cozinha-teste')
  assert.equal(m.rootId, 'cozinha')
  assert.deepStrictEqual(m.groups.map((g) => g.id), ['g-equip', 'g-tec'])
  assert.deepStrictEqual(m.nodes.map((n) => n.id), ['cozinha', 'g-equip', 'forno', 'forno-lenha', 'forno-eletrico', 'dica-preaquecer', 'g-tec', 'pao', 'fermentacao-forno', 'levain'])
  assert.deepStrictEqual(m.relations.map((r) => r.id), [
    'forno-eletrico__evolved-from__forno-lenha',
    'forno-eletrico__serves-as__forno',
    'forno-lenha__contrast__forno-eletrico',
    'dica-preaquecer__part-of__forno',
  ])
  assert.deepStrictEqual(Object.keys(m.content).sort(), ['cozinha', 'dica-preaquecer', 'forno', 'pao'])
  assert.equal(m.nodes.find((n) => n.id === 'forno-eletrico').mono, '220 V')
  const levain = m.nodes.find((n) => n.id === 'levain')
  assert.equal(levain.icon, 'info')
  assert.equal(levain.summary, 'Citado na aula de pão (teste).')
})

test('A5: o código do adaptador não tem nada específico do M01 ou da AWS', () => {
  const src = readFileSync(join(REPO, 'src/knowledge/adapter.ts'), 'utf8')
  for (const word of ['m01', 'aws', 'infra-global', 'route53', 'Infraestrutura', 'd01']) assert.ok(!src.toLowerCase().includes(word.toLowerCase()), word)
})

const fails = (name, ops, key, expected) =>
  test(`A6: erro claro — ${name}`, () => {
    const r = adapt(mutate(K, ops), key)
    assert.equal(r.ok, false)
    assert.equal(r.adapterError, true)
    assert.match(r.error, expected)
  })
fails('módulo inexistente', [], 'm99', /módulo "m99" não encontrado/)
fails('aresta ref para relação ausente', [{ op: 'set', file: `${M}/relations.json`, path: ['relations', 0], value: { ref: 'aws:region>uses>aws:vpc' } }], 'm01', /não existe no catálogo/)
fails('chave antiga faltando em módulo legado', [{ op: 'delete', file: `${M}/legacy-ids.json`, path: ['entries', { legacyKey: 'route53' }] }], 'm01', /sem chave antiga/)
fails('aparição de entidade ausente', [{ op: 'removeFile', file: 'entities/infra-global-aws/aws-route53.json' }], 'm01', /entidade "aws:route53" não existe/)
fails('aparição sem nodeKind', [{ op: 'delete', file: `${M}/appearances.json`, path: ['appearances', { entity: 'aws:route53' }, 'display', 'nodeKind'] }], 'm01', /sem nodeKind/)
fails('nó fora da hierarquia (ciclo)', [{ op: 'set', file: `${M}/module.json`, path: ['structure', { id: 'm01/g-fisica' }, 'parent'], value: 'aws:region' }], 'm01', /fora da hierarquia/)
test('A6: erro claro — pai que não está no módulo (módulo sem legacyId)', () => {
  const r = adapt(mutate(loadTree(BASE), [{ op: 'set', file: `${D01}/topics.json`, path: ['topics', 0, 'parent'], value: 'd01/inexistente' }]), 'd01')
  assert.equal(r.ok, false)
  assert.match(r.error, /pai "d01\/inexistente" de "d01\/dica-preaquecer" não está no módulo/)
})

// Tarefa 3.8: validador e adaptador rejeitam os mesmos dados na aparição de sketch.
// Cada caso altera uma cópia em memória da fixture (a fixture em disco continua válida).
// validator: código esperado no validador; fields: na regra nova, campos que a mensagem tem que citar;
// em SCHEMA, campos cujo caminho exato (/appearances/<i>/display/<campo>) os erros de contrato têm que apontar.
const LEV = `${D01}/appearances.json`
const LEV_ENTITY = 'entities/_sketches/concept-levain.json'
const LEV_INDEX = loadTree(BASE)[LEV].appearances.findIndex((a) => a.entity === 'concept:levain')
const del = (f) => ({ op: 'delete', file: LEV, path: [...LEVAIN_DISPLAY, f] })
const put = (f, value) => ({ op: 'set', file: LEV, path: [...LEVAIN_DISPLAY, f], value })
const SKETCH = 'SKETCH_APPEARANCE_DISPLAY_MISSING'
const sketchInvalid = (name, ops, validator, fields, adapterMessage) =>
  test(`A6: validador e adaptador recusam — aparição de sketch ${name}`, () => {
    const tree = mutate(loadTree(BASE), ops)
    const v = run(tree)
    assert.equal(v.ok, false, 'o validador tem que recusar')
    const e = v.errors.filter((x) => x.code === validator)
    assert.ok(e.length > 0, `o validador tem que recusar com ${validator}; obtido: ${v.errors.map((x) => x.code).join(', ')}`)
    if (validator === SKETCH) for (const f of ['icon', 'summary']) assert.equal(e[0].message.includes(`display.${f}`), fields.includes(f), `mensagem do validador sobre display.${f}`)
    if (validator === 'SCHEMA') {
      assert.ok(LEV_INDEX >= 0, 'a fixture tem a aparição de concept:levain')
      const at = (x, f) => x.file === LEV && x.message.startsWith(`/appearances/${LEV_INDEX}/display/${f} `)
      for (const f of fields) assert.ok(e.some((x) => at(x, f)), `erro SCHEMA no caminho /appearances/${LEV_INDEX}/display/${f}; obtido: ${e.map((x) => `${x.file} ${x.message}`).join(' | ')}`)
      for (const x of e) assert.ok(fields.some((f) => at(x, f)), `erro SCHEMA fora dos campos alterados: ${x.file} ${x.message}`)
    }
    const r = adapt(tree, 'd01')
    assert.equal(r.ok, false, 'o adaptador tem que recusar')
    assert.equal(r.adapterError, true)
    assert.match(r.error, adapterMessage)
  })
sketchInvalid('sem display.icon', [del('icon')], SKETCH, ['icon'], /"concept:levain" sem ícone/)
sketchInvalid('sem display.summary', [del('summary')], SKETCH, ['summary'], /"concept:levain" sem resumo/)
sketchInvalid('sem display.icon e sem display.summary', [del('icon'), del('summary')], SKETCH, ['icon', 'summary'], /"concept:levain" sem ícone/)
sketchInvalid('com display.summary só com espaços', [put('summary', '   ')], SKETCH, ['summary'], /"concept:levain" sem resumo/)
sketchInvalid('com display.icon só com espaços', [put('icon', '   ')], 'SCHEMA', ['icon'], /"concept:levain" sem ícone/)
// Resumo só com espaços passa no contrato (minLength 1) e o validador para na fase de contrato pelo ícone;
// por isso o erro SCHEMA esperado é só em display.icon. O resumo só com espaços sozinho é coberto acima.
sketchInvalid('com display.icon e display.summary só com espaços', [put('icon', '   '), put('summary', ' \t ')], 'SCHEMA', ['icon'], /"concept:levain" sem ícone/)
sketchInvalid('com display.icon nulo', [put('icon', null)], 'SCHEMA', ['icon'], /"concept:levain" sem ícone/)
sketchInvalid('com display.summary nulo', [put('summary', null)], 'SCHEMA', ['summary'], /"concept:levain" sem resumo/)
sketchInvalid('com display.icon vazio', [put('icon', '')], 'SCHEMA', ['icon'], /"concept:levain" sem ícone/)
sketchInvalid('com display.summary vazio', [put('summary', '')], 'SCHEMA', ['summary'], /"concept:levain" sem resumo/)
sketchInvalid(
  'sem os campos, com ícone e resumo só na entidade',
  [{ op: 'set', file: LEV_ENTITY, path: ['icon'], value: 'info' }, { op: 'set', file: LEV_ENTITY, path: ['summary'], value: 'Fermento natural.' }, del('icon'), del('summary')],
  SKETCH,
  ['icon', 'summary'],
  /"concept:levain" sem ícone/,
)

test('A6: entidade active continua usando ícone e resumo do catálogo quando a aparição não os traz', () => {
  const tree = loadTree(BASE)
  assert.equal(tree[LEV].appearances.find((a) => a.entity === 'demo:forno').display.icon, undefined)
  const r = adapt(tree, 'd01')
  assert.equal(r.ok, true, r.error)
  const forno = r.module.nodes.find((n) => n.id === 'forno')
  assert.equal(forno.icon, tree['entities/demo-cozinha/demo-forno.json'].icon)
  assert.equal(forno.summary, tree['entities/demo-cozinha/demo-forno.json'].summary)
})
