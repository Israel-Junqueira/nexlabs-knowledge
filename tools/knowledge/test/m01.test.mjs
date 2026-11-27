// A3.2 — Extração do M01 para knowledge/: contagens, restrições aprovadas e completude
// (cada campo do M01 atual está preservado nos novos arquivos). Não é o adaptador da A3.3.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { loadTree } from '../src/load.mjs'
import { buildKnowledge, loadLegacyM01 } from '../migration/extract-m01.mjs'
import { REPO, run } from './helpers.mjs'

const K = loadTree(join(REPO, 'knowledge'))
const M = 'modules/m01-infra-global'
const cls = JSON.parse(readFileSync(join(REPO, 'tools/knowledge/migration/m01-classification.json'), 'utf8'))
const legacy = await loadLegacyM01()
const entities = Object.entries(K).filter(([p]) => p.startsWith('entities/')).map(([, v]) => v)
const active = entities.filter((e) => e.presence === 'active')
const sketches = entities.filter((e) => e.presence === 'sketch')
const apps = K[`${M}/appearances.json`].appearances
const topics = K[`${M}/topics.json`].topics
const mod = K[`${M}/module.json`]
const edges = K[`${M}/relations.json`].relations
const catalog = K['relations/catalog.json'].relations
const legacyMap = K[`${M}/legacy-ids.json`].entries
const contents = Object.entries(K).filter(([p]) => p.startsWith(`${M}/content/`)).map(([, v]) => v)

test('catálogo extraído é válido, sem erro e sem pendência de homônimos', () => {
  const r = run(K)
  assert.deepEqual([...r.errors, ...r.pending], [])
})

test('extração é determinística: os arquivos gravados são exatamente os gerados agora', () => {
  const files = buildKnowledge(legacy, cls)
  for (const [p, v] of Object.entries(files)) assert.deepEqual(K[p], v, p)
  const produced = Object.keys(K).filter((p) => !p.startsWith('vocab/'))
  assert.deepEqual(produced.sort(), Object.keys(files).sort())
})

test('contagens aprovadas: 65 entidades, 24 tópicos, 6 estruturas, 5 sketches', () => {
  assert.equal(active.length, 65)
  assert.equal(apps.length, 65)
  assert.equal(topics.length, 24)
  assert.equal(mod.structure.length, 6)
  assert.deepEqual(mod.structure.map((s) => s.kind), ['root', 'group', 'group', 'group', 'group', 'group'])
  assert.deepEqual(sketches.map((s) => s.id).sort(), ['aws:application-load-balancer', 'aws:dynamodb', 'aws:ebs', 'aws:network-load-balancer', 'aws:rds'])
})

test('sketches sem aparição, sem conteúdo e sem chave de progresso', () => {
  for (const s of sketches) {
    assert.ok(!apps.some((a) => a.entity === s.id), `${s.id} aparece no M01`)
    assert.ok(!contents.some((c) => c.subject === s.id), `${s.id} tem conteúdo`)
    assert.ok(!legacyMap.some((e) => e.target === s.id), `${s.id} recebeu chave antiga (progresso)`)
  }
})

test('36 arestas: 15 ref, 7 locais com represents, 14 só locais; 24 relações no catálogo, todas proposed', () => {
  assert.equal(edges.length, 36)
  assert.equal(edges.filter((e) => e.ref).length, 15)
  assert.equal(edges.filter((e) => !e.ref && e.represents).length, 7)
  assert.equal(edges.filter((e) => !e.ref && !e.represents).length, 14)
  assert.equal(catalog.length, 24)
  assert.ok(catalog.every((r) => r.validation === 'proposed'))
  assert.equal(catalog.filter((r) => r.verb === 'serves-as').length, 3)
  assert.equal(catalog.filter((r) => r.verb === 'points-to').length, 3)
})

test('#13 representa só o uso da rede global; o encaminhamento ao endpoint fica só no catálogo', () => {
  const e13 = edges[12]
  assert.equal(e13.id, 'aws:global-accelerator>routes>aws:global-network')
  assert.deepEqual(e13.represents, ['aws:global-accelerator>uses>aws:global-network'])
  assert.ok(catalog.some((r) => r.id === 'aws:global-accelerator>routes>aws:global-accelerator-endpoint'))
  assert.ok(!edges.some((e) => e.ref === 'aws:global-accelerator>routes>aws:global-accelerator-endpoint' || e.represents?.includes('aws:global-accelerator>routes>aws:global-accelerator-endpoint')))
})

test('pendências de correção visual registradas e nenhuma aresta validated', () => {
  const withIssue = edges.filter((e) => e.presentationIssue).map((e) => edges.indexOf(e) + 1)
  assert.deepEqual(withIssue, [13, 14, 15, 16, 17, 18, 19, 22, 28, 29])
  assert.ok(edges.every((e) => e.ref || e.validation === 'proposed'))
})

