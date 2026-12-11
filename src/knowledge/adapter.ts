/**
 * Adaptador do catálogo (A3.3).
 *
 * Recebe o catálogo já carregado ({ caminho: JSON }) e a chave de um módulo e devolve o
 * KnowledgeModule que a interface consome. Função pura: não lê disco nem rede.
 * Usado pelo app desde a A3.4: src/content/registry.ts monta os módulos com o catálogo de catalog.ts.
 *
 * Regras:
 * - os ids exibidos são as chaves antigas do legacy-ids.json, quando existirem (D3);
 * - os nós seguem a hierarquia, com irmãos pela ordem gravada;
 * - as arestas seguem a ordem do relations.json do módulo; `ref` usa a relação do catálogo;
 * - represents, presentationIssue, relatedEntities, universos, validação e afirmações
 *   não entram no resultado.
 */
import type { KContent, KGroup, KnowledgeModule, KNode, KRelation } from '../domain/types'

export type Catalog = Record<string, unknown>

interface ModuleFile {
  id: string
  key: string
  legacyId?: string
  title: string
  tagline: string
  area?: KnowledgeModule['area']
  root: string
  structure: {
    id: string
    kind: 'root' | 'group'
    parent?: string
    label: string
    short?: string
    color?: string
    icon: string
    summary: string
    order: number
  }[]
}
interface EntityFile {
  id: string
  name: string
  presence?: string
  summary?: string
  icon?: string
}
interface Appearance {
  entity: string
  parent: string
  order: number
  lab?: KNode['lab']
  display?: { nodeKind?: KNode['kind']; label?: string; summary?: string; icon?: string; mono?: string; needsDepth?: boolean }
}
interface Topic {
  id: string
  parent: string
  label: string
  summary: string
  icon: string
  order: number
  nodeKind?: KNode['kind']
  lab?: KNode['lab']
  mono?: string
  needsDepth?: boolean
}
interface Edge {
  ref?: string
  source?: string
  target?: string
  verb?: KRelation['verb']
  label?: string
  explain?: string
  flow?: boolean
}
interface CatalogRelation {
  id: string
  source: string
  target: string
  verb: KRelation['verb']
  label: string
  explain: string
  flow?: boolean
}

/** Erro de dado inconsistente: o adaptador nunca devolve um módulo incompleto. */
export class AdapterError extends Error {}

const fail = (msg: string): never => {
  throw new AdapterError(msg)
}

