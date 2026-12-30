// 5.1b, etapa 8: encerramento e verificação da limpeza (Dec-153, Dec-154, Dec-168, Dec-189; plano, seção 14.51; G1 e G2 fechadas pelo Israel).
// TESTES SIMULADOS: nenhum `taskkill` e nenhuma consulta reais; os executores de auxiliares e os processos filhos são simulados, e só o
// worker das provas de integração é um processo Node criado pelo próprio teste (como nos demais testes da etapa 7). O teste real no
// Windows fica em `tests/progress/real/` e não entra nos mutantes.
import { after, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  AUX_NAMES, CANDIDATE_NAMES, MAX_OUTPUT, captureWorkerIdentity, cleanupVerdict, createCleanup, createTerminator, evaluateSnapshot, identityArgs,
  identityScript, matchesProfile, normalizePath, observeWorkerExit, parseIdentity, parseSnapshot, runAux, snapshotArgs, verifyCleanup,
} from '../r27/encerramento.mjs'
import { CLEANUP_LIMITS, LIFE_LIMITS } from '../r27/limites.mjs'
import { Execution } from '../r27/controlador.mjs'
import { runExecution } from '../r27/execucao.mjs'

const R27 = fileURLToPath(new URL('../r27/', import.meta.url))
const tmp = mkdtempSync(join(tmpdir(), 'r27-enc-'))
const created = []
after(() => {
  for (const e of created) if (e.child && e.exit === null) try { process.kill(e.pid, 'SIGKILL') } catch {}
  rmSync(tmp, { recursive: true, force: true, maxRetries: 3 })
})
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---------------------------------------------------------------- processo auxiliar simulado
function fakeChild({ pid = 4242, killReturns = true, killThrows = false } = {}) {
  const c = new EventEmitter()
  c.pid = pid
  c.stdout = new EventEmitter()
  c.stderr = new EventEmitter()
  c.killCalls = 0
  c.kill = () => {
    c.killCalls++
    if (killThrows) throw new Error('kill falhou')
    return killReturns
  }
  return c
}
const spawnOf = (child) => {
  const f = (command, args, opts) => {
    f.calls.push({ command, args, opts })
    return child
  }
  f.calls = []
  return f
}
const finishChild = (c, { code = 0, signal = null, out = '', err = '' } = {}) => {
  if (out) c.stdout.emit('data', Buffer.from(out))
  if (err) c.stderr.emit('data', Buffer.from(err))
  c.emit('exit', code, signal)
  c.emit('close', code, signal)
}

// ================================================================== runAux (D): limite, encerramento do auxiliar e registro separado
test('R27 etapa 8, auxiliar: saída normal recolhe a saída e o código, não usa shell, fecha a entrada padrão e registra o PID e o nome esperado', async () => {
  const child = fakeChild({ pid: 777 })
  const sp = spawnOf(child)
  const registry = []
  const p = runAux({ kind: 'consulta', command: 'cmd-x', args: ['a', 'b'], limitMs: 5000, registry }, sp)
  finishChild(child, { code: 0, out: 'ola', err: 'e' })
  const r = await p
  assert.equal(r.status, 'exit')
  assert.equal(r.code, 0)
  assert.equal(r.stdout, 'ola')
  assert.equal(r.stderr, 'e')
  assert.equal(r.auxPid, 777)
  assert.deepEqual(r.encerramentoDoAuxiliar, { enviado: false, saidaObservada: false })
  assert.equal(child.killCalls, 0, 'um auxiliar que terminou no limite não é encerrado')
  assert.equal(sp.calls[0].opts.shell, false)
  assert.equal(sp.calls[0].opts.windowsHide, true)
  assert.equal(sp.calls[0].opts.stdio[0], 'ignore')
  assert.deepEqual(sp.calls[0].args, ['a', 'b'])
  assert.equal(registry.length, 1)
  assert.equal(registry[0].pid, 777)
  assert.equal(registry[0].kind, 'consulta')
  assert.equal(registry[0].nome, 'cmd-x.exe', 'o nome esperado do executável do auxiliar')
  assert.equal('wallBefore' in registry[0], false, 'sem janela de relógio de parede')
  const r2 = []
  const c2 = fakeChild({ pid: 5 })
  const p2 = runAux({ kind: 'taskkill', command: 'taskkill', args: [], limitMs: 5000, registry: r2 }, spawnOf(c2))
  finishChild(c2)
  await p2
  assert.equal(r2[0].nome, 'taskkill.exe')
  const r3 = []
  const c3 = fakeChild({ pid: 6 })
  const p3 = runAux({ kind: 'consulta', command: 'C:\\Windows\\System32\\PowerShell.EXE', args: [], limitMs: 5000, registry: r3 }, spawnOf(c3))
  finishChild(c3)
  await p3
  assert.equal(r3[0].nome, 'powershell.exe')
})

test('R27 etapa 8, auxiliar: código diferente de 0, sinal e falha ao criar são estados distintos', async () => {
  const c1 = fakeChild()
  const p1 = runAux({ kind: 'taskkill', command: 'x', args: [], limitMs: 5000 }, spawnOf(c1))
  finishChild(c1, { code: 128 })
  const r1 = await p1
  assert.equal(r1.status, 'exit')
  assert.equal(r1.code, 128)
  const c2 = fakeChild()
  const p2 = runAux({ kind: 'taskkill', command: 'x', args: [], limitMs: 5000 }, spawnOf(c2))
  finishChild(c2, { code: null, signal: 'SIGTERM' })
  const r2 = await p2
  assert.equal(r2.status, 'signal')
  const r3 = await runAux({ kind: 'taskkill', command: 'x', args: [], limitMs: 5000 }, () => { throw new Error('ENOENT') })
  assert.equal(r3.status, 'spawn-error')
  assert.equal(r3.erro.message, 'ENOENT')
  const c4 = fakeChild()
  const p4 = runAux({ kind: 'taskkill', command: 'x', args: [], limitMs: 5000 }, spawnOf(c4))
  c4.emit('error', new Error('falhou depois'))
  assert.equal((await p4).status, 'spawn-error')
})

test('R27 etapa 8, auxiliar: só o fechamento dos canais encerra a espera (a saída completa), não o evento `exit` sozinho', async () => {
  const child = fakeChild()
  let settled = false
  const p = runAux({ kind: 'consulta', command: 'x', args: [], limitMs: 5000 }, spawnOf(child)).then((r) => {
    settled = true
    return r
  })
  child.stdout.emit('data', Buffer.from('parte1'))
  child.emit('exit', 0, null)
  await sleep(20)
  assert.equal(settled, false)
  child.stdout.emit('data', Buffer.from('parte2'))
  child.emit('close', 0, null)
  const r = await p
  assert.equal(r.stdout, 'parte1parte2')
})

test('R27 etapa 8, D: ao estourar o limite o controlador envia o encerramento do auxiliar pelo PID, uma vez, sem esperar; a saída só vale se observada', async () => {
  const child = fakeChild({ pid: 555 })
  const t0 = performance.now()
  const r = await runAux({ kind: 'taskkill', command: 'x', args: [], limitMs: 60 }, spawnOf(child))
  const waited = performance.now() - t0
  assert.equal(r.status, 'timeout')
  assert.equal(child.killCalls, 1)
  assert.deepEqual(r.encerramentoDoAuxiliar, { enviado: true, saidaObservada: false }, 'enviado, mas a saída NÃO foi observada: não se registra como confirmada')
  assert.ok(waited >= 55 && waited < 1000, `não deve haver espera adicional (esperou ${waited} ms)`)
  child.emit('exit', null, 'SIGKILL') // a saída chega depois: passa a observada
  assert.equal(r.encerramentoDoAuxiliar.saidaObservada, true)
  assert.equal(r.encerramentoDoAuxiliar.enviado, true)
})

test('R27 etapa 8, D: o envio que falha não é registrado como enviado', async () => {
  const c1 = fakeChild({ killReturns: false })
  const r1 = await runAux({ kind: 'consulta', command: 'x', args: [], limitMs: 30 }, spawnOf(c1))
  assert.equal(r1.status, 'timeout')
  assert.equal(r1.encerramentoDoAuxiliar.enviado, false)
  const c2 = fakeChild({ killThrows: true })
  const r2 = await runAux({ kind: 'consulta', command: 'x', args: [], limitMs: 30 }, spawnOf(c2))
  assert.equal(r2.encerramentoDoAuxiliar.enviado, false)
  assert.match(r2.encerramentoDoAuxiliar.erroNoEnvio, /kill falhou/)
})

test('R27 etapa 8, auxiliar: a saída acima do teto é marcada como truncada e o excedente não é guardado', async () => {
  const child = fakeChild()
  const p = runAux({ kind: 'consulta', command: 'x', args: [], limitMs: 5000, maxOutput: 10 }, spawnOf(child))
  child.stdout.emit('data', Buffer.from('0123456789'))
  child.stdout.emit('data', Buffer.from('ABCDE'))
  finishChild(child, { code: 0 })
  const r = await p
  assert.equal(r.truncado, true)
  assert.equal(r.stdout, '0123456789')
  assert.ok(MAX_OUTPUT >= 1024 * 1024)
})

