// 5.1b, etapa 8: TESTE REAL do encerramento e da verificação da limpeza, no Windows (plano, seção 14.51).
// FORA dos mutantes e fora da suíte de unidade: roda com `node --test tests/progress/real/r27-encerramento-real.test.mjs`, uma vez
// em cada Node (22.23.5 e 24.20.0). Usa EXCLUSIVAMENTE processos criados por este próprio teste (uma árvore de três níveis, órfãos
// e processos auxiliares que travam), todos com um marcador único (o diretório de um perfil temporário, fora do OneDrive) na
// linha de comando, e NUNCA tem como alvo um processo externo ou de outra aplicação.
//
// PROTEÇÃO DE LIMPEZA PRÓPRIA (para não deixar órfãos se o teste falhar): todo PID criado é registrado; `after()` e o gancho de
// saída do processo encerram, por PID, só o que o teste registrou E cuja linha de comando ainda contém o marcador; cada processo da
// árvore tem ainda um autodestruidor de 120 s; o diretório temporário é removido; o último teste confere que não sobrou nada.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cleanupVerdict, createCleanup, createTerminator, runAux, verifyCleanup } from '../r27/encerramento.mjs'

const WINDOWS = process.platform === 'win32'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const tmp = WINDOWS ? mkdtempSync(join(tmpdir(), 'r27-real-')) : null
const perfis = []
const tracked = new Map() // pid -> marcador
const aliveNow = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
function cmdlineOf(pid) {
  const r = spawnSync('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`], { encoding: 'utf8', windowsHide: true })
  return r.status === 0 ? (r.stdout ?? '') : ''
}
/** Encerra, por PID, só o que o teste registrou e que ainda carrega o marcador. Síncrona: serve também ao gancho de saída. */
function reap() {
  for (const [pid, marker] of tracked) {
    if (pid === process.pid || !aliveNow(pid)) continue
    if (cmdlineOf(pid).includes(marker)) spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true })
  }
}
if (WINDOWS) process.on('exit', reap)
after(() => {
  if (!WINDOWS) return
  reap()
  rmSync(tmp, { recursive: true, force: true, maxRetries: 5 })
})

function newProfile() {
  const dir = join(tmp, `perfil-${perfis.length + 1}-${Math.random().toString(36).slice(2, 8)}`)
  mkdirSync(dir)
  perfis.push(dir)
  return dir
}
const TREE = join(tmp ?? '.', 'arvore.mjs')
if (WINDOWS) {
  writeFileSync(TREE, `import { spawn } from 'node:child_process'
const [, , perfil, nivel, modo] = process.argv
const n = Number(nivel)
setTimeout(() => process.exit(0), 120000) // autodestruidor: nada fica vivo para sempre
console.log('PID ' + process.pid + ' ' + n)
if (n < 3) {
  // o Node no Windows põe os filhos comuns num job que morre com o pai: só o desanexado sobrevive
const detached = (modo === 'detach' && n === 1) || (modo === 'detach-neto' && n === 2)
  const c = spawn(process.execPath, [process.argv[1], perfil, String(n + 1), String(modo ?? 'normal')], { stdio: detached ? ['ignore', 'pipe', 'ignore'] : ['ignore', 'pipe', 'inherit'], windowsHide: true, detached })
  c.stdout.pipe(process.stdout)
}
setInterval(() => {}, 1000)
`)
}
function track(pid, marker) {
  tracked.set(pid, marker)
  return pid
}
/** Cria a árvore de três níveis (pai, filho, neto) e espera os três PIDs, na ordem dos níveis. `marcador` é só um texto na linha de comando. */
async function startTree(marcador, modo = 'normal') {
  const child = spawn(process.execPath, [TREE, marcador, '1', modo], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true })
  track(child.pid, marcador)
  const byLevel = {}
  let buf = ''
  child.stdout.on('data', (d) => {
    buf += d
    for (const m of buf.matchAll(/PID (\d+) (\d)/g)) byLevel[m[2]] = Number(m[1])
  })
  for (let i = 0; i < 200 && Object.keys(byLevel).length < 3; i++) await sleep(50)
  const pids = [byLevel[1], byLevel[2], byLevel[3]].filter((p) => p !== undefined)
  for (const p of pids) track(p, marcador)
  assert.equal(pids.length, 3, 'a árvore de três níveis subiu')
  return { child, pids }
}
/** Um processo que termina logo: o "worker" que já morreu. */
async function deadWorker(perfil) {
  const child = spawn(process.execPath, ['-e', '0', perfil], { stdio: 'ignore', windowsHide: true })
  track(child.pid, perfil)
  await new Promise((r) => child.once('exit', r))
  return { child }
}
/** Faz de um processo criado pelo teste o "worker" de uma execução, com a forma que a limpeza consome. */
function execOf({ child }) {
  const e = {
    pid: child.pid,
    workerPath: TREE, // o "worker" destes testes é o script da árvore (o caminho entra na validação da identidade)
    log: [],
    exit: null,
    terminateCalls: [],
    terminating: null,
    terminateResult: undefined,
    terminateError: null,
    waitForExit: (ms) => new Promise((res) => {
      if (e.exit) return res(true)
      const t = setTimeout(() => res(false), ms)
      child.once('exit', () => {
        clearTimeout(t)
        res(true)
      })
    }),
    emit: (terminate) => {
      e.terminateCalls.push({ pid: e.pid, at: performance.now() })
      e.terminating = terminate({ pid: e.pid }).then((r) => { e.terminateResult = r })
    },
  }
  child.on('exit', (code, signal) => { e.exit = { code, signal, at: performance.now(), wall: Date.now() } })
  if (child.exitCode !== null || child.signalCode !== null) e.exit = { code: child.exitCode, signal: child.signalCode, at: performance.now() - 1, wall: Date.now() - 1 }
  return e
}
const waitDead = async (pids, ms = 5000) => {
  for (let i = 0; i < ms / 50 && pids.some(aliveNow); i++) await sleep(50)
  return pids.filter(aliveNow)
}
const skip = WINDOWS ? false : 'teste real só no Windows'

