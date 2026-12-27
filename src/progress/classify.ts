import { canonical, hasDuplicate, hasNonFinite, named, own, scan, toValue, tryParse } from './json.ts'
import type { Json, JsonObject, V1Status } from './types.ts'

/** `Number.MAX_SAFE_INTEGER - 1` (Dec-46). */
export const LIMIT = Number.MAX_SAFE_INTEGER - 1

export const KEY_V1 = 'nexlabs.progress.v1'
export const KEY_V2 = 'nexlabs.progress.v2'
export const PREFIX_BACKUP = 'nexlabs.progress.v2.backup-v1.'
export const PREFIX_CORRUPT = 'nexlabs.progress.v2.corrupt.'
export const PREFIX_HELD = 'nexlabs.progress.v2.held-v1.'
export const PREFIX_HELD_V1E = 'nexlabs.progress.v2.held-v1e.'

export function isPlainObject(v: unknown): v is JsonObject {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

/**
 * Classificação da v1 (P9). Nunca lança erro. As funções de `json.ts` são iterativas (F-3): qualquer profundidade
 * é classificada pela forma, com o mesmo resultado em qualquer pilha. O `catch` só protege contra falta de recurso
 * (memória): aí o texto é `unreadable` (M-3), vai inteiro para `quarantine`, e a v1 nunca é alterada.
 */
export function classifyV1(raw: string | null): { status: V1Status; value: JsonObject | null } {
  if (raw === null) return { status: 'absent', value: null }
  try {
    const p = tryParse(raw)
    if (!p.ok || !isPlainObject(p.value) || hasNonFinite(p.value)) return { status: 'unreadable', value: null }
    canonical(p.value) // o valor precisa poder ser gravado em `unmapped`
    return { status: Object.keys(p.value).length === 0 ? 'empty' : 'readable', value: p.value }
  } catch {
    return { status: 'unreadable', value: null }
  }
}

export type V2Class =
  | { kind: 'absent' }
  | { kind: 'valid'; env: JsonObject }
  | { kind: 'future'; entries: JsonObject | null }
  | { kind: 'invalid'; recovery: Recovery }

/** O que se recupera de uma v2 ilegível que ainda é objeto JSON (P11, Dec-30, Dec-41, Dec-46). */
export interface Recovery {
  dismissed: string[]
  /** Maior número recuperado (`sync.seq` válido e `seq` das identidades), ou `null`. */
  max: number | null
}

const NO_RECOVERY: Recovery = { dismissed: [], max: null }

/**
 * Classificação da v2 (P9, Dec-12, Dec-14, Dec-24, Dec-27, Dec-30). Nunca lança erro. O analisador próprio é
 * iterativo (F-1, F-2): qualquer profundidade passa pelas regras normais (propriedade repetida, versão futura,
 * recuperação). O `catch` só protege contra falta de recurso (memória); M-3, interpretação conservadora: o texto
 * não é dado como válido; se o `JSON.parse` o lê como objeto com `version` inteiro maior que 2, é versão futura e
 * nunca é gravado (Dec-5); senão é inválido, e a P21 só permite sobrescrevê-lo depois da cópia `corrupt` conferida.
 */
export function classifyV2(raw: string | null): V2Class {
  if (raw === null) return { kind: 'absent' }
  try {
    return classifyV2Text(raw)
  } catch {
    const p = tryParse(raw)
    if (p.ok && isPlainObject(p.value)) {
      const v = p.value.version
      if (typeof v === 'number' && Number.isInteger(v) && v > 2) {
        let entries: JsonObject | null = null
        try {
          entries = isEntryMap(p.value.entries) ? (p.value.entries as JsonObject) : null
        } catch {
          entries = null
        }
        return { kind: 'future', entries }
      }
    }
    return { kind: 'invalid', recovery: NO_RECOVERY }
  }
}

function classifyV2Text(raw: string): V2Class {
  const tree = scan(raw)
  if (!tree) return { kind: 'invalid', recovery: NO_RECOVERY }
  if (tree.t === 'obj') {
    const versions = named(tree, 'version')
    if (versions.length === 1) {
      const v = versions[0]
      if (v.t === 'val' && typeof v.v === 'number' && Number.isInteger(v.v) && v.v > 2) {
        return { kind: 'future', entries: futureEntries(tree) }
      }
    }
    if (versions.length > 1) return { kind: 'invalid', recovery: NO_RECOVERY }
  } else return { kind: 'invalid', recovery: NO_RECOVERY }
  const dup = hasDuplicate(tree)
  const p = tryParse(raw)
  if (!dup && p.ok && !hasNonFinite(p.value) && isValidEnvelope(p.value)) {
    canonical(p.value) // o envelope precisa poder ser regravado
    return { kind: 'valid', env: p.value as JsonObject }
  }
  return { kind: 'invalid', recovery: recover(tree) }
}

/** Visão de uma v2 de versão futura: `entries` se tiver a forma da P2 (P26). */
function futureEntries(tree: Extract<ReturnType<typeof scan>, { t: 'obj' }>): JsonObject | null {
  const e = named(tree, 'entries')
  if (e.length !== 1 || hasDuplicate(e[0])) return null
  const v = toValue(e[0])
  return isEntryMap(v) ? (v as JsonObject) : null
}

function recover(tree: NonNullable<ReturnType<typeof scan>>): Recovery {
  const dismissed: string[] = []
  let max: number | null = null
  const bump = (n: number) => {
    if (max === null || n > max) max = n
  }
  const dn = named(tree, 'dismissedNotices')
  if (dn.length === 1 && dn[0].t === 'arr') {
    for (const it of dn[0].items) {
      if (it.t !== 'val' || typeof it.v !== 'string') continue
      const id = validNoticeIdentity(it.v)
      if (id === null || dismissed.includes(it.v)) continue
      dismissed.push(it.v)
      if (id.seq !== null) bump(id.seq)
    }
  }
  const sync = named(tree, 'sync')
  if (sync.length === 1) {
    const seq = named(sync[0], 'seq')
    if (seq.length === 1 && seq[0].t === 'val' && isSeq(seq[0].v)) bump(seq[0].v as number)
  }
  return { dismissed, max }
}

// ---------- validação da forma (seção 3.1, P12) ----------

export function isSeq(v: unknown): boolean {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= LIMIT
}
const DATE = /^([0-9]{4}|[+-][0-9]{6})-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$/
export function isDate(v: unknown): boolean {
  return typeof v === 'string' && DATE.test(v)
}
export function isContentId(v: unknown): boolean {
  return typeof v === 'string' && /^[0-9a-f]{8}(-([2-9]|[1-9][0-9]+))?$/.test(v)
}
export function isEntryKey(v: unknown): boolean {
  if (typeof v !== 'string') return false
  const at = v.indexOf('@')
  return at > 0 && at === v.lastIndexOf('@') && at < v.length - 1
}
const isMastery = (v: unknown) => v === 'learning' || v === 'mastered'
const isMasteryOrNew = (v: unknown) => v === 'new' || isMastery(v)
const isStr = (v: unknown) => typeof v === 'string'
const isBackupReason = (v: unknown) => v === 'QuotaExceededError' || v === 'SecurityError' || v === 'outro' || v === 'leitura-divergente'

export function isEntryMap(v: unknown): boolean {
  return isPlainObject(v) && Object.keys(v).every((k) => isEntryKey(k) && isMastery(v[k]))
}

type Check = (v: unknown) => boolean
function has(o: JsonObject, spec: Record<string, Check>): boolean {
  return Object.keys(spec).every((k) => own(o, k) && spec[k](o[k]))
}
const anyJson: Check = () => true

const ITEM: Record<string, (o: JsonObject) => boolean> = {
  unmapped: (o) => has(o, { v1Key: isStr, value: anyJson, reason: (v) => v === 'sem-correspondencia' || v === 'ambiguous-module' || v === 'valor-new' || v === 'valor-invalido', at: isDate }),
  quarantine: (o) => has(o, { source: (v) => v === 'v1', contentId: isContentId, raw: isStr, at: isDate }),
  incorporated: (o) => has(o, { seq: isSeq, entryKey: isEntryKey, v1Key: isStr, from: isMasteryOrNew, to: isMasteryOrNew, at: isDate }),
  conflicts: (o) => {
    if (o.kind === 'sync') return has(o, { seq: isSeq, entryKey: isEntryKey, v1Key: isStr, b1: isMasteryOrNew, b2: isMasteryOrNew, v1: isMasteryOrNew, v2: isMasteryOrNew, at: isDate })
    if (o.kind === 'merge') return has(o, { entryKey: isEntryKey, keptV1Key: isStr, keptValue: isMastery, v1Key: isStr, value: isMastery, at: isDate })
    if (o.kind === 'mapas' || o.kind === 'reducao') return has(o, { seq: isSeq, entryKey: isEntryKey, v1Key: isStr, b1: isMasteryOrNew, v1: isMasteryOrNew, v2: isMasteryOrNew, at: isDate })
    return false
  },
  heldRemovals: (o) => has(o, { seq: isSeq, entryKey: isEntryKey, v1Key: isStr, b1: isMastery, v2: isMastery, cause: (v) => v === 'v1' || v === 'mapas' || v === 'indeterminada', at: isDate }),
  notices: (o) => {
    if (o.type === 'dados-ilegiveis') {
      if (o.source === 'v1') return has(o, { seq: isSeq, contentId: isContentId, at: isDate })
      if (o.source === 'v2') return has(o, { contentId: isContentId, at: isDate })
      return false
    }
    if (o.type === 'remocoes-retidas' || o.type === 'remocoes-retidas-mapas' || o.type === 'reducoes-retidas') return has(o, { seq: isSeq, at: isDate })
    if (o.type === 'falha-copia-v1') return has(o, { reason: isBackupReason, contentId: isContentId, raw: isStr, at: isDate })
    return false
  },
  displaced: (o) => has(o, { path: isStr, reason: (v) => v === 'troca-de-variante', value: anyJson, at: isDate }),
}

export const LISTS = ['unmapped', 'quarantine', 'conflicts', 'incorporated', 'heldRemovals', 'notices', 'displaced'] as const
export type ListName = (typeof LISTS)[number]

/** Forma dos campos conhecidos do envelope (seção 3.1). Campos desconhecidos não contam (F9). */
export function isValidEnvelope(v: unknown): boolean {
  if (!isPlainObject(v)) return false
  if (!(own(v, 'version') && v.version === 2)) return false
  if (!(own(v, 'state') && (v.state === 'written' || v.state === 'complete'))) return false
  if (!own(v, 'entries') || !isEntryMap(v.entries)) return false
  const s = v.sync
  if (!own(v, 'sync') || !isPlainObject(s)) return false
  if (!has(s, { seq: isSeq, v1Raw: (x) => x === null || isStr(x), v1Status: (x) => x === 'absent' || x === 'empty' || x === 'readable' || x === 'unreadable', baseV1: isEntryMap, baseV2: isEntryMap })) return false
  const b = v.backup
  if (!own(v, 'backup') || !isPlainObject(b)) return false
  if (b.status === 'done') {
    if (!has(b, { at: isDate, key: isStr })) return false
  } else if (b.status === 'failed') {
    if (!has(b, { reason: isBackupReason, since: isDate })) return false
  } else if (b.status !== 'not-needed') return false
  for (const l of LISTS) {
    const arr = v[l]
    if (!own(v, l) || !Array.isArray(arr)) return false
    if (!arr.every((it) => isPlainObject(it) && ITEM[l](it))) return false
  }
  if (!own(v, 'dismissedNotices') || !Array.isArray(v.dismissedNotices) || !v.dismissedNotices.every(isStr)) return false
  return true
}

/**
 * Identidade válida em `dismissedNotices` (seção 3.1): o JSON canônico exato dos campos de identidade de uma
 * das seis variantes dos cinco tipos persistidos. Devolve o `seq` da identidade, se tiver.
 */
export function validNoticeIdentity(text: string): { seq: number | null } | null {
  const p = tryParse(text)
  if (!p.ok || !isPlainObject(p.value)) return null
  const o = p.value
  const keys = Object.keys(o).sort().join(',')
  let ok = false
  let seq: number | null = null
  if (o.type === 'dados-ilegiveis' && o.source === 'v1') {
    ok = keys === 'contentId,seq,source,type' && isSeq(o.seq) && isContentId(o.contentId)
    seq = o.seq as number
  } else if (o.type === 'dados-ilegiveis' && o.source === 'v2') {
    ok = keys === 'contentId,source,type' && isContentId(o.contentId)
  } else if (o.type === 'remocoes-retidas' || o.type === 'remocoes-retidas-mapas' || o.type === 'reducoes-retidas') {
    ok = keys === 'seq,type' && isSeq(o.seq)
    seq = o.seq as number
  } else if (o.type === 'falha-copia-v1') {
    ok = keys === 'contentId,reason,type' && isContentId(o.contentId) && isBackupReason(o.reason)
  }
  if (!ok) return null
  // tem de ser exatamente o JSON canônico
  const canon = `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${JSON.stringify(o[k] as Json)}`).join(',')}}`
  return canon === text ? { seq: ok && seq !== null ? seq : null } : null
}
