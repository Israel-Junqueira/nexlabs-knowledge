import { applyBackup, copyNoticeId, reasonOf, type BackupOutcome } from './backup.ts'
import { classifyV2, isDate, isEntryKey, isValidEnvelope, validNoticeIdentity, KEY_V1, KEY_V2, LIMIT, LISTS, PREFIX_BACKUP, PREFIX_CORRUPT, PREFIX_HELD_V1E, type Recovery } from './classify.ts'
import { buildMaps, type LegacyMaps } from './convert.ts'
import { encodeHeldName } from './held-name.ts'
import { addDismissed, addItems, identity, listLengths, orderFresh } from './items.ts'
import { canonical, clone, contentId, put } from './json.ts'
import { NOTICE_ORDER, visibleNotices } from './notices.ts'
import { migrate, readV1, reconcile, type ReconcileResult, type V1Read } from './reconcile.ts'
import type { JsonObject, MasteryOrNew, NoticeType, ProgressModule, ProgressStorage } from './types.ts'

/** Operações do protocolo (P10). */
export type Op = { kind: 'load' } | { kind: 'status'; entryKey: string; value: MasteryOrNew } | { kind: 'dismiss'; ids: string[] }

export type Mode = 'normal' | 'future' | 'read-fail' | 'mem-corrupt'

/** Estado da sessão de uma aba. A 5.1b guarda um objeto destes no `store.tsx`. */
export interface Session {
  storage: ProgressStorage
  maps: LegacyMaps
  mode: Mode
  /** Envelope em memória, com a fila aplicada: fonte da visão. Na versão futura, só `entries`. */
  env: JsonObject
  queue: Op[]
  writeFailed: boolean
  readFailNotice: boolean
  limitNotice: boolean
  heldNotice: boolean
  /** `dados-ilegiveis` só em memória (limite, ou v2 ilegível sem gravação): identidades. */
  memIllegible: string[]
  /** Tipos só em memória fechados na sessão, e identidades só em memória fechadas. */
  closedTypes: Set<NoticeType>
  closedIds: Set<string>
  /** Para `falha-copia-v1` (Dec-25, Dec-36, Dec-43, Dec-45). */
  copyAttempted: boolean
  copyExhausted: boolean
  v1RawLoaded: string | null
  /** Registro das gravações feitas, para inspeção (não afeta o comportamento). */
  log: string[]
}

class ReadError extends Error {
  /** Resultado de G3 já comprovado antes da exceção (exceção na gravação, TR11/TR13). */
  outcome: BackupOutcome | null = null
}

/**
 * Condições comprovadas numa carga ou carga refeita antes de uma exceção de leitura (decisão do Israel de
 * 2026-12-14, item 2): avisos novos só com a condição comprovada; nada inventado quando a exceção impede a
 * determinação do estado atual.
 */
interface Proven {
  /** `contentId` da v2 lida e classificada ilegível (a cópia `corrupt` pode não ter sido conferida). */
  v2: string | null
  /** Resultado da cópia da v1 (G3), com o texto e o esgotamento das chaves. */
  copy: { outcome: BackupOutcome; raw: string; exhausted: boolean } | null
}

/** G3 com o registro do resultado comprovado, inclusive quando a leitura de volta lança exceção. */
function attemptBackupProven(s: Session, slots: BackupSlots, proven: Proven): BackupOutcome {
  s.copyAttempted = true
  try {
    const outcome = attemptBackup(s, slots)
    proven.copy = { outcome, raw: slots.raw, exhausted: s.copyExhausted }
    return outcome
  } catch (e) {
    if (e instanceof ReadError && e.outcome) proven.copy = { outcome: e.outcome, raw: slots.raw, exhausted: false }
    throw e
  }
}

function read(s: Session, key: string): string | null {
  try {
    return s.storage.getItem(key)
  } catch {
    throw new ReadError(key)
  }
}

function readNames(s: Session): string[] {
  try {
    const n = s.storage.length
    const out: string[] = []
    for (let i = 0; i < n; i++) {
      const k = s.storage.key(i)
      if (k !== null) out.push(k)
    }
    return out
  } catch {
    throw new ReadError('names')
  }
}