test('R27 etapa 8, real: controle positivo, identidade real do worker, PID correto, árvore de três níveis encerrada, sem remanescentes e limpeza confirmada', { skip }, async () => {
  const perfil = newProfile()
  const tree = await startTree(perfil)
  assert.equal(new Set(tree.pids).size, 3)
  assert.equal(tree.pids[0], tree.child.pid, 'o pai é o PID criado pelo teste')
  assert.equal(tree.pids.includes(process.pid), false)
  // a identidade REAL do worker, lida do Windows: PID, pai (este controlador), nome, caminho do script e data de criação
  const specs = []
  const cleanup = createCleanup({ run: (spec) => (specs.push(spec), runAux(spec)) })
  const exec = execOf(tree)
  const cap = await cleanup.captureIdentity({ exec })
  assert.equal(cap.status, 'capturada', JSON.stringify(cap))
  assert.deepEqual([cap.identidade.pid, cap.identidade.ppid, cap.identidade.name.toLowerCase()], [tree.child.pid, process.pid, 'node.exe'])
  assert.ok(Number.isFinite(cap.identidade.created) && Math.abs(cap.identidade.created - Date.now()) < 120000, 'a data de criação é recente')
  assert.ok(cap.ms < 10000)
  // controle positivo: antes do encerramento a consulta REAL tem de achar os três (prova que ela detecta)
  const worker = { pid: tree.child.pid, created: cap.identidade.created, exitWall: null }
  const antes = await verifyCleanup({ profileDir: perfil, worker })
  assert.equal(antes.status, 'remanescentes')
  const found = antes.remanescentes.map((r) => r.pid)
  for (const p of tree.pids) assert.ok(found.includes(p), `a consulta achou ${p}`)
  assert.equal(antes.remanescentes.find((r) => r.pid === tree.child.pid).created, cap.identidade.created, 'a data de criação da consulta C é IGUAL à capturada, sem tolerância')
  assert.equal(found.includes(process.pid), false, 'o controlador nunca é remanescente')
  assert.ok(antes.ms < 10000)
  // encerramento real, com o executor real e o PID registrado
  exec.log.push({ op: 'launch' }) // o `launch` foi emitido: a identidade comprovada afasta a penalidade
  exec.emit(cleanup.terminate)
  const r = await cleanup.finalize({ exec, profileDir: perfil })
  assert.deepEqual([r.identidade.status, r.identidade.penaliza], ['capturada', false])
  const kill = specs.find((s) => s.kind === 'taskkill')
  assert.deepEqual(kill.args, ['/PID', String(tree.child.pid), '/T', '/F'], 'o PID correto, e só ele')
  assert.notEqual(Number(kill.args[1]), process.pid)
  assert.equal(r.taskkill.status, 'ok')
  assert.equal(r.taskkill.codigo, 0)
  assert.equal(r.worker.exited, true)
  assert.equal(r.worker.terminateCalled, true)
  assert.deepEqual(await waitDead(tree.pids), [], 'toda a árvore criada pelo teste morreu')
  assert.equal(r.verificacao.status, 'sem-remanescentes')
  assert.deepEqual(r.veredito, { situacao: 'confirmada', motivos: [] })
  assert.ok(specs.filter((s) => s.kind === 'consulta').length === 1)
})

