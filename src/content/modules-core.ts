/**
 * Montagem do registry a partir do catálogo (Missão 134.1). Puro, sem Vite: testável no Node.
 * Só as chaves recebidas viram módulos abríveis; os demais módulos do catálogo são ignorados.
 */
import type { KGroup, KNode, KnowledgeModule, KRelation } from '../domain/types'
import { adaptModule, type Catalog } from '../knowledge/adapter.ts'
import { progressModules } from '../progress/modules.ts'
import type { ProgressModule } from '../progress/types.ts'

export interface Universe {
  id: string
  name: string
  description: string
  status: string
  color: string
  icon: string
}

export interface ModuleEntry {
  key: string
  universeId: string
  module: KnowledgeModule
  index: KIndex
  progress: ProgressModule
}

export interface Registry {
  universes: Universe[]
  /** Na ordem das chaves recebidas; a primeira é o módulo inicial. */
  modules: ModuleEntry[]
}

/** Índices derivados — calculados uma vez por módulo. */
export function buildIndex(m: KnowledgeModule) {
  const byId = new Map<string, KNode>(m.nodes.map((x) => [x.id, x]))
  const children = new Map<string, string[]>()
  for (const x of m.nodes) {
    if (!x.parent) continue
    if (!children.has(x.parent)) children.set(x.parent, [])
    children.get(x.parent)!.push(x.id)
  }
  const groupOf = new Map<string, KGroup>()
  const groupById = new Map(m.groups.map((g) => [g.id, g]))
  for (const x of m.nodes) {
    let cur: KNode | undefined = x
    while (cur && cur.kind !== 'group') cur = cur.parent ? byId.get(cur.parent) : undefined
    if (cur) groupOf.set(x.id, groupById.get(cur.id)!)
  }
  const ancestors = (id: string): string[] => {
    const out: string[] = []
    let cur = byId.get(id)
    while (cur?.parent) {
      out.unshift(cur.parent)
      cur = byId.get(cur.parent)
    }
    return out
  }
  const relationsOf = (id: string): KRelation[] =>
    m.relations.filter((r) => r.source === id || r.target === id)
  const depth = (id: string) => ancestors(id).length
  /** Conta descendentes (para badges "+N"). */
  const descendantCount = (id: string): number =>
    (children.get(id) ?? []).reduce((s, c) => s + 1 + descendantCount(c), 0)

  return { byId, children, groupOf, groupById, ancestors, relationsOf, depth, descendantCount }
}

export type KIndex = ReturnType<typeof buildIndex>

export function buildRegistry(catalog: Catalog, keys: readonly string[]): Registry {
  if (keys.length === 0) throw new Error('nenhum módulo disponibilizado')
  const universes = (catalog['universes.json'] as { universes: Universe[] } | undefined)?.universes
  if (!universes) throw new Error('arquivo ausente: universes.json')
  const files = Object.entries(catalog).filter(([p]) => /^modules\/[^/]+\/module\.json$/.test(p))
  const progress = progressModules(catalog, keys)
  const modules = keys.map((key, i): ModuleEntry => {
    const module = adaptModule(catalog, key)
    const file = files.map(([, v]) => v as { key: string; universe: string }).find((v) => v.key === key)!
    if (!universes.some((u) => u.id === file.universe)) throw new Error(`universo "${file.universe}" do módulo "${key}" não existe`)
    return { key, universeId: file.universe, module, index: buildIndex(module), progress: progress[i] }
  })
  return { universes, modules }
}
