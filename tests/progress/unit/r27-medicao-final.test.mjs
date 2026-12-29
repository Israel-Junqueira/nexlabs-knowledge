// 5.1b, etapa 8c, missão de fechamento: resumo do `stderr` (Dec-194 (6m), Anexo A passo 17) e perfil quando a linha de remoção não persiste (Dec-195 (3)).
// Arquivo próprio para manter cada arquivo de teste abaixo do limite de 30 s do executor de mutantes. NADA aqui é a medição oficial.
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync, mkdtempSync, rmSync, readFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { executeMeasurement } from '../r27/medicao.mjs'
import { analyzeRecords, measurementState, defaultFs } from '../r27/persistencia.mjs'
import { inspect, measurementAuthorizationValue } from '../r27/inspecao.mjs'
import { ENGINES } from '../r27/preparacao.mjs'
import { decideExitCode } from '../r27/codigos.mjs'
import { runExecution } from '../r27/execucao.mjs'
import { Execution } from '../r27/controlador.mjs'
import { createCleanup } from '../r27/encerramento.mjs'

const R27 = join(dirname(fileURLToPath(import.meta.url)), '..', 'r27')
const DRIVER = join(R27, 'driver-falso.mjs')
const ok = { status: 'exit', code: 0, signal: null, stderr: '', truncado: false, ms: 3, encerramentoDoAuxiliar: { enviado: false, saidaObservada: false } }
const stubRun = async (spec) => {
  if (spec.kind === 'identidade') return { kind: 'identidade', ...ok, auxPid: 901, stdout: JSON.stringify({ versao: 1, completo: true, consultaPid: 901, processo: { pid: spec.pid, ppid: process.pid, name: 'node.exe', cmd: `node.exe "${join(R27, 'worker.mjs')}" x y z`, created: 111 } }) }
  if (spec.kind === 'taskkill') { try { process.kill(Number(spec.args[1]), 'SIGKILL') } catch {} return { kind: 'taskkill', ...ok, auxPid: 1, stdout: '' } }
  return { kind: 'consulta', ...ok, auxPid: 900, stdout: JSON.stringify({ versao: 1, completo: true, consultaPid: 900, processos: [{ pid: 7, ppid: 0, name: 'a.exe', cmd: 'a', created: 1 }] }) }
}
let root
const tpl = {}
before(async () => {
  root = mkdtempSync(join(tmpdir(), 'r27m-'))
  const dir = join(root, 'tpl')
  mkdirSync(dir)
  const limpeza = createCleanup({ run: stubRun, limits: { exit: 5000, verificacao: 5000, identidade: 5000 } })
  const exec = new Execution({ run: 'tpl', engine: 'fake', driverPath: DRIVER, terminate: limpeza.terminate, env: { R27_FAKE: '[]' } })
  tpl.ok = await runExecution(exec, { profileDir: dir, text: 'abc', exitLimitMs: 5000, limpeza })
})
test.after(() => rmSync(root, { recursive: true, force: true }))

const COMMIT = 'a'.repeat(40)
const guardasOk = { isDirectory: async () => true, fileSystemOf: async () => 'NTFS', freeBytes: async () => 5 * 1024 ** 3 }
const OKI = { resultado: 'instalado', encerramentoConfirmado: true, codigo: 0 }
const portas = (o = {}) => ({
  guardas: guardasOk,
  inspecao: { listProcesses: async () => [], pidAlive: async () => false },
  installer: { async install(m) { return { motor: m, ...OKI } } },
  verifier: { async verify(m) { return { motor: m, etapas: {}, pids: {}, perfil: null, resultado: 'sucesso', limpeza: 'confirmada' } } },
  repositorio: async () => ({ commit: COMMIT, limpa: true, alteracoes: [] }), // Dec-197: o repositório conferido ao vivo
  ...o,
})
const dummyExec = () => ({ pid: null, finish: async () => {}, closeAndAccount: () => ({ descartes: { total: 0, byReason: {} }, tardias: 0, deOutraExecucao: 0, malformadas: 0, canal: 'ja-fechado', erroAoFechar: null }) })
const dummyCleanup = () => ({ terminate: async () => ({ status: 'ok' }), captureIdentity: async () => ({}), registry: [], finalize: async () => ({ veredito: { situacao: 'confirmada', motivos: [] } }) })
const FAST = { runExec: async () => structuredClone(tpl.ok), makeExecution: dummyExec, makeCleanup: dummyCleanup }
const HEADER = { commit: COMMIT, arvoreLimpa: true, versaoDoTeste: 1, plataforma: 'win32', controlador: { pid: process.pid, criadoEm: 1 }, iniciadoEmMs: 1 }

/**
 * Dec-197: toda medição exige a autorização de medição. Nos testes de integração ela é calculada com as MESMAS portas (a inspeção é só leitura) e passada
 * ao `executeMeasurement`, para que o fluxo siga como antes; se o cálculo não for possível (guarda da base falha, por exemplo), vai um valor bem formado
 * qualquer, para que a recusa testada continue sendo a de antes. Os testes da própria autorização (Dec-197) chamam `executeMeasurement` diretamente.
 */
