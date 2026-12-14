import { canonical, own, put } from './json.ts'
import type { ListName } from './classify.ts'
import type { Json, JsonObject } from './types.ts'

/** Campos de identidade por lista e variante (seção 3.1, P19). `at` nunca entra. */
export function identityFields(list: ListName, item: JsonObject): string[] {
  switch (list) {
    case 'unmapped':
      return ['reason', 'v1Key', 'value']
    case 'quarantine':
      return ['contentId', 'source']
    case 'incorporated':
      return ['entryKey', 'from', 'seq', 'to', 'v1Key']
    case 'conflicts':
      if (item.kind === 'sync') return ['b1', 'b2', 'entryKey', 'kind', 'seq', 'v1', 'v1Key', 'v2']
      if (item.kind === 'merge') return ['entryKey', 'keptV1Key', 'keptValue', 'kind', 'v1Key', 'value']
      return ['b1', 'entryKey', 'kind', 'seq', 'v1', 'v1Key', 'v2']
    case 'heldRemovals':
      return ['b1', 'cause', 'entryKey', 'seq', 'v1Key', 'v2']
    case 'notices':
      if (item.type === 'dados-ilegiveis') return item.source === 'v1' ? ['contentId', 'seq', 'source', 'type'] : ['contentId', 'source', 'type']
      if (item.type === 'falha-copia-v1') return ['contentId', 'reason', 'type']
      return ['seq', 'type']
    case 'displaced':
      return ['path', 'reason', 'value']
  }
}

export function identity(list: ListName, item: JsonObject): string {
  const o: Record<string, Json> = {}
  for (const f of identityFields(list, item)) if (own(item, f)) put(o, f, item[f])
  return canonical(o)
}

/**
 * Acrescenta itens novos a uma lista pela identidade, sem repetir (P19), no fim e em ordem crescente do
 * texto da identidade (F11). Itens existentes nunca mudam. Devolve quantos entraram.
 */
export function addItems(env: JsonObject, list: ListName, fresh: JsonObject[], at: string): number {
  const arr = env[list] as JsonObject[]
  const seen = new Set(arr.map((it) => identity(list, it)))
  const add = new Map<string, JsonObject>()
  for (const f of fresh) {
    const id = identity(list, f)
    if (seen.has(id) || add.has(id)) continue
    const item: JsonObject = {}
    for (const k of Object.keys(f)) put(item, k, f[k])
    put(item, 'at', at)
    add.set(id, item)
  }
  const ids = [...add.keys()].sort()
  for (const id of ids) arr.push(add.get(id)!)
  return ids.length
}

/** Acrescenta identidades a `dismissedNotices`, sem repetir, na ordem da F11. */
export function addDismissed(env: JsonObject, ids: readonly string[]): number {
  const arr = env.dismissedNotices as string[]
  const fresh = [...new Set(ids)].filter((i) => !arr.includes(i)).sort()
  arr.push(...fresh)
  return fresh.length
}