test('nada validated, nenhuma afirmação, só a fonte do material original', () => {
  for (const e of entities) assert.equal(e.validation, 'proposed', e.id)
  for (const c of contents) assert.equal(c.validation, 'proposed', c.subject)
  assert.ok(!Object.keys(K).some((p) => p.startsWith('claims/')))
  assert.deepEqual(K['sources.json'].sources.map((s) => s.kind), ['study-material'])
})

test('Fundamentos recebe só conceitos e padrões independentes de fornecedor', () => {
  const fu = active.filter((e) => e.primaryUniverse === 'nx:universe/fundamentos')
  assert.equal(fu.length, 12)
  assert.ok(fu.every((e) => /^(concept|std):/.test(e.id)))
})

test('relatedEntities só no tópico edge-cache e sem aresta extra', () => {
  assert.deepEqual(topics.filter((t) => t.relatedEntities).map((t) => [t.id, t.relatedEntities]), [['m01/edge-cache', ['concept:cache-na-borda']]])
  assert.ok(!edges.some((e) => [e.source, e.target].includes('m01/edge-cache')))
})

test('as 95 chaves antigas estão no mapa, um para um, e cada uma tem destino de progresso', () => {
  assert.equal(legacyMap.length, 95)
  assert.equal(new Set(legacyMap.map((e) => e.target)).size, 95)
  assert.deepEqual(legacyMap.map((e) => e.legacyKey), legacy.nodes.map((n) => n.id))
  const progressKeys = legacyMap.map((e) => `${e.target}@m01`)
  assert.equal(new Set(progressKeys).size, 95)
  assert.equal(legacyMap.filter((e) => e.class === 'entity').length, 65)
})

test('completude: todo campo de cada nó do M01 está preservado', () => {
  const target = new Map(legacyMap.map((e) => [e.legacyKey, e]))
  const ent = new Map(active.map((e) => [e.id, e]))
  for (const n of legacy.nodes) {
    const t = target.get(n.id)
    const parent = n.parent ? target.get(n.parent).target : undefined
    let got
    if (t.class === 'structure') {
      const s = mod.structure.find((x) => x.id === t.target)
      got = { label: s.label, kind: s.kind, parent: s.parent, icon: s.icon, summary: s.summary }
    } else if (t.class === 'topic') {
      const x = topics.find((y) => y.id === t.target)
      got = { label: x.label, kind: x.nodeKind, parent: x.parent, icon: x.icon, summary: x.summary, mono: x.mono, needsDepth: x.needsDepth, lab: x.lab }
    } else {
      const a = apps.find((y) => y.entity === t.target)
      const e = ent.get(t.target)
      got = { label: a.display.label ?? e.name, kind: a.display.nodeKind, parent: a.parent, icon: a.display.icon ?? e.icon, summary: a.display.summary ?? e.summary, mono: a.display.mono, needsDepth: a.display.needsDepth, lab: a.lab }
    }
    const want = { label: n.label, kind: n.kind, parent, icon: n.icon, summary: n.summary, mono: n.mono, needsDepth: n.needsDepth, lab: n.lab }
    for (const k of Object.keys(want)) if (want[k] === undefined) delete want[k]
    for (const k of Object.keys(got)) if (got[k] === undefined) delete got[k]
    assert.deepEqual(got, want, n.id)
  }
})

test('completude: grupos, módulo e conteúdo de ensino preservados', () => {
  for (const g of legacy.groups) {
    const s = mod.structure.find((x) => x.legacyKey === g.id)
    assert.deepEqual({ label: s.label, short: s.short, color: s.color, icon: s.icon }, { label: g.label, short: g.short, color: g.color, icon: g.icon })
  }
  assert.deepEqual(mod.structure.filter((s) => s.kind === 'group').map((s) => s.legacyKey), legacy.groups.map((g) => g.id))
  assert.equal(mod.legacyId, legacy.module.id)
  assert.deepEqual({ title: mod.title, tagline: mod.tagline, area: mod.area }, { title: legacy.module.title, tagline: legacy.module.tagline, area: legacy.module.area })
  assert.equal(mod.structure.find((s) => s.id === mod.root).legacyKey, legacy.module.rootId)
  const target = new Map(legacyMap.map((e) => [e.legacyKey, e.target]))
  for (const [key, c] of Object.entries(legacy.content)) {
    const x = contents.find((y) => y.subject === target.get(key))
    const { module: _m, subject: _s, validation: _v, ...rest } = x
    assert.deepEqual(rest, c, key)
  }
})

test('completude: as 36 arestas do M01 mostram exatamente o que mostram hoje', () => {
  const target = new Map(legacyMap.map((e) => [e.legacyKey, e.target]))
  const cat = new Map(catalog.map((r) => [r.id, r]))
  legacy.relations.forEach((r, i) => {
    const e = edges[i].ref ? cat.get(edges[i].ref) : edges[i]
    const got = { source: e.source, target: e.target, verb: e.verb, label: e.label, explain: e.explain, flow: e.flow ?? false }
    const want = { source: target.get(r.source), target: target.get(r.target), verb: r.verb, label: r.label, explain: r.explain, flow: r.flow ?? false }
    assert.deepEqual(got, want, `aresta #${i + 1}`)
  })
})