test('R27 etapa 8, real (G2): `taskkill` sobre um PID que já não existe devolve 128, e a limpeza fica NÃO confirmada mesmo com a consulta limpa', { skip }, async () => {
  const perfil = newProfile()
  const dead = await deadWorker(perfil)
  const exec = execOf(dead)
  const cleanup = createCleanup()
  exec.emit(cleanup.terminate) // a corrida: o encerramento é emitido para um worker que já saiu
  const r = await cleanup.finalize({ exec, profileDir: perfil })
  assert.equal(r.taskkill.status, 'codigo-nao-zero')
  assert.equal(r.taskkill.codigo, 128, 'o código bruto do Windows para processo não encontrado')
  assert.equal(r.worker.exited, true)
  assert.equal(r.verificacao.status, 'sem-remanescentes')
  assert.deepEqual(r.veredito, { situacao: 'nao-confirmada', motivos: ['taskkill-codigo'] })
})

test('R27 etapa 8, real (G1): worker que já saiu, sem `taskkill`: A satisfeita, B não chamado, e a consulta real decide', { skip }, async () => {
  const perfil = newProfile()
  const dead = await deadWorker(perfil)
  const cleanup = createCleanup()
  const r = await cleanup.finalize({ exec: execOf(dead), profileDir: perfil })
  assert.deepEqual([r.worker.exited, r.worker.waitedMs, r.worker.quando], [true, 0, 'antes-da-emissao'])
  assert.deepEqual(r.taskkill, { status: 'nao-chamado' })
  assert.deepEqual(r.veredito, { situacao: 'confirmada', motivos: [] })
})

test('R27 etapa 8, real: um órfão do próprio teste, fora da árvore do worker, é remanescente pelo perfil; a limpeza não é confirmada e o teste o limpa', { skip }, async () => {
  const perfil = newProfile()
  const dead = await deadWorker(perfil)
  const orphan = spawn(process.execPath, [TREE, perfil, '3'], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true })
  track(orphan.pid, perfil)
  await sleep(500)
  const r = await createCleanup().finalize({ exec: execOf(dead), profileDir: perfil })
  assert.equal(r.verificacao.status, 'remanescentes')
  const o = r.verificacao.remanescentes.find((x) => x.pid === orphan.pid)
  assert.ok(o, 'o órfão foi achado')
  assert.deepEqual(o.motivos, ['perfil'], 'achado só pela linha de comando: não é descendente do worker')
  assert.deepEqual(r.veredito, { situacao: 'nao-confirmada', motivos: ['remanescentes'] })
  // limpeza do próprio teste, pelo PID que ele criou (e o `taskkill` real a confirma)
  const k = await createTerminator().terminate({ pid: orphan.pid })
  assert.equal(k.status, 'ok')
  assert.deepEqual(await waitDead([orphan.pid]), [])
  assert.equal((await verifyCleanup({ profileDir: perfil })).status, 'sem-remanescentes')
})

test('R27 etapa 8, real: auxiliar que trava é encerrado pelo PID no limite, sem espera adicional; a saída só é registrada quando observada; a consulta que trava dá `timeout`', { skip }, async () => {
  const perfil = newProfile()
  const hang = ['-e', 'setTimeout(()=>process.exit(0),60000);setInterval(()=>{},1000)', perfil]
  const t0 = performance.now()
  const aux = await runAux({ kind: 'taskkill', command: process.execPath, args: hang, limitMs: 400 })
  const waited = performance.now() - t0
  track(aux.auxPid, perfil)
  assert.equal(aux.status, 'timeout')
  assert.ok(waited >= 380 && waited < 3000, `sem espera adicional (${Math.round(waited)} ms)`)
  assert.equal(aux.encerramentoDoAuxiliar.enviado, true)
  assert.deepEqual(await waitDead([aux.auxPid]), [], 'o auxiliar foi de fato encerrado')
  for (let i = 0; i < 40 && !aux.encerramentoDoAuxiliar.saidaObservada; i++) await sleep(50)
  assert.equal(aux.encerramentoDoAuxiliar.saidaObservada, true, 'o evento de saída chegou e foi observado')
  // a consulta que trava (executor trocado por um processo que trava): timeout, não limpo
  let auxPid = null
  const v = await verifyCleanup({
    profileDir: perfil,
    limitMs: 400,
    run: async (spec) => {
      const r = await runAux({ ...spec, command: process.execPath, args: hang })
      auxPid = track(r.auxPid, perfil)
      return r
    },
  })
  assert.equal(v.status, 'timeout')
  assert.equal(v.encerramentoDoAuxiliar.enviado, true)
  assert.deepEqual(await waitDead([auxPid]), [])
  assert.deepEqual(cleanupVerdict({ a: { exited: true }, b: { status: 'nao-chamado' }, c: v }), { situacao: 'nao-confirmada', motivos: ['consulta-timeout'] })
})