function write(s: Session, key: string, value: string): unknown {
  s.log.push(key)
  try {
    s.storage.setItem(key, value)
    return null
  } catch (e) {
    return e ?? new Error('setItem')
  }
}

const v1NonEmpty = (v: V1Read | null) => !!v && (v.status === 'readable' || v.status === 'unreadable')

// ---------------------------------------------------------------- leituras e cópias

interface CorruptSlot {
  key: string
  id: string
  exists: boolean
}

/** Chaves `corrupt` necessárias (P21): a primeira livre ou com o mesmo texto. */
function findCorruptSlot(s: Session, raw: string): CorruptSlot {
  const base = contentId(raw)
  for (let n = 1; ; n++) {
    const id = n === 1 ? base : `${base}-${n}`
    const key = PREFIX_CORRUPT + id
    const v = read(s, key)
    if (v === raw) return { key, id, exists: true }
    if (v === null) return { key, id, exists: false }
  }
}

/** G1: cópia `corrupt` e leitura de volta. `true` se conferida. Exceção na leitura de volta: ReadError. */
function writeCorrupt(s: Session, slot: CorruptSlot, raw: string): boolean {
  if (slot.exists) return true
  if (write(s, slot.key, raw) !== null) return false
  return read(s, slot.key) === raw
}

interface BackupSlots {
  raw: string
  vals: (string | null)[]
}

const backupKeys = (raw: string) => {
  const id = contentId(raw)
  return [PREFIX_BACKUP + id, `${PREFIX_BACKUP}${id}-2`, `${PREFIX_BACKUP}${id}-3`]
}

function readBackupSlots(s: Session, raw: string): BackupSlots {
  return { raw, vals: backupKeys(raw).map((k) => read(s, k)) }
}

/** G3: tentativa da cópia da v1 (TR10, TR11, TR13). Exceção na leitura de volta: ReadError. */
function attemptBackup(s: Session, slots: BackupSlots): BackupOutcome {
  const keys = backupKeys(slots.raw)
  const found = slots.vals.findIndex((v) => v === slots.raw)
  if (found >= 0) {
    s.copyExhausted = false
    return { kind: 'done', key: keys[found] }
  }
  const free = slots.vals.findIndex((v) => v === null)
  if (free < 0) {
    s.copyExhausted = true
    return { kind: 'failed', reason: 'leitura-divergente', raw: slots.raw }
  }
  const err = write(s, keys[free], slots.raw)
  let back: string | null
  try {
    back = read(s, keys[free])
  } catch (e) {
    // TR11/TR13: com exceção na gravação, a falha já está comprovada antes da leitura de volta.
    if (err !== null && e instanceof ReadError) e.outcome = { kind: 'failed', reason: reasonOf(err), raw: slots.raw }
    throw e
  }
  if (err === null && back === slots.raw) {
    s.copyExhausted = false
    return { kind: 'done', key: keys[free] }
  }
  // TR11/TR13: exceção na gravação é falha, mesmo que a leitura de volta encontre o texto (gravado, por exemplo,
  // por outra aba); a chave vale como cópia numa carga futura (TR10). Dec-36, Dec-43: depois da tentativa, as três
  // chaves existem e nenhuma tem o texto.
  s.copyExhausted = back !== slots.raw && slots.vals.every((v, i) => (i === free ? back !== null : v !== null))
  return { kind: 'failed', reason: err !== null ? reasonOf(err) : 'leitura-divergente', raw: slots.raw }
}

interface HeldPlan {
  name: string
  state: 'exists' | 'divergent' | 'absent'
}

/** F14, passos 1 a 3 (nas leituras da carga). */
function readHeld(s: Session, raw: string): HeldPlan {
  const name = PREFIX_HELD_V1E + encodeHeldName(raw)
  const names = readNames(s)
  const v = read(s, name)
  if (v === null) return { name, state: 'absent' }
  if (names.includes(name)) return { name, state: 'exists' }
  return { name, state: readNames(s).includes(name) ? 'exists' : 'divergent' }
}

