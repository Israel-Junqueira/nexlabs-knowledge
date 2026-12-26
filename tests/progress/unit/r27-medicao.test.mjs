// 5.1b, etapa 8c (CV-9): medição integrada de ponta a ponta com driver falso, em diretório temporário, cobrindo os códigos 0, 10, 20, 30, 40 e 50,
// o manifesto, o relatório em arquivo e a inspeção com dublê. NADA aqui é a medição oficial.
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

test('código 0: medição completa com os três motores, persistência confirmada, relatório gravado e verificado', async () => {
  const m = await rodar()
  try {
    assert.equal(m.r.codigoEfetivo, 0, JSON.stringify(m.r.condicoes))
    assert.equal(m.r.estado, 'concluida')
    assert.equal(m.r.persistencia.estado, 'confirmada')
    assert.equal(m.r.arquivo.estado, 'gravado-e-verificado')
    assert.equal(m.r.relatorio.estadoGeral, 'sem-bloqueio-aberto-aguardando-avaliacao-formal')
    const arquivos = readdirSync(join(m.base, m.r.id)).sort()
    assert.deepEqual(arquivos.filter((a) => a !== 'perfis'), ['registros.jsonl', `relatorio.${m.r.id}.json`])
    const a = analyzeRecords(readFileSync(join(m.base, m.r.id, 'registros.jsonl'), 'utf8'))
    assert.equal(a.cadeiaIntegra, true)
    assert.equal(measurementState(a).estado, 'concluida-verificada')
    assert.equal(JSON.parse(readFileSync(join(m.base, m.r.id, `relatorio.${m.r.id}.json`), 'utf8')).aprovada, false)
    assert.equal(a.linhas.filter((l) => l.tipo === 'execucao').length, 93)
    // a inspeção com dublê: só leitura; reconhece a medição concluída e nenhum candidato
    const antes = readdirSync(join(m.base, m.r.id)).length
    const i = await inspect({ base: m.base, ports: { listProcesses: async () => [] } })
    assert.deepEqual([i.ok, i.vazio, i.medicoes[0].estado], [true, true, 'concluida-verificada'])
    assert.equal(readdirSync(join(m.base, m.r.id)).length, antes, 'a inspeção não cria arquivos')
  } finally { m.limpar() }
})

test('código 10: medição interrompida por motivo da própria medição (limpeza não confirmada), com persistência e relatório verificados', async () => {
  const m = await rodar({ injection: { makeCleanup: () => ({ ...dummyCleanup(), finalize: async () => ({ veredito: { situacao: 'nao-confirmada', motivos: ['remanescentes'] } }) }), runExec: async (exec, o) => { const r = structuredClone(tpl.ok); r.limpeza = { veredito: { situacao: 'nao-confirmada', motivos: ['remanescentes'] } }; return r } } })
  try {
    assert.equal(m.r.codigoEfetivo, 10, JSON.stringify(m.r.condicoes))
    assert.equal(m.r.estado, 'interrompida')
    assert.equal(m.r.persistencia.estado, 'confirmada')
    assert.equal(m.r.relatorio.estadoGeral, 'bloqueada')
  } finally { m.limpar() }
})

test('código 20: falha de persistência no meio da medição (sem manifesto); registros anteriores preservados', async () => {
  let n = 0
  const writerFs = { ...defaultFs, write: (fh, b, o, l) => { if (++n === 12) { const e = new Error('ENOSPC: no space left on device, write'); e.code = 'ENOSPC'; e.errno = -4055; e.syscall = 'write'; throw e } return defaultFs.write(fh, b, o, l) } }
  const m = await rodar({ injection: { writerFs, runExec: async () => structuredClone(tpl.ok), makeExecution: dummyExec, makeCleanup: dummyCleanup } })
  try {
    assert.equal(m.r.codigoEfetivo, 20, JSON.stringify(m.r.condicoes))
    assert.equal(m.r.persistencia.estado, 'nao-confirmada')
    const a = analyzeRecords(readFileSync(join(m.base, m.r.id, 'registros.jsonl'), 'utf8'))
    assert.equal(a.temManifesto, false)
    assert.equal(measurementState(a).estado, 'interrompida-sem-manifesto')
    assert.equal(a.cadeiaIntegra, true, 'as linhas anteriores continuam íntegras')
  } finally { m.limpar() }
})

