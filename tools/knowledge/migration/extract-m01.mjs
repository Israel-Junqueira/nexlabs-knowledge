#!/usr/bin/env node
// A3.2 — Extração do M01 para knowledge/, aplicando exatamente a classificação aprovada em
// m01-classification.json (buildKnowledge, determinística).
// A3.4 (4.1b.2) — Só VERIFICA: lê a fotografia de referência (read-reference.mjs), reproduz a
// extração em memória e compara com o catálogo; nunca cria, altera ou remove arquivos.
// Regras (plano da A3.4, seção 17.9): arquivos do módulo M01 byte a byte, sem arquivo a mais ou a
// menos; entidades e arquivos compartilhados por inclusão, com listas casadas por identidade.
// Uso: node migration/extract-m01.mjs [--knowledge <pasta>]   (código 0 íntegro, 1 divergente)
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readReference } from './read-reference.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(here, '../../..')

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

// ---------------------------------------------------------------------------------------------
// Verificação (somente leitura)

/** Textos dos .json de uma pasta knowledge/, como { 'caminho/relativo.json': texto }. Só lê. */
export function readKnowledgeTexts(root) {
  const texts = {}
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name)
      if (statSync(full).isDirectory()) {
        if (name !== 'schema') walk(full)
      } else if (name.endsWith('.json')) {
        texts[relative(root, full).split(sep).join('/')] = readFileSync(full, 'utf8')
      }
    }
  }
  walk(root)
  return texts
}

// JSON canônico: chaves ordenadas em todos os níveis (a ordem das chaves não conta na comparação).
const canonical = (v) => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x))
const sameValue = (a, b) => canonical(a) === canonical(b)
const pairKey = (pair) => [...pair].sort().join(' | ')

// Identidade de cada lista (plano, seção 17.9.3). Lista sem regra aqui faz a verificação parar.
const SHARED_LISTS = {
  'universes.json': { universes: { key: (x) => x.id } },
  'sources.json': { sources: { key: (x) => x.id } },
  'relations/catalog.json': { relations: { key: (x) => x.id } },
  'ids-ledger.json': { issued: { key: (x) => x.id }, retired: { key: (x) => x.id } },
  // exceção 1: sem id; o par sem ordem é a mesma chave que o validador usa (pairKey)
  'decisions/homonyms.json': { decisions: { key: (x) => pairKey(x.pair), norm: (x) => ({ ...x, pair: [...x.pair].sort() }) } },
}
const ENTITY_LISTS = {
  aliases: { key: (x) => x },
  acronyms: { key: (x) => x },
  secondaryUniverses: { key: (x) => x },
  // exceção 2: sem identificador; o conteúdo canônico completo é a identidade
  mentionedIn: { key: (x) => canonical(x) },
}

/** Cada item gerado presente uma única vez e igual; itens não gerados e a ordem não contam. */
function compareList(where, produced, actual, { key, norm = (x) => x }, problems) {
  if (!Array.isArray(actual)) return problems.push(`${where}: lista ausente`)
  // item malformado no catálogo (sem o campo de identidade) simplesmente não casa
  const safeKey = (x) => {
    try {
      return key(x)
    } catch {
      return undefined
    }
  }
  for (const item of produced) {
    const id = key(item)
    const found = actual.filter((x) => safeKey(x) === id)
    if (found.length === 0) problems.push(`${where}: item gerado ausente (${id})`)
    else if (found.length > 1) problems.push(`${where}: item gerado duplicado (${id}, ${found.length} vezes)`)
    else if (!sameValue(norm(found[0]), norm(item))) problems.push(`${where}: item gerado alterado (${id})`)
  }
}

function compareFields(where, produced, actual, lists, problems) {
  for (const [k, v] of Object.entries(produced)) {
    if (!(k in actual)) problems.push(`${where}: campo gerado ausente (${k})`)
    else if (Array.isArray(v)) {
      if (!lists[k]) throw new Error(`${where}: lista "${k}" sem regra de identidade definida`)
      compareList(`${where} → ${k}`, v, actual[k], lists[k], problems)
    } else if (!sameValue(actual[k], v)) problems.push(`${where}: campo gerado alterado (${k})`)
  }
}