/**
 * F14, passos 4 a 6 (G2), e a regra do aviso (P23, Dec-68 a Dec-73, Dec-77, Dec-85). Devolve o novo valor de
 * `falha-preservacao-v1`. Exceção na leitura de volta: entra no modo de falha de leitura (ReadError).
 */
function attemptHeld(s: Session, plan: HeldPlan, effect: boolean): boolean {
  if (plan.state !== 'absent') return false
  const err = write(s, plan.name, '')
  let v: string | null
  try {
    readNames(s)
    v = read(s, plan.name)
  } catch (e) {
    // Dec-68, Dec-70: falha comprovada e efeito real; Dec-71: gravação sem exceção, sem confirmação.
    s.heldNotice = err !== null && effect
    throw e
  }
  if (v === null) return effect
  return false
}

// ---------------------------------------------------------------- carga

interface LoadReads {
  v1: V1Read | null
  v1Failed: boolean
  v2Raw: string | null
  v2Failed: boolean
  v2: ReturnType<typeof classifyV2> | null
}

function heldConditions(r: { v1: V1Read | null; v2: ReturnType<typeof classifyV2> | null }): boolean {
  if (!r.v2 || r.v2.kind !== 'valid' || !r.v1 || r.v1.status !== 'readable') return false
  const sync = r.v2.env.sync as JsonObject
  return (sync.seq as number) >= LIMIT && r.v1.raw !== sync.v1Raw
}

/** Visão calculada em memória numa carga em modo de falha de leitura (tabela "Falha de leitura"). */
function readFailView(s: Session, r: LoadReads, now: string): JsonObject {
  const empty = migrate({ raw: null, status: 'absent', value: null }, s.maps, now, null).env
  if (r.v1Failed && r.v2Failed) return empty
  if (r.v1Failed) {
    if (r.v2 && r.v2.kind === 'valid') return clone(r.v2.env)
    if (r.v2 && r.v2.kind === 'invalid') s.memIllegible.push(canonical({ contentId: contentId(r.v2Raw!), source: 'v2', type: 'dados-ilegiveis' }))
    return empty
  }
  if (r.v2Failed) return migrate(r.v1!, s.maps, now, null).env
  // só chaves de cópia, `corrupt`, nomes ou `held-v1e`
  if (r.v2 && r.v2.kind === 'valid') return applyReconcile(s, reconcile(r.v2.env, r.v1!, s.maps, now))
  if (r.v2 && r.v2.kind === 'invalid') s.memIllegible.push(canonical({ contentId: contentId(r.v2Raw!), source: 'v2', type: 'dados-ilegiveis' }))
  return migrate(r.v1!, s.maps, now, null).env
}

function applyReconcile(s: Session, res: ReconcileResult): JsonObject {
  s.limitNotice = res.limitNotice
  if (res.memIllegibleV1) s.memIllegible.push(canonical({ contentId: res.memIllegibleV1, source: 'v1', type: 'dados-ilegiveis' }))
  return res.env
}

function enterReadFail(s: Session): void {
  s.mode = 'read-fail'
  s.readFailNotice = true
  s.writeFailed = false
}

/**
 * Carga do app (P11), antes do primeiro render. `now` tem de estar no formato de `toISOString` (seção 3.1): fora
 * dele, lança `TypeError` antes de qualquer leitura ou gravação, porque todo item criado levaria esse horário e
 * nenhum envelope seria válido na W3 (item 4 da terceira rodada).
 */