test('código 30: relatório sem gravação verificada (o `link` falha), com persistência confirmada', async () => {
  const { promises: fsp } = await import('node:fs')
  const fsLink = new Proxy(fsp, { get: (t, k) => (k === 'link' ? async () => { const e = new Error('EPERM'); e.code = 'EPERM'; throw e } : t[k]) })
  const m = await rodar({ injection: { runExec: async () => structuredClone(tpl.ok), makeExecution: dummyExec, makeCleanup: dummyCleanup, finalizeOptions: { fsp: fsLink } } })
  try {
    assert.equal(m.r.codigoEfetivo, 30, JSON.stringify(m.r.condicoes))
    assert.equal(m.r.persistencia.estado, 'confirmada')
    assert.equal(m.r.arquivo.estado, 'nao-gravado')
    assert.equal(existsSync(join(m.base, m.r.id, `relatorio.${m.r.id}.json`)), false)
  } finally { m.limpar() }
})

test('código 40: não iniciada: guarda da base, inspeção com candidato sem autorização, preparação reprovada; nada é criado nos dois primeiros', async () => {
  const sem = mkdtempSync(join(tmpdir(), 'r27m-'))
  try {
    const g = await medir({ base: sem, header: HEADER, ports: portas({ guardas: { ...guardasOk, fileSystemOf: async () => 'FAT32' } }), driverPath: DRIVER, engines: ['e1'], env: {}, injection: FAST })
    assert.deepEqual([g.codigoEfetivo, g.causa, g.semArquivos], [40, 'guarda-da-base', true])
    assert.deepEqual(readdirSync(sem), [])
    const cand = { listProcesses: async () => [{ pid: 4242, ppid: 1, name: 'x.exe', exe: 'x.exe', cmd: `x.exe --a ${sem}\\antiga\\perfis\\p1`, created: 5 }] }
    const c = await medir({ base: sem, header: HEADER, ports: portas({ inspecao: cand }), driverPath: DRIVER, engines: ['e1'], env: {}, injection: FAST })
    assert.deepEqual([c.codigoEfetivo, c.causa, c.detalhe], [40, 'inspecao-previa', 'candidatos-sem-autorizacao'])
    assert.deepEqual(readdirSync(sem), [])
    const falha = await medir({ base: sem, header: HEADER, ports: portas({ inspecao: { listProcesses: async () => { throw new Error('consulta expirou') } } }), driverPath: DRIVER, engines: ['e1'], env: {}, injection: FAST })
    assert.equal(falha.codigoEfetivo, 40)
    assert.deepEqual(readdirSync(sem), [])
  } finally { rmSync(sem, { recursive: true, force: true }) }
  const p = await rodar({ ports: portas({ verifier: { async verify(m) { return { motor: m, etapas: {}, pids: {}, perfil: null, resultado: 'falha-do-motor', limpeza: 'confirmada', falha: { operacao: 'launch', falha: 'x' } } } } }) })
  try {
    assert.equal(p.r.codigoEfetivo, 40)
    assert.equal(p.r.estado, 'nao-iniciada')
    assert.equal(p.r.causa, 'preparacao')
    assert.equal(p.r.arquivo.estado, 'gravado-e-verificado', 'o relatório da medição não iniciada também é gravado')
    assert.equal(measurementState(analyzeRecords(readFileSync(join(p.base, p.r.id, 'registros.jsonl'), 'utf8'))).estado, 'interrompida-com-causa')
  } finally { p.limpar() }
})

test('código 40: a reinspeção imediatamente antes da primeira execução exige conjunto vazio', async () => {
  let k = -1 // a primeira consulta é a do auxiliar `medir` (calcula a autorização de medição, Dec-197); a segunda é a inspeção inicial; a terceira, a reinspeção
  const base = mkdtempSync(join(tmpdir(), 'r27m-'))
  try {
    const i2 = { listProcesses: async () => (++k >= 2 ? [{ pid: 4242, ppid: 1, name: 'x.exe', exe: 'x.exe', cmd: `x.exe ${base}\\m\\perfis\\p`, created: 5 }] : []) }
    const r = await medir({ base, header: HEADER, ports: portas({ inspecao: i2 }), driverPath: DRIVER, engines: ['e1'], env: {}, injection: { runExec: async () => structuredClone(tpl.ok), makeExecution: dummyExec, makeCleanup: dummyCleanup } })
    assert.deepEqual([r.codigoEfetivo, r.estado, r.causa], [40, 'nao-iniciada', 'preparacao'])
    assert.ok(r.relatorio.apresentarAoIsrael.some((a) => String(a.detalhe).includes('reinspecao')))
  } finally { rmSync(base, { recursive: true, force: true }) }
})