test('R27 etapa 8, real: o `terminate` recusa o PID do próprio controlador e nada é executado', { skip }, async () => {
  const specs = []
  const { terminate } = createTerminator({ run: async (s) => (specs.push(s), runAux(s)) })
  const r = await terminate({ pid: process.pid })
  assert.deepEqual([r.status, r.motivo], ['recusado', 'pid-do-controlador'])
  assert.equal(specs.length, 0)
  assert.equal(aliveNow(process.pid), true)
})

// ---------------------------------------------------------------- parentesco (ParentProcessId) SEM o perfil na linha de comando
// O marcador destas árvores é só um texto; o perfil consultado é outro diretório, que não aparece em nenhuma linha de comando.
const marcador = () => `r27-par-${Math.random().toString(36).slice(2, 10)}`
const idOf = (cap) => ({ pid: cap.identidade.pid, created: cap.identidade.created })

test('R27 etapa 8, real (parentesco): filho e neto sem o perfil na linha de comando são achados SÓ por ParentProcessId; o controle negativo independente não é', { skip }, async () => {
  const m = marcador()
  const perfil = newProfile() // este diretório não aparece em nenhuma linha de comando
  const tree = await startTree(m)
  const independente = spawn(process.execPath, [TREE, m, '3'], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true }) // mesmo marcador, sem parentesco
  track(independente.pid, m)
  const cleanup = createCleanup()
  const exec = execOf(tree)
  const cap = await cleanup.captureIdentity({ exec })
  assert.equal(cap.status, 'capturada', JSON.stringify(cap))
  const v = await verifyCleanup({ profileDir: perfil, worker: { ...idOf(cap), exitWall: null } })
  assert.equal(v.status, 'remanescentes')
  const by = Object.fromEntries(v.remanescentes.map((r) => [r.pid, r.motivos]))
  assert.deepEqual(by[tree.pids[0]], ['worker-presente'])
  assert.deepEqual(by[tree.pids[1]], ['parentesco'], 'o filho, só pelo parentesco')
  assert.deepEqual(by[tree.pids[2]], ['parentesco'], 'o neto, só pelo parentesco')
  for (const p of tree.pids) assert.equal(by[p].includes('perfil'), false, 'o perfil não esteve na linha de comando de ninguém')
  assert.equal(by[independente.pid], undefined, 'controle negativo: o processo independente não é descendente do worker')
  assert.equal(by[process.pid], undefined)
  // sem a identidade do worker o parentesco fica desligado: os mesmos processos NÃO são achados
  const semId = await verifyCleanup({ profileDir: perfil, worker: null })
  assert.equal(semId.remanescentes.filter((r) => [...tree.pids, independente.pid].includes(r.pid)).length, 0, 'sem a identidade, nada é atribuído ao worker')
  // limpeza do próprio teste
  for (const p of [tree.child.pid, independente.pid]) assert.equal((await createTerminator().terminate({ pid: p })).status, 'ok')
  assert.deepEqual(await waitDead([...tree.pids, independente.pid]), [])
})

test('R27 etapa 8, real (parentesco): órfão direto de um worker já morto (e o neto dele), sem o perfil na linha de comando, é achado por ParentProcessId', { skip }, async (t) => {
  const m = marcador()
  const perfil = newProfile()
  const tree = await startTree(m, 'detach')
  const cleanup = createCleanup()
  const exec = execOf(tree)
  const cap = await cleanup.captureIdentity({ exec })
  assert.equal(cap.status, 'capturada', JSON.stringify(cap))
  process.kill(tree.child.pid) // só o worker, pelo PID: sem `/T`
  for (let i = 0; i < 100 && exec.exit === null; i++) await sleep(50)
  assert.ok(exec.exit, 'o worker morreu')
  await sleep(300)
  if (!aliveNow(tree.pids[1])) return t.skip('o filho não sobreviveu à morte do pai nesta máquina: a pré-condição do órfão não se cumpre') // verificado ANTES de afirmar
  const r = await cleanup.finalize({ exec, profileDir: perfil })
  const by = Object.fromEntries(r.verificacao.remanescentes.map((x) => [x.pid, x.motivos]))
  assert.deepEqual(by[tree.pids[1]], ['parentesco'], 'o órfão direto, criado durante a vida do worker')
  assert.deepEqual(by[tree.pids[2]], ['parentesco'], 'o neto, ligado ao órfão')
  assert.equal(by[tree.pids[0]], undefined, 'o worker já não existe')
  assert.deepEqual(r.veredito, { situacao: 'nao-confirmada', motivos: ['remanescentes'] })
  assert.deepEqual([r.worker.exited, r.taskkill.status], [true, 'nao-chamado'])
  const k = await createTerminator().terminate({ pid: tree.pids[1] })
  assert.equal(k.status, 'ok')
  assert.deepEqual(await waitDead(tree.pids), [])
  assert.equal((await verifyCleanup({ profileDir: perfil, worker: { ...idOf(cap), exitWall: exec.exit.wall } })).remanescentes.filter((x) => tree.pids.includes(x.pid)).length, 0)
})