export function load(storage: ProgressStorage, modules: readonly ProgressModule[], now: string): Session {
  if (!isDate(now)) throw new TypeError('now fora do formato de toISOString')
  const s: Session = {
    storage,
    maps: buildMaps(modules),
    mode: 'normal',
    env: {},
    queue: [],
    writeFailed: false,
    readFailNotice: false,
    limitNotice: false,
    heldNotice: false,
    memIllegible: [],
    closedTypes: new Set(),
    closedIds: new Set(),
    copyAttempted: false,
    copyExhausted: false,
    v1RawLoaded: null,
    log: [],
  }
  const r: LoadReads = { v1: null, v1Failed: false, v2Raw: null, v2Failed: false, v2: null }
  try {
    r.v1 = readV1(read(s, KEY_V1))
  } catch (e) {
    if (!(e instanceof ReadError)) throw e
    r.v1Failed = true
  }
  try {
    r.v2Raw = read(s, KEY_V2)
    r.v2 = classifyV2(r.v2Raw)
  } catch (e) {
    if (!(e instanceof ReadError)) throw e
    r.v2Failed = true
  }
  // TR3: a versão futura tem precedência (Dec-14, Dec-21).
  if (r.v2 && r.v2.kind === 'future') {
    s.mode = 'future'
    s.env = { entries: r.v2.entries ?? {} }
    return s
  }
  s.v1RawLoaded = r.v1 ? r.v1.raw : null
  if (r.v1Failed || r.v2Failed) {
    enterReadFail(s)
    s.env = readFailView(s, r, now)
    return s
  }
  // Demais leituras da carga (L), antes de qualquer gravação (Dec-86).
  let slots: BackupSlots | null = null
  let corrupt: CorruptSlot | null = null
  let held: HeldPlan | null = null
  const needBackup = v1NonEmpty(r.v1) && !(r.v2!.kind === 'valid' && (r.v2!.env.backup as JsonObject).status === 'done')
  try {
    if (needBackup) slots = readBackupSlots(s, r.v1!.raw!)
    if (r.v2!.kind === 'invalid') corrupt = findCorruptSlot(s, r.v2Raw!)
    if (heldConditions(r)) held = readHeld(s, r.v1!.raw!)
  } catch (e) {
    if (!(e instanceof ReadError)) throw e
    enterReadFail(s)
    s.env = readFailView(s, r, now)
    return s
  }
  runLoad(s, r, { slots, corrupt, held }, now)
  return s
}

interface LoadPlan {
  slots: BackupSlots | null
  corrupt: CorruptSlot | null
  held: HeldPlan | null
}