// ================================================================== B: o `taskkill`
test('R27 etapa 8, B: o comando é `taskkill /PID <pid> /T /F` com a janela da espera A, e um PID inválido ou do controlador é recusado sem executar nada', async () => {
  const seen = []
  const { terminate } = createTerminator({ run: async (s) => (seen.push(s), { status: 'exit', code: 0, ms: 5, stdout: '', stderr: '', auxPid: 9, encerramentoDoAuxiliar: { enviado: false, saidaObservada: false } }) })
  const ok = await terminate({ pid: 12345, run: 'r', reason: 'x' })
  assert.equal(ok.status, 'ok')
  assert.deepEqual(seen[0].args, ['/PID', '12345', '/T', '/F'])
  assert.equal(seen[0].command, 'taskkill')
  assert.equal(seen[0].limitMs, CLEANUP_LIMITS.exit, 'a MESMA janela da espera A: sem janela adicional')
  assert.equal(seen[0].limitMs, 10000)
  for (const pid of [0, -4, 1.5, '12', NaN, null, undefined]) {
    const r = await terminate({ pid })
    assert.equal(r.status, 'recusado', `pid ${String(pid)}`)
    assert.equal(r.motivo, 'pid-invalido')
  }
  const self = await terminate({ pid: process.pid })
  assert.equal(self.status, 'recusado')
  assert.equal(self.motivo, 'pid-do-controlador')
  assert.equal(seen.length, 1, 'nenhuma recusa executa o taskkill')
})

test('R27 etapa 8, B (G2): QUALQUER código diferente de 0 é erro, inclusive o 128, e as mensagens (localizadas ou não) nunca classificam', async () => {
  const mk = (res) => createTerminator({ run: async () => ({ ms: 3, auxPid: 1, encerramentoDoAuxiliar: { enviado: false, saidaObservada: false }, stdout: '', stderr: '', ...res }) }).terminate
  const T = async (res) => mk(res)({ pid: 4321 })
  const ok = await T({ status: 'exit', code: 0, stderr: 'ERRO: o processo não foi encontrado', stdout: '' })
  assert.equal(ok.status, 'ok', 'código 0 é sucesso, ainda que o texto fale em erro')
  assert.equal(ok.codigo, 0)
  for (const code of [128, 1, 255, 2, 5]) {
    const r = await T({ status: 'exit', code, stdout: 'ÊXITO: o processo foi finalizado', stderr: '' })
    assert.equal(r.status, 'codigo-nao-zero', `código ${code}`)
    assert.equal(r.codigo, code, 'o código bruto é preservado')
  }
  const r128 = await T({ status: 'exit', code: 128, stdout: '', stderr: 'ERRO: o processo "4321" não foi encontrado.' })
  assert.equal(r128.status, 'codigo-nao-zero')
  assert.ok(r128.evidencia.stderr.includes('4321'), 'a mensagem fica só como evidência')
  assert.equal((await T({ status: 'timeout', code: null })).status, 'timeout')
  assert.equal((await T({ status: 'spawn-error', erro: { message: 'x' } })).status, 'erro')
  assert.equal((await T({ status: 'signal', code: null, signal: 'SIGKILL' })).status, 'erro')
})

test('R27 etapa 8, B: o terminator nunca lança exceção, mesmo que o executor lance', async () => {
  const { terminate } = createTerminator({ run: async () => { throw new TypeError('quebrou') } })
  let r
  await assert.doesNotReject(async () => { r = await terminate({ pid: 99 }) })
  assert.equal(r?.status, 'erro')
  assert.equal(r?.erro?.message, 'quebrou')
})

// ================================================================== C: a leitura do retrato dos processos
const NOW = 1_800_000_000_000
const row = (pid, ppid, name, cmd, created = NOW) => ({ pid, ppid, name, cmd, created })
const snap = (rows, consultaPid = 900) => ({ versao: 1, completo: true, consultaPid, processos: rows })
const PERFIL = 'C:\\Users\\x\\Temp\\r27-perfil-1'
const worker = { pid: 100, created: NOW - 4995, exitWall: null }
const ev = (rows, extra = {}) => evaluateSnapshot(snap(rows), { profileDir: PERFIL, now: NOW, controllerPid: 1, ...extra })

test('R27 etapa 8, C: a saída da consulta só vale íntegra, completa e na versão conhecida', () => {
  const ok = JSON.stringify(snap([row(1, 0, 'a.exe', null)]))
  assert.equal(parseSnapshot(ok).ok, true)
  const bad = (txt, motivo) => assert.deepEqual(parseSnapshot(txt), { ok: false, motivo })
  bad('', 'saida-vazia')
  bad('   ', 'saida-vazia')
  bad(undefined, 'saida-vazia')
  bad('{"versao":1', 'json-invalido')
  bad(JSON.stringify({ ...snap([row(1, 0, 'a.exe', null)]), versao: 2 }), 'versao-desconhecida')
  bad(JSON.stringify({ ...snap([row(1, 0, 'a.exe', null)]), completo: false }), 'incompleto')
  bad(JSON.stringify({ ...snap([row(1, 0, 'a.exe', null)]), completo: 'true' }), 'incompleto')
  bad(JSON.stringify({ ...snap([row(1, 0, 'a.exe', null)]), consultaPid: 'x' }), 'sem-pid-da-consulta')
  bad(JSON.stringify(snap([])), 'processos-invalidos')
  bad(JSON.stringify(snap([{ pid: 1 }])), 'processos-invalidos')
  bad(JSON.stringify(snap([row(1, 0, 'a.exe', 5)])), 'processos-invalidos')
  bad(JSON.stringify({ versao: 1, completo: true, consultaPid: 1 }), 'processos-invalidos')
})

test('R27 etapa 8, C: o casamento do diretório do perfil ignora maiúsculas e o tipo de barra, e exige fronteira depois do caminho', () => {
  const p = normalizePath('C:/Users/X/Temp/R27-Perfil-1/')
  assert.equal(p, 'c:\\users\\x\\temp\\r27-perfil-1')
  assert.equal(matchesProfile('node.exe --user-data-dir="C:\\USERS\\x\\temp\\r27-perfil-1" --x', p), true)
  assert.equal(matchesProfile('node.exe C:/Users/x/Temp/r27-perfil-1', p), true)
  assert.equal(matchesProfile('node.exe C:\\Users\\x\\Temp\\r27-perfil-1\\sub\\arq', p), true, 'subcaminho do perfil')
  assert.equal(matchesProfile('node.exe C:\\Users\\x\\Temp\\r27-perfil-10', p), false, 'perfil-1 não casa com perfil-10')
  assert.equal(matchesProfile('node.exe C:\\Users\\x\\Temp\\r27-perfil-1.bak', p), false)
  assert.equal(matchesProfile('node.exe C:\\Users\\x\\Temp\\r27-perfil-1x', p), false)
  assert.equal(matchesProfile('node.exe C:\\Users\\x\\Temp\\outro', p), false)
  assert.equal(matchesProfile('x C:\\Users\\x\\Temp\\r27-perfil-10 y C:\\Users\\x\\Temp\\r27-perfil-1', p), true, 'a segunda ocorrência vale')
  assert.equal(normalizePath('C:\\'), 'c:\\', 'a raiz mantém a barra')
})

test('R27 etapa 8, C: remanescente por linha de comando e exclusão do controlador, da consulta e dos auxiliares do próprio controlador pela IDENTIDADE', () => {
  const rows = [
    row(10, 1, 'chrome.exe', `chrome.exe --user-data-dir=${PERFIL}`),
    row(11, 1, 'node.exe', 'node.exe outro.mjs'),
    row(1, 0, 'node.exe', `node.exe teste ${PERFIL}`), // o controlador
    row(900, 1, 'powershell.exe', 'powershell.exe -EncodedCommand AAAA'), // a consulta
    row(901, 900, 'conhost.exe', 'conhost.exe 0x4', NOW + 10), // o conhost da consulta
    row(800, 1, 'taskkill.exe', 'taskkill.exe /PID 100 /T /F', NOW - 1000), // taskkill do controlador
    row(801, 1, 'powershell.exe', `powershell.exe -c ${PERFIL}`, NOW), // OUTRO powershell, que cita o perfil
    row(802, 1, 'powershell.exe', `powershell.exe -c ${PERFIL}`, NOW - 500), // auxiliar registrado do controlador (o perfil na linha por azar)
    row(803, 1, 'cmd.exe', `cmd.exe /c ${PERFIL}`, NOW - 500), // a consulta, reconhecida só pelo PID que ela mesma informa
    row(804, 802, 'conhost.exe', `conhost.exe ${PERFIL}`, NOW - 400), // o conhost de um auxiliar do controlador
  ]
  const reg = [{ kind: 'taskkill', pid: 800, nome: 'taskkill.exe' }, { kind: 'consulta', pid: 802, nome: 'powershell.exe' }]
  const r = evaluateSnapshot(snap(rows, 803), { profileDir: PERFIL, now: NOW, controllerPid: 1, registry: reg })
  assert.equal(r.status, 'remanescentes')
  assert.deepEqual(r.remanescentes.map((x) => x.pid).sort(), [10, 801])
  assert.deepEqual(r.remanescentes.find((x) => x.pid === 10).motivos, ['perfil'])
})

