// R24: cada mutante é uma implementação deliberadamente errada; os testes de unidade precisam falhar.
// Uso: node tests/progress/mutants.mjs   (no Node 22: node --experimental-strip-types tests/progress/mutants.mjs)
// Copia src/progress, tests/progress/unit, o legacy-ids.json do M01 e o plano (textos aprovados dos avisos) para
// tests/output/mutants/ (não versionado), aplica um mutante por vez e roda todos os testes de unidade. Um mutante só
// conta como detectado quando a falha vem do comportamento (asserção, espião da R3 ou ligação da Dec-95), nunca de
// um erro de execução indireto. Nada fora de tests/output/ é alterado.
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const OUT = join(ROOT, 'tests/output/mutants')

const MUTANTS = [
  ["gravar na v1", "session.ts", "const r: LoadReads = {", "storage.setItem(KEY_V1, '{}')\n  const r: LoadReads = {", "r3"],
  ['remover sem continuidade', 'reconcile.ts', "if (mode !== 'continuity' && !inConv) {", 'if (false) {'],
  ['base única', 'reconcile.ts', 'const b2v = get(baseV2, s)', 'const b2v = get(b1, s)'],
  ["sem fila (a fila não é reaplicada)", "session.ts", "let ops = [...s.queue, op]", "let ops = [op]"],
  ['sobrescrever a v2 corrompida sem cópia', 'session.ts', 'if (slot.exists) return true', 'return true'],
  ['identidade sem seq', 'items.ts', "return ['entryKey', 'from', 'seq', 'to', 'v1Key']", "return ['entryKey', 'from', 'to', 'v1Key']"],
  ['validação que rejeita campos desconhecidos', 'classify.ts', "if (!isPlainObject(v)) return false\n  if (!(own(v, 'version')", "if (!isPlainObject(v)) return false\n  if (Object.keys(v).length !== 13) return false\n  if (!(own(v, 'version')"],
  ['gravar em versão futura', 'session.ts', "s.mode = 'future'\n    s.env = { entries: r.v2.entries ?? {} }", "s.mode = 'future'\n    storage.setItem(KEY_V2, r.v2Raw!)\n    s.env = { entries: r.v2.entries ?? {} }"],
  ['reter remoção com a v2 em new', 'reconcile.ts', "if (v2v !== 'new') {\n        fresh.heldRemovals.push({ b1: b1v, cause,", "if (true) {\n        fresh.heldRemovals.push({ b1: b1v, cause,"],
  ['gravar null no lugar de número não finito', 'classify.ts', '!isPlainObject(p.value) || hasNonFinite(p.value)) return { status', '!isPlainObject(p.value)) return { status'],
  ['gravação de teste numa carga sem novidade', 'session.ts', "if (start.state === 'complete') return succeed(s, env)", "if (start.state === 'complete') {\n      writeState(s, env, 'complete', op)\n      return\n    }"],
  ["falha-copia-v1 com backup done", "notices.ts", "  const raw = s.v1RawLoaded\n", "  const raw = s.v1RawLoaded\n  if (b && b.status === 'done') {\n    const open = notices.filter((n) => n.type === 'falha-copia-v1').map((n) => identity('notices', n)).filter((id) => !dismissed.has(id))\n    if (open.length) out.push({ type: 'falha-copia-v1', text: TEXTS['falha-copia-v1'], ids: open })\n  }\n"],
  ['escolher um módulo para chave ambígua', 'convert.ts', "else if (t.length > 1) reason = 'ambiguous-module'", ''],
  ['aceitar v2 com propriedade duplicada', 'classify.ts', 'const dup = hasDuplicate(tree)', 'const dup = false'],
  ['recomeçar seq em 0 com identidades recuperadas', 'reconcile.ts', 'if (!recovery || recovery.max === null) return 0', 'return 0'],
  ['somar seq além do limite', 'reconcile.ts', 'const atLimit = (sync.seq as number) >= LIMIT', 'const atLimit = false'],
  ['aplicar redução numa descontinuidade', 'reconcile.ts', "if (mode === 'discontinuity' && rank(v1v) < rank(v2v)) {", 'if (false) {'],
  ["exceção de leitura como falha de gravação", "session.ts", "    enterReadFail(s)\n    applyMemory(s.env, op)\n    if (proven.v2) {", "    s.writeFailed = true\n    applyMemory(s.env, op)\n    if (proven.v2) {"],
  ['mostrar remocoes-retidas só pelos mapas', 'reconcile.ts', "if (held > 0) fresh.notices.push", "if (held + mapItems > 0) fresh.notices.push"],
  ['texto da Dec-9 numa retenção de causa indeterminada', 'notices.ts', "causes.some((c) => c === 'indeterminada')", 'false'],
  ['texto da Dec-3 sem chave livre', 'notices.ts', "s.copyExhausted ? TEXTS['falha-copia-v1-sem-chave'] : TEXTS['falha-copia-v1']", "TEXTS['falha-copia-v1']"],
  ['gravar numa chave de cópia ocupada', 'session.ts', 'const free = slots.vals.findIndex((v) => v === null)', 'const free = 0'],
  ['sobrescrever valor desconhecido na troca de variante', 'backup.ts', "if (own(fresh, k)) displaced.push(", 'if (false) displaced.push('],
  ['identidade de falha-copia-v1 sem o conteúdo', 'items.ts', "if (item.type === 'falha-copia-v1') return ['contentId', 'reason', 'type']", "if (item.type === 'falha-copia-v1') return ['reason', 'type']"],
  ['falha-copia-v1 na carga em falha de leitura', 'notices.ts', "s.copyAttempted && raw !== null", 'raw !== null'],
  // Chaves held-v1 (F14, R27) e demais itens da lista da R24
  ['gravar numa chave held-v1 encontrada existente', 'session.ts', "if (plan.state !== 'absent') return false", 'if (false) return false'],
  ['ler os nomes sem texto a guardar', 'session.ts', '>= LIMIT && r.v1.raw !== sync.v1Raw', '>= LIMIT'],
  ['gravar held-v1 para a v1 vazia', 'session.ts', "if (!r.v2 || r.v2.kind !== 'valid' || !r.v1 || r.v1.status !== 'readable') return false", "if (!r.v2 || r.v2.kind !== 'valid' || !r.v1 || (r.v1.status !== 'readable' && r.v1.status !== 'empty')) return false"],
  ['não mostrar falha-preservacao-v1 na Dec-68', 'session.ts', 's.heldNotice = err !== null && effect', 's.heldNotice = false'],
  ['afirmar falha na confirmação impossível (Dec-71)', 'session.ts', 's.heldNotice = err !== null && effect', 's.heldNotice = effect'],
  ['mostrar falha-preservacao-v1 sem efeito real', 'session.ts', 'if (v === null) return effect', 'if (v === null) return true'],
  ['mostrar falha-preservacao-v1 na divergência da leitura de volta', 'session.ts', '  if (v === null) return effect\n  return false', '  if (v === null) return effect\n  return effect'],
  ['manter o aviso anterior na divergência da carga refeita', 'session.ts', '    s.heldNotice = attemptHeld(s, plan, pre.limitNotice)', "    s.heldNotice = attemptHeld(s, plan, pre.limitNotice) || (plan.state === 'divergent' && s.heldNotice)"],
  ['retirar o aviso anterior na exceção dos nomes da carga refeita', 'session.ts', '    const plan = readHeld(s, v1.raw!)', '    s.heldNotice = false\n    const plan = readHeld(s, v1.raw!)'],
  ['retirar o aviso anterior sem tentativa necessária', 'session.ts', '  if (env && heldConditions({ v1, v2 })) {', '  if (!(env && heldConditions({ v1, v2 }))) s.heldNotice = false\n  if (env && heldConditions({ v1, v2 })) {'],
  ['manter o aviso anterior na tentativa sem efeito que falha', 'session.ts', '    s.heldNotice = attemptHeld(s, plan, pre.limitNotice)', '    s.heldNotice = attemptHeld(s, plan, pre.limitNotice) || s.heldNotice'],
  ["gravar held-v1 depois da cópia da v1", "session.ts", "    if (plan.held) s.heldNotice = attemptHeld(s, plan.held, pre !== null && pre.limitNotice)\n    // G3\n    if (plan.slots) outcome = attemptBackupProven(s, plan.slots, proven)", "    if (plan.slots) outcome = attemptBackupProven(s, plan.slots, proven)\n    if (plan.held) s.heldNotice = attemptHeld(s, plan.held, pre !== null && pre.limitNotice)"],
  ['ler os nomes antes das chaves de cópia', 'session.ts', "    if (needBackup) slots = readBackupSlots(s, r.v1!.raw!)\n    if (r.v2!.kind === 'invalid') corrupt = findCorruptSlot(s, r.v2Raw!)\n    if (heldConditions(r)) held = readHeld(s, r.v1!.raw!)", "    if (heldConditions(r)) held = readHeld(s, r.v1!.raw!)\n    if (needBackup) slots = readBackupSlots(s, r.v1!.raw!)\n    if (r.v2!.kind === 'invalid') corrupt = findCorruptSlot(s, r.v2Raw!)"],
  ['ler os nomes na fila sem as condições da F14', 'session.ts', '  if (env && heldConditions({ v1, v2 })) {', '  if (env && v1.raw !== null) {'],
  ['ignorar a exceção na leitura dos nomes', 'session.ts', "  } catch {\n    throw new ReadError('names')\n  }", '  } catch {\n    return []\n  }'],
  ['dar como preservado um nome diferente do gravado', 'session.ts', "  if (names.includes(name)) return { name, state: 'exists' }", "  if (names.some((n) => n.startsWith(name))) return { name, state: 'exists' }"],
  ["visão da v1 numa exceção de leitura da carga com a v2 válida", "session.ts", "applyReconcile(s, pre ?? migrate(r.v1!, s.maps, now, recovery))", "migrate(r.v1!, s.maps, now, recovery).env"],
  ['mostrar falha-leitura-storage com versão futura', 'session.ts', "  if (r.v2 && r.v2.kind === 'future') {", "  if (!r.v1Failed && r.v2 && r.v2.kind === 'future') {"],
  ["aviso de falha persistido", "session.ts", "    s.mode = 'normal'\n    finishWrite(s, start, env!, op)", "    s.mode = 'normal'\n    if (s.writeFailed) put(env!, 'aviso', 'falha-gravacao-v2')\n    finishWrite(s, start, env!, op)"],
  ['gravar em modo de falha de leitura', 'session.ts', "  if (s.mode === 'future' || s.mode === 'read-fail') {", "  if (s.mode === 'future') {"],
  ["fechar só uma das identidades visíveis", "session.ts", "  const persisted = visibleIds.filter((i) => !memOnly(i))", "  const persisted = visibleIds.slice(0, 1).filter((i) => !memOnly(i))"],
  ['copiar para corrupt uma versão futura com número não finito', 'classify.ts', "        return { kind: 'future', entries: futureEntries(tree) }", "        const p0 = tryParse(raw)\n        if (!p0.ok || hasNonFinite(p0.value)) return { kind: 'invalid', recovery: NO_RECOVERY }\n        return { kind: 'future', entries: futureEntries(tree) }"],
  ['reconhecer versão futura com version repetida', 'classify.ts', '    if (versions.length === 1) {', '    if (versions.length >= 1) {'],
  ['aceitar v2 com seq acima de LIMITE', 'classify.ts', 'v >= 0 && v <= LIMIT', 'v >= 0 && v <= LIMIT + 1'],
  ['dar a um aviso da recuperação o seq de um aviso fechado', 'reconcile.ts', 'recovery.max >= LIMIT ? LIMIT : recovery.max + 1', 'recovery.max >= LIMIT ? LIMIT : recovery.max'],
  ['mostrar limite-sequencia sem efeito real', 'reconcile.ts', 'limitNotice: numbered > 0 || eff.entriesChanged', 'limitNotice: true'],
  ['mostrar limite-sequencia com a v1 ilegível', 'reconcile.ts', '      return { env, limitNotice: false, limitOmitted: true, memIllegibleV1: id }', '      return { env, limitNotice: true, limitOmitted: true, memIllegibleV1: id }'],
  ['deixar de pôr em quarantine uma v1 ilegível no limite', 'reconcile.ts', '      const id = recordUnreadable(env, v1.raw!, null, now)', "      const id = contentId(v1.raw!)"],
  ['dar a um texto ilegível um contentId reservado', 'reconcile.ts', 'if (same.length === 0 && !reserved.has(id)) return { id, exists: false }', 'if (same.length === 0) return { id, exists: false }'],
  ['remover por mudança dos mapas', 'reconcile.ts', "          fresh.heldRemovals.push({ b1: bv, cause: 'mapas', entryKey: s, seq, v1Key, v2: ev })\n          mapItems++", '          delete entries[s]'],
  ['reduzir valor de entries pela mudança dos mapas', 'reconcile.ts', "        fresh.conflicts.push({ b1: bv, entryKey: s, kind: 'mapas', seq, v1: cv, v1Key, v2: ev })\n        mapItems++", '        entries[s] = cv'],
  ["importar um tipo sem import type (Dec-95)", "notices.ts", "import type { JsonObject, NoticeType } from './types.ts'", "import { JsonObject, NoticeType } from './types.ts'", "link"],
  ['inventar um v1Key quando nenhuma chave leva ao sujeito', 'convert.ts', "if (m) for (const k of rawKeys) if (m.get(k) === ek && (best === null || cmp(k, best) < 0)) best = k\n  return best ?? ''", "if (m) for (const k of rawKeys) if (m.get(k) === ek && (best === null || cmp(k, best) < 0)) best = k\n  return best ?? 'inventada'"],
  ["gravar na v1 por write(), com a exceção engolida", "session.ts", "  // W3\n", "  // W3\n  write(s, KEY_V1, '{}')\n", "r3"],
  ["gravar depois de exceção na leitura de volta da cópia da v1", "session.ts", "  try {\n    back = read(s, keys[free])\n  } catch (e) {\n    // TR11/TR13: com exceção na gravação, a falha já está comprovada antes da leitura de volta.\n    if (err !== null && e instanceof ReadError) e.outcome = { kind: 'failed', reason: reasonOf(err), raw: slots.raw }\n    throw e\n  }", "  try {\n    back = read(s, keys[free])\n  } catch {\n    back = null\n  }"],
  ["gravar depois de exceção na leitura de volta da v2 (W4/W5)", "session.ts", "  if (read(s, KEY_V2) !== text) {", "  let rb: string | null = null\n  try {\n    rb = read(s, KEY_V2)\n  } catch {\n    rb = null\n  }\n  if (rb !== text) {"],
  ["gravar depois de exceção na leitura de volta da cópia corrupt", "session.ts", "  return read(s, slot.key) === raw", "  try {\n    return read(s, slot.key) === raw\n  } catch {\n    return false\n  }"],
  ["conflito falso quando a v1 alcança a v2 (N8)", "reconcile.ts", "if (v1v === b1v || v1v === v2v) continue", "if (v1v === b1v) continue"],
  ["itens de uma operação fora da ordem F11", "items.ts", "    keyed.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))\n", ""],
  ["avisos da carga fora da ordem F11 (I-5)", "session.ts", "    orderFresh(env, listLengths(start)) // F11: a carga é uma operação\n", ""],
  ["mesmo contentId para textos diferentes em quarantine", "reconcile.ts", "if (same.some((q) => q.raw === raw)) return { id, exists: true }", "if (same.length > 0) return { id, exists: true }"],
  ["mesmo contentId para textos diferentes em falha-copia-v1", "backup.ts", "if (same.some((i) => i.raw === raw)) return id", "if (same.length > 0) return id"],
  ["mostrar falha-copia-v1 com a v1 ausente", "notices.ts", "  const raw = s.v1RawLoaded\n", "  const raw = s.v1RawLoaded ?? ((notices.filter((n) => n.type === 'falha-copia-v1').at(-1)?.raw as string | undefined) ?? null)\n"],
  ["criar item novo de falha-copia-v1 na falha repetida (esgotamento das chaves)", "backup.ts", "contentId: copyNoticeId(env, outcome.raw), raw: outcome.raw", "contentId: copyNoticeId(env, outcome.raw) + (b.status === 'failed' && b.reason === outcome.reason ? '-9' : ''), raw: outcome.raw"],
  ["manter o aviso anterior na confirmação impossível da carga refeita (Dec-73)", "session.ts", "    s.heldNotice = err !== null && effect", "    s.heldNotice = (err !== null && effect) || s.heldNotice"],
  ["lançar exceção quando nenhuma chave do texto leva ao sujeito (Dec-84)", "convert.ts", "if (m) for (const k of rawKeys) if (m.get(k) === ek && (best === null || cmp(k, best) < 0)) best = k\n  return best ?? ''", "if (m) for (const k of rawKeys) if (m.get(k) === ek && (best === null || cmp(k, best) < 0)) best = k\n  if (best === null) throw new Error('sem chave')\n  return best", "assert-any"],
  ["lançar exceção quando nenhuma chave do mapa leva ao sujeito (Dec-84)", "convert.ts", "t.length === 1 && t[0] === ek && (best === null || cmp(k, best) < 0)) best = k\n  return best ?? ''", "t.length === 1 && t[0] === ek && (best === null || cmp(k, best) < 0)) best = k\n  if (best === null) throw new Error('sem chave')\n  return best", "assert-any"],
  ["sobrescrever a v2 que ficou ilegível antes da W1 da carga (I-1)", "session.ts", "      if (c.kind === 'invalid') {\n        // P21", "      if (false) {\n        // P21"],
  ["retirar falha-copia-v1 visível numa exceção da carga refeita (I-2)", "session.ts", "    Object.assign(s, saved)\n", ""],
  ["sem dados-ilegiveis da v2 no modo só memória da sessão (I-3)", "session.ts", "        addMemIllegible(s, canonical({ contentId: slot.id, source: 'v2', type: 'dados-ilegiveis' }))\n        applyMemory(s.env, op)", "        applyMemory(s.env, op)"],
  ["fechamento do aviso da v2 em memória só na sessão (I-4)", "session.ts", "const memOnly = (i: string) => s.memIllegible.includes(i) && i.includes('\"source\":\"v1\"')", "const memOnly = (i: string) => s.memIllegible.includes(i)"],
  ["aviso da v2 em memória mantido com a v2 relida válida (I-4)", "session.ts", "o que houver vem dos itens dela (I-4)\n      s.memIllegible = s.memIllegible.filter((i) => !i.includes('\"source\":\"v2\"'))", "o que houver vem dos itens dela (I-4)"],
  ["texto de nova tentativa com as três chaves ocupadas (M-1)", "session.ts", "s.copyExhausted = back !== slots.raw && slots.vals.every((v, i) => (i === free ? back !== null : v !== null))", "s.copyExhausted = free === 2 && back !== null"],
  ["visão sem os avisos da carga numa exceção da W4 (M-2)", "session.ts", "    if (computed) return\n", "    if (computed) {\n      s.env = applyReconcile(s, pre ?? migrate(r.v1!, s.maps, now, recovery))\n      return\n    }\n"],
  ["canonical recursiva: exceção com valor profundo (F-3)", "json.ts", "export function canonical(value: unknown): string {\n  return write(value, true)\n}", "export function canonical(value: unknown): string {\n  if (value === null || typeof value !== 'object') {\n    const s = JSON.stringify(value)\n    if (s === undefined) throw new TypeError('valor sem representação JSON')\n    return s\n  }\n  if (Array.isArray(value)) return `[${value.map((v) => canonical(v)).join(',')}]`\n  const obj = value as Record<string, unknown>\n  return `{${Object.keys(obj).sort().map((k) => `${JSON.stringify(k)}:${canonical(obj[k])}`).join(',')}}`\n}", "assert-any"],
  ["cópia profunda pelo JSON.stringify: exceção com valor profundo (F-3)", "json.ts", "  return JSON.parse(write(value, false)) as T", "  return JSON.parse(JSON.stringify(value)) as T", "assert-any"],
  ["analisador com limite de profundidade (F-1, F-2)", "json.ts", "          stack.push(node)\n", "          stack.push(node)\n          if (stack.length > 5000) throw new RangeError('profundo')\n"],
  ["hasDuplicate recursiva (F-1)", "json.ts", "export function hasDuplicate(node: JsonNode): boolean {\n  const stack: JsonNode[] = [node]\n  while (stack.length > 0) {\n    const x = stack.pop()!\n    if (x.t === 'arr') for (const it of x.items) stack.push(it)\n    else if (x.t === 'obj') {\n      const seen = new Set<string>()\n      for (const [k, v] of x.entries) {\n        if (seen.has(k)) return true\n        seen.add(k)\n        stack.push(v)\n      }\n    }\n  }\n  return false\n}", "export function hasDuplicate(node: JsonNode): boolean {\n  if (node.t === 'arr') return node.items.some(hasDuplicate)\n  if (node.t === 'val') return false\n  const seen = new Set<string>()\n  for (const [k, v] of node.entries) {\n    if (seen.has(k)) return true\n    seen.add(k)\n    if (hasDuplicate(v)) return true\n  }\n  return false\n}"],
  ["hasNonFinite que desiste no fundo (F-3)", "json.ts", "  const stack: unknown[] = [value]\n  while (stack.length > 0) {", "  const stack: unknown[] = [value]\n  let steps = 0\n  while (stack.length > 0 && ++steps < 100000) {"],
  ["reserva com identidade não canônica em quarantine (M-4)", "reconcile.ts", "    if (validNoticeIdentity(d) === null) continue\n", ""],
  ["reserva com identidade não canônica em falha-copia-v1 (M-4)", "backup.ts", "    if (validNoticeIdentity(d) === null) continue\n", ""],
  ["v2 com número não finito tratada como válida (regravada com null)", "classify.ts", "if (!dup && p.ok && !hasNonFinite(p.value) && isValidEnvelope(p.value)) {", "if (!dup && p.ok && isValidEnvelope(p.value)) {"],
  ["sem o aviso em memória da v2 ilegível numa exceção da carga (item 2)", "session.ts", "    else if (proven.v2) addMemIllegible(s, canonical({ contentId: proven.v2, source: 'v2', type: 'dados-ilegiveis' }))\n", ""],
  ["sem o aviso da v2 com a cópia conferida numa exceção da carga (item 2)", "session.ts", "    if (v2Notice) addItems(view, 'notices', [{ contentId: v2Notice, source: 'v2', type: 'dados-ilegiveis' }], now)\n    else if (proven.v2)", "    if (proven.v2)"],
  ["sem o resultado comprovado da cópia da v1 numa exceção da carga (item 2)", "session.ts", "      applyBackup(view, proven.copy.outcome, v1NonEmpty(r.v1), now)\n", ""],
  ["aviso de cópia sem comprovação (exceção só na leitura de volta) (item 2)", "session.ts", "    if (err !== null && e instanceof ReadError) e.outcome", "    if (e instanceof ReadError) e.outcome"],
  ["falha da gravação da cópia não comprovada antes da leitura de volta (item 2)", "session.ts", "    if (err !== null && e instanceof ReadError) e.outcome = { kind: 'failed', reason: reasonOf(err), raw: slots.raw }\n", ""],
  ["visão da v2 relida numa exceção da sessão (TR34, item 2)", "session.ts", "    Object.assign(s, saved)\n    // Decisão", "    Object.assign(s, { ...saved, env: s.env })\n    // Decisão"],
  ["sem o aviso em memória da v2 ilegível numa exceção da sessão (item 2)", "session.ts", "      if (!before.some((n) => n.ids.includes(id))) addMemIllegible(s, id)\n", ""],
  ["sem o aviso novo comprovado da cópia da v1 numa exceção da sessão (item 2)", "session.ts", "    if (proven.copy && proven.copy.outcome.kind === 'failed' && !shown('falha-copia-v1')) {", "    if (false) {"],
  ["aviso de corrupção inventado quando a releitura da v2 lança (item 2)", "session.ts", "    applyMemory(s.env, op)\n    if (proven.v2) {", "    applyMemory(s.env, op)\n    addMemIllegible(s, canonical({ contentId: '00000000', source: 'v2', type: 'dados-ilegiveis' }))\n    if (proven.v2) {"],
  ["cópia feita na carga refeita esconde o falha-copia-v1 visível (item 2)", "session.ts", "proven.copy.outcome.kind === 'failed' && !shown('falha-copia-v1')", "proven.copy.outcome.kind !== 'none'"],
  ["carga refeita mantém o dados-ilegiveis antigo da v1 (item 3)", "session.ts", "  s.limitNotice = false\n  s.memIllegible = s.memIllegible.filter((i) => !i.includes('\"source\":\"v1\"'))\n", "  s.limitNotice = false\n"],
  ["fechamento do aviso da v1 só em memória gravado na v2 (Dec-48, item 3)", "session.ts", "const memOnly = (i: string) => s.memIllegible.includes(i) && i.includes('\"source\":\"v1\"')", "const memOnly = (i: string) => i === ''"],
  ["recuperação perdida quando a v2 fica ilegível antes da W1 da carga (item 3)", "session.ts", "        recovery = c.recovery\n        v2Notice = slot.id\n        start = null", "        v2Notice = slot.id\n        start = null"],
  ["texto da Dec-9 com causa indeterminada e o neutro com causa v1 (item 3)", "notices.ts", "? TEXTS['remocoes-retidas-neutro'] : TEXTS['remocoes-retidas']", "? TEXTS['remocoes-retidas'] : TEXTS['remocoes-retidas-neutro']"],
  ["textos de dados-ilegiveis e limite-sequencia trocados (item 3)", "notices.ts", "  mem('limite-sequencia', s.limitNotice)\n", "  if (s.limitNotice && !s.closedTypes.has('limite-sequencia')) out.push({ type: 'limite-sequencia', text: TEXTS['dados-ilegiveis'], ids: [canonical({ type: 'limite-sequencia' })] })\n"],
  ["texto de remocoes-retidas-mapas trocado pelo de reducoes-retidas (item 3)", "notices.ts", "text: TEXTS['remocoes-retidas-mapas']", "text: TEXTS['reducoes-retidas']"],
  ["texto de reducoes-retidas trocado pelo de remocoes-retidas-mapas (item 3)", "notices.ts", "text: TEXTS['reducoes-retidas']", "text: TEXTS['remocoes-retidas-mapas']"],
  ["cópia gravada com exceção dada como feita (TR11/TR13, item 4)", "session.ts", "  if (err === null && back === slots.raw) {", "  if (back === slots.raw) {"],
  ["chaves esgotadas com uma delas contendo o texto (Dec-36, item 4)", "session.ts", "  s.copyExhausted = back !== slots.raw && slots.vals.every", "  s.copyExhausted = slots.vals.every"],
  ["aviso da v2 em memória mantido com a v2 apagada (TR15 → TR4, item 4)", "session.ts", "    } else {\n      // v2 ausente (TR15 → TR4): o texto ilegível que o aviso em memória dizia preservado não existe mais.\n      s.memIllegible = s.memIllegible.filter((i) => !i.includes('\"source\":\"v2\"'))\n    }", "    }"],
  ["chave inválida aceita em setStatus (item 4)", "session.ts", "  if (!isEntryKey(entryKey) || ", "  if ("],
  ["valor inválido aceito em setStatus (item 4)", "session.ts", "!(value === 'new' || value === 'learning' || value === 'mastered') || !isDate(now)) return false", "!isDate(now)) return false"],
  ["horário inválido aceito em setStatus (item 4)", "session.ts", "value === 'mastered') || !isDate(now)) return false", "value === 'mastered')) return false"],
  ["identidade inválida aceita em dismiss (item 4)", "session.ts", "  if (persistedType && !visibleIds.every((i) => closable(s, type, i))) return false\n", ""],
  ["tipo de aviso desconhecido aceito em dismiss (item 4)", "session.ts", "  if (!NOTICE_ORDER.includes(type) || !isDate(now)", "  if (!isDate(now)"],
  ["horário inválido aceito na carga (item 4)", "session.ts", "  if (!isDate(now)) throw new TypeError('now fora do formato de toISOString')\n", "", "assert-any"],
  ["carga refeita descarta os avisos calculados antes da exceção da W4 (achado 1)", "session.ts", "    if (provenLoad) {\n      s.limitNotice", "    if (false as boolean && provenLoad) {\n      s.limitNotice"],
  ["aviso da v2 em memória volta depois da confirmação da W1 (achado 2)", "session.ts", "    if (w1Confirmed) s.memIllegible", "    if (false as boolean) s.memIllegible"],
  ["W1 nunca confirma a v2 (achado 2)", "session.ts", "    w1Confirmed = c.kind !== 'invalid'", "    w1Confirmed = false"],
  ["aviso da v2 apagado sem confirmação da W1 (achado 2)", "session.ts", "    if (w1Confirmed) s.memIllegible", "    if (true as boolean) s.memIllegible"],
  ["status new gravado como valor em entries (revisor C)", "session.ts", "if (op.value === 'new') delete entries[op.entryKey]", "if (op.value === 'new') put(entries, op.entryKey, op.value)"],
  ["status new sem efeito (revisor C)", "session.ts", "if (op.value === 'new') delete entries[op.entryKey]", "if (op.value === 'new') void 0"],
  ["analisador aceita caractere de controle cru (revisor C)", "json.ts", "      if (c < 0x20) fail()\n", ""],
  ["analisador aceita lixo depois do texto (revisor C)", "json.ts", "    return i === n ? root : null", "    return root"],
  ["analisador rejeita o escape \\/ (revisor C)", "json.ts", "|| e === '/') out += e", "\n) out += e"],
  ["recuperação sem deduplicar identidades (revisor C)", "classify.ts", "if (id === null || dismissed.includes(it.v)) continue", "if (id === null) continue"],
  ["recuperação aceita sync repetido (revisor C)", "classify.ts", "  if (sync.length === 1) {", "  if (sync.length >= 1) {"],
  ["TR34 da sessão sem o esgotamento das chaves (Dec-36, revisor C)", "session.ts", "      s.copyExhausted = proven.copy.exhausted\n    }", "    }"],
  ["exceção na gravação e na leitura de volta dá esgotamento (Dec-3, revisor C)", "session.ts", "raw: slots.raw, exhausted: false }", "raw: slots.raw, exhausted: true }"],
  ["cópia corrupt existente regravada (P21, revisor C)", "session.ts", "  if (slot.exists) return true\n", ""],
  ["carga refeita sem a ordem F11 (revisor C)", "session.ts", "        orderFresh(env, base) // F11: a carga refeita é uma operação\n", ""],
  ["catch da carga refeita sem o aviso de limite provado", "session.ts", "      s.limitNotice = provenLoad.limitNotice\n", ""],
  ["catch da carga refeita sem os avisos da v1 só em memória", "session.ts", "      for (const i of provenLoad.memV1) addMemIllegible(s, i)\n", ""],
  ["catch da carga refeita traz itens de outra aba (sem o filtro do estado de partida)", "session.ts", "if (have.has(id) || old.has(id)) continue", "if (have.has(id)) continue"],
  ["catch da carga refeita ignora o estado de partida da W1", "session.ts", "provenLoad.start ? (provenLoad.start[l] as JsonObject[]) : []", "[]"],
  ["catch da carga refeita duplica item que a visão já tem", "session.ts", "if (have.has(id) || old.has(id)) continue", "if (old.has(id)) continue"],
  ["catch da carga refeita sem a retenção calculada", "session.ts", "          ;(view[l] as JsonObject[]).push(clone(it))\n", "          void it\n"],
  ["memória da v2 já visível não restaurada na TR34 (I-2)", "session.ts", "    memIllegible: [...s.memIllegible],\n  }\n  const proven", "  }\n  const proven"],
  // 5.1b, etapa 1: ProgressModule a partir do catálogo (modules.ts)
  ['módulo: sketch tratado como entity', 'modules.ts', "add(a.entity, presence.get(a.entity) === 'sketch' ? 'sketch' : 'entity')", "add(a.entity, 'entity')"],
  ['módulo: tópicos fora dos itens', 'modules.ts', "add(t.id, 'topic')", 'void t'],
  ['módulo: estrutura com a classe de tópico', 'modules.ts', "add(s.id, 'structure')", "add(s.id, 'topic')"],
  ['módulo: item repetido aceito', 'modules.ts', 'if (seen.has(subject)) fail(', 'if (false) fail('],
  ['módulo: entidade ausente do catálogo aceita', 'modules.ts', 'if (!presence.has(a.entity)) fail(', 'if (false) fail('],
  ['módulo: id exibido sempre o sujeito', 'modules.ts', 'const displayId = bySubject.get(subject) ??', 'const displayId = subject ?? bySubject.get(subject) ??'],
  ['módulo: legacy-ids.json ignorado', 'modules.ts', 'return { key: mod.key, legacy, items }', 'return { key: mod.key, legacy: null, items }'],
  // 5.1b, etapa 2: adaptador para o localStorage (src/state/web-storage.ts)
  ['adaptador: exceção de leitura engolida', '../state/web-storage.ts', 'getItem: (key) => source().getItem(key),', 'getItem: (key) => { try { return source().getItem(key) } catch { return null } },', 'assert-any'],
  ['adaptador: length congelado', '../state/web-storage.ts', 'return source().length', 'return 0'],
  ['adaptador: Storage obtido na criação', '../state/web-storage.ts', 'key: (index) => source().key(index),', 'key: ((s) => (index: number) => s.key(index))(source()),', 'assert-any'],
  ['adaptador: texto alterado na gravação', '../state/web-storage.ts', 'source().setItem(key, value)', "source().setItem(key, value.replace(/\\u0000/g, ''))"],
  ['adaptador: expõe removeItem', '../state/web-storage.ts', 'get length() {', 'removeItem: () => {},\n    get length() {'],
  // 5.1b, etapa 6: gerador dos 31 textos e comparação da R27 (tests/progress/r27/)
  ['R27 textos: preenchimento do texto longo errado por 1', '../../tests/progress/r27/textos.mjs', 'const pad = units - len - tail.length - 2', 'const pad = units - len - tail.length - 1'],
  ['R27 textos: é decomposto vira composto', '../../tests/progress/r27/textos.mjs', "'e' + c(0x0301)],", "c(0x00e9) + c(0x00e9)],"],
  ['R27 textos: U+D800 sozinho trocado por U+FFFD', '../../tests/progress/r27/textos.mjs', "'U+D800 sozinho', '\\ud800']", "'U+D800 sozinho', '\\ufffd']"],
  ['R27 textos: o prefixo aparece uma vez só', '../../tests/progress/r27/textos.mjs', 'PREFIX + PREFIX]', 'PREFIX]'],
  ['R27 textos: aleatoriedade no texto longo', '../../tests/progress/r27/textos.mjs', 'STATES[i % 2]', 'STATES[Math.random() > 0.5 ? 1 : 0]'],
  ['R27 textos: o nome da chave sem o prefixo', '../../tests/progress/r27/textos.mjs', 'PREFIX + text', 'text', 'assert-any'],
  ['R27 textos: emojis sem o U+200D', '../../tests/progress/r27/textos.mjs', '[0x1f468, 0x200d, 0x1f469, 0x200d, 0x1f467, 0x200d, 0x1f466]', '[0x1f468, 0x1f469, 0x1f467, 0x1f466]'],
  ['R27 textos: CRLF vira LF', '../../tests/progress/r27/textos.mjs', "'a\\nb\\rc\\r\\nd'", "'a\\nb\\rc\\nd'"],
  ['R27 comparação: normaliza antes de comparar', '../../tests/progress/r27/comparar.mjs', 'const n = Math.min(expected.length, actual.length)', "expected = expected.normalize('NFC'); actual = actual.normalize('NFC'); const n = Math.min(expected.length, actual.length)"],
  ['R27 comparação: codifica (surrogate isolado vira U+FFFD)', '../../tests/progress/r27/comparar.mjs', 'const n = Math.min(expected.length, actual.length)', 'expected = expected.toWellFormed(); actual = actual.toWellFormed(); const n = Math.min(expected.length, actual.length)'],
  ['R27 comparação: ignora a diferença de tamanho', '../../tests/progress/r27/comparar.mjs', 'if (expected.length !== actual.length) {', 'if (false) {'],
  ['R27 comparação: nome alterado só com o prefixo (a definição até a rodada 21)', '../../tests/progress/r27/comparar.mjs', 'else altered.push({ name, firstDifference: diff })', "else if (name.startsWith('nexlabs.progress.v2.held-v1.')) altered.push({ name, firstDifference: diff })"],
  ['R27 comparação: nome exato por prefixo', '../../tests/progress/r27/comparar.mjs', 'if (diff === null) exactCount++', 'if (name.startsWith(expectedName)) exactCount++'],
  ['R27 comparação: valor "" visto como nulo', '../../tests/progress/r27/comparar.mjs', "value === null || value === undefined ? 'null'", "!value ? 'null'"],
  // 5.1b, etapa 7: controlador, worker, driver e execução da R27
  ["R27 controlador: o relógio reinicia na mensagem de início do worker", "../../tests/progress/r27/controlador.mjs", "if (p && p.seq === m.seq) this.workerStarts.push({ seq: m.seq, op: m.op })", "if (p && p.seq === m.seq) { this.workerStarts.push({ seq: m.seq, op: m.op }); clearTimeout(p.timer); p.timer = setTimeout(() => this._settle({ status: 'life-limit', op: p.op, seq: p.seq, limitMs: limitFor(p.op, this.limits), mark: MARK_LIFE_LIMIT }, 'abandoned', false, true), limitFor(p.op, this.limits)) }"],
  ["R27 controlador: resultado tardio não é contabilizado", "../../tests/progress/r27/controlador.mjs", "    if (this.state !== 'running' || !p) {\n      this._discard(m)\n", "    if (this.state !== 'running' || !p) {\n"],
  ["R27 controlador: o veredito de vida não encerra o worker", "../../tests/progress/r27/controlador.mjs", "limitMs, mark: MARK_LIFE_LIMIT }, 'abandoned', false, true)", "limitMs, mark: MARK_LIFE_LIMIT }, 'abandoned', false, false)"],
  ["R27 controlador: TimeoutError do Playwright tratado como limite de vida", "../../tests/progress/r27/controlador.mjs", "if (err.origin === 'playwright') return this._settle({ status: 'error',", "if (err.origin === 'playwright') return this._settle({ status: err.name === 'TimeoutError' ? 'life-limit' : 'error',"],
  ["R27 controlador: erro do próprio teste não encerra o worker", "../../tests/progress/r27/controlador.mjs", "if (terminateNow || nextState === 'test-error' || nextState === 'ambiguous-load')", "if (terminateNow || nextState === 'ambiguous-load')"],
  ["R27 controlador: mensagem de outra execução é processada", "../../tests/progress/r27/controlador.mjs", "if (m.run !== this.run) {", "if (false) {"],
  ["R27 controlador: limite do handshake dobrado", "../../tests/progress/r27/controlador.mjs", "this._arm('handshake', 0, limitMs, resolve)", "this._arm('handshake', 0, limitMs * 2, resolve)"],
  ["R27 controlador: numeração dos comandos parada", "../../tests/progress/r27/controlador.mjs", "const seq = ++this.seq", "const seq = this.seq"],
  ["R27 controlador: o fim da execução não encerra o worker vivo", "../../tests/progress/r27/controlador.mjs", "if (this.terminateCalls.length === 0) this.terminating = this._terminate('fim da execução')", "if (false) this.terminating = this._terminate('fim da execução')"],
  ["R27 controlador: comando depois do abandono é executado", "../../tests/progress/r27/controlador.mjs", "if (this.state !== 'running') return Promise.resolve({ status: 'not-executed'", "if (false) return Promise.resolve({ status: 'not-executed'"],
  ["R27 controlador: o encerramento recebe o PID do controlador", "../../tests/progress/r27/controlador.mjs", "await this.terminate({ pid: this.pid, run: this.run, reason })", "await this.terminate({ pid: process.pid, run: this.run, reason })"],
  ["R27 limites: launch com 30 000 ms de vida", "../../tests/progress/r27/limites.mjs", "launch: 40000,", "launch: 30000,"],
  ["R27 limites: timeout do Playwright de 40 000 ms", "../../tests/progress/r27/limites.mjs", "PLAYWRIGHT_TIMEOUT_MS = 30000", "PLAYWRIGHT_TIMEOUT_MS = 40000"],
  ["R27 driver: goto sem timeout explícito", "../../tests/progress/r27/driver-playwright.mjs", "goto(ORIGIN, { timeout: PLAYWRIGHT_TIMEOUT_MS })", "goto(ORIGIN)"],
  ["R27 driver: reload sem timeout explícito", "../../tests/progress/r27/driver-playwright.mjs", "reload({ timeout: PLAYWRIGHT_TIMEOUT_MS })", "reload()"],
  ["R27 driver: exceção do armazenamento engolida", "../../tests/progress/r27/driver-playwright.mjs", "return { threw: true, name, message }", "return { threw: false }"],
  ["R27 driver: grava fora do prefixo held-v1", "../../tests/progress/r27/driver-playwright.mjs", "typeof name !== 'string' || !name.startsWith(PREFIX) || value !== ''", "typeof name !== 'string'"],
  ["R27 driver: erro do Playwright visto como defeito do teste", "../../tests/progress/r27/worker.mjs", "const origin = e && e.name === 'DriverError' ? 'playwright' : 'test'", "const origin = 'test'"],
  ["R27 execução: o erro do recarregamento encerra a execução", "../../tests/progress/r27/execucao.mjs", "rec.reload = o\n  if (stopped(o)) {", "rec.reload = o\n  if (o.status !== 'ok') {"],
  ["R27 execução: exceção na gravação cancela as leituras", "../../tests/progress/r27/execucao.mjs", "  if (stopped(o)) {\n    halt(o)\n    rest(o, 'L1', 'reload'", "  if (stopped(o) || rec.write.status === 'threw') {\n    halt(o)\n    rest(o, 'L1', 'reload'"],
  ["R27 execução: a leitura continua depois da exceção", "../../tests/progress/r27/execucao.mjs", "    if (bad(o)) return fail('key', o, i)", "    if (bad(o)) fail('key', o, i)", 'assert-any'],
  ["R27 controlador: o veredito espera o retorno do `terminate`", "../../tests/progress/r27/controlador.mjs", "this.terminating = this._terminate(outcome.status)\n    p.resolve(outcome)", "this._terminate(outcome.status).then(() => p.resolve(outcome), () => p.resolve(outcome))\n    else p.resolve(outcome)"],
  ["R27 controlador: o `finish` espera o retorno do `terminate`", "../../tests/progress/r27/controlador.mjs", "this.terminating = this._terminate('fim da execução') // sem esperar o retorno", "await this._terminate('fim da execução')"],
  ["R27 execução: registro entregue com listas vivas", "../../tests/progress/r27/execucao.mjs", "return structuredClone(rec)", "return rec"],
  ["R27 execução: cópia rasa do registro", "../../tests/progress/r27/execucao.mjs", "return structuredClone(rec)", "return { ...rec }"],
  ["R27 controlador: todo descarte tem o motivo \"depois do veredito\"", "../../tests/progress/r27/controlador.mjs", "const reason = this.state !== 'running' ? 'after-verdict' : this.settled.has(m.seq ?? 0) ? 'duplicate' : 'other-operation'", "const reason = 'after-verdict'"],
  ["R27 controlador: duplicata tratada como outra operação", "../../tests/progress/r27/controlador.mjs", "this.settled.has(m.seq ?? 0) ? 'duplicate'", "false ? 'duplicate'"],
  ["R27 controlador: a contagem total ignora mensagens de outra execução e malformadas", "../../tests/progress/r27/controlador.mjs", "total: this.late.length + this.foreign.length + this.invalid.length", "total: this.late.length"],
  ["R27 controlador: o sinal de fim do motor não é registrado", "../../tests/progress/r27/controlador.mjs", "this.engineEnds.push({ signal: m.signal,", "void ({ signal: m.signal,"],
  ["R27 controlador: fim do motor sempre \"antes do veredito\"", "../../tests/progress/r27/controlador.mjs", "beforeVerdict: this.state === 'running' && !this.forced", "beforeVerdict: true"],
  ["R27 controlador: fim do motor sem a operação em curso", "../../tests/progress/r27/controlador.mjs", "during: p ? { op: p.op, seq: p.seq } : null,", "during: null,"],
  ["R27 controlador: o fim do motor é tratado como resultado tardio", "../../tests/progress/r27/controlador.mjs", "if (m.type === 'engine-end') {", "if (false) {"],
  ["R27 worker: o aviso de fim do motor não é enviado", "../../tests/progress/r27/worker.mjs", "send({ type: 'engine-end', signal })", "void signal"],
  ["R27 driver: a desconexão do navegador não é observada", "../../tests/progress/r27/driver-playwright.mjs", "browser.on('disconnected', () => emitEnd(st, 'disconnected'))", "browser.on('disconnected', () => {})"],
  ["R27 driver: a queda da página não é observada", "../../tests/progress/r27/driver-playwright.mjs", "created.on('crash', () => emitEnd(st, 'crash'))", "created.on('crash', () => {})"],
  ["R27 driver: o fechamento planejado conta como queda", "../../tests/progress/r27/driver-playwright.mjs", "if (st.planned || !onEnd) return", "if (!onEnd) return"],
  ["R27 driver: o fechamento planejado não é marcado", "../../tests/progress/r27/driver-playwright.mjs", "if (state) state.planned = true", "if (state) state.planned = false"],
  ["R27 execução: perfil com conteúdo é aceito", "../../tests/progress/r27/execucao.mjs", "if (readdirSync(dir).length > 0) return", "if (false) return"],
  ["R27 execução: perfil que não é diretório é aceito", "../../tests/progress/r27/execucao.mjs", "if (!statSync(dir).isDirectory()) return", "if (false) return"],
  ["R27 execução: o erro de perfil não impede o início", "../../tests/progress/r27/execucao.mjs", "  if (bad) {\n    const o = { status: 'test-error', op: 'profile-check'", "  if (false) {\n    const o = { status: 'test-error', op: 'profile-check'"],
  ["R27 execução: perfil vazio é recusado", "../../tests/progress/r27/execucao.mjs", "if (readdirSync(dir).length > 0) return", "if (readdirSync(dir).length >= 0) return"],
  // 5.1b, etapa 7, ajuste das Dec-183, Dec-184 (3), Dec-188 e Dec-193 (3) e (4)
  ["R27 Dec-183: length inválido ainda chama key(i)", "../../tests/progress/r27/execucao.mjs", "valor: rec.length, length: rec.length })\n  else {", "valor: rec.length, length: rec.length })\n  {"],
  ["R27 Dec-183: length inválido não chama getItem", "../../tests/progress/r27/execucao.mjs", "  o = await exec.command('getItem', { name: expectedName })", "  if (rec.anomalias.some((a) => a.causa === 'length')) return rec\n  o = await exec.command('getItem', { name: expectedName })"],
  ["R27 Dec-183: key(i) que não é texto não registra a anomalia", "../../tests/progress/r27/execucao.mjs", "      if (obs.tipo !== 'string') rec.anomalias.push({ causa: 'key', indice: i, valor: obs, length: rec.length })", "      void obs"],
  ["R27 Dec-183: a anomalia de key(i) interrompe a leitura", "../../tests/progress/r27/execucao.mjs", "      if (obs.tipo !== 'string') rec.anomalias.push({ causa: 'key', indice: i, valor: obs, length: rec.length })", "      if (obs.tipo !== 'string') {\n        rec.anomalias.push({ causa: 'key', indice: i, valor: obs, length: rec.length })\n        rec.status = 'interrupted'\n        return rec\n      }"],
  ["R27 Dec-183: a anomalia de length é erro do próprio teste", "../../tests/progress/r27/execucao.mjs", "  if (!validLength(rec.length)) rec.anomalias.push({ causa: 'length', indice: null, valor: rec.length, length: rec.length })", "  if (!validLength(rec.length)) return fail('length', { status: 'test-error', op: 'length', seq: 0, error: { origin: 'test' } })"],
  ["R27 Dec-183: o menos zero deixa de ser length válido", "../../tests/progress/r27/execucao.mjs", "obs.especial === '-0' || ", ""],
  ["R27 Dec-183: length fracionário aceito", "../../tests/progress/r27/execucao.mjs", "Number.isInteger(obs.valor) && obs.valor >= 0))", "obs.valor >= 0))"],
  ["R27 Dec-183: length negativo aceito", "../../tests/progress/r27/execucao.mjs", "Number.isInteger(obs.valor) && obs.valor >= 0", "Number.isInteger(obs.valor)"],
  ["R27 Dec-183: NaN e infinitos viram valor nulo", "../../tests/progress/r27/driver-playwright.mjs", "return { tipo: 'number', especial: Number.isNaN(v) ? 'NaN' : v === Infinity ? 'Infinity' : v === -Infinity ? '-Infinity' : '-0' }", "return { tipo: 'number', valor: null }"],
  ["R27 Dec-183: o campo especial é omitido", "../../tests/progress/r27/driver-playwright.mjs", "return { tipo: 'number', especial: Number.isNaN(v) ? 'NaN' : v === Infinity ? 'Infinity' : v === -Infinity ? '-Infinity' : '-0' }", "return { tipo: 'number' }"],
  ["R27 Dec-183: o menos zero é guardado como número comum", "../../tests/progress/r27/driver-playwright.mjs", "if (Number.isFinite(v) && !Object.is(v, -0)) return", "if (Number.isFinite(v)) return"],
  ["R27 Dec-183: bigint perde o tipo", "../../tests/progress/r27/driver-playwright.mjs", "if (t === 'bigint') return { tipo: 'bigint', valor: String(v) }", "if (t === 'bigint') return { tipo: 'number', valor: Number(v) }"],
  ["R27 Dec-183: undefined, função e symbol viram null", "../../tests/progress/r27/driver-playwright.mjs", "if (t === 'undefined' || t === 'function' || t === 'symbol') return { tipo: t }", "if (t === 'undefined' || t === 'function' || t === 'symbol') return { tipo: null }"],
  ["R27 Dec-183: null vira undefined", "../../tests/progress/r27/driver-playwright.mjs", "if (t === null) return { tipo: null }", "if (t === null) return { tipo: 'undefined' }"],
  ["R27 Dec-183: o texto é normalizado (unidade isolada some)", "../../tests/progress/r27/driver-playwright.mjs", "if (t === 'string') return { tipo: 'string', valor: v }", "if (t === 'string') return { tipo: 'string', valor: v.toWellFormed() }"],
  ["R27 Dec-183: o objeto perde o rótulo", "../../tests/progress/r27/driver-playwright.mjs", "if (t === 'object') return { tipo: 'object', rotulo: Object.prototype.toString.call(v) }", "if (t === 'object') return { tipo: 'object' }"],
  ["R27 Dec-183: a codificação lança exceção em vez de ilegível", "../../tests/progress/r27/driver-playwright.mjs", "    } catch {\n      return { tipo: 'ilegivel' }\n    }\n  }\n  try {", "    } catch (e) {\n      throw e\n    }\n  }\n  try {"],
  ["R27 Dec-183: o comparador lança exceção com valor que não é texto", "../../tests/progress/r27/comparar.mjs", "    else nonTextual++", "    else throw new TypeError('não é texto')"],
  ["R27 Dec-183: o comparador conta como nome qualquer valor textual", "../../tests/progress/r27/comparar.mjs", "o.tipo === 'string' && typeof o.valor === 'string') texts.push(o.valor)", "typeof o.valor === 'string') texts.push(o.valor)"],
  ["R27 Dec-184: a falha operacional do Playwright na leitura não interrompe", "../../tests/progress/r27/execucao.mjs", "    if (isOperational(o)) o = operational(o) // Dec-184 (3): falha operacional do Playwright, não exceção do armazenamento", "    if (isOperational(o)) return rec"],
  ["R27 Dec-184: a falha operacional do Playwright na gravação não interrompe", "../../tests/progress/r27/execucao.mjs", "  if (isOperational(o)) o = operational(o) // Dec-184 (3): termina a execução no ponto da falha", "  // mutante"],
  ["R27 Dec-184: a exceção do armazenamento interrompe a leitura", "../../tests/progress/r27/execucao.mjs", "    } else rec.exception = { call, index, origin: 'storage', name: o.result.name, message: o.result.message }", "    } else (rec.status = 'interrupted'), (rec.exception = { call, index, origin: 'storage', name: o.result.name, message: o.result.message })"],
  ["R27 Dec-184: a distinção pelo nome do erro, não pelo status", "../../tests/progress/r27/execucao.mjs", "    if (isOperational(o)) o = operational(o) // Dec-184 (3): falha operacional do Playwright, não exceção do armazenamento", "    if (isOperational(o) || o.result?.name === 'TimeoutError') o = operational(o)"],
  ["R27 Dec-184: a falha operacional sem o motivo \"falha operacional\"", "../../tests/progress/r27/execucao.mjs", "  'operational-failure': 'não feita, falha operacional',", "  'operational-failure': 'não feita',"],
  ["R27 Dec-188: o critério de pages() só vale no início", "../../tests/progress/r27/execucao.mjs", "    if (op === 'pages' && o.result?.includesNew !== true) {", "    if (op === 'pages' && o.result?.includesNew !== true && !exec.log.some((l) => l.op === 'goto')) {"],
  ["R27 Dec-188: o critério de pages() só vale na reabertura", "../../tests/progress/r27/execucao.mjs", "    if (op === 'pages' && o.result?.includesNew !== true) {", "    if (op === 'pages' && o.result?.includesNew !== true && exec.log.some((l) => l.op === 'goto')) {"],
  ["R27 Dec-188: o critério usa a quantidade maior que zero", "../../tests/progress/r27/execucao.mjs", "if (op === 'pages' && o.result?.includesNew !== true) {", "if (op === 'pages' && !(o.result?.count > 0)) {"],
  ["R27 Dec-188: o critério só vale com menos de duas páginas", "../../tests/progress/r27/execucao.mjs", "if (op === 'pages' && o.result?.includesNew !== true) {", "if (op === 'pages' && o.result?.includesNew !== true && o.result?.count < 2) {"],
  ["R27 Dec-188: o driver diz sempre que a página criada está na lista", "../../tests/progress/r27/driver-playwright.mjs", "includesNew: list.includes(created)", "includesNew: true"],
  ["R27 Dec-193: a distinção do Playwright pela mensagem", "../../tests/progress/r27/carga.mjs", "if (e?.[MARCA] === ORIGEM_PLAYWRIGHT) return { ...info, classe: 'ambigua', origem: 'playwright' }", "if (/playwright/i.test(info.message)) return { ...info, classe: 'ambigua', origem: 'playwright' }"],
  ["R27 Dec-193: módulo do projeto ausente deixa de ser erro do teste", "../../tests/progress/r27/carga.mjs", "if (info.code === 'ERR_MODULE_NOT_FOUND' && ownFileUrl(e.url)) return { ...info, classe: 'teste', origem: 'proprio' }", "if (info.code === 'ERR_MODULE_NOT_FOUND') return { ...info, classe: 'ambigua', origem: 'indeterminada' }"],
  ["R27 Dec-193: a falha de importação do Playwright vira erro do teste", "../../tests/progress/r27/carga.mjs", "if (e?.[MARCA] === ORIGEM_PLAYWRIGHT) return { ...info, classe: 'ambigua', origem: 'playwright' }", "if (e?.[MARCA] === ORIGEM_PLAYWRIGHT) return { ...info, classe: 'teste', origem: 'playwright' }"],
  ["R27 Dec-193: erro sem código na fase A deixa de ser erro do teste", "../../tests/progress/r27/carga.mjs", "if (info.code === null) return { ...info, classe: 'teste', origem: 'proprio' }", "if (info.code === null) return { ...info, classe: 'ambigua', origem: 'indeterminada' }"],
  ["R27 Dec-193: arquivo de dependência instalada conta como módulo do teste", "../../tests/progress/r27/carga.mjs", " && !/\\/node_modules\\//i.test(safeDecode(url))", ""],
  ["R27 Dec-193: o caso ambíguo não encerra o worker", "../../tests/progress/r27/controlador.mjs", "|| nextState === 'test-error' || nextState === 'ambiguous-load')", "|| nextState === 'test-error')"],
  ["R27 Dec-193: fatal sem classificação vira erro do teste", "../../tests/progress/r27/controlador.mjs", "if (err.classe === 'teste') return this._settle({ status: 'test-error'", "if (err.classe !== 'ambigua') return this._settle({ status: 'test-error'"],
  ["R27 Dec-193: o worker confunde a fase do Playwright com a do módulo", "../../tests/progress/r27/worker.mjs", "  fase = FASE_PLAYWRIGHT\n", "  fase = FASE_MODULO\n"],
  ["R27 Dec-193: o worker não chama loadEngine", "../../tests/progress/r27/worker.mjs", "typeof mod.loadEngine === 'function' ? await mod.loadEngine(engineName) : undefined", "undefined"],
  ["R27 Dec-193: o módulo do driver importa o Playwright (fase A)", "../../tests/progress/r27/driver-playwright.mjs", "import { playwrightLoadError } from './carga.mjs'", "import { playwrightLoadError } from './carga.mjs'\nimport 'playwright'"],
  ["R27 Dec-193: createDriver importa o Playwright fora de loadEngine", "../../tests/progress/r27/driver-playwright.mjs", "  if (!engine) throw new Error('driver: motor não carregado (defeito do teste)')", "  if (!engine) engine = (await import('playwright'))[engineName]"],
  ["R27 Dec-193: loadEngine marca também o erro do próprio teste", "../../tests/progress/r27/driver-playwright.mjs", "throw new Error(`motor desconhecido: ${engineName}`)", "throw playwrightLoadError(new Error(`motor desconhecido: ${engineName}`))"],
  ["R27 Dec-193: loadEngine não marca a falha de importação", "../../tests/progress/r27/driver-playwright.mjs", "    throw playwrightLoadError(e)\n  }\n  const engine", "    throw e\n  }\n  const engine"],
  // 5.1b, etapa 8: encerramento real e verificação da limpeza (Dec-153, Dec-154, Dec-168, Dec-189; plano 14.51; G1 e G2)
  ["R27 etapa 8: o auxiliar é executado com shell", "../../tests/progress/r27/encerramento.mjs", "shell: false,", "shell: true,"],
  ["R27 etapa 8: a janela do auxiliar não é oculta", "../../tests/progress/r27/encerramento.mjs", "windowsHide: true, stdio", "windowsHide: false, stdio"],
  ["R27 etapa 8: a entrada padrão do auxiliar fica aberta", "../../tests/progress/r27/encerramento.mjs", "stdio: ['ignore', 'pipe', 'pipe']", "stdio: ['pipe', 'pipe', 'pipe']"],
  ["R27 etapa 8: o auxiliar que estoura o limite não recebe o encerramento", "../../tests/progress/r27/encerramento.mjs", "sent = child.kill() === true", "sent = true"],
  ["R27 etapa 8: o envio do encerramento é presumido", "../../tests/progress/r27/encerramento.mjs", "rec.encerramentoDoAuxiliar.enviado = sent", "rec.encerramentoDoAuxiliar.enviado = true"],
  ["R27 etapa 8: a saída do auxiliar é presumida observada no limite", "../../tests/progress/r27/encerramento.mjs", "      end('timeout') // sem espera adicional", "      rec.encerramentoDoAuxiliar.saidaObservada = true\n      end('timeout')"],
  ["R27 etapa 8: a saída é registrada mesmo sem envio do encerramento", "../../tests/progress/r27/encerramento.mjs", "if (rec.encerramentoDoAuxiliar.enviado) rec.encerramentoDoAuxiliar.saidaObservada = true // só quando observada", "rec.encerramentoDoAuxiliar.saidaObservada = true"],
  ["R27 etapa 8: espera adicional depois de encerrar o auxiliar", "../../tests/progress/r27/encerramento.mjs", "      end('timeout') // sem espera adicional", "      setTimeout(() => end('timeout'), 1500)"],
  ["R27 etapa 8: a espera do auxiliar termina no evento exit, antes da saída completa", "../../tests/progress/r27/encerramento.mjs", "if (rec.encerramentoDoAuxiliar.enviado) rec.encerramentoDoAuxiliar.saidaObservada = true // só quando observada", "if (rec.encerramentoDoAuxiliar.enviado) rec.encerramentoDoAuxiliar.saidaObservada = true\n      end(signal ? 'signal' : 'exit')"],
  ["R27 etapa 8: o teto da saída do auxiliar é ignorado", "../../tests/progress/r27/encerramento.mjs", "if (bytes >= maxOutput) {", "if (false) {"],
  ["R27 etapa 8: o PID do auxiliar não é registrado", "../../tests/progress/r27/encerramento.mjs", "if (registry && rec.auxPid !== null) registry.push(", "if (false) registry.push("],
  ["R27 etapa 8: o taskkill sem a árvore (/T)", "../../tests/progress/r27/encerramento.mjs", "'/PID', String(pid), '/T', '/F'", "'/PID', String(pid), '/F'"],
  ["R27 etapa 8: o taskkill sem /F", "../../tests/progress/r27/encerramento.mjs", "'/T', '/F']", "'/T']"],
  ["R27 etapa 8: o PID do controlador não é recusado", "../../tests/progress/r27/encerramento.mjs", "if (pid === process.pid) return", "if (false) return"],
  ["R27 etapa 8: PID zero ou negativo não é recusado", "../../tests/progress/r27/encerramento.mjs", "if (!Number.isInteger(pid) || pid <= 0) return { ...base", "if (!Number.isInteger(pid)) return { ...base"],
  ["R27 etapa 8: janela do taskkill diferente da espera A", "../../tests/progress/r27/encerramento.mjs", "limitMs = CLEANUP_LIMITS.exit, run = runAux", "limitMs = CLEANUP_LIMITS.exit + 1000, run = runAux"],
  ["R27 etapa 8: o código 128 do taskkill é tratado como sucesso", "../../tests/progress/r27/encerramento.mjs", "if (r.code === 0) return { ...base, status: 'ok' }", "if (r.code === 0 || r.code === 128) return { ...base, status: 'ok' }"],
  ["R27 etapa 8: o taskkill é classificado pela mensagem", "../../tests/progress/r27/encerramento.mjs", "if (r.code === 0) return { ...base, status: 'ok' }", "if (r.code === 0 && !/ERRO/.test(r.stderr)) return { ...base, status: 'ok' }"],
  ["R27 etapa 8: o código bruto do taskkill é descartado", "../../tests/progress/r27/encerramento.mjs", "pid, codigo: r.code ?? null, sinal:", "pid, codigo: null, sinal:"],
  ["R27 etapa 8: o taskkill encerrado por sinal é sucesso", "../../tests/progress/r27/encerramento.mjs", "status: 'erro', motivo: 'encerrado-por-sinal' }\n  if (r.code", "status: 'ok', motivo: 'encerrado-por-sinal' }\n  if (r.code"],
  ["R27 etapa 8: o tempo esgotado do taskkill vira erro genérico", "../../tests/progress/r27/encerramento.mjs", "if (r.status === 'timeout') return { ...base, status: 'timeout' }", "if (r.status === 'timeout') return { ...base, status: 'erro' }"],
  ["R27 etapa 8: o terminator lança exceção", "../../tests/progress/r27/encerramento.mjs", "return { ...base, status: 'erro', erro: { name: e?.name ?? null, message: msg(e) } }", "throw e", "assert-any"],
  ["R27 etapa 8: consulta com código de saída diferente de 0 é aceita", "../../tests/progress/r27/encerramento.mjs", "else if (r.code !== 0) falha", "else if (false) falha"],
  ["R27 etapa 8: consulta com saída truncada é aceita", "../../tests/progress/r27/encerramento.mjs", "else if (r.truncado) falha", "else if (false) falha"],
  ["R27 etapa 8: saída que não está completa é aceita", "../../tests/progress/r27/encerramento.mjs", "if (o.completo !== true) return { ok: false, motivo: 'incompleto' }", "if (o.completo === undefined) return { ok: false, motivo: 'incompleto' }"],
  ["R27 etapa 8: versão desconhecida da saída é aceita", "../../tests/progress/r27/encerramento.mjs", "if (o === null || typeof o !== 'object' || o.versao !== 1) return { ok: false, motivo: 'versao-desconhecida' }", "if (o === null || typeof o !== 'object') return { ok: false, motivo: 'versao-desconhecida' }"],
  ["R27 etapa 8: lista vazia de processos é aceita", "../../tests/progress/r27/encerramento.mjs", "o.processos.length === 0 ||", ""],
  ["R27 etapa 8: linhas de processo não são validadas", "../../tests/progress/r27/encerramento.mjs", "!o.processos.every(validRow)", "false"],
  ["R27 etapa 8: consulta que estoura o limite é limpa", "../../tests/progress/r27/encerramento.mjs", "if (r.status === 'timeout') falha = { status: 'timeout', ...aux }", "if (r.status === 'timeout') falha = { status: 'sem-remanescentes', ...aux }"],
  ["R27 etapa 8: o auxiliar com falha ao iniciar vale como saída lida", "../../tests/progress/r27/encerramento.mjs", "else if (r.status === 'spawn-error') falha", "else if (false) falha"],
  ["R27 etapa 8: o auxiliar encerrado por sinal vale como saída lida", "../../tests/progress/r27/encerramento.mjs", "else if (r.status === 'signal') falha", "else if (false) falha"],
  ["R27 etapa 8: perfil vazio é consultado", "../../tests/progress/r27/encerramento.mjs", "if (typeof profileDir !== 'string' || profileDir === '') return", "if (typeof profileDir !== 'string') return"],
  ["R27 etapa 8: limite da verificação diferente de 10 000 ms", "../../tests/progress/r27/encerramento.mjs", "limitMs = CLEANUP_LIMITS.verificacao,", "limitMs = CLEANUP_LIMITS.verificacao + 1,"],
  ["R27 etapa 8: o perfil vai na linha de comando da consulta", "../../tests/progress/r27/encerramento.mjs", "args: snapshotArgs(), limitMs, registry", "args: [...snapshotArgs(), profileDir], limitMs, registry"],
  ["R27 etapa 8: o casamento do perfil sem fronteira", "../../tests/progress/r27/encerramento.mjs", "if (next === undefined || !/[a-z0-9_.-]/.test(next)) return true", "if (true) return true"],
  ["R27 etapa 8: o casamento do perfil diferencia maiúsculas", "../../tests/progress/r27/encerramento.mjs", "const hay = String(cmd).replace(/\\//g, '\\\\').toLowerCase()", "const hay = String(cmd).replace(/\\//g, '\\\\')"],
  ["R27 etapa 8: o casamento do perfil não normaliza as barras", "../../tests/progress/r27/encerramento.mjs", "const hay = String(cmd).replace(/\\//g, '\\\\').toLowerCase()", "const hay = String(cmd).toLowerCase()"],
  ["R27 etapa 8: só a primeira ocorrência do perfil vale", "../../tests/progress/r27/encerramento.mjs", "i = hay.indexOf(profileNorm, i + 1)) {", "i = -1) {"],
  ["R27 etapa 8: o controlador é remanescente", "../../tests/progress/r27/encerramento.mjs", "if (r.pid === controllerPid || own.has(r.pid)) continue", "if (own.has(r.pid)) continue"],
  ["R27 etapa 8: os auxiliares do controlador não são excluídos", "../../tests/progress/r27/encerramento.mjs", "for (const a of registry) for (const r of rows) if (r.pid === a.pid && r.ppid === controllerPid && r.name.toLowerCase() === a.nome) own.add(r.pid)", ""],
  ["R27 etapa 8: o auxiliar é excluído só pelo PID", "../../tests/progress/r27/encerramento.mjs", "r.pid === a.pid && r.ppid === controllerPid && r.name.toLowerCase() === a.nome", "r.pid === a.pid"],
  ["R27 etapa 8: o auxiliar é excluído sem conferir o processo pai", "../../tests/progress/r27/encerramento.mjs", "r.pid === a.pid && r.ppid === controllerPid && r.name.toLowerCase() === a.nome", "r.pid === a.pid && r.name.toLowerCase() === a.nome"],
  ["R27 etapa 8: o auxiliar é excluído sem conferir o nome esperado", "../../tests/progress/r27/encerramento.mjs", "r.pid === a.pid && r.ppid === controllerPid && r.name.toLowerCase() === a.nome", "r.pid === a.pid && r.ppid === controllerPid"],
  ["R27 etapa 8: o auxiliar é excluído só pelo nome", "../../tests/progress/r27/encerramento.mjs", "r.pid === a.pid && r.ppid === controllerPid && r.name.toLowerCase() === a.nome", "r.name.toLowerCase() === a.nome"],
  ["R27 etapa 8: o nome esperado do auxiliar diferencia maiúsculas", "../../tests/progress/r27/encerramento.mjs", "r.ppid === controllerPid && r.name.toLowerCase() === a.nome", "r.ppid === controllerPid && r.name === a.nome"],
  ["R27 etapa 8: a consulta não se exclui pelo PID que informa", "../../tests/progress/r27/encerramento.mjs", "const own = new Set([snapshot.consultaPid])", "const own = new Set()"],
  ["R27 etapa 8: o conhost do auxiliar não é excluído", "../../tests/progress/r27/encerramento.mjs", "if (r.name.toLowerCase() === 'conhost.exe' && p && own.has(p.pid) && r.created !== null && p.created !== null && r.created >= p.created) own.add(r.pid)", "if (false) own.add(r.pid)"],
  ["R27 etapa 8: o conhost do auxiliar é reconhecido sem conferir o nome", "../../tests/progress/r27/encerramento.mjs", "if (r.name.toLowerCase() === 'conhost.exe' && p &&", "if (p &&"],
  ["R27 etapa 8: o conhost é reconhecido sem conferir que o pai é um auxiliar", "../../tests/progress/r27/encerramento.mjs", "&& p && own.has(p.pid) && r.created", "&& p && r.created"],
  ["R27 etapa 8: o conhost é reconhecido sem validar a data da relação", "../../tests/progress/r27/encerramento.mjs", "own.has(p.pid) && r.created !== null && p.created !== null && r.created >= p.created) own.add", "own.has(p.pid)) own.add"],
  ["R27 etapa 8: candidato sem linha de comando é ignorado", "../../tests/progress/r27/encerramento.mjs", "if (CANDIDATES.has(r.name.toLowerCase())) indeterminados.push(", "if (false) indeterminados.push("],
  ["R27 etapa 8: o nome do candidato diferencia maiúsculas", "../../tests/progress/r27/encerramento.mjs", "CANDIDATES.has(r.name.toLowerCase())", "CANDIDATES.has(r.name)"],
  ["R27 etapa 8: consulta incompleta é tratada como limpa", "../../tests/progress/r27/encerramento.mjs", "indeterminados.length > 0 ? 'incompleta' : 'sem-remanescentes'", "indeterminados.length > 0 ? 'sem-remanescentes' : 'sem-remanescentes'"],
  ["R27 etapa 8: o indeterminado prevalece sobre o remanescente comprovado", "../../tests/progress/r27/encerramento.mjs", "const status = remanescentes.length > 0 ? 'remanescentes' : indeterminados.length > 0 ? 'incompleta' : 'sem-remanescentes'", "const status = indeterminados.length > 0 ? 'incompleta' : remanescentes.length > 0 ? 'remanescentes' : 'sem-remanescentes'"],
  ["R27 etapa 8: o parentesco ignora a data de criação", "../../tests/progress/r27/encerramento.mjs", "const link = parent !== undefined && cur.created !== null && parent.created !== null && cur.created >= parent.created", "const link = parent !== undefined"],
  ["R27 etapa 8: o worker é identificado só pelo PID", "../../tests/progress/r27/encerramento.mjs", "r.pid === worker.pid && r.created !== null && r.created === worker.created", "r.pid === worker.pid"],
  ["R27 etapa 8: o worker é reconhecido com tolerância na data de criação", "../../tests/progress/r27/encerramento.mjs", "r.created !== null && r.created === worker.created", "r.created !== null && Math.abs(r.created - worker.created) <= 2000"],
  ["R27 etapa 8: o órfão de um worker já morto não é considerado", "../../tests/progress/r27/encerramento.mjs", "(r) => worker !== null && r.ppid === worker.pid && r.created !== null", "(r) => worker !== null && false && r.created !== null"],
  ["R27 etapa 8: o órfão vale mesmo se criado depois do fim do worker", "../../tests/progress/r27/encerramento.mjs", "&& r.created <= (worker.exitWall ?? now)", ""],
  ["R27 etapa 8: o órfão vale se criado antes do worker", "../../tests/progress/r27/encerramento.mjs", "r.created >= worker.created && r.created <= (worker.exitWall", "r.created <= (worker.exitWall"],
  ["R27 etapa 8: o limite inferior do órfão exclui o instante da criação do worker", "../../tests/progress/r27/encerramento.mjs", "r.created >= worker.created && r.created <=", "r.created > worker.created && r.created <="],
  ["R27 etapa 8: o limite superior do órfão exclui o instante do fim do worker", "../../tests/progress/r27/encerramento.mjs", "r.created <= (worker.exitWall ?? now)", "r.created < (worker.exitWall ?? now)"],
  ["R27 etapa 8: o fim do worker é ignorado na regra do órfão", "../../tests/progress/r27/encerramento.mjs", "exitWall: exec.exit?.wall ?? null } : null", "exitWall: null } : null"],
  ["R27 etapa 8: a verificação por perfil some quando há parentesco", "../../tests/progress/r27/encerramento.mjs", "if (hasCmd && matchesProfile(r.cmd, prof)) motivos.push('perfil')", "if (hasCmd && matchesProfile(r.cmd, prof) && !descends(r)) motivos.push('perfil')"],
  ["R27 etapa 8: o worker ainda presente não é remanescente", "../../tests/progress/r27/encerramento.mjs", "if (isWorker(r)) motivos.push('worker-presente')", "if (false) motivos.push('worker-presente')"],
  ["R27 etapa 8: o parentesco está desligado", "../../tests/progress/r27/encerramento.mjs", "else if (descends(r)) motivos.push('parentesco')", "else if (false) motivos.push('parentesco')"],
  ["R27 etapa 8: o parentesco só alcança um nível", "../../tests/progress/r27/encerramento.mjs", "if (isWorker(parent)) return true\n      cur = parent", "if (isWorker(parent)) return true\n      return false"],
  ["R27 etapa 8: o exit anterior à emissão não satisfaz a espera (G1)", "../../tests/progress/r27/encerramento.mjs", "if (exit.at < call.at) return { ...base, exited: true,", "if (exit.at < call.at) return { ...base, exited: false,"],
  ["R27 etapa 8: o exit sem emissão não satisfaz a espera (G1)", "../../tests/progress/r27/encerramento.mjs", "if (exit !== null) return { ...base, exited: true, quando: 'antes-da-emissao', waitedMs: 0 }", "if (false) return { ...base }"],
  ["R27 etapa 8: a janela da espera A é maior que 10 000 ms", "../../tests/progress/r27/encerramento.mjs", "if (exit.at <= call.at + limitMs)", "if (exit.at <= call.at + limitMs * 2)"],
  ["R27 etapa 8: o exit no instante exato do limite não vale", "../../tests/progress/r27/encerramento.mjs", "if (exit.at <= call.at + limitMs)", "if (exit.at < call.at + limitMs)"],
  ["R27 etapa 8: o tempo de espera da A não é medido", "../../tests/progress/r27/encerramento.mjs", "waitedMs: Math.round(exit.at - call.at)", "waitedMs: 0"],
  ["R27 etapa 8: execução sem worker não satisfaz a espera", "../../tests/progress/r27/encerramento.mjs", "return { ...base, exited: true, quando: 'nunca-iniciado', waitedMs: 0 }", "return { ...base, exited: false, quando: 'nunca-iniciado', waitedMs: 0 }"],
  ["R27 etapa 8: sem emissão o taskkill é registrado como feito", "../../tests/progress/r27/encerramento.mjs", "return { status: 'nao-chamado' }", "return { status: 'ok' }"],
  ["R27 etapa 8: o terminate que não volta é tratado como sucesso", "../../tests/progress/r27/encerramento.mjs", "return { status: 'sem-resultado' }", "return { status: 'ok' }"],
  ["R27 etapa 8: o erro do terminate injetado é engolido", "../../tests/progress/r27/encerramento.mjs", "if (exec.terminateError) return", "if (false) return"],
  ["R27 etapa 8: o retorno inesperado do terminate é aceito", "../../tests/progress/r27/encerramento.mjs", "if (r === null || typeof r !== 'object' || typeof r.status !== 'string')", "if (r === null)"],
  ["R27 etapa 8: a janela da espera A não é completada antes da consulta", "../../tests/progress/r27/encerramento.mjs", "if (remaining > 0) await exec.waitForExit(remaining)", "if (false) await exec.waitForExit(remaining)"],
  ["R27 etapa 8: a consulta é pulada quando o taskkill falha", "../../tests/progress/r27/encerramento.mjs", "const c = await verifyCleanup({ profileDir, worker, registry, limitMs: limits.verificacao, run, powershell })", "const c = b.status === 'ok' || b.status === 'nao-chamado' ? await verifyCleanup({ profileDir, worker, registry, limitMs: limits.verificacao, run, powershell }) : { status: 'erro' }"],
  ["R27 etapa 8: o worker que não saiu não impede a confirmação", "../../tests/progress/r27/encerramento.mjs", "if (a?.exited !== true) motivos.push('worker-nao-saiu')", "if (false) motivos.push(1)"],
  ["R27 etapa 8: o tempo esgotado do taskkill não impede a confirmação", "../../tests/progress/r27/encerramento.mjs", "motivos.push('taskkill-timeout')", "void 0"],
  ["R27 etapa 8: o código diferente de 0 do taskkill não impede a confirmação (G2)", "../../tests/progress/r27/encerramento.mjs", "motivos.push('taskkill-codigo')", "void 0"],
  ["R27 etapa 8: o taskkill recusado não impede a confirmação", "../../tests/progress/r27/encerramento.mjs", "motivos.push('taskkill-recusado')", "void 0"],
  ["R27 etapa 8: o taskkill sem resultado não impede a confirmação", "../../tests/progress/r27/encerramento.mjs", "motivos.push('taskkill-sem-resultado')", "void 0"],
  ["R27 etapa 8: o erro do taskkill não impede a confirmação", "../../tests/progress/r27/encerramento.mjs", "motivos.push('taskkill-erro')", "void 0"],
  ["R27 etapa 8: o remanescente não impede a confirmação", "../../tests/progress/r27/encerramento.mjs", "motivos.push('remanescentes')", "void 0"],
  ["R27 etapa 8: a consulta incompleta não impede a confirmação", "../../tests/progress/r27/encerramento.mjs", "motivos.push('consulta-incompleta')", "void 0"],
  ["R27 etapa 8: o tempo esgotado da consulta não impede a confirmação", "../../tests/progress/r27/encerramento.mjs", "motivos.push('consulta-timeout')", "void 0"],
  ["R27 etapa 8: o erro da consulta não impede a confirmação", "../../tests/progress/r27/encerramento.mjs", "motivos.push('consulta-erro')", "void 0"],
  ["R27 etapa 8: a linha de comando indisponível não é registrada como motivo", "../../tests/progress/r27/encerramento.mjs", "if ((c?.indeterminados?.length ?? 0) > 0) motivos.push('linha-de-comando-indisponivel')", "if (false) motivos.push(1)"],
  ["R27 etapa 8: a limpeza é confirmada com um único motivo de falha", "../../tests/progress/r27/encerramento.mjs", "motivos.length === 0 ? 'confirmada' : 'nao-confirmada'", "motivos.length <= 1 ? 'confirmada' : 'nao-confirmada'"],
  ["R27 etapa 8: o registro de limpeza não é acrescentado", "../../tests/progress/r27/execucao.mjs", "if (limpeza) {", "if (false) {"],
  ["R27 etapa 8: a falha ao executar a limpeza é limpeza confirmada", "../../tests/progress/r27/execucao.mjs", "situacao: 'nao-confirmada', motivos: ['limpeza-falhou-ao-executar']", "situacao: 'confirmada', motivos: ['limpeza-falhou-ao-executar']"],
  ["R27 etapa 8: o limite da espera A é diferente de 10 000 ms", "../../tests/progress/r27/limites.mjs", "exit: 10000, verificacao: 10000", "exit: 9000, verificacao: 10000"],
  ["R27 etapa 8: o limite da captura da identidade é diferente de 10 000 ms", "../../tests/progress/r27/limites.mjs", "identidade: 10000", "identidade: 12000"],
  ["R27 etapa 8: o limite da verificação é diferente de 10 000 ms", "../../tests/progress/r27/limites.mjs", "exit: 10000, verificacao: 10000", "exit: 10000, verificacao: 12000"],
  ["R27 etapa 8: o controlador não guarda o instante da emissão", "../../tests/progress/r27/controlador.mjs", "reason, at: performance.now() })", "reason, at: 0 })"],
  ["R27 etapa 8: o controlador descarta o retorno do terminate", "../../tests/progress/r27/controlador.mjs", "this.terminateResult = (await this.terminate({ pid: this.pid, run: this.run, reason })) ?? null", "await this.terminate({ pid: this.pid, run: this.run, reason })"],
  ["R27 etapa 8: o controlador não guarda o relógio de parede do fim do worker", "../../tests/progress/r27/controlador.mjs", "at: performance.now(), wall: Date.now() }", "at: performance.now(), wall: 0 }"],

  // 5.1b, etapa 8 (correções da auditoria): identidade real do worker, auxiliares por PID, pai e nome, sem tolerância de relógio
  ["R27 etapa 8, identidade: o limite da captura é diferente do próprio", "../../tests/progress/r27/encerramento.mjs", "limitMs = CLEANUP_LIMITS.identidade, run", "limitMs = CLEANUP_LIMITS.identidade + 1, run"],
  ["R27 etapa 8, identidade: o createCleanup usa o limite de outra janela", "../../tests/progress/r27/encerramento.mjs", "limitMs: limits.identidade ?? CLEANUP_LIMITS.identidade", "limitMs: limits.verificacao"],
  ["R27 etapa 8, identidade: a captura não informa o PID ao executor", "../../tests/progress/r27/encerramento.mjs", "args: identityArgs(pid), limitMs, registry, pid })", "args: identityArgs(pid), limitMs, registry })"],
  ["R27 etapa 8, identidade: o auxiliar da captura não é rastreado", "../../tests/progress/r27/encerramento.mjs", "args: identityArgs(pid), limitMs, registry, pid })", "args: identityArgs(pid), limitMs, pid })"],
  ["R27 etapa 8, identidade: a captura não aplica o limite", "../../tests/progress/r27/encerramento.mjs", "args: identityArgs(pid), limitMs, registry, pid })", "args: identityArgs(pid), limitMs: 60000, registry, pid })"],
  ["R27 etapa 8, identidade: o script não filtra o PID", "../../tests/progress/r27/encerramento.mjs", "Get-CimInstance Win32_Process -Filter 'ProcessId = ${pid}'", "Get-CimInstance Win32_Process"],
  ["R27 etapa 8, identidade: o PID inválido é executado", "../../tests/progress/r27/encerramento.mjs", "if (!Number.isInteger(pid) || pid <= 0) return { status: 'recusada', motivo: 'pid-invalido' }", ""],
  ["R27 etapa 8, identidade: o caminho do worker ausente é aceito", "../../tests/progress/r27/encerramento.mjs", "if (typeof workerPath !== 'string' || workerPath === '') return { status: 'recusada', motivo: 'caminho-do-worker-invalido' }", ""],
  ["R27 etapa 8, identidade: o PID não é conferido", "../../tests/progress/r27/encerramento.mjs", "if (r.pid !== pid) falhas.push('pid')", ""],
  ["R27 etapa 8, identidade: o processo pai não é conferido", "../../tests/progress/r27/encerramento.mjs", "if (r.ppid !== controllerPid) falhas.push('processo-pai')", ""],
  ["R27 etapa 8, identidade: o nome node.exe não é conferido", "../../tests/progress/r27/encerramento.mjs", "if (r.name.toLowerCase() !== 'node.exe') falhas.push('nome')", ""],
  ["R27 etapa 8, identidade: o nome diferencia maiúsculas", "../../tests/progress/r27/encerramento.mjs", "r.name.toLowerCase() !== 'node.exe'", "r.name !== 'node.exe'"],
  ["R27 etapa 8, identidade: o caminho do worker não é conferido", "../../tests/progress/r27/encerramento.mjs", "|| !matchesProfile(r.cmd, normalizePath(workerPath))", ""],
  ["R27 etapa 8, identidade: o caminho do worker dispensa a fronteira", "../../tests/progress/r27/encerramento.mjs", "!matchesProfile(r.cmd, normalizePath(workerPath))", "!String(r.cmd).toLowerCase().replace(/\\//g, '\\\\').includes(normalizePath(workerPath))"],
  ["R27 etapa 8, identidade: a data de criação não é exigida", "../../tests/progress/r27/encerramento.mjs", "if (r.created === null) falhas.push('data-de-criacao')", ""],
  ["R27 etapa 8, identidade: os critérios não satisfeitos não reprovam", "../../tests/progress/r27/encerramento.mjs", "if (falhas.length > 0) return { ok: false, motivo: 'criterios-nao-satisfeitos'", "if (falhas.length > 99) return { ok: false, motivo: 'criterios-nao-satisfeitos'"],
  ["R27 etapa 8, identidade: o processo ausente é aceito", "../../tests/progress/r27/encerramento.mjs", "if (r === null || r === undefined) return { ok: false, motivo: 'processo-ausente', falhas: ['processo-ausente'] }", ""],
  ["R27 etapa 8, identidade: a saída incompleta da captura vale", "../../tests/progress/r27/encerramento.mjs", "if (o.completo !== true) return { ok: false, motivo: 'incompleto', falhas: [] }", ""],
  ["R27 etapa 8, identidade: a versão desconhecida da captura vale", "../../tests/progress/r27/encerramento.mjs", "if (o === null || typeof o !== 'object' || o.versao !== 1) return { ok: false, motivo: 'versao-desconhecida', falhas: [] }", ""],
  ["R27 etapa 8, identidade: o processo inválido da captura vale", "../../tests/progress/r27/encerramento.mjs", "if (!validRow(r)) return { ok: false, motivo: 'processo-invalido', falhas: ['processo-invalido'] }", "", "assert-any"],
  ["R27 etapa 8, identidade: o worker nunca criado não dispensa a captura", "../../tests/progress/r27/encerramento.mjs", "if (exec.pid === null || exec.pid === undefined) return (captured = { status: 'nao-aplicavel' })", ""],
  ["R27 etapa 8, identidade: a captura que lança exceção escapa", "../../tests/progress/r27/encerramento.mjs", "captured = { status: 'erro', motivo: 'falha-ao-executar', erro: { name: e?.name ?? null, message: msg(e) } }\n    }\n    return captured", "throw e\n    }\n    return captured", "assert-any"],
  ["R27 etapa 8, identidade: a identidade é dada como comprovada sem captura", "../../tests/progress/r27/encerramento.mjs", "const proven = captured?.status === 'capturada'", "const proven = captured !== null", "assert-any"],
  ["R27 etapa 8, identidade: o launch emitido não é reconhecido", "../../tests/progress/r27/encerramento.mjs", "(exec.log ?? []).some((e) => e.op === 'launch')", "(exec.log ?? []).some((e) => e.op === 'goto')"],
  ["R27 etapa 8, identidade: nunca há penalidade", "../../tests/progress/r27/encerramento.mjs", "penaliza: hasWorker && launchEmitido && !proven", "penaliza: false"],
  ["R27 etapa 8, identidade: há penalidade sem o launch", "../../tests/progress/r27/encerramento.mjs", "penaliza: hasWorker && launchEmitido && !proven", "penaliza: hasWorker && !proven"],
  ["R27 etapa 8, identidade: há penalidade sem worker", "../../tests/progress/r27/encerramento.mjs", "penaliza: hasWorker && launchEmitido && !proven", "penaliza: launchEmitido && !proven"],
  ["R27 etapa 8, identidade: o veredito ignora a penalidade", "../../tests/progress/r27/encerramento.mjs", "if (identidade?.penaliza === true) motivos.push('identidade-do-worker-indisponivel')", ""],
  ["R27 etapa 8, identidade: o veredito não recebe a identidade", "../../tests/progress/r27/encerramento.mjs", "veredito: cleanupVerdict({ a, b, c, identidade })", "veredito: cleanupVerdict({ a, b, c })"],
  ["R27 etapa 8, identidade: o runExecution não captura a identidade", "../../tests/progress/r27/execucao.mjs", "await limpeza.captureIdentity({ exec })", "void 0"],
  ["R27 etapa 8, identidade: a falha da captura escapa do runExecution", "../../tests/progress/r27/execucao.mjs", "    } catch {\n      // sem identidade comprovada", "    } catch (e) {\n      throw e\n      // sem identidade comprovada", "assert-any"],
  ["R27 etapa 8, auxiliar: o registro do auxiliar não leva o nome esperado", "../../tests/progress/r27/encerramento.mjs", "nome: exeName(command)", "nome: command"],
  ["R27 etapa 8, auxiliar: o nome esperado não ganha a extensão", "../../tests/progress/r27/encerramento.mjs", "return b.includes('.') ? b : `${b}.exe`", "return b"],
  ["R27 etapa 8, auxiliar: o nome esperado vem do caminho inteiro", "../../tests/progress/r27/encerramento.mjs", "basename(String(command)).toLowerCase()", "String(command).toLowerCase()"],
  ["R27 etapa 8, auxiliar: o nome esperado diferencia maiúsculas", "../../tests/progress/r27/encerramento.mjs", "basename(String(command)).toLowerCase()", "basename(String(command))"],
]