/** G1 a G5 da carga (ordem normativa, Dec-86). */
function runLoad(s: Session, r: LoadReads, plan: LoadPlan, now: string): void {
  let recovery: Recovery | null = null
  let v2Notice: string | null = null
  let pre: ReconcileResult | null = null
  let computed = false
  let outcome: BackupOutcome = { kind: 'none' }
  const proven: Proven = { v2: null, copy: null }
  try {
    // G1
    if (plan.corrupt) {
      proven.v2 = plan.corrupt.id
      const ok = writeCorrupt(s, plan.corrupt, r.v2Raw!)
      if (ok && r.v2!.kind === 'invalid') {
        recovery = r.v2!.recovery
        v2Notice = plan.corrupt.id
      } else {
        // TR8: modo só memória; a cópia da v1 continua (N15).
        let outcome: BackupOutcome = { kind: 'none' }
        if (plan.slots) outcome = attemptBackupProven(s, plan.slots, proven)
        memCorrupt(s, r, plan.corrupt.id, outcome, now)
        return
      }
    }
    // Reconciliação calculada antes, para o efeito real do limite (Dec-54).
    pre = r.v2!.kind === 'valid' ? reconcile(r.v2!.env, r.v1!, s.maps, now) : null
    // G2
    if (plan.held) s.heldNotice = attemptHeld(s, plan.held, pre !== null && pre.limitNotice)
    // G3
    if (plan.slots) outcome = attemptBackupProven(s, plan.slots, proven)
    // C: W1 (com a TR15: v2 mudada de classe desde L), W2, W3; G4, G5
    const raw = read(s, KEY_V2)
    let start: JsonObject | null = r.v2!.kind === 'valid' ? r.v2!.env : null
    if (raw !== r.v2Raw) {
      const c = classifyV2(raw)
      if (c.kind === 'future') {
        s.mode = 'future'
        s.writeFailed = false
        s.env = { entries: c.entries ?? {} }
        return
      }
      if (c.kind === 'invalid') {
        // P21: uma v2 ilegível só é sobrescrita depois da cópia conferida (TR15 → TR7 ou TR8).
        proven.v2 = contentId(raw!)
        const slot = findCorruptSlot(s, raw!)
        proven.v2 = slot.id
        if (!writeCorrupt(s, slot, raw!)) {
          memCorrupt(s, r, slot.id, outcome, now)
          return
        }
        recovery = c.recovery
        v2Notice = slot.id
        start = null
      } else start = c.kind === 'valid' ? c.env : null // ausente: migração (TR15 → TR4)
    }
    let res: ReconcileResult
    if (start) res = reconcile(clone(start), r.v1!, s.maps, now)
    else res = migrate(r.v1!, s.maps, now, recovery)
    const env = applyReconcile(s, res)
    if (v2Notice) addItems(env, 'notices', [{ contentId: v2Notice, source: 'v2', type: 'dados-ilegiveis' }], now)
    applyBackup(env, outcome, v1NonEmpty(r.v1), now)
    orderFresh(env, listLengths(start)) // F11: a carga é uma operação
    s.env = env
    computed = true
    finishWrite(s, start, env, { kind: 'load' })
  } catch (e) {
    if (!(e instanceof ReadError)) throw e
    enterReadFail(s)
    // TR34 na carga. Com o envelope já calculado (exceção numa leitura de volta da W4 ou da W5), a visão é ele,
    // com os avisos da carga (M-2: interpretação conservadora, nada some da tela). Antes disso, a reconciliação
    // calculada em memória, da v2 válida ou da recuperação, com os avisos cuja condição já foi comprovada
    // (item 2): a v2 ilegível (item, se a cópia foi conferida; senão em memória, como na tabela "Falha de
    // leitura") e o resultado da cópia da v1.
    if (computed) return
    const base = r.v2!.kind === 'valid' ? r.v2!.env : null
    const view = applyReconcile(s, pre ?? migrate(r.v1!, s.maps, now, recovery))
    if (v2Notice) addItems(view, 'notices', [{ contentId: v2Notice, source: 'v2', type: 'dados-ilegiveis' }], now)
    else if (proven.v2) addMemIllegible(s, canonical({ contentId: proven.v2, source: 'v2', type: 'dados-ilegiveis' }))
    if (proven.copy) {
      s.copyExhausted = proven.copy.exhausted
      applyBackup(view, proven.copy.outcome, v1NonEmpty(r.v1), now)
    }
    orderFresh(view, listLengths(base))
    s.env = view
  }
}

/** TR8: cópia `corrupt` falhou. Modo só memória, visão da migração da v1, carga na fila (N11, N15). */
function memCorrupt(s: Session, r: LoadReads, id: string, outcome: BackupOutcome, now: string): void {
  s.mode = 'mem-corrupt'
  s.writeFailed = true
  addMemIllegible(s, canonical({ contentId: id, source: 'v2', type: 'dados-ilegiveis' }))
  s.env = applyReconcile(s, migrate(r.v1!, s.maps, now, null))
  applyBackup(s.env, outcome, v1NonEmpty(r.v1), now)
  orderFresh(s.env, listLengths(null))
  s.queue = [{ kind: 'load' }]
}

function addMemIllegible(s: Session, id: string): void {
  if (!s.memIllegible.includes(id)) s.memIllegible.push(id)
}

/** W3 a W5 (P10, P12, N14). */
function finishWrite(s: Session, start: JsonObject | null, env: JsonObject, op: Op): void {
  // W3
  if (!isValidEnvelope({ ...env, state: 'complete' }) || (start && !preserved(start, env))) return fail(s, op)
  const body = (e: JsonObject) => canonical({ ...e, state: null })
  if (start && body(start) === body(env)) {
    if (start.state === 'complete') return succeed(s, env)
    writeState(s, env, 'complete', op)
    return
  }
  if (!writeState(s, env, 'written', op)) return
  writeState(s, env, 'complete', op)
}

function writeState(s: Session, env: JsonObject, state: 'written' | 'complete', op: Op): boolean {
  const text = canonical({ ...env, state })
  if (write(s, KEY_V2, text) !== null) {
    fail(s, op)
    return false
  }
  if (read(s, KEY_V2) !== text) {
    fail(s, op)
    return false
  }
  if (state === 'complete') succeed(s, { ...env, state })
  return true
}