async function medir(o) {
  if (o.autorizacaoDeMedicao !== undefined) return executeMeasurement(o)
  const insp = await inspect({ base: o.base, ports: o.ports.inspecao, excluidos: [process.pid, process.ppid, o.header.controlador?.pid].filter(Boolean), playwrightBrowsersDir: o.ports.playwrightBrowsersDir ?? null })
  const v = insp.ok ? measurementAuthorizationValue({ base: o.base, commit: o.header.commit, arvoreLimpa: true, versaoDoTeste: o.header.versaoDoTeste, motores: o.engines ?? ENGINES, inspecaoSha256: insp.sha256, medicoesExistentes: (insp.medicoes ?? []).map((m) => m.id) }) : { ok: false }
  return executeMeasurement({ ...o, injection: { ...o.injection, motoresConhecidos: o.engines ?? ENGINES }, autorizacaoDeMedicao: { sha256: v.ok ? v.sha256 : '0'.repeat(64) } })
}

async function rodar({ ports = portas(), injection = {}, engines = ['e1', 'e2', 'e3'], base: baseIn, autorizacao = null, real = false } = {}) {
  const base = baseIn ?? mkdtempSync(join(tmpdir(), 'r27m-'))
  const inj = real ? injection : { runExec: async () => structuredClone(tpl.ok), makeExecution: dummyExec, makeCleanup: dummyCleanup, ...injection }
  const r = await medir({ base, header: HEADER, ports, driverPath: DRIVER, engines, autorizacao, repoRoots: [], env: {}, injection: inj })
  return { r, base, limpar: () => rmSync(base, { recursive: true, force: true }) }
}

const injBase = () => ({ runExec: async () => structuredClone(tpl.ok), makeExecution: dummyExec, makeCleanup: dummyCleanup })
const fsFalha = (alvoTipo, erro) => ({ ...defaultFs, write: (fh, b, o, l) => { if (alvoTipo(b)) throw erro(); return defaultFs.write(fh, b, o, l) } })

test('R27 final B: remoção não persistida: o caminho do perfil é apresentado no relatório, e o código segue a persistência (20)', async () => {
  const writerFs = fsFalha((b) => { try { const l = JSON.parse(b.toString('utf8').split(' ').slice(1).join(' ')); return l.tipo === 'evento-medicao' && l.dados?.subtipo === 'perfil-remocao-iniciada' } catch { return false } }, () => Object.assign(new Error('EIO: i/o error, write'), { code: 'EIO', errno: -4070, syscall: 'write' }))
  const m = await rodar({ injection: { ...injBase(), writerFs } })
  try {
    assert.equal(m.r.codigoEfetivo, 20, JSON.stringify(m.r.condicoes))
    const ap = (m.r.relatorio?.apresentarAoIsrael ?? []).filter((x) => x?.tipo === 'perfil-preservado')
    assert.ok(ap.length >= 1 && ap.every((x) => typeof x.detalhe?.perfil === 'string' && x.detalhe.perfil.includes('perfis') && x.detalhe.motivo === 'remocao-nao-iniciada-evento-nao-persistido'), JSON.stringify(ap))
  } finally { m.limpar() }
})

test('R27 final A: stderr: sem ocorrências, o resumo fica vazio e o código não muda', async () => {
  const m = await rodar({ injection: injBase() })
  try {
    assert.deepEqual(m.r.stderr, [])
    assert.ok([0, 10].includes(m.r.codigoEfetivo), String(m.r.codigoEfetivo))
  } finally { m.limpar() }
})

test('R27 final A: stderr: as ocorrências posteriores ao fechamento (relatório e exceções) são preservadas, em ordem, sem alterar o código do Anexo D', async () => {
  const { promises: fsp } = await import('node:fs')
  const fsUnlink = new Proxy(fsp, { get: (t, k) => (k === 'unlink' ? async () => { const e = new Error('EPERM: unlink'); e.code = 'EPERM'; throw e } : t[k]) })
  const a = await rodar({ injection: { ...injBase(), finalizeOptions: { fsp: fsUnlink } } })
  try {
    assert.equal(a.r.arquivo.estado, 'gravado-e-verificado')
    assert.equal(a.r.stderr.length, 1, JSON.stringify(a.r.stderr))
    const o = JSON.parse(a.r.stderr[0].replace(/^OCORRENCIA_POSTERIOR /, ''))
    assert.deepEqual([o.origem, o.tipo], ['relatorio-em-arquivo', 'unlink-com-erro'])
    assert.ok([0, 10].includes(a.r.codigoEfetivo), 'a ocorrência não vira falha: ' + a.r.codigoEfetivo)
  } finally { a.limpar() }
  // duas ocorrências, em ordem: exceção da verificação e exceção ao decidir
  const b = await rodar({ injection: { ...injBase(), verifyFn: () => { throw new Error('v1') }, decideFn: () => { throw new Error('d1') } } })
  try {
    const o = b.r.stderr.map((l) => JSON.parse(l.replace(/^OCORRENCIA_POSTERIOR /, '')))
    assert.deepEqual(o.map((x) => x.fase), ['verificacao-da-persistencia', 'codigo-de-saida'])
    assert.ok(o.every((x) => x.origem === 'excecao-inesperada'))
    assert.equal(b.r.codigoEfetivo, 50)
  } finally { b.limpar() }
})

test('R27 final A: stderr: falha ao fechar o arquivo de registros é ocorrência posterior e não altera o código do Anexo D (S1: 0, não 20)', async () => {
  const closeFs = { ...defaultFs, close: (fh) => Promise.reject(Object.assign(new Error('EIO: close'), { code: 'EIO', errno: -4070, syscall: 'close' })) }
  const m = await rodar({ injection: { ...injBase(), writerFs: closeFs } })
  try {
    assert.equal(m.r.codigoEfetivo, 0, JSON.stringify(m.r.condicoes))
    assert.ok(m.r.stderr.some((l) => l.includes('"origem":"fechamento-do-arquivo-de-registros"')), JSON.stringify(m.r.stderr))
  } finally { m.limpar() }
})
