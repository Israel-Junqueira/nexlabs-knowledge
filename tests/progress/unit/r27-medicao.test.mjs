// 5.1b, etapa 8c (CV-9): medição integrada de ponta a ponta com driver falso, em diretório temporário, cobrindo os códigos 0, 10, 20, 30, 40 e 50,
// o manifesto, o relatório em arquivo e a inspeção com dublê. NADA aqui é a medição oficial.
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { executeMeasurement } from '../r27/medicao.mjs'
import { analyzeRecords, measurementState, defaultFs } from '../r27/persistencia.mjs'
import { inspect } from '../r27/inspecao.mjs'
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

const guardasOk = { isDirectory: async () => true, fileSystemOf: async () => 'NTFS', freeBytes: async () => 5 * 1024 ** 3 }
const OKI = { resultado: 'instalado', encerramentoConfirmado: true, codigo: 0 }
const portas = (o = {}) => ({
  guardas: guardasOk,
  inspecao: { listProcesses: async () => [], pidAlive: async () => false },
  installer: { async install(m) { return { motor: m, ...OKI } } },
  verifier: { async verify(m) { return { motor: m, etapas: {}, pids: {}, perfil: null, resultado: 'sucesso', limpeza: 'confirmada' } } },
  ...o,
})
const dummyExec = () => ({ pid: null, finish: async () => {}, closeAndAccount: () => ({ descartes: { total: 0, byReason: {} }, tardias: 0, deOutraExecucao: 0, malformadas: 0, canal: 'ja-fechado', erroAoFechar: null }) })
const dummyCleanup = () => ({ terminate: async () => ({ status: 'ok' }), captureIdentity: async () => ({}), registry: [], finalize: async () => ({ veredito: { situacao: 'confirmada', motivos: [] } }) })
const FAST = { runExec: async () => structuredClone(tpl.ok), makeExecution: dummyExec, makeCleanup: dummyCleanup }
const HEADER = { commit: 'abc', versaoDoTeste: 1, plataforma: 'win32', controlador: { pid: process.pid, criadoEm: 1 }, iniciadoEmMs: 1 }

async function rodar({ ports = portas(), injection = {}, engines = ['e1', 'e2', 'e3'], base: baseIn, autorizacao = null, real = false } = {}) {
  const base = baseIn ?? mkdtempSync(join(tmpdir(), 'r27m-'))
  const inj = real ? injection : { runExec: async () => structuredClone(tpl.ok), makeExecution: dummyExec, makeCleanup: dummyCleanup, ...injection }
  const r = await executeMeasurement({ base, header: HEADER, ports, driverPath: DRIVER, engines, autorizacao, repoRoots: [], env: {}, injection: inj })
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
  const writerFs = { ...defaultFs, write: (fh, b, o, l) => { if (++n === 12) { const e = new Error('x'); e.code = 'ENOSPC'; throw e } return defaultFs.write(fh, b, o, l) } }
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
    const g = await executeMeasurement({ base: sem, header: HEADER, ports: portas({ guardas: { ...guardasOk, fileSystemOf: async () => 'FAT32' } }), driverPath: DRIVER, engines: ['e1'], env: {}, injection: FAST })
    assert.deepEqual([g.codigoEfetivo, g.causa, g.semArquivos], [40, 'guarda-da-base', true])
    assert.deepEqual(readdirSync(sem), [])
    const cand = { listProcesses: async () => [{ pid: 4242, ppid: 1, name: 'x.exe', exe: 'x.exe', cmd: `x.exe --a ${sem}\\antiga\\perfis\\p1`, created: 5 }] }
    const c = await executeMeasurement({ base: sem, header: HEADER, ports: portas({ inspecao: cand }), driverPath: DRIVER, engines: ['e1'], env: {}, injection: FAST })
    assert.deepEqual([c.codigoEfetivo, c.causa, c.detalhe], [40, 'inspecao-previa', 'candidatos-sem-autorizacao'])
    assert.deepEqual(readdirSync(sem), [])
    const falha = await executeMeasurement({ base: sem, header: HEADER, ports: portas({ inspecao: { listProcesses: async () => { throw new Error('consulta expirou') } } }), driverPath: DRIVER, engines: ['e1'], env: {}, injection: FAST })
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
  let k = 0
  const base = mkdtempSync(join(tmpdir(), 'r27m-'))
  try {
    const i2 = { listProcesses: async () => (++k >= 2 ? [{ pid: 4242, ppid: 1, name: 'x.exe', exe: 'x.exe', cmd: `x.exe ${base}\\m\\perfis\\p`, created: 5 }] : []) }
    const r = await executeMeasurement({ base, header: HEADER, ports: portas({ inspecao: i2 }), driverPath: DRIVER, engines: ['e1'], env: {}, injection: { runExec: async () => structuredClone(tpl.ok), makeExecution: dummyExec, makeCleanup: dummyCleanup } })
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
    const r = await executeMeasurement({ base, header: HEADER, ports: portas({ inspecao: cand(base) }), driverPath: DRIVER, engines: ['e1'], env: {}, autorizacao: { sha256: atual.sha256 }, injection: FAST })
    assert.deepEqual([r.codigoEfetivo, r.causa], [40, 'inspecao-previa'])
    assert.equal(atual.sha256, ins.sha256, 'a autorização é válida para a inspeção atual')
    assert.equal(r.detalhe, 'autorizacao-ja-usada-por-outra-medicao')
  } finally { rmSync(base, { recursive: true, force: true }) }
})