test('código 50: erro do próprio teste durante a execução interrompe, sem invalidar automaticamente, e prevalece sobre o 10', async () => {
  const m = await rodar({ injection: { runExec: async () => { throw new Error('defeito do teste') }, makeExecution: dummyExec, makeCleanup: dummyCleanup } })
  try {
    assert.equal(m.r.codigoEfetivo, 50, JSON.stringify(m.r.condicoes))
    assert.equal(m.r.estado, 'interrompida')
    assert.ok(m.r.condicoes.includes('concluida-ou-interrompida-pela-propria-medicao'))
    assert.ok(m.r.relatorio.apresentarAoIsrael.some((a) => a.tipo === 'erro-do-proprio-teste'))
  } finally { m.limpar() }
})

test('execução integrada com worker e driver falso REAIS (um motor, 31 execuções): conclui e o relatório é verificado', async () => {
  const m = await rodar({ real: true, engines: ['f1'], injection: { makeCleanup: () => createCleanup({ run: stubRun, limits: { exit: 5000, verificacao: 5000, identidade: 5000 } }) } })
  try {
    assert.equal(m.r.estado, 'concluida', JSON.stringify([m.r.causa, m.r.resultado.fatos.interrupcoes]))
    assert.equal(m.r.persistencia.estado, 'confirmada')
    assert.equal(m.r.arquivo.estado, 'gravado-e-verificado')
    assert.equal(m.r.resultado.motores[0].unidades.length, 31)
    assert.deepEqual(readdirSync(join(m.base, m.r.id, 'perfis')), [], 'todos os perfis removidos')
  } finally { m.limpar() }
})

test('código 20: a persistência só é confirmada se o disco relido for igual à memória', async () => {
  const lido = await import('node:fs/promises')
  const m = await rodar({ ports: portas({ readFile: async (p, o) => (await lido.readFile(p, o)).replace(/\n$/, '') + 'adulterado\n' }) })
  try {
    assert.equal(m.r.codigoEfetivo, 20, JSON.stringify(m.r.condicoes))
    assert.equal(m.r.persistencia.estado, 'nao-confirmada')
    assert.equal(m.r.arquivo.estado, 'gravado-e-verificado', 'o relatório foi gravado, mas a persistência não está confirmada')
    assert.equal(m.r.relatorio.estadoGeral, 'bloqueada')
  } finally { m.limpar() }
})

test('a autorização que já consta do cabeçalho de outra medição não vale para esta (Dec-194 (10), passo 4)', async () => {
  const base = mkdtempSync(join(tmpdir(), 'r27m-'))
  try {
    const cand = (b) => ({ listProcesses: async () => [{ pid: 4242, ppid: 1, name: 'x.exe', exe: 'x.exe', cmd: `x.exe ${b}\\antiga\\perfis\\p1`, created: 5 }] })
    const ins = await inspect({ base, ports: cand(base) })
    mkdirSync(join(base, 'm-antiga'))
    const wr = (await import('../r27/persistencia.mjs')).createWriter({ path: join(base, 'm-antiga', 'registros.jsonl') })
    await wr.open()
    await wr.append('cabecalho', { id: 'm-antiga', iniciadoEmMs: 1, autorizacao: { sha256: ins.sha256 } })
    await wr.close()
    const atual = await inspect({ base, ports: cand(base) })
    const r = await medir({ base, header: HEADER, ports: portas({ inspecao: cand(base) }), driverPath: DRIVER, engines: ['e1'], env: {}, autorizacao: { sha256: atual.sha256 }, injection: FAST })
    assert.deepEqual([r.codigoEfetivo, r.causa], [40, 'inspecao-previa'])
    assert.equal(atual.sha256, ins.sha256, 'a autorização é válida para a inspeção atual')
    assert.equal(r.detalhe, 'autorizacao-ja-usada-por-outra-medicao')
  } finally { rmSync(base, { recursive: true, force: true }) }
})

