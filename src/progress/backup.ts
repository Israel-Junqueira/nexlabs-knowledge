import { validNoticeIdentity } from './classify.ts'
import { addItems } from './items.ts'
import { canonical, contentId, own, put } from './json.ts'
import type { BackupReason, Json, JsonObject } from './types.ts'

/** Resultado da tentativa de cópia da v1 numa carga (P13, TR10 a TR14). */
export type BackupOutcome =
  | { kind: 'none' }
  | { kind: 'done'; key: string }
  | { kind: 'failed'; reason: BackupReason; raw: string }

/** Nome normalizado de um erro de gravação (P13). */
export function reasonOf(err: unknown): BackupReason {
  const name = err && typeof err === 'object' && 'name' in err ? (err as { name: unknown }).name : null
  return name === 'QuotaExceededError' ? 'QuotaExceededError' : name === 'SecurityError' ? 'SecurityError' : 'outro'
}

const KNOWN: Record<string, string[]> = { 'not-needed': ['status'], done: ['at', 'key', 'status'], failed: ['reason', 'since', 'status'] }

/**
 * Troca o objeto `backup` (TR35, Dec-28): propriedades desconhecidas continuam; as conhecidas da variante
 * anterior que não pertencem à nova são descartadas; uma desconhecida com o nome de uma propriedade da nova
 * variante tem o valor anterior guardado em `displaced` antes de receber o novo.
 */
export function setBackup(env: JsonObject, next: Record<string, string>, now: string): void {
  const old = env.backup as JsonObject
  const oldKnown = KNOWN[old.status as string] ?? []
  const fresh: JsonObject = {}
  for (const k of Object.keys(old)) if (!oldKnown.includes(k)) put(fresh, k, old[k])
  const displaced: JsonObject[] = []
  for (const k of Object.keys(next)) {
    if (own(fresh, k)) displaced.push({ path: `backup.${k}`, reason: 'troca-de-variante', value: fresh[k] as Json })
    put(fresh, k, next[k])
  }
  if (canonical(fresh) === canonical(old)) return
  addItems(env, 'displaced', displaced, now)
  env.backup = fresh
}

/**
 * `contentId` de `falha-copia-v1` (F13, Dec-51, Dec-52): o primeiro da sequência que nenhum item
 * `falha-copia-v1` usa, ou que já é usado com o mesmo texto; identificadores reservados pelas identidades
 * fechadas sem item não estão livres.
 */
export function copyNoticeId(env: JsonObject, raw: string): string {
  const items = (env.notices as JsonObject[]).filter((n) => n.type === 'falha-copia-v1')
  const used = new Set(items.map((n) => n.contentId as string))
  const reserved = new Set<string>()
  for (const d of env.dismissedNotices as string[]) {
    // só uma identidade válida da seção 3.1 reserva um identificador (F13, Dec-52; M-4)
    if (validNoticeIdentity(d) === null) continue
    try {
      const o = JSON.parse(d)
      if (o && o.type === 'falha-copia-v1' && typeof o.contentId === 'string' && !used.has(o.contentId)) reserved.add(o.contentId)
    } catch {
      /* ignorada */
    }
  }
  const base = contentId(raw)
  for (let n = 1; ; n++) {
    const id = n === 1 ? base : `${base}-${n}`
    const same = items.filter((i) => i.contentId === id)
    if (same.some((i) => i.raw === raw)) return id
    if (same.length === 0 && !reserved.has(id)) return id
  }
}

/** Aplica o resultado da cópia ao envelope (TR9 a TR14, TR35, Dec-43, Dec-44). */
export function applyBackup(env: JsonObject, outcome: BackupOutcome, v1NonEmpty: boolean, now: string): void {
  const b = env.backup as JsonObject
  if (b.status === 'done') return
  if (outcome.kind === 'none') {
    if (!v1NonEmpty && b.status !== 'failed') setBackup(env, { status: 'not-needed' }, now)
    return
  }
  if (outcome.kind === 'done') {
    setBackup(env, { at: now, key: outcome.key, status: 'done' }, now)
    return
  }
  const since = b.status === 'failed' && b.reason === outcome.reason ? (b.since as string) : now
  setBackup(env, { reason: outcome.reason, since, status: 'failed' }, now)
  addItems(env, 'notices', [{ contentId: copyNoticeId(env, outcome.raw), raw: outcome.raw, reason: outcome.reason, type: 'falha-copia-v1' }], now)
}
