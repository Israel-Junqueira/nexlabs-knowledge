#!/usr/bin/env node
// A3.2 — Extrai o M01 de src/content/aws-global-infra (somente leitura) para knowledge/,
// aplicando exatamente a classificação aprovada em m01-classification.json.
// Uso: node migration/extract-m01.mjs [--out <pasta knowledge>]
// O resultado é determinístico: rodar duas vezes produz os mesmos bytes.
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(here, '../../..')

/** Lê o M01 atual. Os arquivos são .ts; no Node 22 é preciso --experimental-strip-types. */
export async function loadLegacyM01() {
  const out = spawnSync(process.execPath, [...tsFlag(), join(here, 'read-legacy.mjs')], { encoding: 'utf8' })
  if (out.status !== 0) throw new Error(`falha ao ler o M01: ${out.stderr}`)
  return JSON.parse(out.stdout)
}

// Node 22 precisa de --experimental-strip-types para importar .ts; a partir do 23.6 já é padrão.
function tsFlag() {
  const [major, minor] = process.versions.node.split('.').map(Number)
  return major < 23 || (major === 23 && minor < 6) ? ['--experimental-strip-types', '--no-warnings'] : []
}

const json = (v) => `${JSON.stringify(v, null, 2)}\n`
const fileOf = (id) => `${id.replace(':', '-').replace('/', '-')}.json`