function succeed(s: Session, env: JsonObject): void {
  s.env = env
  s.queue = []
  s.writeFailed = false
  s.closedTypes.delete('falha-gravacao-v2')
  s.mode = 'normal'
}

function fail(s: Session, op: Op): void {
  if (!s.queue.includes(op)) s.queue.push(op)
  s.writeFailed = true
}

/** Nenhum item do estado de partida se perdeu (P12). */
function preserved(start: JsonObject, env: JsonObject): boolean {
  for (const l of LISTS) {
    const ids = new Set((env[l] as JsonObject[]).map((i) => identity(l, i)))
    if (!(start[l] as JsonObject[]).every((i) => ids.has(identity(l, i)))) return false
  }
  const d = new Set(env.dismissedNotices as string[])
  return (start.dismissedNotices as string[]).every((x) => d.has(x))
}

// ---------------------------------------------------------------- operações da sessão

function applyMemory(env: JsonObject, op: Op): void {
  if (op.kind === 'status') {
    const entries = (env.entries ?? (env.entries = {})) as JsonObject
    if (op.value === 'new') delete entries[op.entryKey]
    else put(entries, op.entryKey, op.value)
  } else if (op.kind === 'dismiss' && Array.isArray(env.dismissedNotices)) addDismissed(env, op.ids)
}

/** Carga refeita pela fila (TR16): relê a v1, as chaves de cópia e, no limite, a chave `held-v1e`. */
function redoLoad(s: Session, env: JsonObject | null, recovery: Recovery | null, now: string, proven: Proven): JsonObject {
  const v1 = readV1(read(s, KEY_V1))
  s.v1RawLoaded = v1.raw
  const needBackup = v1NonEmpty(v1) && !(env && (env.backup as JsonObject).status === 'done')
  const slots = needBackup ? readBackupSlots(s, v1.raw!) : null
  const v2 = env ? ({ kind: 'valid', env } as const) : null
  let pre: ReconcileResult | null = null
  if (env && heldConditions({ v1, v2 })) {
    pre = reconcile(env, v1, s.maps, now)
    const plan = readHeld(s, v1.raw!)
    s.heldNotice = attemptHeld(s, plan, pre.limitNotice)
  }
  let outcome: BackupOutcome = { kind: 'none' }
  if (slots) outcome = attemptBackupProven(s, slots, proven)
  s.limitNotice = false
  s.memIllegible = s.memIllegible.filter((i) => !i.includes('"source":"v1"'))
  const res = env ? reconcile(env, v1, s.maps, now) : migrate(v1, s.maps, now, recovery)
  const out = applyReconcile(s, res)
  applyBackup(out, outcome, v1NonEmpty(v1), now)
  return out
}

