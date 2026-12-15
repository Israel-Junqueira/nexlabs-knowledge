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
]

function prepare() {
  rmSync(OUT, { recursive: true, force: true })
  mkdirSync(join(OUT, 'knowledge/modules/m01-infra-global'), { recursive: true })
  mkdirSync(join(OUT, 'docs/a3'), { recursive: true })
  cpSync(join(ROOT, 'src/progress'), join(OUT, 'src/progress'), { recursive: true })
  cpSync(join(ROOT, 'tests/progress/unit'), join(OUT, 'tests/progress/unit'), { recursive: true })
  cpSync(join(ROOT, 'knowledge/modules/m01-infra-global/legacy-ids.json'), join(OUT, 'knowledge/modules/m01-infra-global/legacy-ids.json'))
  cpSync(join(ROOT, 'docs/a3/a3-5-plano.md'), join(OUT, 'docs/a3/a3-5-plano.md'))
}

/** Roda todos os arquivos de teste de unidade (T-5: inclusive protocol.test.mjs). */
function runTests() {
  const dir = join(OUT, 'tests/progress/unit')
  const files = readdirSync(dir).filter((f) => f.endsWith('.test.mjs')).sort().map((f) => join(dir, f))
  const r = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--test', '--test-reporter=spec', ...files], { encoding: 'utf8', maxBuffer: 1 << 28 })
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
  } else console.log(`falhou   ${name}`)
}
console.log(`\n${MUTANTS.length - bad}/${MUTANTS.length} mutantes detectados pelo comportamento`)
process.exit(bad ? 1 : 0)