test('código 40: plataforma que não é Windows e prefixo de perfil acima de 120 caracteres não iniciam e não criam nada', async () => {
  const sem = mkdtempSync(join(tmpdir(), 'r27m-'))
  try {
    const p = await medir({ base: sem, header: { ...HEADER, plataforma: 'linux' }, ports: portas(), driverPath: DRIVER, engines: ['e1'], env: {}, injection: FAST })
    assert.deepEqual([p.codigoEfetivo, p.causa], [40, 'plataforma-nao-suportada'])
    const longa = join(sem, 'a'.repeat(60))
    mkdirSync(longa)
    const q = await medir({ base: longa, header: HEADER, ports: portas(), driverPath: DRIVER, engines: ['e1'], env: {}, injection: FAST })
    assert.deepEqual([q.codigoEfetivo, q.causa], [40, 'prefixo-do-perfil'])
    assert.deepEqual(readdirSync(longa), [])
  } finally { rmSync(sem, { recursive: true, force: true }) }
})

test('a inspeção exclui o lançador (pai do controlador): o processo dele, que cita a base, não impede o início', async () => {
  const sem = mkdtempSync(join(tmpdir(), 'r27m-'))
  try {
    const cand = { listProcesses: async () => [{ pid: process.ppid, ppid: 1, name: 'node.exe', exe: 'node.exe', cmd: `node.exe lancador --base ${sem}`, created: 5 }] }
    const r = await medir({ base: sem, header: HEADER, ports: portas({ inspecao: cand }), driverPath: DRIVER, engines: ['e1'], env: {}, injection: FAST })
    assert.notEqual(r.causa, 'inspecao-previa', JSON.stringify(r.detalhe))
  } finally { rmSync(sem, { recursive: true, force: true }) }
})

test('guardas: base sob pasta sincronizada ou sem espaço não inicia e não cria nada', async () => {
  const base = mkdtempSync(join(tmpdir(), 'r27m-'))
  try {
    const a = await medir({ base, header: HEADER, ports: portas({ guardas: { ...guardasOk, freeBytes: async () => 1024 } }), driverPath: DRIVER, engines: ['e1'], env: {}, injection: FAST })
    assert.deepEqual([a.codigoEfetivo, a.detalhe?.[0]?.requisito], [40, 'espaco-livre'])
    const b = await medir({ base, header: HEADER, ports: portas(), driverPath: DRIVER, engines: ['e1'], env: { OneDrive: dirname(base) }, injection: FAST })
    assert.equal(b.detalhe?.[0]?.requisito, 'fora-de-pasta-sincronizada')
    assert.deepEqual(readdirSync(base), [])
  } finally { rmSync(base, { recursive: true, force: true }) }
})


test('R27 8c P1: a falha na criação do diretório da medição passa pela classificação (fase N): causa externa é "não iniciada" (40) e o detalhe é dado puro', async () => {
  const base = mkdtempSync(join(tmpdir(), 'r27m-'))
  try {
    writeFileSync(join(base, 'fixo-1'), 'x') // um ARQUIVO com o nome do identificador: o `mkdir` sem `recursive` falha com EEXIST (A3)
    const m = await rodar({ base, ports: portas({ id: 'fixo-1' }) })
    assert.equal(m.r.estado, 'nao-iniciada')
    assert.equal(m.r.codigoEfetivo, 40)
    assert.equal(m.r.causa, 'criacao-do-diretorio')
    assert.deepEqual([m.r.classificacao?.classe, m.r.classificacao?.regra, m.r.classificacao?.indeterminada], ['N', 'A4', true], 'EEXIST sem diagnóstico: fase N, indeterminada')
    assert.equal(m.r.falha.error.code, 'EEXIST', 'o código do erro fica como dado')
    assert.deepEqual(JSON.parse(JSON.stringify(m.r.falha)), m.r.falha)
  } finally { rmSync(base, { recursive: true, force: true }) }
})

test('R27 8c P1: falha de persistência de classe E (exceção do próprio teste) dá 50; classe P dá 20; relatório e código de saída concordam', async () => {
  const falhar = (mk) => { let n = 0; return { ...defaultFs, write: (fh, b, o, l) => { if (++n === 12) throw mk(); return defaultFs.write(fh, b, o, l) } } }
  const e = await rodar({ injection: { writerFs: falhar(() => new Error('defeito do teste')), runExec: async () => structuredClone(tpl.ok), makeExecution: dummyExec, makeCleanup: dummyCleanup } })
  try {
    assert.equal(e.r.codigoEfetivo, 50)
    assert.equal(e.r.resultado.fatos.falhaDePersistencia.classificacao.classe, 'E')
  } finally { e.limpar() }
  const p = await rodar({ injection: { writerFs: falhar(() => Object.assign(new Error('EIO'), { code: 'EIO', syscall: 'write' })), runExec: async () => structuredClone(tpl.ok), makeExecution: dummyExec, makeCleanup: dummyCleanup } })
  try {
    assert.equal(p.r.codigoEfetivo, 20)
    assert.equal(p.r.resultado.fatos.falhaDePersistencia.classificacao.classe, 'P')
  } finally { p.limpar() }
})