/**
 * Compara a extração gerada em memória (files) com os textos do catálogo (texts) e devolve a
 * lista de divergências (vazia = íntegro). Função pura: não lê nem grava nada.
 */
export function verifyM01(files, texts, cls) {
  const problems = []
  const parse = (p) => {
    try {
      return JSON.parse(texts[p])
    } catch (e) {
      problems.push(`${p}: JSON inválido (${e.message})`)
      return undefined
    }
  }
  const moduleDir = `modules/${cls.module.dir}/`
  const generated = Object.keys(files)

  // 1. arquivos exclusivos do M01: byte a byte, sem arquivo a mais ou a menos e SEM nenhuma
  //    normalização (nem de fim de linha: o .gitattributes já impõe LF; decisão de 2026-12-10).
  //    O texto lido em UTF-8 mantém BOM e terminadores, e bytes inválidos viram U+FFFD, que a
  //    extração nunca contém; por isso texto igual equivale a bytes iguais.
  const expected = new Set(generated.filter((p) => p.startsWith(moduleDir)))
  for (const p of Object.keys(texts).filter((x) => x.startsWith(moduleDir))) {
    if (!expected.has(p)) problems.push(`${p}: arquivo a mais no módulo M01`)
  }
  for (const p of expected) {
    const want = json(files[p])
    if (want.includes('\uFFFD')) throw new Error(`${p}: a extração contém U+FFFD; a comparação de bytes não seria exata`)
    if (!(p in texts)) problems.push(`${p}: arquivo do módulo M01 ausente`)
    else if (texts[p] !== want) problems.push(`${p}: difere byte a byte da extração`)
  }

  // 2. entidades globais: mesmo caminho, id em um único arquivo, campos gerados iguais
  const entityPaths = Object.keys(texts).filter((p) => p.startsWith('entities/'))
  const idCount = new Map()
  for (const p of entityPaths) {
    const e = parse(p)
    if (e && typeof e.id === 'string') idCount.set(e.id, (idCount.get(e.id) ?? 0) + 1)
  }
  for (const p of generated.filter((x) => x.startsWith('entities/'))) {
    const want = files[p]
    if (!(p in texts)) { problems.push(`${p}: entidade gerada ausente`); continue }
    if ((idCount.get(want.id) ?? 0) > 1) problems.push(`${p}: id "${want.id}" em mais de um arquivo de entidade`)
    const got = parse(p)
    if (got) compareFields(p, want, got, ENTITY_LISTS, problems)
  }

  // 3. arquivos compartilhados: inclusão, listas casadas por identidade
  for (const p of generated.filter((x) => !x.startsWith(moduleDir) && !x.startsWith('entities/'))) {
    if (!SHARED_LISTS[p]) throw new Error(`${p}: arquivo compartilhado sem regra de comparação definida`)
    if (!(p in texts)) { problems.push(`${p}: arquivo compartilhado ausente`); continue }
    const got = parse(p)
    if (got) compareFields(p, files[p], got, SHARED_LISTS[p], problems)
  }

  // 4. nenhum id emitido pela migração pode estar aposentado
  const ledger = 'ids-ledger.json' in texts ? parse('ids-ledger.json') : undefined
  const issued = new Set((files['ids-ledger.json']?.issued ?? []).map((i) => i.id))
  for (const r of ledger?.retired ?? []) if (issued.has(r.id)) problems.push(`ids-ledger.json → retired: id emitido pela migração aposentado (${r.id})`)

  return problems
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const dir = resolve(args.includes('--knowledge') ? args[args.indexOf('--knowledge') + 1] : join(REPO, 'knowledge'))
  const cls = JSON.parse(readFileSync(join(here, 'm01-classification.json'), 'utf8'))
  const files = buildKnowledge(readReference(), cls)
  const problems = verifyM01(files, readKnowledgeTexts(dir), cls)
  if (problems.length) {
    console.error(`Verificação do M01: ${problems.length} divergência(s) em ${dir}`)
    for (const p of problems) console.error(`  - ${p}`)
    process.exit(1)
  }
  console.log(`Verificação do M01: íntegro (${Object.keys(files).length} arquivos gerados em memória; nada foi gravado em ${dir})`)
}
