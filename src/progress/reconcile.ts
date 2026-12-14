import { classifyV1, LIMIT, validNoticeIdentity, type Recovery } from './classify.ts'
import { convert, rank, smallestKeyFor, smallestRawKeyFor, type Conversion, type LegacyMaps } from './convert.ts'
import { addItems, identity, listLengths, orderFresh } from './items.ts'
import { canonical, clone, contentId, own, put } from './json.ts'
import type { JsonObject, Mastery, MasteryOrNew, V1Status } from './types.ts'

/** A v1 lida numa carga. */
export interface V1Read {
  raw: string | null
  status: V1Status
  value: JsonObject | null
}

export function readV1(raw: string | null): V1Read {
  const c = classifyV1(raw)
  return { raw, status: c.status, value: c.value }
}

export interface ReconcileResult {
  env: JsonObject
  /** `limite-sequencia` (TR36 (a), Dec-47, Dec-48, Dec-54). */
  limitNotice: boolean
  /** A sincronização foi omitida no limite (TR36 (a)). */
  limitOmitted: boolean
  /** `dados-ilegiveis` da v1 só em memória no limite (Dec-48): o `contentId`. */
  memIllegibleV1: string | null
}

export function emptyEnvelope(seq: number, dismissed: readonly string[]): JsonObject {
  return {
    backup: { status: 'not-needed' },
    conflicts: [],
    dismissedNotices: [...dismissed],
    displaced: [],
    entries: {},
    heldRemovals: [],
    incorporated: [],
    notices: [],
    quarantine: [],
    state: 'complete',
    sync: { baseV1: {}, baseV2: {}, seq, v1Raw: null, v1Status: 'absent' },
    unmapped: [],
    version: 2,
  }
}

/** Número inicial da v2 refeita (P11, Dec-33, Dec-41, Dec-46). */
export function initialSeq(recovery: Recovery | null): number {
  if (!recovery || recovery.max === null) return 0
  return recovery.max >= LIMIT ? LIMIT : recovery.max + 1
}

const get = (o: JsonObject, k: string): MasteryOrNew => (own(o, k) ? (o[k] as Mastery) : 'new')

/**
 * Identificador de `quarantine` com a colisão e as reservas da F6 (Dec-56): o primeiro da sequência livre
 * ou já usado com o mesmo texto.
 */
export function quarantineId(env: JsonObject, raw: string): { id: string; exists: boolean } {
  const items = env.quarantine as JsonObject[]
  const used = new Set(items.map((q) => q.contentId as string))
  const reserved = new Set<string>()
  for (const d of env.dismissedNotices as string[]) {
    // só uma identidade válida da seção 3.1 reserva um identificador (F6, Dec-56; M-4)
    if (validNoticeIdentity(d) === null) continue
    try {
      const o = JSON.parse(d)
      if (o && o.type === 'dados-ilegiveis' && o.source === 'v1' && typeof o.contentId === 'string' && !used.has(o.contentId)) reserved.add(o.contentId)
    } catch {
      /* identidade inválida: ignorada */
    }
  }
  const base = contentId(raw)
  for (let n = 1; ; n++) {
    const id = n === 1 ? base : `${base}-${n}`
    const same = items.filter((q) => q.contentId === id)
    if (same.some((q) => q.raw === raw)) return { id, exists: true }
    if (same.length === 0 && !reserved.has(id)) return { id, exists: false }
  }
}

function recordUnreadable(env: JsonObject, raw: string, seq: number | null, now: string): string {
  const q = quarantineId(env, raw)
  if (!q.exists) addItems(env, 'quarantine', [{ contentId: q.id, raw, source: 'v1' }], now)
  if (seq !== null) addItems(env, 'notices', [{ contentId: q.id, seq, source: 'v1', type: 'dados-ilegiveis' }], now)
  return q.id
}

function recordReadable(env: JsonObject, conv: Conversion, now: string): void {
  addItems(env, 'unmapped', conv.unmapped.map((u) => ({ reason: u.reason, v1Key: u.v1Key, value: u.value })), now)
  addItems(env, 'conflicts', conv.merges.map((m) => ({ entryKey: m.entryKey, keptV1Key: m.keptV1Key, keptValue: m.keptValue, kind: 'merge', v1Key: m.v1Key, value: m.value })), now)
}

function copyMap(o: Record<string, unknown>): JsonObject {
  const r: JsonObject = {}
  for (const k of Object.keys(o)) put(r, k, o[k] as Mastery)
  return r
}