test('R27 8c P1: exceção do próprio teste na criação do diretório (classe E, A14) dá 50, e não 40', async () => {
  const m = await rodar({ injection: { mkdirFn: async () => { throw new Error('defeito do teste') }, runExec: async () => structuredClone(tpl.ok), makeExecution: dummyExec, makeCleanup: dummyCleanup } })
  try {
    assert.equal(m.r.estado, 'nao-iniciada')
    assert.deepEqual([m.r.classificacao?.classe, m.r.classificacao?.regra], ['E', 'A14'])
    assert.equal(m.r.codigoEfetivo, 50)
  } finally { m.limpar() }
})


// ================================================================ D1 e D2 (decisões finais)
const comCircular = () => { // a 2ª leitura da propriedade (a do relatório) é circular: o `structuredClone` aceita e o `JSON.stringify` lança
  let n = 0
  const header = { ...HEADER }
  Object.defineProperty(header, 'x', { enumerable: true, get() { if (++n === 1) return 1; const c = {}; c.self = c; return c } })
  return header
}
const medirSemLancar = (header, injection) => {
  const base = mkdtempSync(join(tmpdir(), 'r27m-'))
  return medir({ base, header, ports: portas(), driverPath: DRIVER, engines: ['e1', 'e2', 'e3'], autorizacao: null, repoRoots: [], env: {}, injection })
    .then((r) => ({ r, base, limpar: () => rmSync(base, { recursive: true, force: true }) }))
    .catch((e) => { rmSync(base, { recursive: true, force: true }); assert.fail(`a medição lançou exceção: ${String(e?.message).split('\n')[0]}`) })
}
const injBase = () => ({ runExec: async () => structuredClone(tpl.ok), makeExecution: dummyExec, makeCleanup: dummyCleanup })
const fsFalha = (alvoTipo, erro) => ({ ...defaultFs, write: (fh, b, o, l) => { if (alvoTipo(b)) throw erro(); return defaultFs.write(fh, b, o, l) } })
const tipoDaLinha = (b) => { try { return JSON.parse(b.toString('utf8').split(' ').slice(1).join(' ')).tipo } catch { return null } }

test('R27 D1: exceção inesperada no código do teste durante a medição: 50, manifesto e relatório produzidos, erro original preservado', async () => {
  for (const [nome, inj] of [['makeCleanup', { makeCleanup: () => { throw new Error('makeCleanup quebrou') } }], ['removeFn', { removeFn: async () => { throw new Error('removeFn quebrou') } }]]) {
    const m = await rodar({ injection: { ...injBase(), ...inj } })
    try {
      assert.equal(m.r.codigoEfetivo, 50, nome)
      assert.equal(m.r.resultado.fatos.erroDoTeste?.erro?.message, `${nome} quebrou`)
      const a = analyzeRecords(readFileSync(join(m.base, m.r.id, 'registros.jsonl'), 'utf8'))
      assert.equal(a.temManifesto, true)
      assert.equal(existsSync(join(m.base, m.r.id, `relatorio.${m.r.id}.json`)), true, 'o relatório é produzido')
      const rel = JSON.parse(readFileSync(join(m.base, m.r.id, `relatorio.${m.r.id}.json`), 'utf8'))
      assert.equal(rel.estadoGeral, 'bloqueada')
    } finally { m.limpar() }
  }
})