function prepare() {
  rmSync(OUT, { recursive: true, force: true })
  mkdirSync(join(OUT, 'knowledge/modules/m01-infra-global'), { recursive: true })
  mkdirSync(join(OUT, 'docs/a3'), { recursive: true })
  cpSync(join(ROOT, 'src/progress'), join(OUT, 'src/progress'), { recursive: true })
  cpSync(join(ROOT, 'tests/progress/unit'), join(OUT, 'tests/progress/unit'), { recursive: true })
  cpSync(join(ROOT, 'knowledge/modules/m01-infra-global/legacy-ids.json'), join(OUT, 'knowledge/modules/m01-infra-global/legacy-ids.json'))
  cpSync(join(ROOT, 'docs/a3/a3-5-plano.md'), join(OUT, 'docs/a3/a3-5-plano.md'))
  // 5.1b: o catálogo que o app lê, o adaptador do catálogo e o adaptador do armazenamento (testes de modules e web-storage)
  for (const d of ['modules', 'entities']) cpSync(join(ROOT, 'knowledge', d), join(OUT, 'knowledge', d), { recursive: true })
  mkdirSync(join(OUT, 'knowledge/relations'), { recursive: true })
  cpSync(join(ROOT, 'knowledge/relations/catalog.json'), join(OUT, 'knowledge/relations/catalog.json'))
  cpSync(join(ROOT, 'src/knowledge'), join(OUT, 'src/knowledge'), { recursive: true })
  cpSync(join(ROOT, 'src/domain'), join(OUT, 'src/domain'), { recursive: true })
  mkdirSync(join(OUT, 'src/state'), { recursive: true })
  cpSync(join(ROOT, 'src/state/web-storage.ts'), join(OUT, 'src/state/web-storage.ts'))
  // 5.1b, etapa 6: gerador e comparador da R27
  cpSync(join(ROOT, 'tests/progress/r27'), join(OUT, 'tests/progress/r27'), { recursive: true })
}