test('R27 etapa 8, C: auxiliar só é excluído por PID, processo pai (o controlador) e nome esperado; PID reutilizado e relação inconsistente NÃO excluem, e nunca só o nome', () => {
  const reg = [{ kind: 'taskkill', pid: 800, nome: 'taskkill.exe' }]
  const cita = (name) => `${name} ${PERFIL}`
  const R = (rows, registry = reg) => ev(rows, { registry })
  assert.equal(R([row(800, 1, 'taskkill.exe', cita('taskkill.exe'))]).status, 'sem-remanescentes', 'PID, pai e nome: é o auxiliar do controlador')
  assert.equal(R([row(800, 77, 'taskkill.exe', cita('taskkill.exe'))]).status, 'remanescentes', 'o pai não é o controlador (PID reutilizado por outro processo)')
  assert.equal(R([row(800, 1, 'outro.exe', cita('outro.exe'))]).status, 'remanescentes', 'o nome não é o esperado do auxiliar daquele PID')
  assert.equal(R([row(800, 1, 'powershell.exe', cita('powershell.exe'))]).status, 'remanescentes', 'nome de outro auxiliar não vale para o PID de um taskkill')
  assert.equal(R([row(801, 1, 'taskkill.exe', cita('taskkill.exe'))]).status, 'remanescentes', 'só o nome, sem registro do PID, não exclui')
  assert.equal(R([row(800, 1, 'TASKKILL.EXE', cita('TASKKILL.EXE'))]).status, 'sem-remanescentes', 'o nome não diferencia maiúsculas')
  const conh = (ppid, name = 'conhost.exe', created = NOW) => row(805, ppid, name, cita(name), created)
  const aux = row(800, 1, 'taskkill.exe', 'taskkill.exe /PID 5 /T /F', NOW - 100)
  assert.equal(R([aux, conh(800)]).status, 'sem-remanescentes', 'conhost de um auxiliar: relação com o auxiliar')
  assert.equal(R([aux, row(77, 1, 'outro.exe', 'outro.exe x', NOW - 100), conh(77)]).status, 'remanescentes', 'conhost cujo pai existe, mas não é um auxiliar')
  assert.equal(R([aux, conh(800, 'outro.exe')]).status, 'remanescentes', 'filho de auxiliar que não é conhost não é excluído só pela relação')
  assert.equal(R([aux, conh(800, 'conhost.exe', NOW - 5000)]).status, 'remanescentes', 'conhost criado antes do auxiliar: relação inconsistente')
  assert.equal(R([row(800, 1, 'taskkill.exe', 'x', null), conh(800)]).status, 'remanescentes', 'sem a data do auxiliar a relação não se valida')
  assert.equal(ev([row(800, 1, 'taskkill.exe', 'taskkill.exe /PID 5 /T /F')]).status, 'sem-remanescentes', 'auxiliar sem o perfil na linha de comando não é remanescente só pelo nome')
})

test('R27 etapa 8, C: candidato a worker ou motor sem linha de comando torna a verificação INCOMPLETA; os demais sem linha de comando só são registrados', () => {
  for (const name of CANDIDATE_NAMES) {
    for (const cmd of [null, '']) {
      const r = ev([row(50, 1, name.toUpperCase(), cmd), row(51, 1, 'svchost.exe', null)])
      assert.equal(r.status, 'incompleta', `${name} (${String(cmd)})`)
      assert.deepEqual(r.indeterminados, [{ pid: 50, name: name.toUpperCase() }])
      assert.equal(r.semLinhaDeComando.total, 1)
    }
  }
  const so = ev([row(51, 1, 'svchost.exe', null), row(52, 1, 'MsMpEng.exe', null)])
  assert.equal(so.status, 'sem-remanescentes')
  assert.equal(so.semLinhaDeComando.total, 2)
  assert.deepEqual(so.indeterminados, [])
  for (const aux of AUX_NAMES) assert.equal(ev([row(60, 1, aux, null)]).status, 'sem-remanescentes', `${aux} sem linha de comando não é candidato`)
  const mix = ev([row(10, 1, 'chrome.exe', `chrome.exe ${PERFIL}`), row(50, 1, 'node.exe', null)])
  assert.equal(mix.status, 'remanescentes', 'o remanescente comprovado prevalece, e o indeterminado continua registrado')
  assert.equal(mix.indeterminados.length, 1)
})

test('R27 etapa 8, C: os nomes dos motores têm a lista aprovada (Firefox e WebKit provisórios) e os auxiliares ficam à parte', () => {
  assert.deepEqual([...CANDIDATE_NAMES].sort(), ['chrome-headless-shell.exe', 'chrome.exe', 'chrome_proxy.exe', 'crashhelper.exe', 'firefox.exe', 'node.exe', 'plugin-container.exe', 'playwright.exe', 'webkitgpuprocess.exe', 'webkitnetworkprocess.exe', 'webkitwebprocess.exe'].sort())
  assert.deepEqual([...AUX_NAMES].sort(), ['cmd.exe', 'conhost.exe', 'powershell.exe', 'taskkill.exe'])
  for (const a of AUX_NAMES) assert.equal(CANDIDATE_NAMES.includes(a), false)
})

test('R27 etapa 8, C (D-A): o parentesco com o worker é remanescente, validado pela data de criação, e complementa (não substitui) a linha de comando', () => {
  const rows = [
    row(100, 1, 'node.exe', 'node.exe worker.mjs', NOW - 4995), // o worker, ainda presente
    row(101, 100, 'chrome.exe', 'chrome.exe --sem-o-perfil', NOW - 4000),
    row(102, 101, 'chrome.exe', 'chrome.exe --type=renderer', NOW - 3000), // neto
    row(103, 1, 'chrome.exe', 'chrome.exe --de-outro', NOW - 3000), // sem parentesco
  ]
  const r = ev(rows, { worker })
  const by = Object.fromEntries(r.remanescentes.map((x) => [x.pid, x.motivos]))
  assert.deepEqual(by[100], ['worker-presente'])
  assert.deepEqual(by[101], ['parentesco'])
  assert.deepEqual(by[102], ['parentesco'])
  assert.equal(by[103], undefined)
  const both = ev([row(101, 100, 'chrome.exe', `chrome.exe ${PERFIL}`, NOW - 4000), row(100, 1, 'node.exe', 'x', NOW - 4995)], { worker })
  assert.deepEqual(both.remanescentes.find((x) => x.pid === 101).motivos, ['perfil', 'parentesco'], 'os dois critérios coexistem')
})

test('R27 etapa 8, C (D-A): PID do worker reutilizado por outro processo não é o worker; o filho criado antes do "pai" não se liga a ele', () => {
  const reused = row(100, 1, 'node.exe', 'node.exe outro-programa', NOW + 600_000) // criado muito depois do worker
  const r1 = ev([reused, row(110, 100, 'chrome.exe', 'chrome.exe x', NOW + 600_100)], { worker })
  assert.equal(r1.status, 'sem-remanescentes', 'identidade do worker validada pela data de criação')
  const w1 = ev([row(100, 1, 'node.exe', 'x', worker.created + 1)], { worker })
  assert.equal(w1.status, 'sem-remanescentes', 'a data de criação difere em 1 ms: não é o worker (sem tolerância)')
  const w2 = ev([row(100, 1, 'node.exe', 'x', worker.created - 1)], { worker })
  assert.equal(w2.status, 'sem-remanescentes', 'a data de criação difere em 1 ms para menos: não é o worker')
  assert.deepEqual(ev([row(100, 1, 'node.exe', 'x', worker.created)], { worker }).remanescentes?.[0]?.motivos, ['worker-presente'], 'a mesma data exata é o worker')
  const r2 = ev([reused, row(111, 100, 'chrome.exe', 'chrome.exe x', NOW - 3000)], { worker: { ...worker, exitWall: NOW - 2000 } })
  assert.equal(r2.status, 'remanescentes', 'filho criado na vida do worker, pai (PID reutilizado) criado depois: órfão do worker morto')
  assert.deepEqual(r2.remanescentes?.[0]?.motivos, ['parentesco'])
})