test('R27 D1: exceção em buildFinalReport: relatório de emergência, 50, o erro original preservado e a exceção secundária não o substitui', async () => {
  let n = 0
  const header = { ...HEADER }
  Object.defineProperty(header, 'x', { enumerable: true, get() { return ++n === 1 ? 1 : () => {} } }) // a 2ª leitura (a do relatório) traz uma função: o `structuredClone` lança
  const { r, base, limpar } = await medirSemLancar(header, injBase())
  try {
    assert.equal(r.codigoEfetivo, 50)
    assert.equal(r.resultado.fatos.erroDoTeste?.fase, 'relatorio-final')
    assert.equal(r.relatorio?.emergencia, true)
    assert.equal(r.relatorio?.erroDoProprioTeste?.fase, 'relatorio-final')
    assert.equal(r.relatorio?.aprovada, false)
    assert.equal(existsSync(join(base, r.id, `relatorio.${r.id}.json`)), true, 'o arquivo de emergência é gravado')
    assert.equal(analyzeRecords(readFileSync(join(base, r.id, 'registros.jsonl'), 'utf8')).temManifesto, true, 'o manifesto já estava confirmado')
  } finally { limpar() }
})

test('R27 D1: um erro do teste anterior não é substituído por uma exceção posterior; o erro anterior continua o principal e a posterior fica ao lado', async () => {
  // classe E na linha de execução (erro do teste já registrado) e, depois, a serialização do relatório lança
  const { r, limpar } = await medirSemLancar(comCircular(), { ...injBase(), writerFs: fsFalha((b) => tipoDaLinha(b) === 'execucao', () => new Error('defeito do teste')) })
  try {
    assert.equal(r.resultado.fatos.falhaDePersistencia?.classificacao?.classe, 'E')
    assert.equal(r.resultado.fatos.erroDoTeste?.fase, 'persistencia', 'o primeiro erro continua o principal')
    assert.deepEqual(r.excecoesInesperadas.map((x) => x.fase), ['finalizacao-do-relatorio'], 'a posterior fica ao lado, sem substituir')
    assert.equal(r.codigoEfetivo, 50)
  } finally { limpar() }
})

test('R27 D2: fechamento do escritor bem-sucedido: código 0 (completa) e sem falha de fechamento', async () => {
  const m = await rodar({ injection: injBase() })
  try {
    assert.equal(m.r.resultado.fatos.fechamentoDoWriter.ok, true)
    assert.equal(m.r.codigoEfetivo, 0)
    assert.equal(m.r.relatorio.estadoGeral, 'sem-bloqueio-aberto-aguardando-avaliacao-formal', 'sem falha de fechamento, o estado geral não é bloqueado por ela')
    assert.equal(m.r.relatorio.persistenciaDosRegistros.fechamentoDoEscritor?.ok, true)
  } finally { m.limpar() }
})

test('R27 D2 (S1): falha isolada no fechamento do escritor com medição completa: código 0, persistência confirmada, falha visível e sem a condição de persistência não confirmada', async () => {
  const fsClose = { ...defaultFs, close: () => Promise.reject(Object.assign(new Error('EIO: i/o error, close'), { code: 'EIO', errno: -4070, syscall: 'close' })) }
  const m = await rodar({ injection: { ...injBase(), writerFs: fsClose } })
  try {
    assert.equal(m.r.codigoEfetivo, 0, JSON.stringify(m.r.condicoes))
    assert.ok(!m.r.condicoes.includes('persistencia-nao-confirmada'), 'o fechamento sozinho não é persistência não confirmada')
    assert.equal(m.r.persistencia.estado, 'confirmada')
    assert.equal(m.r.relatorio.persistenciaDosRegistros.estado, 'confirmada')
    assert.equal(m.r.relatorio.completa, true)
    assert.equal(m.r.relatorio.estadoGeral, 'bloqueada', 'o item de fechamento impede o estado sem bloqueio aberto (Dec-138)')
    assert.equal(m.r.resultado.fatos.fechamentoDoWriter.ok, false)
    assert.equal(m.r.resultado.fatos.fechamentoDoWriter.falha.error.syscall, 'close')
    const a = analyzeRecords(readFileSync(join(m.base, m.r.id, 'registros.jsonl'), 'utf8'))
    assert.equal(a.temManifesto, true, 'o manifesto confirmado antes é preservado')
    assert.equal(a.cadeiaIntegra, true)
    assert.equal(m.r.relatorio.persistenciaDosRegistros.fechamentoDoEscritor?.ok, false)
    assert.ok(m.r.relatorio.apresentarAoIsrael.some((x) => x.tipo === 'fechamento-do-arquivo-de-registros-falhou'))
    assert.notEqual(m.r.relatorio.persistenciaDosRegistros.fechamentoDoEscritor?.ok, true)
    assert.ok(m.r.stderr.some((l) => l.startsWith('OCORRENCIA_POSTERIOR') && l.includes('"origem":"fechamento-do-arquivo-de-registros"')), 'a ocorrência posterior continua no resumo do stderr')
  } finally { m.limpar() }
})