test('código 40: plataforma que não é Windows e prefixo de perfil acima de 120 caracteres não iniciam e não criam nada', async () => {
  const sem = mkdtempSync(join(tmpdir(), 'r27m-'))
  try {
    const p = await executeMeasurement({ base: sem, header: { ...HEADER, plataforma: 'linux' }, ports: portas(), driverPath: DRIVER, engines: ['e1'], env: {}, injection: FAST })
    assert.deepEqual([p.codigoEfetivo, p.causa], [40, 'plataforma-nao-suportada'])
    const longa = join(sem, 'a'.repeat(60))
    mkdirSync(longa)
    const q = await executeMeasurement({ base: longa, header: HEADER, ports: portas(), driverPath: DRIVER, engines: ['e1'], env: {}, injection: FAST })
    assert.deepEqual([q.codigoEfetivo, q.causa], [40, 'prefixo-do-perfil'])
    assert.deepEqual(readdirSync(longa), [])
  } finally { rmSync(sem, { recursive: true, force: true }) }
})

test('a inspeção exclui o lançador (pai do controlador): o processo dele, que cita a base, não impede o início', async () => {
  const sem = mkdtempSync(join(tmpdir(), 'r27m-'))
  try {
    const cand = { listProcesses: async () => [{ pid: process.ppid, ppid: 1, name: 'node.exe', exe: 'node.exe', cmd: `node.exe lancador --base ${sem}`, created: 5 }] }
    const r = await executeMeasurement({ base: sem, header: HEADER, ports: portas({ inspecao: cand }), driverPath: DRIVER, engines: ['e1'], env: {}, injection: FAST })
    assert.notEqual(r.causa, 'inspecao-previa', JSON.stringify(r.detalhe))
  } finally { rmSync(sem, { recursive: true, force: true }) }
})

test('guardas: base sob pasta sincronizada ou sem espaço não inicia e não cria nada', async () => {
  const base = mkdtempSync(join(tmpdir(), 'r27m-'))
  try {
    const a = await executeMeasurement({ base, header: HEADER, ports: portas({ guardas: { ...guardasOk, freeBytes: async () => 1024 } }), driverPath: DRIVER, engines: ['e1'], env: {}, injection: FAST })
    assert.deepEqual([a.codigoEfetivo, a.detalhe?.[0]?.requisito], [40, 'espaco-livre'])
    const b = await executeMeasurement({ base, header: HEADER, ports: portas(), driverPath: DRIVER, engines: ['e1'], env: { OneDrive: dirname(base) }, injection: FAST })
    assert.equal(b.detalhe?.[0]?.requisito, 'fora-de-pasta-sincronizada')
    assert.deepEqual(readdirSync(base), [])
  } finally { rmSync(base, { recursive: true, force: true }) }
})
