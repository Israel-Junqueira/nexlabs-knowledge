// R24: cada mutante é uma implementação deliberadamente errada; os testes de unidade precisam falhar.
// Uso: node tests/progress/mutants.mjs   (no Node 22: node --experimental-strip-types tests/progress/mutants.mjs)
// Copia src/progress, tests/progress/unit e o legacy-ids.json do M01 para tests/output/mutants/ (não versionado),
// aplica um mutante por vez e roda `node --test`. Nada fora de tests/output/ é alterado.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const OUT = join(ROOT, 'tests/output/mutants')

const MUTANTS = [
  ['gravar na v1', 'session.ts', 'const r: LoadReads = {', "storage.setItem(KEY_V1, '{}')\n  const r: LoadReads = {"],
  ['remover sem continuidade', 'reconcile.ts', "if (mode !== 'continuity' && !inConv) {", 'if (false) {'],
  ['base única', 'reconcile.ts', 'const b2v = get(baseV2, s)', 'const b2v = get(b1, s)'],
  ['sem fila', 'session.ts', 'if (!s.queue.includes(op)) s.queue.push(op)', ''],
  ['sobrescrever a v2 corrompida sem cópia', 'session.ts', 'if (slot.exists) return true', 'return true'],
  ['identidade sem seq', 'items.ts', "return ['entryKey', 'from', 'seq', 'to', 'v1Key']", "return ['entryKey', 'from', 'to', 'v1Key']"],
  ['validação que rejeita campos desconhecidos', 'classify.ts', "if (!isPlainObject(v)) return false\n  if (!(own(v, 'version')", "if (!isPlainObject(v)) return false\n  if (Object.keys(v).length !== 13) return false\n  if (!(own(v, 'version')"],
  ['gravar em versão futura', 'session.ts', "s.mode = 'future'\n    s.env = { entries: r.v2.entries ?? {} }", "s.mode = 'future'\n    storage.setItem(KEY_V2, r.v2Raw!)\n    s.env = { entries: r.v2.entries ?? {} }"],
  ['reter remoção com a v2 em new', 'reconcile.ts', "if (v2v !== 'new') {\n        fresh.heldRemovals.push({ b1: b1v, cause,", "if (true) {\n        fresh.heldRemovals.push({ b1: b1v, cause,"],
  ['gravar null no lugar de número não finito', 'classify.ts', '!isPlainObject(p.value) || hasNonFinite(p.value)) return { status', '!isPlainObject(p.value)) return { status'],
  ['gravação de teste numa carga sem novidade', 'session.ts', "if (start.state === 'complete') return succeed(s, env)", "if (start.state === 'complete') {\n      writeState(s, env, 'complete', op)\n      return\n    }"],
  ['falha-copia-v1 com backup done', 'notices.ts', "if (b && b.status === 'failed' && s.copyAttempted", "if (b && s.copyAttempted"],
  ['escolher um módulo para chave ambígua', 'convert.ts', "else if (t.length > 1) reason = 'ambiguous-module'", ''],
  ['aceitar v2 com propriedade duplicada', 'classify.ts', 'const dup = hasDuplicate(tree)', 'const dup = false'],
  ['recomeçar seq em 0 com identidades recuperadas', 'reconcile.ts', 'if (!recovery || recovery.max === null) return 0', 'return 0'],
  ['somar seq além do limite', 'reconcile.ts', 'const atLimit = (sync.seq as number) >= LIMIT', 'const atLimit = false'],
  ['aplicar redução numa descontinuidade', 'reconcile.ts', "if (mode === 'discontinuity' && rank(v1v) < rank(v2v)) {", 'if (false) {'],
  ['exceção de leitura como falha de gravação', 'session.ts', "  } catch (e) {\n    if (!(e instanceof ReadError)) throw e\n    enterReadFail(s)\n    applyMemory(s.env, op)", "  } catch (e) {\n    if (!(e instanceof ReadError)) throw e\n    s.writeFailed = true\n    applyMemory(s.env, op)"],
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
  ['gravar held-v1 depois da cópia da v1', 'session.ts', "    if (plan.held) s.heldNotice = attemptHeld(s, plan.held, pre !== null && pre.limitNotice)\n    // G3\n    let outcome: BackupOutcome = { kind: 'none' }\n    if (plan.slots) {\n      s.copyAttempted = true\n      outcome = attemptBackup(s, plan.slots)\n    }", "    let outcome: BackupOutcome = { kind: 'none' }\n    if (plan.slots) {\n      s.copyAttempted = true\n      outcome = attemptBackup(s, plan.slots)\n    }\n    if (plan.held) s.heldNotice = attemptHeld(s, plan.held, pre !== null && pre.limitNotice)"],
  ['ler os nomes antes das chaves de cópia', 'session.ts', "    if (needBackup) slots = readBackupSlots(s, r.v1!.raw!)\n    if (r.v2!.kind === 'invalid') corrupt = findCorruptSlot(s, r.v2Raw!)\n    if (heldConditions(r)) held = readHeld(s, r.v1!.raw!)", "    if (heldConditions(r)) held = readHeld(s, r.v1!.raw!)\n    if (needBackup) slots = readBackupSlots(s, r.v1!.raw!)\n    if (r.v2!.kind === 'invalid') corrupt = findCorruptSlot(s, r.v2Raw!)"],
  ['ler os nomes na fila sem as condições da F14', 'session.ts', '  if (env && heldConditions({ v1, v2 })) {', '  if (env && v1.raw !== null) {'],
  ['ignorar a exceção na leitura dos nomes', 'session.ts', "  } catch {\n    throw new ReadError('names')\n  }", '  } catch {\n    return []\n  }'],
  ['dar como preservado um nome diferente do gravado', 'session.ts', "  if (names.includes(name)) return { name, state: 'exists' }", "  if (names.some((n) => n.startsWith(name))) return { name, state: 'exists' }"],
  ['visão da v1 numa exceção de leitura da carga com a v2 válida', 'session.ts', '    s.env = applyReconcile(s, pre ?? migrate(r.v1!, s.maps, now, recovery))', '    s.env = migrate(r.v1!, s.maps, now, recovery).env'],
  ['mostrar falha-leitura-storage com versão futura', 'session.ts', "  if (r.v2 && r.v2.kind === 'future') {", "  if (!r.v1Failed && r.v2 && r.v2.kind === 'future') {"],
  ['aviso de falha persistido', 'session.ts', "    s.mode = 'normal'\n    finishWrite(s, start, env!, op)", "    s.mode = 'normal'\n    if (s.writeFailed) (env!.notices as JsonObject[]).push({ at: '', type: 'falha-gravacao-v2' })\n    finishWrite(s, start, env!, op)"],
  ['gravar em modo de falha de leitura', 'session.ts', "  if (s.mode === 'future' || s.mode === 'read-fail') {", "  if (s.mode === 'future') {"],
  ['fechar só uma das identidades visíveis', 'session.ts', '  const persisted = visibleIds.filter((i) => !s.memIllegible.includes(i))', '  const persisted = visibleIds.slice(0, 1).filter((i) => !s.memIllegible.includes(i))'],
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
  ['importar um tipo sem import type (Dec-95)', 'notices.ts', "import type { JsonObject, NoticeType } from './types.ts'", "import { JsonObject, NoticeType } from './types.ts'"],
  ['inventar um v1Key quando nenhuma chave leva ao sujeito', 'convert.ts', "if (m) for (const k of rawKeys) if (m.get(k) === ek && (best === null || cmp(k, best) < 0)) best = k\n  return best ?? ''", "if (m) for (const k of rawKeys) if (m.get(k) === ek && (best === null || cmp(k, best) < 0)) best = k\n  return best ?? 'inventada'"],
]