test('R27 D2 (S1): falha isolada no fechamento do escritor com medição não completa: código 10, persistência confirmada e sem a condição de persistência não confirmada', async () => {
  const fsClose = { ...defaultFs, close: () => Promise.reject(Object.assign(new Error('EIO: i/o error, close'), { code: 'EIO', errno: -4070, syscall: 'close' })) }
  const naoConfirmada = { veredito: { situacao: 'nao-confirmada', motivos: ['remanescentes'] } }
  const m = await rodar({ injection: { ...injBase(), writerFs: fsClose, makeCleanup: () => ({ ...dummyCleanup(), finalize: async () => naoConfirmada }), runExec: async () => { const r = structuredClone(tpl.ok); r.limpeza = naoConfirmada; return r } } })
  try {
    assert.equal(m.r.estado, 'interrompida')
    assert.equal(m.r.codigoEfetivo, 10, JSON.stringify(m.r.condicoes))
    assert.ok(!m.r.condicoes.includes('persistencia-nao-confirmada'))
    assert.equal(m.r.persistencia.estado, 'confirmada')
    assert.equal(m.r.relatorio.persistenciaDosRegistros.estado, 'confirmada')
    assert.equal(m.r.relatorio.completa, false)
    assert.equal(m.r.relatorio.estadoGeral, 'bloqueada')
    assert.equal(m.r.resultado.fatos.fechamentoDoWriter.ok, false)
    assert.ok(m.r.relatorio.apresentarAoIsrael.some((x) => x.tipo === 'fechamento-do-arquivo-de-registros-falhou'))
  } finally { m.limpar() }
})

test('R27 D2 (S1): a falha de fechamento não substitui um código mais importante: 50 e 40 prevalecem com o fechamento falho (integrado), e 30 e 20 seguem a precedência do Anexo D (função pura)', async () => {
  const fsClose = { ...defaultFs, close: () => Promise.reject(Object.assign(new Error('EIO'), { code: 'EIO', errno: -4070, syscall: 'close' })) }
  // 50: erro do próprio teste
  const e = await rodar({ injection: { ...injBase(), writerFs: fsClose, removeFn: async () => { throw new Error('removeFn quebrou') } } })
  try { assert.equal(e.r.codigoEfetivo, 50); assert.equal(e.r.resultado.fatos.fechamentoDoWriter.ok, false) } finally { e.limpar() }
  // 40: não iniciada (preparação reprovada)
  const n = await rodar({ ports: portas({ verifier: { async verify(m) { return { motor: m, etapas: {}, pids: {}, perfil: null, resultado: 'falha', limpeza: 'confirmada' } } } }), injection: { ...injBase(), writerFs: fsClose } })
  try { assert.equal(n.r.codigoEfetivo, 40) } finally { n.limpar() }
  // 30 e 20: a precedência do Anexo D, que independe do fechamento (a persistência não confirmada de verdade continua 20)
  const f = { erroDoTeste: false, naoIniciada: false, relatorio: 'gravado-e-verificado', persistenciaConfirmada: false, completa: true }
  assert.equal(decideExitCode(f).codigoEfetivo, 20, 'persistência não confirmada de verdade: 20 e não 0')
  assert.equal(decideExitCode({ ...f, completa: false }).codigoEfetivo, 20, 'persistência não confirmada de verdade: 20 e não 10')
  assert.equal(decideExitCode({ ...f, relatorio: 'nao-verificado' }).codigoEfetivo, 30, 'o relatório não verificado prevalece sobre o 20')
})

