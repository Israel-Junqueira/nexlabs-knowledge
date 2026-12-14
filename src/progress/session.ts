import { applyBackup, copyNoticeId, reasonOf, type BackupOutcome } from './backup.ts'
import { classifyV2, isValidEnvelope, KEY_V1, KEY_V2, LIMIT, LISTS, PREFIX_BACKUP, PREFIX_CORRUPT, PREFIX_HELD, type Recovery } from './classify.ts'
import { buildMaps, type LegacyMaps } from './convert.ts'
import { addDismissed, addItems, identity, listLengths, orderFresh } from './items.ts'
import { canonical, clone, contentId, put } from './json.ts'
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

class ReadError extends Error {}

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
  const back = read(s, keys[free])
  if (err === null && back === slots.raw) {
    s.copyExhausted = false
    return { kind: 'done', key: keys[free] }
  }
  if (back === slots.raw) {
    // gravada antes da leitura de volta (por outra aba)
    s.copyExhausted = false
    return { kind: 'done', key: keys[free] }
  }
  // Dec-36, Dec-43: depois da tentativa, as três chaves existem e nenhuma tem o texto.
  s.copyExhausted = slots.vals.every((v, i) => (i === free ? back !== null : v !== null))
  return { kind: 'failed', reason: err !== null ? reasonOf(err) : 'leitura-divergente', raw: slots.raw }
}

interface HeldPlan {
  name: string
  state: 'exists' | 'divergent' | 'absent'
}

/** F14, passos 1 a 3 (nas leituras da carga). */
function readHeld(s: Session, raw: string): HeldPlan {
  const name = PREFIX_HELD + raw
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
  // só chaves de cópia, `corrupt`, nomes ou `held-v1`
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

/** Carga do app (P11), antes do primeiro render. */
export function load(storage: ProgressStorage, modules: readonly ProgressModule[], now: string): Session {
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
  try {
    // G1
    if (plan.corrupt) {
      const ok = writeCorrupt(s, plan.corrupt, r.v2Raw!)
      if (ok && r.v2!.kind === 'invalid') {
        recovery = r.v2!.recovery
        v2Notice = plan.corrupt.id
      } else {
        // TR8: modo só memória; a cópia da v1 continua (N15).
        let outcome: BackupOutcome = { kind: 'none' }
        if (plan.slots) {
          s.copyAttempted = true
          outcome = attemptBackup(s, plan.slots)
        }
        memCorrupt(s, r, plan.corrupt.id, outcome, now)
        return
      }
    }
    // Reconciliação calculada antes, para o efeito real do limite (Dec-54).
    pre = r.v2!.kind === 'valid' ? reconcile(r.v2!.env, r.v1!, s.maps, now) : null
    // G2
    if (plan.held) s.heldNotice = attemptHeld(s, plan.held, pre !== null && pre.limitNotice)
    // G3
    if (plan.slots) {
      s.copyAttempted = true
      outcome = attemptBackup(s, plan.slots)
    }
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
        const slot = findCorruptSlot(s, raw!)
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
    // calculada em memória, da v2 válida ou da recuperação.
    if (!computed) s.env = applyReconcile(s, pre ?? migrate(r.v1!, s.maps, now, recovery))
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

/** Carga refeita pela fila (TR16): relê a v1, as chaves de cópia e, no limite, a chave `held-v1`. */
function redoLoad(s: Session, env: JsonObject | null, recovery: Recovery | null, now: string): JsonObject {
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
  if (slots) {
    s.copyAttempted = true
    outcome = attemptBackup(s, slots)
  }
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
    v1RawLoaded: s.v1RawLoaded,
    copyAttempted: s.copyAttempted,
    copyExhausted: s.copyExhausted,
    limitNotice: s.limitNotice,
    memIllegible: [...s.memIllegible],
  }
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
      const slot = findCorruptSlot(s, raw!)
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
    }
    let ops = [...s.queue, op]
    if (start === null && ops[0].kind !== 'load') ops = [{ kind: 'load' }, ...ops]
    // W2
    let env: JsonObject | null = start ? clone(start) : null
    for (const o of ops) {
      if (o.kind === 'load') {
        const base = listLengths(env)
        env = redoLoad(s, env, recovery, now)
        if (v2Notice) addItems(env, 'notices', [{ contentId: v2Notice, source: 'v2', type: 'dados-ilegiveis' }], now)
        orderFresh(env, base) // F11: a carga refeita é uma operação
      } else {
        if (!env) env = redoLoad(s, null, recovery, now)
        applyMemory(env, o)
      }
    }
    s.env = env!
    s.queue = ops.filter((o) => o !== op)
    s.mode = 'normal'
    finishWrite(s, start, env!, op)
    if (s.writeFailed && !s.queue.includes(op)) s.queue.push(op)
  } catch (e) {
    if (!(e instanceof ReadError)) throw e
    Object.assign(s, saved)
    enterReadFail(s)
    applyMemory(s.env, op)
  }
}

/** Muda o status de `sujeito@módulo` (ação `mastery`, P5). */
export function setStatus(s: Session, entryKey: string, value: MasteryOrNew, now: string): void {
  runOp(s, { kind: 'status', entryKey, value }, now)
}

/** Fecha um tipo de aviso (N9, Dec-16). */
export function dismiss(s: Session, type: NoticeType, visibleIds: readonly string[], now: string): void {
  // Só o `dados-ilegiveis` da v1 no limite existe apenas em memória (seção 3.1, Dec-48): fecha só na sessão.
  // O da v2 em memória (TR8) é o mesmo aviso que a cópia conferida grava depois: o fechamento entra na fila
  // como operação da P10 (Dec-16, I-4), além de esconder o aviso já.
  const memOnly = (i: string) => s.memIllegible.includes(i) && i.includes('"source":"v1"')
  const persisted = visibleIds.filter((i) => !memOnly(i))
  for (const i of visibleIds) if (s.memIllegible.includes(i)) s.closedIds.add(i)
  if (type === 'dados-ilegiveis' || type === 'remocoes-retidas' || type === 'remocoes-retidas-mapas' || type === 'reducoes-retidas' || type === 'falha-copia-v1') {
    if (persisted.length > 0) runOp(s, { kind: 'dismiss', ids: [...persisted] }, now)
  } else s.closedTypes.add(type)
}

export { copyNoticeId }