export function adaptModule(catalog: Catalog, key: string): KnowledgeModule {
  const read = <T>(path: string): T | undefined => catalog[path] as T | undefined
  const need = <T>(path: string): T => read<T>(path) ?? fail(`arquivo ausente: ${path}`)

  // módulo
  const modPath = Object.keys(catalog).find((p) => /^modules\/[^/]+\/module\.json$/.test(p) && read<ModuleFile>(p)?.key === key)
  if (!modPath) return fail(`módulo "${key}" não encontrado`)
  const dir = modPath.slice(0, -'module.json'.length)
  const mod = need<ModuleFile>(modPath)
  const area = mod.area ?? fail(`módulo "${key}" sem area`)

  // entidades e relações do catálogo
  const entities = new Map<string, EntityFile>()
  for (const p of Object.keys(catalog)) if (p.startsWith('entities/')) {
    const e = need<EntityFile>(p)
    entities.set(e.id, e)
  }
  const catalogRelations = new Map<string, CatalogRelation>()
  for (const r of read<{ relations: CatalogRelation[] }>('relations/catalog.json')?.relations ?? []) catalogRelations.set(r.id, r)

  // ids exibidos: chave antiga quando houver
  const legacy = new Map<string, string>()
  for (const e of read<{ entries: { legacyKey: string; target: string }[] }>(`${dir}legacy-ids.json`)?.entries ?? []) legacy.set(e.target, e.legacyKey)
  const shown = (id: string): string => {
    const old = legacy.get(id)
    if (old !== undefined) return old
    return mod.legacyId ? fail(`"${id}" sem chave antiga no módulo legado "${key}"`) : id
  }

  // nós candidatos (estrutura, tópicos, aparições), com pai e ordem
  type Item = { id: string; parent?: string; order: number; node: KNode }
  const items = new Map<string, Item>()
  const add = (it: Item) => {
    if (items.has(it.id)) fail(`nó repetido no módulo "${key}": ${it.id}`)
    items.set(it.id, it)
  }
  for (const s of mod.structure) {
    const node: KNode = { id: shown(s.id), label: s.label, kind: s.kind, icon: s.icon, summary: s.summary }
    if (s.parent !== undefined) node.parent = shown(s.parent)
    add({ id: s.id, parent: s.parent, order: s.order, node })
  }
  for (const t of read<{ topics: Topic[] }>(`${dir}topics.json`)?.topics ?? []) {
    const node: KNode = {
      id: shown(t.id),
      label: t.label,
      kind: t.nodeKind ?? fail(`tópico "${t.id}" sem nodeKind`),
      parent: shown(t.parent),
      icon: t.icon,
      summary: t.summary,
    }
    if (t.mono !== undefined) node.mono = t.mono
    if (t.needsDepth !== undefined) node.needsDepth = t.needsDepth
    if (t.lab !== undefined) node.lab = t.lab
    add({ id: t.id, parent: t.parent, order: t.order, node })
  }
  for (const a of read<{ appearances: Appearance[] }>(`${dir}appearances.json`)?.appearances ?? []) {
    const e = entities.get(a.entity) ?? fail(`entidade "${a.entity}" não existe no catálogo`)
    const d = a.display ?? {}
    // Sketch não tem ícone nem resumo próprios: vêm só da aparição, com conteúdo real (mesma regra do validador).
    const sketch = e.presence === 'sketch'
    const filled = (v: string | undefined): string | undefined => (typeof v === 'string' && v.trim() !== '' ? v : undefined)
    const node: KNode = {
      id: shown(a.entity),
      label: d.label ?? e.name,
      kind: d.nodeKind ?? fail(`aparição "${a.entity}" sem nodeKind`),
      parent: shown(a.parent),
      icon: (sketch ? filled(d.icon) : d.icon ?? e.icon) ?? fail(`"${a.entity}" sem ícone`),
      summary: (sketch ? filled(d.summary) : d.summary ?? e.summary) ?? fail(`"${a.entity}" sem resumo`),
    }
    if (d.mono !== undefined) node.mono = d.mono
    if (d.needsDepth !== undefined) node.needsDepth = d.needsDepth
    if (a.lab !== undefined) node.lab = a.lab
    add({ id: a.entity, parent: a.parent, order: a.order, node })
  }

  // ordem: hierarquia a partir da raiz, irmãos pela ordem gravada
  const kids = new Map<string, Item[]>()
  for (const it of items.values()) {
    if (it.parent === undefined) continue
    if (!items.has(it.parent)) fail(`pai "${it.parent}" de "${it.id}" não está no módulo`)
    const list = kids.get(it.parent) ?? []
    list.push(it)
    kids.set(it.parent, list)
  }
  const nodes: KNode[] = []
  const visit = (id: string) => {
    const it = items.get(id) ?? fail(`nó "${id}" não está no módulo`)
    nodes.push(it.node)
    const list = (kids.get(id) ?? []).slice().sort((x, y) => x.order - y.order)
    for (let i = 1; i < list.length; i++) if (list[i].order === list[i - 1].order) fail(`ordem empatada sob "${id}"`)
    for (const k of list) visit(k.id)
  }
  visit(mod.root)
  if (nodes.length !== items.size) fail(`${items.size - nodes.length} nó(s) fora da hierarquia de "${mod.root}"`)

  // grupos, na ordem da estrutura
  const groups: KGroup[] = mod.structure
    .filter((s) => s.kind === 'group')
    .map((s) => ({
      id: shown(s.id),
      label: s.label,
      short: s.short ?? fail(`grupo "${s.id}" sem short`),
      color: s.color ?? fail(`grupo "${s.id}" sem color`),
      icon: s.icon,
    }))

  // arestas exibidas, na ordem do módulo
  const relations: KRelation[] = (need<{ relations: Edge[] }>(`${dir}relations.json`).relations).map((edge) => {
    const r: Edge = edge.ref !== undefined ? catalogRelations.get(edge.ref) ?? fail(`aresta ref "${edge.ref}" não existe no catálogo`) : edge
    if (r.source === undefined || r.target === undefined || r.verb === undefined || r.label === undefined || r.explain === undefined) {
      return fail(`aresta incompleta no módulo "${key}"`)
    }
    for (const end of [r.source, r.target]) if (!items.has(end)) fail(`ponta "${end}" fora do módulo "${key}"`)
    const source = shown(r.source)
    const target = shown(r.target)
    return { id: `${source}__${r.verb}__${target}`, source, target, verb: r.verb, label: r.label, explain: r.explain, flow: r.flow ?? false }
  })

  // conteúdo de ensino, sem os campos do catálogo
  const lessons: Record<string, KContent> = {}
  for (const p of Object.keys(catalog)) {
    if (!p.startsWith(`${dir}content/`)) continue
    const { module: _m, subject, validation: _v, claims: _c, ...rest } = need<KContent & { module: string; subject: string; validation: string; claims?: string[] }>(p)
    if (!items.has(subject)) fail(`conteúdo de "${subject}" fora do módulo`)
    lessons[shown(subject)] = rest
  }

  return {
    id: mod.legacyId ?? mod.id,
    area,
    title: mod.title,
    tagline: mod.tagline,
    rootId: shown(mod.root),
    groups,
    nodes,
    relations,
    content: lessons,
  }
}