test('R27 etapa 8, C (D-A): órfão direto de um worker já morto só vale se criado durante a vida dele; sem worker não há parentesco', () => {
  const w = { ...worker, exitWall: NOW - 3000 }
  assert.equal(ev([row(120, 100, 'chrome.exe', 'chrome.exe x', NOW - 4000)], { worker: w }).status, 'remanescentes')
  assert.equal(ev([row(121, 100, 'chrome.exe', 'chrome.exe x', NOW - 500)], { worker: w }).status, 'sem-remanescentes', 'criado depois do fim do worker')
  assert.equal(ev([row(122, 100, 'chrome.exe', 'chrome.exe x', NOW - 9000)], { worker: w }).status, 'sem-remanescentes', 'criado antes do worker')
  assert.equal(ev([row(123, 100, 'chrome.exe', 'chrome.exe x', NOW - 4000)], { worker: null }).status, 'sem-remanescentes')
  const noDate = ev([row(124, 100, 'chrome.exe', 'chrome.exe x', null)], { worker: w })
  assert.equal(noDate.status, 'sem-remanescentes', 'sem data de criação não se valida')
  // limites exatos, sem folga
  const lim = { ...worker, exitWall: NOW - 3000 }
  assert.equal(ev([row(125, 100, 'chrome.exe', 'x', worker.created)], { worker: lim }).status, 'remanescentes', 'criado junto do worker')
  assert.equal(ev([row(126, 100, 'chrome.exe', 'x', worker.created - 1)], { worker: lim }).status, 'sem-remanescentes', '1 ms antes do worker')
  assert.equal(ev([row(127, 100, 'chrome.exe', 'x', NOW - 3000)], { worker: lim }).status, 'remanescentes', 'no instante exato do fim do worker')
  assert.equal(ev([row(128, 100, 'chrome.exe', 'x', NOW - 2999)], { worker: lim }).status, 'sem-remanescentes', '1 ms depois do fim do worker')
  assert.equal(ev([row(129, 100, 'chrome.exe', 'x', NOW)], { worker }).status, 'remanescentes', 'worker vivo: vale até o instante da consulta')
  assert.equal(ev([row(130, 100, 'chrome.exe', 'x', NOW + 1)], { worker }).status, 'sem-remanescentes', 'depois do instante da consulta')
})

test('R27 etapa 8, C (D-A): elo intermediário morto, ciclo e datas iguais; o neto de um filho morto só vale pela linha de comando (limitação conhecida)', () => {
  const w = { ...worker, exitWall: NOW - 3000 }
  const neto = row(140, 777, 'chrome.exe', 'chrome.exe --neto-sem-o-perfil', NOW - 3500) // o pai (PID 777) já morreu: ausente do retrato
  assert.equal(ev([neto], { worker: w }).status, 'sem-remanescentes', 'LIMITAÇÃO: o neto cujo elo intermediário morreu não é achado pelo parentesco')
  assert.equal(ev([row(140, 777, 'chrome.exe', `chrome.exe ${PERFIL}`, NOW - 3500)], { worker: w }).remanescentes?.[0]?.motivos?.[0], 'perfil', 'mas é achado pela linha de comando')
  const ciclo = [row(150, 151, 'a.exe', 'a', NOW - 3000), row(151, 150, 'b.exe', 'b', NOW - 3000)]
  assert.equal(ev(ciclo, { worker }).status, 'sem-remanescentes', 'ciclo (datas iguais): termina e não aponta')
})

// ================================================================== C: a consulta (executor simulado)
const okSnap = (rows) => async (spec) => ({ kind: 'consulta', status: 'exit', code: 0, signal: null, stdout: JSON.stringify(snap(rows, 900)), stderr: '', truncado: false, ms: 7, auxPid: 900, encerramentoDoAuxiliar: { enviado: false, saidaObservada: false }, spec })
const cfake = (res) => async () => ({ kind: 'consulta', ms: 3, auxPid: 5, stdout: '', stderr: '', truncado: false, encerramentoDoAuxiliar: { enviado: false, saidaObservada: false }, ...res })

test('R27 etapa 8, C: cada desfecho da consulta é um estado próprio, e só `sem-remanescentes` é limpo', async () => {
  const V = (run, profileDir = PERFIL) => verifyCleanup({ profileDir, run, controllerPid: 1, now: NOW })
  assert.equal((await V(okSnap([row(1, 0, 'a.exe', 'a')]))).status, 'sem-remanescentes')
  assert.equal((await V(okSnap([row(11, 0, 'chrome.exe', `chrome.exe ${PERFIL}`)]))).status, 'remanescentes')
  assert.equal((await V(okSnap([row(12, 0, 'node.exe', null)]))).status, 'incompleta')
  assert.equal((await V(cfake({ status: 'timeout', code: null }))).status, 'timeout')
  const e1 = await V(cfake({ status: 'spawn-error', erro: { message: 'sem powershell' } }))
  assert.deepEqual([e1.status, e1.motivo], ['erro', 'falha-ao-iniciar'])
  assert.deepEqual([(await V(cfake({ status: 'signal', code: null, signal: 'SIGKILL' }))).motivo], ['encerrada-por-sinal'])
  const e3 = await V(cfake({ status: 'exit', code: 2, stderr: 'falha do CIM' }))
  assert.deepEqual([e3.status, e3.motivo, e3.codigo], ['erro', 'codigo-de-saida', 2])
  assert.equal((await V(cfake({ status: 'exit', code: 0, stdout: JSON.stringify(snap([row(1, 0, 'a.exe', 'a')])), truncado: true }))).motivo, 'saida-excedida')
  assert.equal((await V(cfake({ status: 'exit', code: 0, stdout: 'não é json' }))).motivo, 'json-invalido')
  assert.equal((await V(cfake({ status: 'exit', code: 0, stdout: '' }))).motivo, 'saida-vazia')
  assert.equal((await V(cfake({ status: 'exit', code: 0, stdout: JSON.stringify({ ...snap([row(1, 0, 'a.exe', 'a')]), completo: false }) }))).motivo, 'incompleto')
  const thrown = await V(async () => { throw new Error('boom') })
  assert.deepEqual([thrown.status, thrown.motivo], ['erro', 'falha-ao-executar'])
})

