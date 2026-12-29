import type { KGroup, KNode, KnowledgeModule, KRelation } from '../domain/types'
import { adaptModule } from '../knowledge/adapter'
import { catalog } from '../knowledge/catalog'
import { progressModules } from '../progress'

/**
 * Registro de módulos. O conteúdo vem do catálogo canônico (knowledge/) pelo adaptador (A3.4);
 * aqui fica só a configuração do módulo inicial. Dado inconsistente interrompe o carregamento.
 */
const M01 = 'm01'
const m01 = adaptModule(catalog, 'm01')

export const modules: KnowledgeModule[] = [m01]

export const activeModule = m01

/** Os mesmos módulos, para o progresso v2 (A3.5): chaves, mapas de chaves antigas e itens exibidos, montados do catálogo. */
export const progressModuleList = progressModules(catalog, [M01])
export const activeProgressModule = progressModuleList[0]

/** Índices derivados — calculados uma vez. */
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
export const index = buildIndex(activeModule)