/** Migração inicial (P15, TR25 a TR27). */
export function migrate(v1: V1Read, maps: LegacyMaps, now: string, recovery: Recovery | null): ReconcileResult {
  const res = migrateOp(v1, maps, now, recovery)
  orderFresh(res.env, listLengths(null))
  return res
}

function migrateOp(v1: V1Read, maps: LegacyMaps, now: string, recovery: Recovery | null): ReconcileResult {
  const seq = initialSeq(recovery)
  const env = emptyEnvelope(seq, recovery ? recovery.dismissed : [])
  const atLimit = recovery !== null && recovery.max !== null && recovery.max >= LIMIT
  let memIllegibleV1: string | null = null
  const sync = env.sync as JsonObject
  if (v1.status === 'readable') {
    const conv = convert(v1.value!, maps)
    env.entries = copyMap(conv.converted)
    recordReadable(env, conv, now)
    sync.baseV1 = copyMap(conv.converted)
    sync.baseV2 = copyMap(conv.converted)
  } else if (v1.status === 'unreadable') {
    const id = recordUnreadable(env, v1.raw!, atLimit ? null : seq, now)
    if (atLimit) memIllegibleV1 = id
  }
  sync.v1Raw = v1.raw
  sync.v1Status = v1.status
  return { env, limitNotice: false, limitOmitted: false, memIllegibleV1 }
}

interface Effects {
  entries: JsonObject
  fresh: { incorporated: JsonObject[]; conflicts: JsonObject[]; heldRemovals: JsonObject[]; notices: JsonObject[] }
  entriesChanged: boolean
}

/** Sincronização de uma v1 legível (P16, P17, TR29, TR32, TR33). */
function syncLegible(env: JsonObject, conv: Conversion, mapsC: JsonObject | null, prevRawKeys: string[], seq: number, maps: LegacyMaps): Effects {
  const sync = env.sync as JsonObject
  const prevStatus = sync.v1Status as V1Status
  const prevLegible = prevStatus === 'readable' || prevStatus === 'empty'
  const entries = copyMap(env.entries as JsonObject)
  const baseV1 = sync.baseV1 as JsonObject
  const baseV2 = sync.baseV2 as JsonObject
  const fresh: Effects['fresh'] = { incorporated: [], conflicts: [], heldRemovals: [], notices: [] }
  let entriesChanged = false

  // TR33, passo 2: efeitos dos mapas (baseV1 comparada com C). Nenhum valor de entries muda.
  let mapItems = 0
  let b1: JsonObject = baseV1
  if (prevLegible && mapsC) {
    for (const s of union(baseV1, mapsC)) {
      const bv = get(baseV1, s)
      const cv = get(mapsC, s)
      const ev = get(entries, s)
      const v1Key = smallestRawKeyFor(s, prevRawKeys, maps)
      if (own(baseV1, s) && !own(mapsC, s)) {
        if (ev !== 'new') {
          fresh.heldRemovals.push({ b1: bv, cause: 'mapas', entryKey: s, seq, v1Key, v2: ev })
          mapItems++
        }
      } else if (own(mapsC, s) && bv !== cv && cv !== ev) {
        fresh.conflicts.push({ b1: bv, entryKey: s, kind: 'mapas', seq, v1: cv, v1Key, v2: ev })
        mapItems++
      }
    }
    b1 = mapsC
  }

  // Passo 3 (ou P16/P17 sem mudança dos mapas): efeitos da v1.
  const conv1 = conv.converted
  const mode = !prevLegible ? 'discontinuity' : Object.keys(conv1).length === 0 && Object.keys(b1).length > 0 ? 'emptying' : 'continuity'
  const cause = mode === 'discontinuity' ? 'indeterminada' : 'v1'
  let held = 0
  let reductions = 0
  for (const s of union(b1, conv1)) {
    const inConv = own(conv1, s)
    const b1v = get(b1, s)
    const v1v = get(conv1, s)
    const b2v = get(baseV2, s)
    const v2v = get(entries, s)
    const v1Key = inConv ? conv.keptKey.get(s)! : smallestKeyFor(s, maps)
    if (mode !== 'continuity' && !inConv) {
      if (v2v !== 'new') {
        fresh.heldRemovals.push({ b1: b1v, cause, entryKey: s, seq, v1Key, v2: v2v })
        held++
      }
      continue
    }
    if (v1v === b1v || v1v === v2v) continue
    if (v2v === b2v) {
      if (mode === 'discontinuity' && rank(v1v) < rank(v2v)) {
        fresh.conflicts.push({ b1: b1v, entryKey: s, kind: 'reducao', seq, v1: v1v, v1Key, v2: v2v })
        reductions++
        continue
      }
      if (v1v === 'new') delete entries[s]
      else put(entries, s, v1v)
      entriesChanged = true
      fresh.incorporated.push({ entryKey: s, from: v2v, seq, to: v1v, v1Key })
    } else {
      fresh.conflicts.push({ b1: b1v, b2: b2v, entryKey: s, kind: 'sync', seq, v1: v1v, v1Key, v2: v2v })
    }
  }
  if (mapItems > 0) fresh.notices.push({ seq, type: 'remocoes-retidas-mapas' })
  if (held > 0) fresh.notices.push({ seq, type: 'remocoes-retidas' })
  if (reductions > 0) fresh.notices.push({ seq, type: 'reducoes-retidas' })
  return { entries, fresh, entriesChanged }
}