test('R27 etapa 8, C: perfil ausente ou inválido é erro e a consulta nem é executada; o limite é o próprio de 10 000 ms; o perfil não vai na linha de comando', async () => {
  let called = 0
  const run = async (s) => (called++, okSnap([row(1, 0, 'a.exe', 'a')])(s))
  for (const p of ['', null, undefined, 5]) assert.equal((await verifyCleanup({ profileDir: p, run })).motivo, 'perfil-invalido')
  assert.equal(called, 0)
  const specs = []
  const r = await verifyCleanup({ profileDir: PERFIL, controllerPid: 1, run: async (s) => (specs.push(s), okSnap([row(1, 0, 'a.exe', 'a')])(s)) })
  assert.equal(r.status, 'sem-remanescentes')
  assert.equal(specs[0].limitMs, CLEANUP_LIMITS.verificacao)
  assert.equal(specs[0].limitMs, 10000)
  assert.equal(specs[0].command, 'powershell.exe')
  assert.equal(specs[0].kind, 'consulta')
  const flat = specs[0].args.join(' ')
  assert.equal(flat.includes(PERFIL), false)
  assert.equal(flat.includes('r27-perfil'), false)
  assert.deepEqual(specs[0].args.slice(0, 4), ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand'])
  assert.deepEqual(snapshotArgs(), specs[0].args)
  const script = Buffer.from(specs[0].args[4], 'base64').toString('utf16le')
  assert.match(script, /Get-CimInstance Win32_Process/)
  assert.equal(script.includes('r27'), false, 'o script não contém nenhum diretório do perfil')
})

// ================================================================== A: o `exit` do worker
test('R27 etapa 8, A (G1): o `exit` observado antes da emissão satisfaz a espera, sem `taskkill`; dentro da janela vale; depois dela ou ausente, não', () => {
  const call = (at) => ({ pid: 7, at })
  const t = (o) => observeWorkerExit({ pid: 7, terminateCalls: [], exit: null, ...o }, 10000)
  assert.deepEqual(t({ pid: null }), { limitMs: 10000, terminateCalled: false, code: null, signal: null, exited: true, quando: 'nunca-iniciado', waitedMs: 0 })
  const antes = t({ exit: { code: 1, signal: null, at: 50 } })
  assert.deepEqual([antes.exited, antes.waitedMs, antes.quando, antes.terminateCalled], [true, 0, 'antes-da-emissao', false])
  assert.equal(antes.code, 1)
  const ant2 = t({ terminateCalls: [call(1000)], exit: { code: 0, signal: null, at: 900 } })
  assert.deepEqual([ant2.exited, ant2.waitedMs, ant2.quando], [true, 0, 'antes-da-emissao'])
  const na = t({ terminateCalls: [call(1000)], exit: { code: 0, signal: null, at: 1250.4 } })
  assert.deepEqual([na.exited, na.waitedMs, na.quando, na.terminateCalled], [true, 250, 'na-janela', true])
  assert.equal(t({ terminateCalls: [call(1000)], exit: { code: 0, signal: null, at: 11000 } }).exited, true, 'no limite exato ainda vale')
  const dep = t({ terminateCalls: [call(1000)], exit: { code: 0, signal: null, at: 11000.5 } })
  assert.deepEqual([dep.exited, dep.waitedMs, dep.quando], [false, 10000, 'apos-a-janela'])
  const no = t({ terminateCalls: [call(1000)], exit: null })
  assert.deepEqual([no.exited, no.waitedMs, no.quando], [false, 10000, 'nao-observado'])
  assert.deepEqual([t({}).exited, t({}).quando], [false, 'nao-observado'], 'vivo e sem pedido de encerramento')
})

// ================================================================== o veredito
const A = (o = {}) => ({ exited: true, ...o })
const C = (status = 'sem-remanescentes', o = {}) => ({ status, ...o })

test('R27 etapa 8, veredito: confirmada só com worker fora, `taskkill` ausente ou de código 0 e consulta limpa', () => {
  assert.deepEqual(cleanupVerdict({ a: A(), b: { status: 'ok' }, c: C() }), { situacao: 'confirmada', motivos: [] })
  assert.deepEqual(cleanupVerdict({ a: A(), b: { status: 'nao-chamado' }, c: C() }), { situacao: 'confirmada', motivos: [] }, 'G1')
})

test('R27 etapa 8, veredito: cada falha, sozinha, torna a limpeza não confirmada, com o motivo próprio', () => {
  const V = (a, b, c) => cleanupVerdict({ a, b, c })
  const ok = { status: 'ok' }
  assert.deepEqual(V(A({ exited: false }), ok, C()), { situacao: 'nao-confirmada', motivos: ['worker-nao-saiu'] })
  assert.deepEqual(V(A(), { status: 'timeout' }, C()).motivos, ['taskkill-timeout'])
  assert.deepEqual(V(A(), { status: 'codigo-nao-zero', codigo: 1 }, C()).motivos, ['taskkill-codigo'])
  assert.deepEqual(V(A(), { status: 'recusado' }, C()).motivos, ['taskkill-recusado'])
  assert.deepEqual(V(A(), { status: 'sem-resultado' }, C()).motivos, ['taskkill-sem-resultado'])
  assert.deepEqual(V(A(), { status: 'erro' }, C()).motivos, ['taskkill-erro'])
  assert.deepEqual(V(A(), { status: 'qualquer-outra' }, C()).motivos, ['taskkill-erro'])
  assert.deepEqual(V(A(), undefined, C()).motivos, ['taskkill-erro'])
  assert.deepEqual(V(A(), ok, C('remanescentes')).motivos, ['remanescentes'])
  assert.deepEqual(V(A(), ok, C('incompleta')).motivos, ['consulta-incompleta'])
  assert.deepEqual(V(A(), ok, C('timeout')).motivos, ['consulta-timeout'])
  assert.deepEqual(V(A(), ok, C('erro')).motivos, ['consulta-erro'])
  assert.deepEqual(V(A(), ok, undefined).motivos, ['consulta-erro'])
  assert.deepEqual(V(undefined, ok, C()).motivos, ['worker-nao-saiu'])
  assert.deepEqual(V(A(), ok, C('incompleta', { indeterminados: [{ pid: 1, name: 'node.exe' }] })).motivos, ['consulta-incompleta', 'linha-de-comando-indisponivel'])
  assert.deepEqual(V(A(), ok, C('remanescentes', { indeterminados: [{ pid: 1, name: 'node.exe' }] })).motivos, ['remanescentes', 'linha-de-comando-indisponivel'])
  assert.deepEqual(V(A({ exited: false }), { status: 'timeout' }, C('timeout')).motivos, ['worker-nao-saiu', 'taskkill-timeout', 'consulta-timeout'], 'os motivos se somam, sem se esconderem')
})

test('R27 etapa 8, veredito (G2): o código 128 é erro, mesmo com o worker já morto, a árvore sumida e a consulta limpa', () => {
  const v = cleanupVerdict({ a: A({ quando: 'na-janela' }), b: { status: 'codigo-nao-zero', codigo: 128 }, c: C() })
  assert.deepEqual(v, { situacao: 'nao-confirmada', motivos: ['taskkill-codigo'] })
})

// ================================================================== a montagem (`finalize`) com a execução simulada
const baseLimits = { exit: 80, verificacao: 80, identidade: 80 }
const WP = join(R27, 'worker.mjs')
const idRow = (pid, o = {}) => ({ pid, ppid: process.pid, name: 'node.exe', cmd: `"C:\\Program Files\\nodejs\\node.exe" "${WP}" "${join(R27, 'driver-falso.mjs')}" fake e8-1`, created: NOW - 4995, ...o })
const auxRes = (stdout, o = {}) => ({ kind: 'identidade', status: 'exit', code: 0, signal: null, stdout, stderr: '', truncado: false, ms: 5, auxPid: 901, encerramentoDoAuxiliar: { enviado: false, saidaObservada: false }, ...o })
const identOut = (processo, extra = {}) => JSON.stringify({ versao: 1, completo: true, consultaPid: 901, processo, ...extra })
/** Executor simulado que também responde à captura da identidade (por padrão, a linha íntegra do worker de PID `spec.pid`). */
const withIdent = (inner, procFn = (pid) => idRow(pid)) => async (spec) => (spec.kind === 'identidade' ? auxRes(identOut(procFn(spec.pid))) : inner(spec))
function fakeExec(o = {}) {
  return {
    pid: 100,
    workerPath: WP,
    log: [],
    exit: null,
    terminateCalls: [],
    terminating: null,
    terminateResult: undefined,
    terminateError: null,
    waitForExit: async () => true,
    ...o,
  }
}
const cleanRun = (log) => async (spec) => {
  log?.push({ kind: spec.kind, at: performance.now() })
  return okSnap([row(5, 0, 'a.exe', 'a')])(spec)
}

test('R27 etapa 8, G1: worker que saiu antes da emissão: sem `taskkill`, A satisfeita, e a consulta C roda e decide (Dec-154)', async () => {
  const log = []
  const cl = createCleanup({ run: cleanRun(log), limits: baseLimits })
  const r = await cl.finalize({ exec: fakeExec({ exit: { code: 1, signal: null, at: 5, wall: NOW - 100 } }), profileDir: PERFIL })
  assert.deepEqual([r.worker.exited, r.worker.waitedMs, r.worker.quando], [true, 0, 'antes-da-emissao'])
  assert.deepEqual(r.taskkill, { status: 'nao-chamado' })
  assert.equal(r.verificacao.status, 'sem-remanescentes')
  assert.deepEqual(r.veredito, { situacao: 'confirmada', motivos: [] })
  assert.deepEqual(log.map((l) => l.kind), ['consulta'], 'a consulta roda uma vez e nenhum taskkill foi executado')
})

test('R27 etapa 8, G2: `taskkill` com código 128 e tudo limpo é limpeza NÃO confirmada, com o código bruto preservado e a consulta executada', async () => {
  const log = []
  const cl = createCleanup({ run: cleanRun(log), limits: baseLimits })
  const exec = fakeExec({
    terminateCalls: [{ pid: 100, at: performance.now() - 10 }],
    terminating: Promise.resolve(),
    terminateResult: { status: 'codigo-nao-zero', codigo: 128, kind: 'taskkill', pid: 100 },
    exit: { code: 0, signal: null, at: performance.now() - 5, wall: NOW },
  })
  const r = await cl.finalize({ exec, profileDir: PERFIL })
  assert.equal(r.worker.exited, true)
  assert.equal(r.taskkill.codigo, 128)
  assert.equal(r.verificacao.status, 'sem-remanescentes')
  assert.deepEqual(r.veredito, { situacao: 'nao-confirmada', motivos: ['taskkill-codigo'] })
  assert.equal(log.length, 1, 'a consulta roda mesmo assim, para registrar os remanescentes')
})

// Relógio controlado (Rodada 1 da Onda 2): o módulo mede a janela da espera A com `performance.now()` e a janela é de 80 ms.
// Com o relógio real e um `sleep(30)` real, uma máquina carregada empurrava a saída do worker para fora da janela
// (`apos-a-janela` no lugar de `na-janela`). Aqui os 30 ms passam no relógio controlado, o relógio só anda quando o teste
// manda, e a ordem (A termina antes da consulta C) continua provada pela ordem dos eventos. A asserção e o requisito são os mesmos.
test('R27 etapa 8: worker vivo e `taskkill` com código 0 (cenário normal) é confirmada, e a consulta só começa depois de a espera A terminar', async () => {
  let clock = 1_000
  const relogio = mock.method(performance, 'now', () => clock)
  try {
    const log = []
    const t0 = performance.now()
    const exec = fakeExec({
      terminateCalls: [{ pid: 100, at: t0 }],
      terminating: Promise.resolve(),
      terminateResult: { status: 'ok', codigo: 0 },
      exit: null,
      waitForExit: async (ms) => {
        assert.equal(ms, baseLimits.exit, `o relógio está parado: a janela restante é a inteira (${ms})`)
        await new Promise((r) => setImmediate(r)) // cede a vez, sem depender do tempo real: a consulta C não pode passar na frente
        clock += 30
        exec.exit = { code: 0, signal: null, at: performance.now(), wall: NOW }
        log.push({ kind: 'exit', at: performance.now() })
        return true
      },
    })
    const cl = createCleanup({ run: cleanRun(log), limits: baseLimits })
    const r = await cl.finalize({ exec, profileDir: PERFIL })
    assert.deepEqual(log.map((l) => l.kind), ['exit', 'consulta'], 'C só começa depois de a A terminar')
    assert.ok(log[1].at >= log[0].at)
    assert.equal(r.worker.quando, 'na-janela')
    assert.equal(r.worker.waitedMs, 30, 'a espera medida é a do relógio controlado')
    assert.deepEqual(r.veredito, { situacao: 'confirmada', motivos: [] })
  } finally {
    relogio.mock.restore()
  }
})

test('R27 etapa 8: A e B estourados e a consulta também são registrados à parte; a consulta roda mesmo assim e o veredito soma os motivos', async () => {
  const exec = fakeExec({
    terminateCalls: [{ pid: 100, at: performance.now() - 1000 }],
    terminating: Promise.resolve(),
    terminateResult: { status: 'timeout', encerramentoDoAuxiliar: { enviado: true, saidaObservada: false } },
    exit: null,
  })
  const cl = createCleanup({ run: cfake({ status: 'timeout', code: null, encerramentoDoAuxiliar: { enviado: true, saidaObservada: false } }), limits: baseLimits })
  const r = await cl.finalize({ exec, profileDir: PERFIL })
  assert.equal(r.worker.exited, false)
  assert.equal(r.taskkill.status, 'timeout')
  assert.deepEqual(r.taskkill.encerramentoDoAuxiliar, { enviado: true, saidaObservada: false })
  assert.equal(r.verificacao.status, 'timeout')
  assert.deepEqual(r.verificacao.encerramentoDoAuxiliar, { enviado: true, saidaObservada: false })
  assert.deepEqual(r.veredito.motivos, ['worker-nao-saiu', 'taskkill-timeout', 'consulta-timeout'])
})

test('R27 etapa 8: um `terminate` injetado que nunca volta não trava a limpeza (guarda), e o que lançou exceção é erro registrado', async () => {
  const exec1 = fakeExec({ terminateCalls: [{ pid: 100, at: performance.now() }], terminating: new Promise(() => {}), exit: { code: 0, signal: null, at: performance.now() + 1, wall: NOW } })
  const cl = createCleanup({ run: cleanRun(), limits: { exit: 40, verificacao: 40 } })
  const r1 = await cl.finalize({ exec: exec1, profileDir: PERFIL })
  assert.equal(r1.taskkill.status, 'sem-resultado')
  assert.ok(r1.veredito.motivos.includes('taskkill-sem-resultado'))
  const exec2 = fakeExec({ terminateCalls: [{ pid: 100, at: performance.now() }], terminating: Promise.resolve(), terminateError: 'quebrou', exit: { code: 0, signal: null, at: performance.now() + 1, wall: NOW } })
  const r2 = await createCleanup({ run: cleanRun(), limits: baseLimits }).finalize({ exec: exec2, profileDir: PERFIL })
  assert.equal(r2.taskkill.status, 'erro')
  assert.equal(r2.taskkill.erro?.message, 'quebrou')
  const exec3 = fakeExec({ terminateCalls: [{ pid: 100, at: performance.now() }], terminating: Promise.resolve(), terminateResult: 'lixo', exit: { code: 0, signal: null, at: performance.now() + 1, wall: NOW } })
  const r3 = await createCleanup({ run: cleanRun(), limits: baseLimits }).finalize({ exec: exec3, profileDir: PERFIL })
  assert.deepEqual([r3.taskkill.status, r3.taskkill.motivo], ['erro', 'retorno-inesperado'])
})

test('R27 etapa 8: o parentesco usa a identidade REAL do worker (PID e data de criação capturados), e a comparação não tem tolerância', async () => {
  const exec = fakeExec({ exit: { code: 0, signal: null, at: 5, wall: NOW - 3000 } })
  const rows = [row(150, 100, 'chrome.exe', 'chrome.exe --sem-perfil', NOW - 4000), row(5, 0, 'a.exe', 'a')]
  const cl = createCleanup({ run: withIdent(okSnap(rows)), limits: baseLimits })
  const cap = await cl.captureIdentity({ exec })
  assert.equal(cap.status, 'capturada')
  const r = await cl.finalize({ exec, profileDir: PERFIL })
  assert.equal(r.identidade?.status, 'capturada')
  assert.equal(r.identidade?.penaliza, false)
  assert.equal(r.verificacao.status, 'remanescentes')
  assert.deepEqual(r.verificacao.remanescentes?.[0]?.motivos, ['parentesco'])
  assert.deepEqual(r.veredito.motivos, ['remanescentes'])
  // outra data de criação para o mesmo PID: não é o worker; o órfão fora da vida dele não se liga
  const cl2 = createCleanup({ run: withIdent(okSnap([row(150, 100, 'chrome.exe', 'x', NOW - 1000), row(5, 0, 'a.exe', 'a')]), (pid) => idRow(pid, { created: NOW - 4000 })), limits: baseLimits })
  await cl2.captureIdentity({ exec })
  assert.equal((await cl2.finalize({ exec, profileDir: PERFIL })).verificacao.status, 'sem-remanescentes', 'o filho foi criado depois do fim do worker')
})

// ================================================================== a identidade do worker (captura, validação e penalidade)
const PARSE = { pid: 100, controllerPid: process.pid, workerPath: WP }
test('R27 etapa 8, identidade: só vale se PID, processo pai, nome node.exe, caminho do worker.mjs e data de criação forem TODOS satisfeitos', () => {
  const ok = parseIdentity(identOut(idRow(100)), PARSE)
  assert.equal(ok.ok, true)
  assert.deepEqual(ok.identidade, { pid: 100, ppid: process.pid, name: 'node.exe', created: NOW - 4995 })
  const bad = (processo, falha) => {
    const r = parseIdentity(identOut(processo), PARSE)
    assert.equal(r.ok, false, falha)
    assert.deepEqual(r.falhas, [falha])
    assert.equal(r.motivo, 'criterios-nao-satisfeitos')
  }
  bad(idRow(101), 'pid')
  bad(idRow(100, { ppid: process.pid + 1 }), 'processo-pai')
  bad(idRow(100, { name: 'chrome.exe' }), 'nome')
  bad(idRow(100, { cmd: 'node.exe outro-script.mjs' }), 'caminho-do-worker')
  bad(idRow(100, { cmd: null }), 'caminho-do-worker')
  bad(idRow(100, { cmd: '' }), 'caminho-do-worker')
  bad(idRow(100, { cmd: `node.exe ${WP}x` }), 'caminho-do-worker')
  bad(idRow(100, { created: null }), 'data-de-criacao')
  assert.equal(parseIdentity(identOut(idRow(100, { name: 'NODE.EXE' })), PARSE).ok, true, 'o nome não diferencia maiúsculas')
  assert.equal(parseIdentity(identOut(idRow(100, { cmd: `node.exe ${WP.replace(/\\/g, '/').toUpperCase()}` })), PARSE).ok, true, 'caminho com / e maiúsculas')
  const multi = parseIdentity(identOut(idRow(7, { ppid: 1, name: 'x.exe', cmd: 'y', created: null })), PARSE)
  assert.deepEqual(multi.falhas, ['pid', 'processo-pai', 'nome', 'caminho-do-worker', 'data-de-criacao'], 'cada critério é registrado à parte')
  const E = (txt, motivo) => assert.equal(parseIdentity(txt, PARSE).motivo, motivo)
  E('', 'saida-vazia')
  E(undefined, 'saida-vazia')
  E('{"versao":1', 'json-invalido')
  E(JSON.stringify({ versao: 2, completo: true, processo: idRow(100) }), 'versao-desconhecida')
  E(JSON.stringify({ versao: 1, completo: false, processo: idRow(100) }), 'incompleto')
  E(identOut(null), 'processo-ausente')
  E(JSON.stringify({ versao: 1, completo: true, consultaPid: 1 }), 'processo-ausente')
  let invalido
  assert.doesNotThrow(() => { invalido = parseIdentity(identOut({ pid: 100 }), PARSE) }, 'uma linha incompleta é recusada, não lança exceção')
  assert.equal(invalido?.motivo, 'processo-invalido')
})

test('R27 etapa 8, identidade: o script lê UM PID do Windows, com a data de criação; o limite próprio é de 10 000 ms', async () => {
  const script = identityScript(4321)
  assert.match(script, /Get-CimInstance Win32_Process -Filter 'ProcessId = 4321'/)
  assert.match(script, /CreationDate/)
  const args = identityArgs(4321)
  assert.deepEqual(args.slice(0, 4), ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand'])
  assert.equal(Buffer.from(args[4], 'base64').toString('utf16le'), script)
  const specs = []
  const r = await captureWorkerIdentity({ pid: 100, workerPath: WP, run: async (s) => (specs.push(s), auxRes(identOut(idRow(100)))) })
  assert.equal(r.status, 'capturada')
  assert.equal(specs[0].kind, 'identidade')
  assert.equal(specs[0].command, 'powershell.exe')
  assert.equal(specs[0].limitMs, 10000)
  assert.equal(specs[0].limitMs, CLEANUP_LIMITS.identidade)
  assert.equal(specs[0].pid, 100)
  assert.equal(r.auxPid, 901)
  const lim = []
  const cl = createCleanup({ run: async (sp) => (lim.push([sp.kind, sp.limitMs]), sp.kind === 'identidade' ? auxRes(identOut(idRow(sp.pid))) : okSnap([row(5, 0, 'a.exe', 'a')])(sp)), limits: { exit: 11, verificacao: 22, identidade: 33 } })
  const ex = fakeExec()
  await cl.captureIdentity({ exec: ex })
  await cl.finalize({ exec: ex, profileDir: PERFIL })
  assert.deepEqual(lim, [['identidade', 33], ['consulta', 22]], 'cada janela usa o limite próprio')
})

test('R27 etapa 8, identidade: cada falha da captura é um estado próprio e nunca lança; o auxiliar que estourou tem o encerramento registrado à parte', async () => {
  const C = (res) => captureWorkerIdentity({ pid: 100, workerPath: WP, run: async () => auxRes(identOut(idRow(100)), res) })
  assert.equal((await C({})).status, 'capturada')
  const t = await C({ status: 'timeout', code: null, stdout: '', encerramentoDoAuxiliar: { enviado: true, saidaObservada: false } })
  assert.equal(t.status, 'timeout')
  assert.deepEqual(t.encerramentoDoAuxiliar, { enviado: true, saidaObservada: false })
  assert.deepEqual([(await C({ status: 'spawn-error', erro: { message: 'sem powershell' } })).motivo], ['falha-ao-iniciar'])
  assert.equal((await C({ status: 'signal', code: null, signal: 'SIGKILL' })).motivo, 'encerrada-por-sinal')
  const c2 = await C({ code: 2, stderr: 'falha do CIM' })
  assert.deepEqual([c2.status, c2.motivo, c2.codigo], ['erro', 'codigo-de-saida', 2])
  assert.equal((await C({ truncado: true })).motivo, 'saida-excedida')
  const inv = await C({ stdout: identOut(idRow(100, { ppid: 1 })) })
  assert.deepEqual([inv.status, inv.motivo, inv.falhas], ['invalida', 'criterios-nao-satisfeitos', ['processo-pai']])
  assert.equal((await C({ stdout: identOut(null) })).motivo, 'processo-ausente')
  const thrown = await captureWorkerIdentity({ pid: 100, workerPath: WP, run: async () => { throw new Error('boom') } })
  assert.deepEqual([thrown.status, thrown.motivo], ['erro', 'falha-ao-executar'])
  let called = 0
  const run = async (s) => (called++, auxRes(identOut(idRow(100))))
  for (const pid of [0, -1, 1.5, '100', null, undefined]) assert.equal((await captureWorkerIdentity({ pid, workerPath: WP, run })).motivo, 'pid-invalido')
  for (const workerPath of ['', null, undefined, 5]) assert.equal((await captureWorkerIdentity({ pid: 100, workerPath, run })).motivo, 'caminho-do-worker-invalido')
  assert.equal(called, 0, 'a recusa não executa nada')
})

test('R27 etapa 8, identidade: o auxiliar da captura que estoura o limite é encerrado pelo PID, sem espera adicional, com o registro próprio', async () => {
  const child = fakeChild({ pid: 600 })
  const registry = []
  const t0 = performance.now()
  const r = await captureWorkerIdentity({ pid: 100, workerPath: WP, registry, limitMs: 60, run: (spec) => runAux(spec, spawnOf(child)) })
  assert.ok(performance.now() - t0 < 1000)
  assert.equal(r.status, 'timeout')
  assert.equal(child.killCalls, 1)
  assert.deepEqual(r.encerramentoDoAuxiliar, { enviado: true, saidaObservada: false })
  assert.deepEqual(registry, [{ kind: 'identidade', pid: 600, nome: 'powershell.exe' }], 'o auxiliar da captura é rastreado como os demais')
})

test('R27 etapa 8, identidade: indisponível com o `launch` emitido é limpeza NÃO confirmada; sem `launch` não há penalidade; a consulta C roda sempre', async () => {
  const launched = { log: [{ op: 'handshake' }, { op: 'launch' }] }
  const exec = (o = {}) => fakeExec({ exit: { code: 0, signal: null, at: 5, wall: NOW - 3000 }, ...o })
  const rows = [row(5, 0, 'a.exe', 'a')]
  const run = withIdent(okSnap(rows), () => null)
  // com launch e sem identidade comprovada
  const cl = createCleanup({ run, limits: baseLimits })
  await cl.captureIdentity({ exec: exec(launched) })
  const r = await cl.finalize({ exec: exec(launched), profileDir: PERFIL })
  assert.equal(r.identidade?.status, 'invalida')
  assert.equal(r.identidade?.launchEmitido, true)
  assert.equal(r.identidade?.penaliza, true)
  assert.deepEqual(r.veredito, { situacao: 'nao-confirmada', motivos: ['identidade-do-worker-indisponivel'] })
  assert.equal(r.verificacao.status, 'sem-remanescentes', 'a consulta C continua obrigatória (Dec-154)')
  // sem launch
  const cl2 = createCleanup({ run, limits: baseLimits })
  await cl2.captureIdentity({ exec: exec() })
  const r2 = await cl2.finalize({ exec: exec(), profileDir: PERFIL })
  assert.equal(r2.identidade?.penaliza, false)
  assert.deepEqual(r2.veredito, { situacao: 'confirmada', motivos: [] })
  // captura nunca tentada, mas com launch emitido
  const r3 = await createCleanup({ run, limits: baseLimits }).finalize({ exec: exec(launched), profileDir: PERFIL })
  assert.equal(r3.identidade?.status, 'nao-capturada')
  assert.deepEqual(r3.veredito.motivos, ['identidade-do-worker-indisponivel'])
  // worker nunca criado: nada a comprovar
  const r4 = await createCleanup({ run, limits: baseLimits }).finalize({ exec: exec({ pid: null, ...launched }), profileDir: PERFIL })
  assert.equal(r4.identidade?.penaliza, false)
  // capturada: sem penalidade, mesmo com launch
  const cl5 = createCleanup({ run: withIdent(okSnap(rows)), limits: baseLimits })
  await cl5.captureIdentity({ exec: exec(launched) })
  const r5 = await cl5.finalize({ exec: exec(launched), profileDir: PERFIL })
  assert.deepEqual([r5.identidade?.penaliza, r5.veredito.situacao], [false, 'confirmada'])
  // exceção na captura vira registro, não exceção
  const cl6 = createCleanup({ run: async () => { throw new Error('x') }, limits: baseLimits })
  assert.equal((await cl6.captureIdentity({ exec: exec(launched) })).status, 'erro')
  const lancador = { pid: 100, get workerPath() { throw new Error('acessor quebrou') } }
  let capLancada
  await assert.doesNotReject(async () => { capLancada = await createCleanup({ run, limits: baseLimits }).captureIdentity({ exec: lancador }) })
  assert.deepEqual([capLancada?.status, capLancada?.motivo], ['erro', 'falha-ao-executar'], 'a captura nunca lança exceção')
  const nao = await createCleanup({ run, limits: baseLimits }).captureIdentity({ exec: exec({ pid: null }) })
  assert.equal(nao.status, 'nao-aplicavel')
})

test('R27 etapa 8, veredito: a identidade indisponível com o launch emitido soma o motivo atômico aos demais, sem escondê-los', () => {
  const pen = { penaliza: true }
  assert.deepEqual(cleanupVerdict({ a: A(), b: { status: 'ok' }, c: C(), identidade: pen }), { situacao: 'nao-confirmada', motivos: ['identidade-do-worker-indisponivel'] })
  assert.deepEqual(cleanupVerdict({ a: A({ exited: false }), b: { status: 'timeout' }, c: C('timeout'), identidade: pen }).motivos, ['worker-nao-saiu', 'taskkill-timeout', 'consulta-timeout', 'identidade-do-worker-indisponivel'])
  assert.equal(cleanupVerdict({ a: A(), b: { status: 'ok' }, c: C(), identidade: { penaliza: false } }).situacao, 'confirmada')
  assert.equal(cleanupVerdict({ a: A(), b: { status: 'ok' }, c: C() }).situacao, 'confirmada', 'sem o registro da identidade o veredito não muda (etapa 7 e testes anteriores)')
})

// ================================================================== integração com o controlador e o `runExecution` reais (worker simulado)
function makeReal({ limpeza }) {
  const exec = new Execution({
    run: `e8-${created.length + 1}`,
    engine: 'fake',
    driverPath: join(R27, 'driver-falso.mjs'),
    limits: { ...LIFE_LIMITS },
    env: { R27_FAKE: '[]' },
    terminate: limpeza.terminate,
  })
  created.push(exec)
  return exec
}
// o `taskkill` simulado só encerra o worker criado por este teste (e informa o código escolhido)
const killWorkerRun = (code, { execRef, ident = true, order } = {}) => async (spec) => {
  if (spec.kind === 'identidade') {
    order?.push({ kind: 'identidade', ops: execRef.exec.log.map((e) => e.op) })
    if (!ident) return auxRes(identOut(null))
    return auxRes(identOut(idRow(spec.pid, { cmd: `node.exe "${execRef.exec.workerPath}" a b c` })))
  }
  if (spec.kind === 'taskkill') {
    const pid = Number(spec.args[1])
    assert.notEqual(pid, process.pid)
    try { process.kill(pid, 'SIGKILL') } catch {}
    return { kind: 'taskkill', status: 'exit', code, signal: null, stdout: '', stderr: '', truncado: false, ms: 4, auxPid: 1, encerramentoDoAuxiliar: { enviado: false, saidaObservada: false } }
  }
  return okSnap([row(5, 0, 'a.exe', 'a')])(spec)
}

test('R27 etapa 8, integração: `runExecution` com a limpeza acrescenta `limpeza` ao registro e mantém `cleanup` da etapa 7; o controlador guarda emissão, retorno e identidade', async () => {
  const execRef = {}
  const order = []
  const limpeza = createCleanup({ run: killWorkerRun(0, { execRef, order }), limits: { exit: 5000, verificacao: 5000, identidade: 5000 } })
  const exec = (execRef.exec = makeReal({ limpeza }))
  const rec = await runExecution(exec, { profileDir: join(tmp, 'p1'), text: 'abc', exitLimitMs: 5000, limpeza })
  assert.deepEqual(order.map((o) => o.ops), [['handshake']], 'a identidade é capturada depois do handshake e ANTES do launch')
  assert.equal(rec.limpeza?.identidade?.status, 'capturada')
  assert.deepEqual([rec.limpeza?.identidade?.launchEmitido, rec.limpeza?.identidade?.penaliza], [true, false])
  assert.ok(rec.limpeza?.identidade?.identidade?.created > 0)
  assert.equal(rec.cleanup.terminateCalled, true)
  assert.equal(rec.cleanup.exited, true)
  assert.equal(rec.limpeza?.worker.exited, true)
  assert.equal(rec.limpeza?.worker.terminateCalled, true)
  assert.equal(rec.limpeza?.taskkill.status, 'ok')
  assert.equal(rec.limpeza?.taskkill.codigo, 0)
  assert.equal(rec.limpeza?.verificacao.status, 'sem-remanescentes')
  assert.deepEqual(rec.limpeza?.veredito, { situacao: 'confirmada', motivos: [] })
  assert.ok(exec.terminateCalls[0]?.at > 0, 'o instante da emissão fica guardado')
  assert.equal(exec.terminateResult?.status, 'ok', 'o retorno do terminate fica guardado')
  assert.equal('spawnWall' in exec, false, 'sem janela de relógio de parede: a identidade é a capturada do Windows')
  assert.ok(exec.exit?.wall > 0, 'o relógio de parede do fim do worker')
  assert.doesNotThrow(() => JSON.stringify(rec.limpeza))
})

test('R27 etapa 8, integração (G2): o `taskkill` real de código 128 sobre o worker já morto deixa a limpeza não confirmada', async () => {
  const execRef = {}
  const limpeza = createCleanup({ run: killWorkerRun(128, { execRef }), limits: { exit: 5000, verificacao: 5000, identidade: 5000 } })
  const exec = (execRef.exec = makeReal({ limpeza }))
  const rec = await runExecution(exec, { profileDir: join(tmp, 'p2'), text: 'abc', exitLimitMs: 5000, limpeza })
  assert.equal(rec.limpeza?.taskkill.status, 'codigo-nao-zero')
  assert.equal(rec.limpeza?.taskkill.codigo, 128)
  assert.equal(rec.limpeza?.worker.exited, true)
  assert.deepEqual(rec.limpeza?.veredito, { situacao: 'nao-confirmada', motivos: ['taskkill-codigo'] })
})

test('R27 etapa 8, integração: identidade não comprovada com o launch emitido: limpeza NÃO confirmada, e a execução segue (a captura não bloqueia o launch)', async () => {
  const execRef = {}
  const limpeza = createCleanup({ run: killWorkerRun(0, { execRef, ident: false }), limits: { exit: 5000, verificacao: 5000, identidade: 5000 } })
  const exec = (execRef.exec = makeReal({ limpeza }))
  const rec = await runExecution(exec, { profileDir: join(tmp, 'p5'), text: 'abc', exitLimitMs: 5000, limpeza })
  assert.equal(rec.write.status, 'ok', 'o launch foi emitido e a execução prosseguiu')
  assert.equal(rec.limpeza?.identidade?.status, 'invalida')
  assert.equal(rec.limpeza?.identidade?.penaliza, true)
  assert.deepEqual(rec.limpeza?.veredito, { situacao: 'nao-confirmada', motivos: ['identidade-do-worker-indisponivel'] })
  assert.equal(rec.limpeza?.verificacao.status, 'sem-remanescentes')
})

test('R27 etapa 8, integração: uma captura que lança exceção não impede o launch nem esconde o registro', async () => {
  const exec = new Execution({ run: 'e8-cap', engine: 'fake', driverPath: join(R27, 'driver-falso.mjs'), limits: { ...LIFE_LIMITS }, env: { R27_FAKE: '[]' }, terminate: async (t) => { try { process.kill(t.pid, 'SIGKILL') } catch {} } })
  created.push(exec)
  const limpeza = { captureIdentity: async () => { throw new RangeError('captura quebrou') }, finalize: async () => ({ veredito: { situacao: 'nao-confirmada', motivos: ['x'] } }) }
  let rec
  await assert.doesNotReject(async () => { rec = await runExecution(exec, { profileDir: join(tmp, 'p6'), text: 'abc', exitLimitMs: 5000, limpeza }) }, 'a captura que lança exceção não escapa')
  assert.equal(rec?.write?.status, 'ok')
  assert.deepEqual(rec.limpeza?.veredito?.motivos, ['x'])
})

test('R27 etapa 8, integração: sem a dependência `limpeza` o registro da execução não ganha campo novo (a etapa 7 não muda)', async () => {
  const exec = new Execution({ run: 'e8-sem', engine: 'fake', driverPath: join(R27, 'driver-falso.mjs'), limits: { ...LIFE_LIMITS }, env: { R27_FAKE: '[]' }, terminate: async (t) => { try { process.kill(t.pid, 'SIGKILL') } catch {} } })
  created.push(exec)
  const rec = await runExecution(exec, { profileDir: join(tmp, 'p3'), text: 'abc', exitLimitMs: 5000 })
  assert.equal('limpeza' in rec, false)
  assert.equal(rec.cleanup.exited, true)
})

test('R27 etapa 8, integração: perfil inválido (worker nunca criado) ainda gera o registro de limpeza, com a consulta em erro e o veredito não confirmado', async () => {
  const limpeza = createCleanup({ run: killWorkerRun(0), limits: { exit: 5000, verificacao: 5000, identidade: 5000 } })
  const exec = makeReal({ limpeza })
  const rec = await runExecution(exec, { profileDir: '', text: 'abc', exitLimitMs: 5000, limpeza })
  assert.equal(rec.limpeza?.identidade?.penaliza, false, 'o worker nunca foi criado: não há identidade a comprovar')
  assert.equal(rec.limpeza?.worker.quando, 'nunca-iniciado')
  assert.equal(rec.limpeza?.worker.exited, true)
  assert.deepEqual(rec.limpeza?.taskkill, { status: 'nao-chamado' })
  assert.equal(rec.limpeza?.verificacao.status, 'erro')
  assert.equal(rec.limpeza?.veredito.situacao, 'nao-confirmada')
})

test('R27 etapa 8: uma falha inesperada ao executar a limpeza é limpeza não confirmada, nunca exceção que esconda o registro da execução', async () => {
  const exec = new Execution({ run: 'e8-falha', engine: 'fake', driverPath: join(R27, 'driver-falso.mjs'), limits: { ...LIFE_LIMITS }, env: { R27_FAKE: '[]' }, terminate: async (t) => { try { process.kill(t.pid, 'SIGKILL') } catch {} } })
  created.push(exec)
  const limpeza = { finalize: async () => { throw new RangeError('inesperado') } }
  const rec = await runExecution(exec, { profileDir: join(tmp, 'p4'), text: 'abc', exitLimitMs: 5000, limpeza })
  assert.deepEqual(rec.limpeza?.veredito, { situacao: 'nao-confirmada', motivos: ['limpeza-falhou-ao-executar'] })
  assert.equal(rec.limpeza?.erro?.name, 'RangeError')
  assert.equal(rec.write.status, 'ok', 'o resto do registro da execução está intacto')
})

test('R27 etapa 8, limites: a espera A e a verificação C têm 10 000 ms (Dec-168) e os limites de vida da etapa 7 não mudam', () => {
  assert.deepEqual({ ...CLEANUP_LIMITS }, { exit: 10000, verificacao: 10000, identidade: 10000 })
  assert.equal(Object.isFrozen(CLEANUP_LIMITS), true)
  assert.equal(LIFE_LIMITS.close, 30000)
})