function prepare() {
  rmSync(OUT, { recursive: true, force: true })
  mkdirSync(join(OUT, 'knowledge/modules/m01-infra-global'), { recursive: true })
  cpSync(join(ROOT, 'src/progress'), join(OUT, 'src/progress'), { recursive: true })
  cpSync(join(ROOT, 'tests/progress/unit'), join(OUT, 'tests/progress/unit'), { recursive: true })
  cpSync(join(ROOT, 'knowledge/modules/m01-infra-global/legacy-ids.json'), join(OUT, 'knowledge/modules/m01-infra-global/legacy-ids.json'))
}

function runTests() {
  const args = ['--experimental-strip-types', '--no-warnings', '--test', '--test-reporter=dot']
  const files = ['base', 'sync', 'session', 'notices-view', 'held'].map((f) => join(OUT, `tests/progress/unit/${f}.test.mjs`))
  return spawnSync(process.execPath, [...args, ...files], { encoding: 'utf8' }).status
}

prepare()
if (runTests() !== 0) {
  console.error('A cópia sem mutante já falha: corrija os testes antes.')
  process.exit(2)
}
let survivors = 0
for (const [name, file, from, to] of MUTANTS) {
  const path = join(OUT, 'src/progress', file)
  const orig = readFileSync(join(ROOT, 'src/progress', file), 'utf8')
  if (orig.split(from).length !== 2) {
    console.log(`ERRO   ${name}: trecho não encontrado exatamente uma vez em ${file}`)
    survivors++
    continue
  }
  writeFileSync(path, orig.replace(from, () => to))
  const status = runTests()
  writeFileSync(path, orig)
  const killed = status !== 0
  if (!killed) survivors++
  console.log(`${killed ? 'falhou ' : 'PASSOU '} ${name}`)
}
console.log(`\n${MUTANTS.length - survivors}/${MUTANTS.length} mutantes detectados`)
process.exit(survivors ? 1 : 0)