/** Executa uma operação de status ou fechamento (P10, P12, TR15 a TR21, TR34). */
function runOp(s: Session, op: Op, now: string): void {
  if (s.mode === 'future' || s.mode === 'read-fail') {
    applyMemory(s.env, op)
    return
  }
  // I-2: o estado de avisos ligado à carga refeita só muda se ela terminar; numa exceção de leitura (TR34)
  // a visão continua a da aba, com os avisos já visíveis (`falha-preservacao-v1` segue a própria regra).
  const saved = {
    env: s.env,
    v1RawLoaded: s.v1RawLoaded,
    copyAttempted: s.copyAttempted,
    copyExhausted: s.copyExhausted,
    limitNotice: s.limitNotice,
    memIllegible: [...s.memIllegible],
  }
  const proven: Proven = { v2: null, copy: null }
  /** W1 releu a v2 e confirmou que ela não é ilegível (válida ou ausente): prevalece sobre avisos anteriores. */
  let w1Confirmed = false
  /** Carga refeita já calculada (W2), com o estado de partida: o que ela comprovou vale se a W4 ou a W5 lançar. */
  let provenLoad: { env: JsonObject; start: JsonObject | null; limitNotice: boolean; memV1: string[] } | null = null
  try {
    // W1 (TR15)
    const raw = read(s, KEY_V2)
    const c = classifyV2(raw)
    if (c.kind === 'future') {
      s.mode = 'future'
      s.writeFailed = false
      applyMemory(s.env, op)
      return
    }
    let start: JsonObject | null = null
    let recovery: Recovery | null = null
    let v2Notice: string | null = null
    if (c.kind === 'invalid') {
      proven.v2 = contentId(raw!)
      const slot = findCorruptSlot(s, raw!)
      proven.v2 = slot.id
      if (!writeCorrupt(s, slot, raw!)) {
        // TR15 → TR8: modo só memória, com `dados-ilegiveis` da v2 e `falha-gravacao-v2` (I-3).
        s.mode = 'mem-corrupt'
        addMemIllegible(s, canonical({ contentId: slot.id, source: 'v2', type: 'dados-ilegiveis' }))
        applyMemory(s.env, op)
        fail(s, op)
        return
      }
      recovery = c.recovery
      v2Notice = slot.id
      s.memIllegible = s.memIllegible.filter((i) => !i.includes('"source":"v2"'))
    } else if (c.kind === 'valid') {
      start = c.env
      // a v2 relida é válida: o aviso da v2 só em memória deixa de valer; o que houver vem dos itens dela (I-4)
      s.memIllegible = s.memIllegible.filter((i) => !i.includes('"source":"v2"'))
    } else {
      // v2 ausente (TR15 → TR4): o texto ilegível que o aviso em memória dizia preservado não existe mais.
      s.memIllegible = s.memIllegible.filter((i) => !i.includes('"source":"v2"'))
    }
    w1Confirmed = c.kind !== 'invalid'
    let ops = [...s.queue, op]
    if (start === null && ops[0].kind !== 'load') ops = [{ kind: 'load' }, ...ops]
    // W2
    let env: JsonObject | null = start ? clone(start) : null
    for (const o of ops) {
      if (o.kind === 'load') {
        const base = listLengths(env)
        env = redoLoad(s, env, recovery, now, proven)
        if (v2Notice) addItems(env, 'notices', [{ contentId: v2Notice, source: 'v2', type: 'dados-ilegiveis' }], now)
        orderFresh(env, base) // F11: a carga refeita é uma operação
      } else {
        if (!env) env = redoLoad(s, null, recovery, now, proven)
        applyMemory(env, o)
      }
    }
    s.env = env!
    provenLoad = { env: env!, start, limitNotice: s.limitNotice, memV1: s.memIllegible.filter((i) => i.includes('"source":"v1"')) }
    s.queue = ops.filter((o) => o !== op)
    s.mode = 'normal'
    finishWrite(s, start, env!, op)
    if (s.writeFailed && !s.queue.includes(op)) s.queue.push(op)
  } catch (e) {
    if (!(e instanceof ReadError)) throw e
    // TR34: a visão continua a da aba, com a fila e a operação aplicadas em memória, e os avisos já visíveis
    // continuam (I-2). Item 2: um aviso novo só entra se a condição dele já foi comprovada antes da exceção.
    Object.assign(s, saved)
    // Decisão de 2026-12-14 (achado 2 da terceira auditoria): a confirmação da W1 prevalece. Com a v2 relida válida
    // ou ausente, o aviso em memória de uma v2 ilegível já foi desmentido e não volta.
    if (w1Confirmed) s.memIllegible = s.memIllegible.filter((i) => !i.includes('"source":"v2"'))
    // Achado 1: o que a carga refeita já calculou (W2) e comprovou — avisos da v1, retenções, limite — vale, como
    // na primeira carga (M-2). Só os itens criados por ela (ausentes do estado de partida) entram na visão da aba.
    if (provenLoad) {
      s.limitNotice = provenLoad.limitNotice
      for (const i of provenLoad.memV1) addMemIllegible(s, i)
      const view = s.env
      const base = listLengths(view)
      for (const l of LISTS) {
        const have = new Set(((view[l] as JsonObject[]) ?? []).map((i) => identity(l, i)))
        const old = new Set((provenLoad.start ? (provenLoad.start[l] as JsonObject[]) : []).map((i) => identity(l, i)))
        for (const it of (provenLoad.env[l] as JsonObject[]) ?? []) {
          const id = identity(l, it)
          if (have.has(id) || old.has(id)) continue
          if (!Array.isArray(view[l])) view[l] = []
          ;(view[l] as JsonObject[]).push(clone(it))
          have.add(id)
        }
      }
      orderFresh(view, base)
    }
    const before = visibleNotices(s)
    const shown = (type: NoticeType) => before.some((n) => n.type === type)
    enterReadFail(s)
    applyMemory(s.env, op)
    if (proven.v2) {
      const id = canonical({ contentId: proven.v2, source: 'v2', type: 'dados-ilegiveis' })
      if (!before.some((n) => n.ids.includes(id))) addMemIllegible(s, id)
    }
    if (proven.copy && proven.copy.outcome.kind === 'failed' && !shown('falha-copia-v1')) {
      s.env = clone(s.env)
      applyBackup(s.env, proven.copy.outcome, true, now)
      orderFresh(s.env, listLengths(saved.env.notices ? saved.env : null))
      s.copyAttempted = true
      s.v1RawLoaded = proven.copy.raw
      s.copyExhausted = proven.copy.exhausted
    }
  }
}