export function buildKnowledge(legacy, cls) {
  const { nodes, groups, relations, content } = legacy
  const files = {}
  const N = cls.nodes
  const mod = cls.module
  const KEY = mod.key
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const newId = (legacyKey) => {
    if (!N[legacyKey]) throw new Error(`chave sem classificação: ${legacyKey}`)
    return N[legacyKey].id
  }
  if (nodes.length !== 95 || Object.keys(N).length !== 95) throw new Error('o M01 precisa ter exatamente 95 nós classificados')

  // ordem entre irmãos = posição no array original
  const siblingOrder = new Map()
  const seen = new Map()
  for (const n of nodes) {
    const k = n.parent ?? '__root__'
    seen.set(k, (seen.get(k) ?? 0) + 1)
    siblingOrder.set(n.id, n.parent ? seen.get(k) : 0)
  }
  const groupOf = (n) => {
    let cur = n
    while (cur.parent && byId.get(cur.parent).kind !== 'group') cur = byId.get(cur.parent)
    return cur.parent ? newId(cur.parent) : undefined
  }

  // universos e fonte
  files['universes.json'] = { universes: cls.universes }
  files['sources.json'] = { sources: [cls.source] }

  // entidades
  const uniDir = (u) => u.split('/')[1]
  for (const n of nodes) {
    const c = N[n.id]
    if (c.class !== 'entity') continue
    const e = { id: c.id, kind: c.kind, name: c.name ?? n.label }
    if (c.qualifier) e.qualifier = c.qualifier
    if (c.acronyms) e.acronyms = c.acronyms
    Object.assign(e, { presence: 'active', validation: 'proposed', primaryUniverse: c.universe })
    if (c.secondaryUniverses) e.secondaryUniverses = c.secondaryUniverses
    Object.assign(e, { summary: c.summary ?? n.summary, icon: n.icon })
    if (c.attributes) e.attributes = c.attributes
    files[`entities/${uniDir(c.universe)}/${fileOf(c.id)}`] = e
  }
  for (const s of cls.sketches) {
    const e = { id: s.id, kind: s.kind, name: s.name }
    if (s.acronyms) e.acronyms = s.acronyms
    Object.assign(e, { presence: 'sketch', validation: 'proposed', mentionedIn: [{ module: KEY, note: s.note }] })
    files[`entities/_sketches/${fileOf(s.id)}`] = e
  }

  // módulo: estrutura local, aparições, tópicos
  const root = nodes.find((n) => n.kind === 'root')
  const structure = [
    { id: newId(root.id), kind: 'root', label: root.label, icon: root.icon, summary: root.summary, order: 0, legacyKey: root.id },
    ...groups.map((g) => {
      const n = byId.get(g.id)
      return { id: newId(g.id), kind: 'group', parent: newId(root.id), label: g.label, short: g.short, color: g.color, icon: g.icon, summary: n.summary, order: siblingOrder.get(g.id), legacyKey: g.id }
    }),
  ]
  const m = legacy.module
  files[`modules/${mod.dir}/module.json`] = {
    id: mod.id, key: KEY, legacyId: mod.legacyId, universe: mod.universe, title: m.title, tagline: m.tagline, area: m.area,
    root: newId(root.id), legacyExpectedCount: 95, structure,
  }
  const appearances = []
  const topics = []
  for (const n of nodes) {
    const c = N[n.id]
    if (c.class === 'entity') {
      const parentIsGroup = byId.get(n.parent).kind === 'group'
      const a = { entity: c.id, role: parentIsGroup ? 'focus' : 'support', parent: newId(n.parent), group: groupOf(n), order: siblingOrder.get(n.id), legacyKey: n.id }
      if (n.lab) a.lab = n.lab
      const display = { nodeKind: n.kind }
      if ((c.name ?? n.label) !== n.label) display.label = n.label
      if (c.summary && c.summary !== n.summary) display.summary = n.summary
      if (n.mono !== undefined) display.mono = n.mono
      if (n.needsDepth !== undefined) display.needsDepth = n.needsDepth
      a.display = display
      appearances.push(a)
    } else if (c.class === 'topic') {
      const t = { id: c.id, parent: newId(n.parent), label: n.label, summary: n.summary, icon: n.icon, order: siblingOrder.get(n.id), legacyKey: n.id, nodeKind: n.kind }
      if (n.lab) t.lab = n.lab
      if (n.mono !== undefined) t.mono = n.mono
      if (n.needsDepth !== undefined) t.needsDepth = n.needsDepth
      if (c.relatedEntities) t.relatedEntities = c.relatedEntities
      topics.push(t)
    }
  }
  files[`modules/${mod.dir}/appearances.json`] = { module: KEY, appearances }
  files[`modules/${mod.dir}/topics.json`] = { module: KEY, topics }

  // conteúdo de ensino (copiado sem edição)
  for (const n of nodes) {
    const k = content[n.id]
    if (!k) throw new Error(`sem conteúdo: ${n.id}`)
    files[`modules/${mod.dir}/content/${fileOf(newId(n.id))}`] = { module: KEY, subject: newId(n.id), validation: 'proposed', ...k }
  }

  // relações: catálogo e arestas exibidas pelo M01
  if (relations.length !== 36 || cls.edges.length !== 36) throw new Error('o M01 precisa ter exatamente 36 relações')
  const catalog = []
  const edges = []
  relations.forEach((r, i) => {
    const plan = cls.edges[i]
    if (plan.index !== i + 1) throw new Error(`ordem das arestas divergente em ${i + 1}`)
    const source = newId(r.source)
    const target = newId(r.target)
    const id = `${source}>${r.verb}>${target}`
    const base = { id, source, target, verb: r.verb, label: r.label, explain: r.explain, validation: 'proposed' }
    if (r.flow) base.flow = true
    if (plan.form === 'ref') {
      catalog.push(base)
      edges.push({ ref: id })
    } else {
      const e = { ...base }
      if (plan.represents) e.represents = plan.represents
      if (plan.presentationIssue) e.presentationIssue = plan.presentationIssue
      edges.push(e)
    }
  })
  for (const r of cls.catalogRelationsNew) {
    const { basis, ...rest } = r
    catalog.push({ ...rest, validation: 'proposed' })
  }
  files['relations/catalog.json'] = { relations: catalog }
  files[`modules/${mod.dir}/relations.json`] = { module: KEY, relations: edges }

  // mapa das 95 chaves antigas
  files[`modules/${mod.dir}/legacy-ids.json`] = {
    module: KEY,
    entries: nodes.map((n) => ({ legacyKey: n.id, class: N[n.id].class, target: N[n.id].id })),
  }

  // decisões e registro de ids
  files['decisions/homonyms.json'] = { decisions: cls.homonyms }
  const D = cls.approvedOn
  const issued = [
    ...cls.universes.map((u) => ({ id: u.id, type: 'universe', issuedOn: D })),
    { id: mod.id, type: 'module', issuedOn: D },
    { id: KEY, type: 'module-key', issuedOn: D },
    { id: cls.source.id, type: 'source', issuedOn: D },
    ...nodes.filter((n) => N[n.id].class === 'entity').map((n) => ({ id: N[n.id].id, type: 'entity', issuedOn: D })),
    ...cls.sketches.map((s) => ({ id: s.id, type: 'entity', issuedOn: D })),
    ...nodes.filter((n) => N[n.id].class !== 'entity').map((n) => ({ id: N[n.id].id, type: 'local', issuedOn: D })),
  ]
  files['ids-ledger.json'] = { issued, retired: [] }
  return files
}

export function writeKnowledge(files, outDir) {
  // recria só o que a extração produz; vocabulário, contratos e claims/ ficam intocados
  rmSync(join(outDir, 'entities'), { recursive: true, force: true })
  rmSync(join(outDir, 'modules'), { recursive: true, force: true })
  for (const [p, v] of Object.entries(files)) {
    mkdirSync(dirname(join(outDir, p)), { recursive: true })
    writeFileSync(join(outDir, p), json(v))
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const out = resolve(args.includes('--out') ? args[args.indexOf('--out') + 1] : join(REPO, 'knowledge'))
  const cls = JSON.parse(readFileSync(join(here, 'm01-classification.json'), 'utf8'))
  const files = buildKnowledge(await loadLegacyM01(), cls)
  writeKnowledge(files, out)
  console.log(`Extração do M01: ${Object.keys(files).length} arquivos gravados em ${out}`)
}