/** Roda todos os arquivos de teste de unidade (T-5: inclusive protocol.test.mjs). */
function runTests() {
  const dir = join(OUT, 'tests/progress/unit')
  const files = readdirSync(dir).filter((f) => f.endsWith('.test.mjs')).sort().map((f) => join(dir, f))
  const r = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--test', '--test-timeout=30000', '--test-reporter=spec', ...files], { timeout: 240000, encoding: 'utf8', maxBuffer: 1 << 28 })
  return { status: r.status, out: (r.stdout ?? '') + (r.stderr ?? '') }
}

/**
 * Como o mutante foi detectado (T-3). 'assert': ao menos uma asserção falhou e nenhum teste falhou por erro de
 * execução (TypeError, ReferenceError, RangeError); 'r3': o espião registrou gravação na v1; 'link': erro de
 * ligação de uma importação de tipo sem `type` (Dec-95).
 */
function verdict(out, expect) {
  const assertion = /AssertionError|ERR_ASSERTION/.test(out)
  // só as linhas de erro impressas pelo executor (não o nome de um teste que cite o erro)
  const crash = /^\s*(TypeError|ReferenceError|RangeError|SyntaxError|Error)( \[[A-Z_]+\])?:/m.test(out)
  if (expect === 'r3') return /R3: \d+ tentativa/.test(out)
  if (expect === 'link') return /does not provide an export named/.test(out)
  // a própria exceção é o comportamento errado: detectada por assert.doesNotThrow
  if (expect === 'assert-any') return assertion
  return assertion && !crash
}