test('R27 D2 (S1): falha de fechamento coexistindo com uma falha de persistência anterior: ambas visíveis, código 20 pela persistência e a falha anterior não é ocultada', async () => {
  let n = 0
  const fsAmbas = { ...defaultFs, write: (fh, b, o, l) => { if (++n === 12) throw Object.assign(new Error('EIO'), { code: 'EIO', errno: -4070, syscall: 'write' }); return defaultFs.write(fh, b, o, l) }, close: () => Promise.reject(Object.assign(new Error('EIO'), { code: 'EIO', errno: -4070, syscall: 'close' })) }
  const m = await rodar({ injection: { ...injBase(), writerFs: fsAmbas } })
  try {
    assert.equal(m.r.codigoEfetivo, 20)
    assert.ok(m.r.condicoes.includes('persistencia-nao-confirmada'), 'o 20 vem da falha de persistência')
    assert.equal(m.r.persistencia.estado, 'nao-confirmada')
    assert.equal(m.r.resultado.fatos.falhaDePersistencia.classificacao.classe, 'P')
    assert.ok(m.r.resultado.fatos.fechamentoDoWriter, 'o fechamento também consta')
    const tipos = m.r.relatorio.apresentarAoIsrael.map((x) => x.tipo)
    assert.ok(tipos.includes('falha-de-persistencia'))
  } finally { m.limpar() }
})

test('R27 D1: exceção na serialização do relatório: 50 com o erro original; a medição não lança e o arquivo não é declarado gravado', async () => {
  const { r, base, limpar } = await medirSemLancar(comCircular(), injBase())
  try {
    assert.equal(r.codigoEfetivo, 50)
    assert.equal(r.resultado.fatos.erroDoTeste?.fase, 'finalizacao-do-relatorio')
    assert.match(r.resultado.fatos.erroDoTeste?.erro?.message ?? '', /circular/i)
    assert.notEqual(r.arquivo.estado, 'gravado-e-verificado')
    assert.ok(r.condicoes.includes('erro-do-proprio-teste'))
    assert.equal(analyzeRecords(readFileSync(join(base, r.id, 'registros.jsonl'), 'utf8')).temManifesto, true, 'o manifesto já estava confirmado')
  } finally { limpar() }
})


test('R27 final: exceção do próprio teste antes de qualquer criação (autorização e guardas): 50, "não iniciada", sem arquivos', async () => {
  for (const [nome, ports] of [['inspecao-previa', portas({ cabecalhosDeOutrasMedicoes: async () => { throw new Error('cabecalhos quebrou') } })], ['guardas', portas({ guardas: { isDirectory: async () => { throw new Error('guardas quebrou') }, fileSystemOf: async () => 'NTFS', freeBytes: async () => 5 * 1024 ** 3 } })]]) {
    const base = mkdtempSync(join(tmpdir(), 'r27m-'))
    try {
      const r = await medir({ base, header: HEADER, ports, driverPath: DRIVER, engines: ['e1', 'e2', 'e3'], autorizacao: null, repoRoots: [], env: {}, injection: injBase() }).catch((e) => assert.fail(`a medição lançou exceção (${nome}): ${String(e?.message).split('\n')[0]}`))
      assert.deepEqual([r.estado, r.codigoEfetivo, r.causa], ['nao-iniciada', 50, 'excecao-inesperada'], nome)
      assert.equal(r.falha?.fase, nome)
      assert.equal(readdirSync(base).length, 0, 'nada foi criado')
    } finally { rmSync(base, { recursive: true, force: true }) }
  }
})

test('R27 final: exceção na verificação da persistência: nunca "confirmada", 50, manifesto e relatório produzidos', async () => {
  const m = await rodar({ injection: { ...injBase(), verifyFn: () => { throw new Error('verifyFn quebrou') } } })
  try {
    assert.equal(m.r.codigoEfetivo, 50)
    assert.equal(m.r.persistencia.estado, 'nao-confirmada')
    assert.deepEqual(m.r.persistencia.motivos, ['excecao-inesperada'])
    assert.equal(m.r.resultado.fatos.erroDoTeste?.fase, 'verificacao-da-persistencia')
    assert.equal(existsSync(join(m.base, m.r.id, `relatorio.${m.r.id}.json`)), true)
    assert.equal(m.r.relatorio.persistenciaDosRegistros.estado, 'nao-confirmada')
  } finally { m.limpar() }
})

test('R27 final: exceção ao decidir o código: 50 (o de maior precedência), com o erro preservado', async () => {
  const m = await rodar({ injection: { ...injBase(), decideFn: () => { throw new Error('decideFn quebrou') } } })
  try {
    assert.equal(m.r.codigoEfetivo, 50)
    assert.equal(m.r.condicaoDecisiva, 'excecao-ao-decidir-o-codigo')
    assert.equal(m.r.resultado.fatos.erroDoTeste?.erro?.message, 'decideFn quebrou')
  } finally { m.limpar() }
})
