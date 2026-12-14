import { put } from './json.ts'
import type { Json, JsonObject, Mastery, ProgressModule, UnmappedReason } from './types.ts'

/** União dos mapas `legacy-ids.json` dos módulos do app com `legacyId` (Dec-18). */
export interface LegacyMaps {
  /** chave v1 → alvos `sujeito@módulo` (um por módulo que tem a chave). */
  targets: Map<string, string[]>
  /** chave do módulo → (chave v1 → sujeito@módulo), o mapa de cada módulo. */
  perModule: Map<string, Map<string, string>>
}

export function entryKey(subject: string, moduleKey: string): string {
  return `${subject}@${moduleKey}`
}

export function buildMaps(modules: readonly ProgressModule[]): LegacyMaps {
  const targets = new Map<string, string[]>()
  const perModule = new Map<string, Map<string, string>>()
  for (const m of modules) {
    if (!m.legacy) continue
    const own = new Map<string, string>()
    for (const e of m.legacy) {
      if (own.has(e.legacyKey)) continue
      const ek = entryKey(e.target, m.key)
      own.set(e.legacyKey, ek)
      const list = targets.get(e.legacyKey) ?? []
      list.push(ek)
      targets.set(e.legacyKey, list)
    }
    perModule.set(m.key, own)
  }
  return { targets, perModule }
}

export interface Unmapped {
  v1Key: string
  value: Json
  reason: UnmappedReason
}
export interface Merge {
  entryKey: string
  keptV1Key: string
  keptValue: Mastery
  v1Key: string
  value: Mastery
}
export interface Conversion {
  /** `sujeito@módulo` → valor; objeto sem protótipo. */
  converted: Record<string, Mastery>
  /** `sujeito@módulo` → chave v1 mantida pela F5. */
  keptKey: Map<string, string>
  unmapped: Unmapped[]
  merges: Merge[]
}

const RANK: Record<string, number> = { new: 0, learning: 1, mastered: 2 }
export function rank(v: string): number {
  return RANK[v] ?? 0
}

/** Ordem por unidade de código, como a ordenação padrão de `Array.prototype.sort`. */
export function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

/** Conversão de um objeto v1 pela união dos mapas (P15, F4, F5, P18). */
export function convert(v1: JsonObject, maps: LegacyMaps): Conversion {
  const unmapped: Unmapped[] = []
  const candidates = new Map<string, { key: string; value: Mastery }[]>()
  for (const k of Object.keys(v1)) {
    const value = v1[k]
    const t = maps.targets.get(k)
    let reason: UnmappedReason | null = null
    if (!t) reason = 'sem-correspondencia'
    else if (t.length > 1) reason = 'ambiguous-module'
    else if (value === 'new') reason = 'valor-new'
    else if (value !== 'learning' && value !== 'mastered') reason = 'valor-invalido'
    if (reason) {
      unmapped.push({ v1Key: k, value, reason })
      continue
    }
    const ek = t![0]
    const list = candidates.get(ek) ?? []
    list.push({ key: k, value: value as Mastery })
    candidates.set(ek, list)
  }
  const converted = Object.create(null) as Record<string, Mastery>
  const keptKey = new Map<string, string>()
  const merges: Merge[] = []
  for (const [ek, list] of candidates) {
    const sorted = [...list].sort((a, b) => rank(b.value) - rank(a.value) || cmp(a.key, b.key))
    const kept = sorted[0]
    put(converted, ek, kept.value)
    keptKey.set(ek, kept.key)
    for (const d of sorted.slice(1)) merges.push({ entryKey: ek, keptV1Key: kept.key, keptValue: kept.value, v1Key: d.key, value: d.value })
  }
  return { converted, keptKey, unmapped, merges }
}

/** Menor chave da união (não ambígua) que leva ao sujeito, ou `""` (F12, Dec-84). */
export function smallestKeyFor(ek: string, maps: LegacyMaps): string {
  let best: string | null = null
  for (const [k, t] of maps.targets) if (t.length === 1 && t[0] === ek && (best === null || cmp(k, best) < 0)) best = k
  return best ?? ''
}

/**
 * Para itens da mudança dos mapas: menor chave de `sync.v1Raw` que, no mapa atual do módulo do sujeito,
 * leva a ele, mesmo que seja ambígua na união; ou `""` (F12, Dec-22, TR33).
 */
export function smallestRawKeyFor(ek: string, rawKeys: readonly string[], maps: LegacyMaps): string {
  const mod = ek.slice(ek.indexOf('@') + 1)
  const m = maps.perModule.get(mod)
  let best: string | null = null
  if (m) for (const k of rawKeys) if (m.get(k) === ek && (best === null || cmp(k, best) < 0)) best = k
  return best ?? ''
}