/**
 * Muda o status de `sujeito@módulo` (ação `mastery`, P5). Item 4 da terceira rodada: uma entrada fora dos formatos
 * da seção 3.1 (chave de `entries`, valor de domínio, horário de `toISOString`) não entra na fila nem muda a
 * sessão, para não tornar inválido o envelope de todas as operações seguintes. Devolve se a operação foi aceita.
 */
export function setStatus(s: Session, entryKey: string, value: MasteryOrNew, now: string): boolean {
  if (!isEntryKey(entryKey) || !(value === 'new' || value === 'learning' || value === 'mastered') || !isDate(now)) return false
  runOp(s, { kind: 'status', entryKey, value }, now)
  return true
}

/**
 * Identidade que pode ser fechada para um tipo persistido: identidade válida da seção 3.1, do mesmo tipo, ou uma
 * identidade só em memória da própria sessão (`dados-ilegiveis`; Dec-48).
 */
function closable(s: Session, type: NoticeType, id: unknown): boolean {
  if (typeof id !== 'string') return false
  if (type === 'dados-ilegiveis' && s.memIllegible.includes(id)) return true
  if (validNoticeIdentity(id) === null) return false
  return (JSON.parse(id) as JsonObject).type === type
}

/**
 * Fecha um tipo de aviso (N9, Dec-16). Item 4 da terceira rodada: tipo desconhecido, horário fora do formato ou,
 * nos tipos persistidos, identidade que não é válida (seção 3.1) para aquele tipo: nada muda. Devolve se o
 * fechamento foi aceito.
 */
export function dismiss(s: Session, type: NoticeType, visibleIds: readonly string[], now: string): boolean {
  if (!NOTICE_ORDER.includes(type) || !isDate(now) || !Array.isArray(visibleIds)) return false
  const persistedType = type === 'dados-ilegiveis' || type === 'remocoes-retidas' || type === 'remocoes-retidas-mapas' || type === 'reducoes-retidas' || type === 'falha-copia-v1'
  if (persistedType && !visibleIds.every((i) => closable(s, type, i))) return false
  // Só o `dados-ilegiveis` da v1 no limite existe apenas em memória (seção 3.1, Dec-48): fecha só na sessão.
  // O da v2 em memória (TR8) é o mesmo aviso que a cópia conferida grava depois: o fechamento entra na fila
  // como operação da P10 (Dec-16, I-4), além de esconder o aviso já.
  const memOnly = (i: string) => s.memIllegible.includes(i) && i.includes('"source":"v1"')
  const persisted = visibleIds.filter((i) => !memOnly(i))
  for (const i of visibleIds) if (s.memIllegible.includes(i)) s.closedIds.add(i)
  if (persistedType) {
    if (persisted.length > 0) runOp(s, { kind: 'dismiss', ids: [...persisted] }, now)
  } else s.closedTypes.add(type)
  return true
}

export { copyNoticeId }