test('R27 etapa 8, real (limitação conhecida): o neto cujo elo intermediário já morreu NÃO é achado pelo parentesco (só o seria pela linha de comando)', { skip }, async (t) => {
  const m = newProfile() // o marcador é um diretório de perfil, mas a primeira consulta usa OUTRO perfil
  const perfil = newProfile()
  const tree = await startTree(m, 'detach-neto') // o neto é desanexado do filho: sobrevive à morte dele
  const cleanup = createCleanup()
  const exec = execOf(tree)
  const cap = await cleanup.captureIdentity({ exec })
  assert.equal(cap.status, 'capturada', JSON.stringify(cap))
  process.kill(tree.pids[1]) // mata só o filho (o elo intermediário), pelo PID
  await sleep(500)
  if (!aliveNow(tree.pids[2])) return t.skip('o neto não sobreviveu à morte do filho nesta máquina: a pré-condição não se cumpre')
  assert.equal(aliveNow(tree.pids[0]), true)
  const v = await verifyCleanup({ profileDir: perfil, worker: { ...idOf(cap), exitWall: null } })
  const by = Object.fromEntries(v.remanescentes.map((x) => [x.pid, x.motivos]))
  assert.deepEqual(by[tree.pids[0]], ['worker-presente'])
  assert.equal(by[tree.pids[2]], undefined, 'LIMITAÇÃO CONHECIDA: o pai do neto já não existe e ele não é filho direto do worker')
  // pela linha de comando, o mesmo neto SERIA achado (aqui o marcador é um caminho de perfil)
  const sob = await verifyCleanup({ profileDir: m, worker: { ...idOf(cap), exitWall: null } })
  assert.equal(sob.remanescentes.find((x) => x.pid === tree.pids[2])?.motivos.includes('perfil'), true)
  for (const p of [tree.pids[0], tree.pids[2]]) assert.equal((await createTerminator().terminate({ pid: p })).status, 'ok')
  assert.deepEqual(await waitDead(tree.pids), [])
})

test('R27 etapa 8, real: a proteção de limpeza encerra o que o teste registrou com o marcador e nunca um processo sem ele', { skip }, async () => {
  const perfil = newProfile()
  const own = spawn(process.execPath, [TREE, perfil, '3'], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true })
  track(own.pid, perfil)
  const noMarker = spawn(process.execPath, ['-e', 'setTimeout(()=>process.exit(0),30000);setInterval(()=>{},1000)'], { stdio: 'ignore', windowsHide: true })
  track(noMarker.pid, perfil) // registrado, mas a linha de comando NÃO tem o marcador
  await sleep(500)
  try {
    reap()
    assert.deepEqual(await waitDead([own.pid]), [], 'o registrado com o marcador foi encerrado')
    assert.equal(aliveNow(noMarker.pid), true, 'sem o marcador na linha de comando, não é tocado')
  } finally {
    noMarker.kill() // o teste encerra o que ele mesmo criou
    tracked.delete(noMarker.pid)
  }
  assert.deepEqual(await waitDead([noMarker.pid]), [])
})

test('R27 etapa 8, real: ao fim não sobrou nenhum processo criado por este teste e o diretório temporário é removido', { skip }, async () => {
  reap()
  assert.deepEqual(await waitDead([...tracked.keys()], 5000), [], 'nenhum PID registrado continua vivo')
  for (const dir of perfis) assert.equal((await verifyCleanup({ profileDir: dir })).status, 'sem-remanescentes', dir)
  rmSync(tmp, { recursive: true, force: true, maxRetries: 5 })
  assert.equal(existsSync(tmp), false)
})