function union(a: JsonObject, b: JsonObject): string[] {
  const s = new Set([...Object.keys(a), ...Object.keys(b)])
  return [...s]
}

/**
 * Reconciliação de uma v2 válida com a v1 lida (P11 passo 4, P16, P17, TR28 a TR33, TR36 (a)).
 * Devolve um envelope novo; o de entrada não é alterado.
 */
export function reconcile(input: JsonObject, v1: V1Read, maps: LegacyMaps, now: string): ReconcileResult {
  const res = reconcileOp(input, v1, maps, now)
  orderFresh(res.env, listLengths(input))
  return res
}

function reconcileOp(input: JsonObject, v1: V1Read, maps: LegacyMaps, now: string): ReconcileResult {
  const env = clone(input)
  const sync = env.sync as JsonObject
  const prevStatus = sync.v1Status as V1Status
  const prevLegible = prevStatus === 'readable' || prevStatus === 'empty'
  const textChanged = v1.raw !== sync.v1Raw
  const curLegible = v1.status === 'readable' || v1.status === 'empty'
  let mapsC: JsonObject | null = null
  let prevRawKeys: string[] = []
  if (prevLegible && curLegible) {
    const prev = classifyV1(sync.v1Raw as string | null)
    if (prev.value) {
      prevRawKeys = Object.keys(prev.value)
      const c = copyMap(convert(prev.value, maps).converted)
      if (canonical(c) !== canonical(sync.baseV1)) mapsC = c
    } else if (Object.keys(sync.baseV1 as JsonObject).length > 0) mapsC = {}
  }
  const none: ReconcileResult = { env, limitNotice: false, limitOmitted: false, memIllegibleV1: null }
  if (!textChanged && !mapsC) return none

  const atLimit = (sync.seq as number) >= LIMIT
  const seq = atLimit ? LIMIT + 1 : (sync.seq as number) + 1

  if (v1.status === 'absent') {
    if (atLimit) return { ...none, limitOmitted: true }
    sync.seq = seq
    sync.v1Raw = null
    sync.v1Status = 'absent'
    return none
  }
  if (v1.status === 'unreadable') {
    if (atLimit) {
      const id = recordUnreadable(env, v1.raw!, null, now)
      return { env, limitNotice: false, limitOmitted: true, memIllegibleV1: id }
    }
    recordUnreadable(env, v1.raw!, seq, now)
    sync.seq = seq
    sync.v1Raw = v1.raw
    sync.v1Status = 'unreadable'
    return none
  }

  // v1 legível
  const conv = convert(v1.value!, maps)
  recordReadable(env, conv, now)
  const eff = syncLegible(env, conv, mapsC, prevRawKeys, seq, maps)
  const numbered = eff.fresh.incorporated.length + eff.fresh.conflicts.length + eff.fresh.heldRemovals.length + eff.fresh.notices.length
  if (atLimit) {
    // TR36 (a): nada que dependa de número é aplicado; o aviso só com efeito real (Dec-54).
    return { env, limitNotice: numbered > 0 || eff.entriesChanged, limitOmitted: true, memIllegibleV1: null }
  }
  env.entries = eff.entries
  addItems(env, 'incorporated', eff.fresh.incorporated, now)
  addItems(env, 'conflicts', eff.fresh.conflicts, now)
  addItems(env, 'heldRemovals', eff.fresh.heldRemovals, now)
  addItems(env, 'notices', eff.fresh.notices, now)
  sync.seq = seq
  sync.baseV1 = copyMap(conv.converted)
  sync.baseV2 = copyMap(eff.entries)
  sync.v1Raw = v1.raw
  sync.v1Status = v1.status
  return none
}

/** Identidade de um item, exposta para os testes e para os avisos. */
export { identity }