prepare()
const base = runTests()
if (base.status !== 0) {
  console.error('A cópia sem mutante já falha: corrija os testes antes.')
  process.exit(2)
}
let bad = 0
for (const [name, file, from, to, expect = 'assert'] of MUTANTS) {
  // MUTANT_ONLY=<parte do nome>: roda só os mutantes cujo nome contém o texto (diagnóstico)
  if (process.env.MUTANT_ONLY && !name.includes(process.env.MUTANT_ONLY)) continue
  const path = join(OUT, 'src/progress', file)
  const orig = readFileSync(join(ROOT, 'src/progress', file), 'utf8')
  if (orig.split(from).length !== 2) {
    console.log(`ERRO     ${name}: trecho não encontrado exatamente uma vez em ${file}`)
    bad++
    continue
  }
  writeFileSync(path, orig.replace(from, () => to))
  const { status, out } = runTests()
  writeFileSync(path, orig)
  // diagnóstico: MUTANT_DEBUG=<parte do nome> mostra os testes que falharam por erro de execução
  if (process.env.MUTANT_DEBUG && name.includes(process.env.MUTANT_DEBUG)) {
    const ls = out.split('\n')
    ls.forEach((l, i) => {
      if (/^\s*(TypeError|ReferenceError|RangeError|SyntaxError|Error)( \[[A-Z_]+\])?:/m.test(l)) console.log(ls.slice(Math.max(0, i - 3), i + 2).join('\n') + '\n---')
    })
  }
  if (status === 0) {
    bad++
    console.log(`PASSOU   ${name}`)
  } else if (!verdict(out, expect)) {
    bad++
    console.log(`INDIRETO ${name} (falhou, mas não pelo comportamento: ${expect})`)
    // diagnóstico: a saída completa do executor fica em tests/output/mutante-indireto.txt
    writeFileSync(join(ROOT, 'tests/output/mutante-indireto.txt'), `${name}\n\n${out}`)
  } else console.log(`falhou   ${name}`)
}
console.log(`\n${MUTANTS.length - bad}/${MUTANTS.length} mutantes detectados pelo comportamento`)
process.exit(bad ? 1 : 0)
