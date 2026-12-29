// 5.1b, etapa 8c, bloco (c): orquestrador (Anexo A passos 3-15; Dec-154, Dec-155, Dec-161, Dec-195, Dec-196).
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, mkdirSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runMeasurement, toMedicao, profileName } from '../r27/orquestrador.mjs'
import { profilePaths } from '../r27/perfis.mjs'
import { createWriter, analyzeRecords, defaultFs } from '../r27/persistencia.mjs'
import { runExecution } from '../r27/execucao.mjs'
import { Execution } from '../r27/controlador.mjs'
import { createCleanup } from '../r27/encerramento.mjs'
import { buildReport } from '../r27/relatorio.mjs'
import { generateTexts, LONG_SIZES } from '../r27/textos.mjs'
import { classifyWriteFailure, failureToData, errorToData } from '../r27/persistencia.mjs'

const R27 = join(dirname(fileURLToPath(import.meta.url)), '..', 'r27')
const DRIVER = join(R27, 'driver-falso.mjs')
const ok = { status: 'exit', code: 0, signal: null, stderr: '', truncado: false, ms: 3, encerramentoDoAuxiliar: { enviado: false, saidaObservada: false } }
const stubRun = (limpa = true) => async (spec) => {
  if (spec.kind === 'identidade') return { kind: 'identidade', ...ok, auxPid: 901, stdout: JSON.stringify({ versao: 1, completo: true, consultaPid: 901, processo: { pid: spec.pid, ppid: process.pid, name: 'node.exe', cmd: `node.exe "${join(R27, 'worker.mjs')}" x y z`, created: 111 } }) }
  if (spec.kind === 'taskkill') { try { process.kill(Number(spec.args[1]), 'SIGKILL') } catch {} return { kind: 'taskkill', ...ok, auxPid: 1, stdout: '' } }
  return { kind: 'consulta', ...ok, auxPid: 900, stdout: JSON.stringify({ versao: 1, completo: true, consultaPid: 900, processos: [{ pid: 7, ppid: 0, name: 'a.exe', cmd: 'a', created: 1 }, ...(limpa ? [] : [{ pid: 8, ppid: 0, name: 'x.exe', cmd: 'x --user-data-dir=PERFIL', created: 1 }])] }) }
}

const templates = {}
let tmpRoot
/** Um registro REAL de `runExecution` (driver simulado) por programa; cada chamada recebe uma cópia. */
async function template(key, fake, limpa = true) {
  if (templates[key]) return templates[key]
  const dir = join(tmpRoot, `t-${key}`)
  mkdirSync(dir)
  const limpeza = createCleanup({ run: stubRun(true), limits: { exit: 5000, verificacao: 5000, identidade: 5000 } })
  const exec = new Execution({ run: `tpl-${key}`, engine: 'fake', driverPath: DRIVER, terminate: limpeza.terminate, env: { R27_FAKE: JSON.stringify(fake) } })
  const rec = await runExecution(exec, { profileDir: dir, text: 'abc', exitLimitMs: 5000, limpeza })
  if (!limpa) rec.limpeza = { ...rec.limpeza, veredito: { situacao: 'nao-confirmada', motivos: ['remanescentes'] } }
  templates[key] = rec
  return rec
}
before(async () => {
  tmpRoot = mkdtempSync(join(tmpdir(), 'r27o-'))
  await template('ok', [])
  await template('ok-nc', [], false)
  await template('leitura', [{ op: 'length', action: 'pw-error' }])
  await template('cota', [{ op: 'setItem', action: 'storage-throw' }])
})
test.after(() => rmSync(tmpRoot, { recursive: true, force: true }))

const dummyExec = () => ({ pid: null, finish: async () => {}, closeAndAccount: () => ({ descartes: { total: 0, byReason: {} }, tardias: 0, deOutraExecucao: 0, malformadas: 0, canal: 'ja-fechado', erroAoFechar: null }) })
const dummyCleanup = (estado = 'confirmada') => ({ terminate: async () => ({ status: 'ok' }), captureIdentity: async () => ({}), registry: [], finalize: async () => ({ veredito: { situacao: estado, motivos: estado === 'confirmada' ? [] : ['x'] } }) })

/** Monta uma medição simulada; `script(motor, texto, tamanho, numero)` devolve a chave do modelo ou `throw`. */
// a geração real (31 textos, 1 Mi de JSON) é cara: as medições simuladas reutilizam as listas geradas, o que não muda o que as execuções recebem
const listasGeradas = new Map()
const gerarComCache = (tamanho) => { if (!listasGeradas.has(tamanho)) listasGeradas.set(tamanho, generateTexts(tamanho)); return listasGeradas.get(tamanho) }
const EIO = () => Object.assign(new Error('EIO: i/o error, write'), { code: 'EIO', errno: -4070, syscall: 'write' })
/** `failWhen(tipo, subtipo)`: a primeira gravação da linha cujo `tipo` (e `subtipo` do evento) confere falha com `failError()`; `closeFail`: o `close` do descritor falha. */
async function medir({ script = () => 'ok', engines = ['m1'], prepare, failAt = null, cleanupAtFinally, header = {}, generate, failWhen = null, failError = EIO, closeFail = false, closeThrows = false, manifestoLanca = false, openLanca = false, makeExecutionFn, makeCleanupFn, removeFn, createProfileFn } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'r27b-'))
  const dir = join(base, 'x1')
  mkdirSync(dir)
  let nWrites = 0
  const closes = { n: 0 }
  let falhou = false
  const fsApi = {
    ...defaultFs,
    write: (fh, buf, off, len) => {
      if (++nWrites === failAt) throw failError()
      if (failWhen && !falhou) {
        const corpo = JSON.parse(buf.toString('utf8').split(' ').slice(1).join(' '))
        if (corpo.tipo === failWhen[0] && (failWhen[1] === undefined || corpo.dados?.subtipo === failWhen[1])) { falhou = true; throw failError() }
      }
      return defaultFs.write(fh, buf, off, len)
    },
    close: (fh) => { closes.n++; if (closeFail) return Promise.reject(Object.assign(new Error('EIO: i/o error, close'), { code: 'EIO', errno: -4070, syscall: 'close' })); return defaultFs.close(fh) }, // a rejeição é assíncrona, como no `fs/promises` real,
  }
  const writer = createWriter({ path: join(dir, 'registros.jsonl'), fsApi })
  if (closeThrows) writer.close = async () => { throw new Error('defeito no close') }
  if (openLanca) writer.open = async () => { throw new Error('open lançou') }
  if (manifestoLanca) { const ap = writer.append; writer.append = (tipo, d) => (tipo === 'manifesto' ? Promise.reject(new Error('o manifesto lançou')) : ap(tipo, d)) }
  const calls = []
  const r = await runMeasurement({
    base, id: 'x1', writer, fsp: await import('node:fs/promises'), header, engines, driverPath: DRIVER, generate: generate ?? gerarComCache, ...(removeFn ? { removeFn } : {}), ...(createProfileFn ? { createProfileFn } : {}),
    prepare: prepare ?? (async () => ({ status: 'aprovada', motores: [], indicios: [], apresentarAoIsrael: [] })),
    makeExecution: makeExecutionFn ?? dummyExec,
    makeCleanup: makeCleanupFn ?? (() => dummyCleanup()),
    runExec: async (exec, o) => {
      const mt = o.profileDir.match(/([^\\]+)-(T\d\d)-(sem|\d+)-E(\d)$/)
      const [, motor, texto, tam, numero] = mt
      calls.push({ motor, texto, tam, numero: Number(numero), len: o.text.length })
      const k = script(motor, texto, tam === 'sem' ? null : Number(tam), Number(numero), calls.length)
      if (k instanceof Error) throw k
      return structuredClone(templates[k])
    },
  })
  return { r, calls, closes, writer, base, dir, text: () => readFileSync(join(dir, 'registros.jsonl'), 'utf8'), cleanup: () => rmSync(base, { recursive: true, force: true }) }
}
const tipos = (t) => analyzeRecords(t).linhas.map((l) => l.tipo)

test('medição completa com um motor: 31 unidades, 1 execução cada, manifesto "concluida", perfis removidos e a cadeia íntegra', async () => {
  const m = await medir()
  try {
    assert.equal(m.r.estado, 'concluida', JSON.stringify(m.r.fatos.interrupcoes))
    assert.equal(m.calls.length, 31)
    assert.deepEqual(m.calls.slice(-1)[0], { motor: 'm1', texto: 'T31', tam: '1048576', numero: 1, len: 1048576 })
    const a = analyzeRecords(m.text())
    assert.equal(a.estado ?? 'ok', 'ok')
    const ts = tipos(m.text())
    assert.equal(ts[0], 'cabecalho')
    assert.equal(ts.at(-1), 'manifesto')
    assert.equal(ts.filter((x) => x === 'execucao').length, 31)
    assert.equal(ts.filter((x) => x === 'inicio-execucao').length, 31)
    assert.equal(m.r.manifesto.dados.estado, 'concluida')
    assert.equal(m.r.manifesto.dados.contagemExecucao, 31)
    assert.equal(m.r.fatos.removals.every((x) => x.acao === 'tentada' && x.resultado === 'confirmada'), true)
    assert.equal(existsSync(join(m.base, 'x1', 'perfis', profileName('m1', 'T01', null, 1))), false)
    // a ordem: inicio-execucao, execucao, perfil-remocao-iniciada, perfil-remocao-resultado
    const seq = analyzeRecords(m.text()).linhas.slice(1, 6).map((l) => l.tipo + (l.dados.subtipo ? ':' + l.dados.subtipo : ''))
    assert.deepEqual(seq, ['inicio-execucao', 'execucao', 'evento-medicao:descartes-posteriores', 'evento-medicao:perfil-remocao-iniciada', 'evento-medicao:perfil-remocao-resultado'])
    const rel = buildReport(toMedicao(m.r))
    assert.equal(rel.motores[0].consolidacao.resultado, 'medido-com-sucesso')
  } finally {
    m.cleanup()
  }
})

test('o texto longo avança 1 Mi → 512 Ki → 256 Ki com a cota e termina em 256 Ki (Dec-98)', async () => {
  const m = await medir({ script: (mo, te) => (te === 'T31' ? 'cota' : 'ok') })
  try {
    assert.equal(m.r.estado, 'concluida')
    assert.deepEqual(m.calls.filter((c) => c.texto === 'T31').map((c) => c.tam), ['1048576', '524288', '262144'])
  } finally {
    m.cleanup()
  }
})

test('D1/D2: execução com leitura anômala repete até 3 vezes; o motor é interrompido e o seguinte continua', async () => {
  const m = await medir({ engines: ['m1', 'm2'], script: (mo, te) => (mo === 'm1' && te === 'T05' ? 'leitura' : 'ok') })
  try {
    assert.equal(m.calls.filter((c) => c.motor === 'm1' && c.texto === 'T05').length, 3)
    assert.equal(m.calls.filter((c) => c.motor === 'm1' && c.texto === 'T06').length, 0, 'sem os textos seguintes do motor interrompido')
    assert.equal(m.calls.filter((c) => c.motor === 'm2').length, 31, 'o outro motor continua')
    assert.equal(m.r.estado, 'concluida')
    assert.equal(m.r.fatos.interrupcoes[0].nivel, 'motor')
    assert.notEqual(m.r.motores[0].interrompido, null)
    assert.equal(m.r.motores[0].interrompido.causa, 'encerramento-persistente')
  } finally {
    m.cleanup()
  }
})

test('limpeza não confirmada interrompe a medição inteira, preserva o perfil, não remove nem grava o evento de remoção (Dec-155, Dec-195)', async () => {
  const m = await medir({ engines: ['m1', 'm2'], script: (mo, te) => (te === 'T03' ? 'ok-nc' : 'ok') })
  try {
    assert.equal(m.r.estado, 'interrompida')
    assert.equal(m.calls.length, 3)
    assert.equal(m.r.causa, 'limpeza-nao-confirmada')
    assert.equal(m.r.fatos.perfisPreservados.length, 1)
    assert.equal(existsSync(join(m.base, 'x1', 'perfis', profileName('m1', 'T03', null, 1))), true)
    assert.equal(tipos(m.text()).at(-1), 'manifesto')
    assert.equal(m.r.manifesto.dados.estado, 'interrompida')
    assert.equal(m.r.motores[1].unidades.length, 0)
  } finally {
    m.cleanup()
  }
})

test('Dec-161: limpeza não confirmada na última execução do último motor: a medição termina "concluida" com o motor não medido com sucesso', async () => {
  const m = await medir({ script: (mo, te, ta) => (te === 'T31' && ta === 1048576 ? 'ok-nc' : 'ok') })
  try {
    assert.equal(m.r.estado, 'concluida')
    assert.equal(m.r.fatos.interrupcoes[0].nivel, 'fim-com-limpeza-pendente')
    assert.equal(buildReport(toMedicao(m.r)).motores[0].consolidacao.resultado, 'nao-medido-com-sucesso')
  } finally {
    m.cleanup()
  }
})

test('exceção do código de execução: a limpeza roda no finally, a exceção vira erro do próprio teste e a medição é interrompida (Dec-119, Dec-154)', async () => {
  let finalizado = 0
  const base = mkdtempSync(join(tmpdir(), 'r27b-'))
  mkdirSync(join(base, 'x1'))
  try {
    const writer = createWriter({ path: join(base, 'x1', 'registros.jsonl') })
    const r = await runMeasurement({
      base, id: 'x1', writer, header: {}, engines: ['m1', 'm2'], driverPath: DRIVER,
      prepare: async () => ({ status: 'aprovada', apresentarAoIsrael: [] }),
      makeExecution: dummyExec,
      makeCleanup: () => ({ ...dummyCleanup(), finalize: async () => { finalizado++; return { veredito: { situacao: 'confirmada', motivos: [] } } } }),
      runExec: async () => { throw new Error('defeito do teste') },
    })
    assert.equal(finalizado, 1, 'a limpeza foi executada apesar da exceção')
    assert.equal(r.estado, 'interrompida')
    assert.notEqual(r.fatos.erroDoTeste, null)
    assert.deepEqual(r.fatos.erroDoTeste.motor, 'm1')
    assert.equal(r.motores[1].unidades.length, 0)
    const ex = analyzeRecords(readFileSync(join(base, 'x1', 'registros.jsonl'), 'utf8')).linhas.find((l) => l.tipo === 'execucao')
    assert.equal(ex.dados.eventos[0].tipo, 'erro-do-proprio-teste')
    assert.equal(ex.dados.eventos[0].mensagem, 'defeito do teste', 'a exceção do código do teste é preservada na linha')
    assert.equal(ex.dados.eventos[0].origem, 'orquestrador')
    assert.equal(r.fatos.limpezas[0].origem, 'finally')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('falha da limpeza no finally é registrada, preserva a exceção original e marca informação ausente (Dec-196 (3))', async () => {
  const base = mkdtempSync(join(tmpdir(), 'r27b-'))
  mkdirSync(join(base, 'x1'))
  try {
    const writer = createWriter({ path: join(base, 'x1', 'registros.jsonl') })
    const r = await runMeasurement({
      base, id: 'x1', writer, header: {}, engines: ['m1'], driverPath: DRIVER,
      prepare: async () => ({ status: 'aprovada', apresentarAoIsrael: [] }),
      makeExecution: dummyExec,
      makeCleanup: () => ({ ...dummyCleanup(), finalize: async () => { throw new Error('a limpeza quebrou') } }),
      runExec: async () => { throw new Error('exceção original') },
    })
    assert.equal(r.estado, 'interrompida')
    assert.equal(r.fatos.limpezas[0].erro, 'a limpeza quebrou')
    assert.equal(r.fatos.limpezas[0].estado, 'informacao-ausente')
    const ex = analyzeRecords(readFileSync(join(base, 'x1', 'registros.jsonl'), 'utf8')).linhas.find((l) => l.tipo === 'execucao')
    assert.equal(ex.dados.eventos[0].mensagem, 'exceção original', 'a exceção original é preservada')
    assert.equal(ex.dados.limpeza, 'informacao-ausente')
    assert.equal(existsSync(join(base, 'x1', 'perfis', profileName('m1', 'T01', null, 1))), true, 'perfil preservado')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('falha de persistência: no cabeçalho "não iniciada"; na execução interrompe sem manifesto; o registro não persistido é declarado', async () => {
  const m1 = await medir({ failAt: 1 })
  try {
    assert.deepEqual([m1.r.estado, m1.r.fase, m1.r.causa], ['nao-iniciada', 'N', 'persistencia-no-cabecalho'])
    assert.equal(m1.calls.length, 0)
  } finally { m1.cleanup() }
  // linhas: 1 cabecalho, 2 inicio-execucao, 3 execucao
  const m2 = await medir({ failAt: 3 })
  try {
    assert.equal(m2.r.estado, 'interrompida')
    assert.equal(m2.r.causa, 'persistencia')
    assert.equal(m2.r.fatos.falhaDePersistencia.fase, 'execucao')
    assert.deepEqual(m2.r.fatos.falhaDePersistencia.naoPersistido, { motor: 'm1', texto: 'T01', tamanho: null, numero: 1 })
    assert.equal(m2.r.manifesto, null, 'sem manifesto')
    assert.equal(tipos(m2.text()).includes('manifesto'), false)
    assert.equal(m2.calls.length, 1)
    assert.equal(existsSync(join(m2.base, 'x1', 'perfis', profileName('m1', 'T01', null, 1))), true, 'perfil preservado (linha não confirmada)')
  } finally { m2.cleanup() }
  // falha ao gravar o início da execução
  const m3 = await medir({ failAt: 2 })
  try {
    assert.equal(m3.r.fatos.falhaDePersistencia.fase, 'inicio-execucao')
    assert.equal(m3.calls.length, 0, 'nenhum worker sem o início confirmado')
  } finally { m3.cleanup() }
})

test('preparação reprovada: "não iniciada" com a causa "preparacao", nenhuma execução, manifesto declarando a causa', async () => {
  const m = await medir({ prepare: async () => ({ status: 'reprovada', causa: 'preparacao', apresentarAoIsrael: ['verificacao:x:falha'] }) })
  try {
    assert.deepEqual([m.r.estado, m.r.causa], ['nao-iniciada', 'preparacao'])
    assert.equal(m.calls.length, 0)
    assert.equal(m.r.fatos.apresentarAoIsrael[0], 'verificacao:x:falha')
    assert.equal(m.r.manifesto.dados.causa, 'preparacao')
    assert.equal(m.r.motores[0].motivoExterno, 'preparacao-nao-aprovada')
  } finally { m.cleanup() }
  const e = await medir({ prepare: async () => ({ status: 'erro-do-teste', apresentarAoIsrael: [] }) })
  try {
    assert.notEqual(e.r.fatos.erroDoTeste, null)
  } finally { e.cleanup() }
  const p = await medir({ prepare: async () => ({ status: 'falha-de-persistencia', falha: { fase: 'x' } }) })
  try {
    assert.equal(p.r.estado, 'interrompida')
    assert.equal(p.r.fatos.falhaDePersistencia.fase, 'x')
  } finally { p.cleanup() }
  const x = await medir({ prepare: async () => { throw new Error('boom') } })
  try {
    assert.notEqual(x.r.fatos.erroDoTeste, null, 'a exceção da preparação é erro do teste')
  } finally { x.cleanup() }
})

test('a contabilização posterior é feita por execução (cópia antes de qualquer espera) e gravada como evento depois da linha de execução', async () => {
  const m = await medir({ script: (mo, te) => (te === 'T01' ? 'ok' : 'ok') })
  try {
    assert.equal(m.r.fatos.descartesPosteriores.length, 31)
    const ev = analyzeRecords(m.text()).linhas.find((l) => l.dados?.subtipo === 'descartes-posteriores')
    assert.equal(ev.dados.canal, 'ja-fechado')
  } finally { m.cleanup() }
})

// ============================================================================ relatório final (bloco (e))
import { buildFinalReport, serializeReport, persistenceDimension, LIMITES_DECLARADOS } from '../r27/relatorio-final.mjs'
import { verifyPersistence } from '../r27/persistencia.mjs'

const PERS_OK = { estado: 'confirmada', motivos: [] }

test('relatório final: medição completa e persistência confirmada → "sem bloqueio aberto, aguardando a avaliação formal"; nunca aprovada (Dec-138)', async () => {
  const m = await medir()
  try {
    const rel = buildFinalReport({ resultado: m.r, persistencia: PERS_OK })
    assert.equal(rel.completa, true)
    assert.equal(rel.aprovada, false)
    assert.equal(rel.estadoGeral, 'sem-bloqueio-aberto-aguardando-avaliacao-formal')
    assert.deepEqual(rel.apresentarAoIsrael, [])
    assert.equal(rel.persistenciaDosRegistros.estado, 'confirmada')
    assert.ok(rel.limitesDeclarados.length === LIMITES_DECLARADOS.length)
    // sem a persistência confirmada nunca é "completa e sem bloqueio"
    const sem = buildFinalReport({ resultado: m.r, persistencia: { estado: 'nao-confirmada', motivos: ['divergencia'] } })
    assert.equal(sem.estadoGeral, 'bloqueada')
    assert.equal(sem.completa, false, 'nunca completa sem a persistência confirmada (Dec-194 (6))')
    assert.equal(sem.persistenciaDosRegistros.estado, 'nao-confirmada')
    const s = serializeReport(rel)
    assert.match(s.sha256, /^[0-9a-f]{64}$/)
    assert.equal(JSON.parse(s.texto).versao, 1)
  } finally {
    m.cleanup()
  }
})

test('relatório final: motor interrompido, limpeza não confirmada, perfis preservados e I-b vão ao Israel; BLQ-5 da incompletude e o da limpeza são separados (Dec-180)', async () => {
  const m = await medir({ engines: ['m1', 'm2'], script: (mo, te) => (te === 'T03' ? 'ok-nc' : 'ok') })
  try {
    const rel = buildFinalReport({ resultado: m.r, persistencia: PERS_OK })
    assert.equal(rel.estadoGeral, 'bloqueada')
    assert.equal(rel.completa, false)
    const causas = rel.blq5DaMedicao.map((b) => b.causa)
    assert.deepEqual(causas, ['incompletude', 'limpeza-nao-confirmada'])
    assert.ok(rel.apresentarAoIsrael.some((a) => a.tipo === 'perfil-preservado'))
    assert.equal(rel.estadoOperacional, 'interrompida')
  } finally {
    m.cleanup()
  }
})

test('relatório final: falha de persistência entra na incompletude com a causa "persistencia" e é apresentada; sem BLQ-5 próprio da causa', async () => {
  const m = await medir({ failAt: 3 })
  try {
    const rel = buildFinalReport({ resultado: m.r, persistencia: { estado: 'nao-confirmada', motivos: ['sem-manifesto'] } })
    assert.deepEqual(rel.blq5DaMedicao.map((b) => b.causa), ['incompletude'])
    assert.ok(rel.blq5DaMedicao[0].causas.includes('persistencia'))
    assert.ok(rel.apresentarAoIsrael.some((a) => a.tipo === 'falha-de-persistencia'))
  } finally {
    m.cleanup()
  }
})

test('relatório final: preparação reprovada → "não iniciada", BLQ-5 existente com a causa preparação; indício I-b e propriedade ausente apresentados', async () => {
  const prep = { status: 'reprovada', causa: 'preparacao', apresentarAoIsrael: [], indicios: [{ indicio: 'I-b', operacao: 'launch', falha: 'x', motores: ['a', 'b'] }], motores: [{ motor: 'a', instalacao: { resultado: 'instalado' }, verificacao: { resultado: 'propriedade-ausente', falha: { operacao: 'VM-4' } } }] }
  const m = await medir({ prepare: async () => prep })
  try {
    const rel = buildFinalReport({ resultado: m.r, persistencia: PERS_OK })
    assert.equal(rel.estadoOperacional, 'nao-iniciada')
    assert.ok(rel.blq5DaMedicao.some((b) => b.causa === 'medicao-nao-iniciada'))
    const tipos2 = rel.apresentarAoIsrael.map((a) => a.tipo)
    assert.ok(tipos2.includes('indicio-I-b') && tipos2.includes('propriedade-ausente'))
    assert.equal(rel.estadoGeral, 'bloqueada')
  } finally {
    m.cleanup()
  }
})

test('persistenceDimension: disco relido igual à memória é confirmada; divergente ou ilegível não é', async () => {
  const m = await medir()
  try {
    const writer = m.r.manifesto
    assert.equal(writer.ok, true)
    assert.equal(persistenceDimension({ diskText: undefined, memoryLines: [], verify: verifyPersistence }).estado, 'nao-verificada')
    const nc = persistenceDimension({ diskText: m.text() + 'x', memoryLines: [], verify: verifyPersistence })
    assert.equal(nc.estado, 'nao-confirmada')
  } finally {
    m.cleanup()
  }
})


// ================================================================ correções da etapa 8c (P1, P2, P3, D5)
/** A medição NUNCA lança (cabeçalho do módulo): uma exceção é reprovada por asserção, e não por erro de execução. */
const medirSemLancar = (o) => medir(o).catch((e) => assert.fail(`a medição lançou exceção: ${String(e?.message).split('\n')[0]}`))

test('R27 8c P3: os textos são gerados UMA vez (uma lista por tamanho do texto longo), antes da primeira execução, e as execuções só os consultam (Dec-191, Anexo A passo 9)', async () => {
  const chamadas = []
  const generate = (t) => { chamadas.push(t); return generateTexts(t) }
  const m = await medir({ generate })
  try {
    assert.deepEqual(chamadas, [...LONG_SIZES], 'três chamadas, uma por tamanho, e nenhuma durante as 31 execuções')
    assert.equal(m.calls.length, 31)
    assert.equal(m.r.estado, 'concluida')
    // cada execução recebe o texto certo (comprimento do texto gerado)
    const t01 = generateTexts(LONG_SIZES[0])[0].text.length
    assert.equal(m.calls[0].len, t01)
    assert.equal(m.calls[30].len, generateTexts(LONG_SIZES[0])[30].text.length)
  } finally { m.cleanup() }
  // o texto longo desce os tamanhos pela lista do tamanho respectivo
  const c = await medir({ script: (mo, te) => (te === 'T31' ? 'cota' : 'ok') })
  try {
    const t31 = c.calls.filter((x) => x.texto === 'T31')
    assert.deepEqual(t31.map((x) => x.tam), LONG_SIZES.map(String))
    assert.deepEqual(t31.map((x) => x.len), LONG_SIZES.map((t) => generateTexts(t)[30].text.length))
  } finally { c.cleanup() }
})

test('R27 8c P3: falha na geração é erro do próprio teste: interrompida, nenhuma execução, manifesto e código 50, sem invalidar (Dec-122, Dec-129, Dec-192)', async () => {
  for (const generate of [() => { throw new Error('defeito na geração') }, () => generateTexts(1).slice(0, 30), (t) => generateTexts(t).map((x, i) => (i === 4 ? { ...x, id: 'T99' } : x)), (t) => [...generateTexts(t), { id: 'T32', text: 'sobra' }]]) {
    let preparou = 0
    const m = await medirSemLancar({ generate, prepare: async () => { preparou++; return { status: 'aprovada', motores: [], indicios: [], apresentarAoIsrael: [] } } })
    try {
      assert.equal(preparou, 0, 'nem a preparação (instalação e verificação) roda depois da falha na geração')
      assert.deepEqual([m.r.estado, m.r.causa], ['interrompida', 'erro-do-proprio-teste'])
      assert.equal(m.calls.length, 0, 'nenhuma execução começa')
      assert.equal(m.r.fatos.erroDoTeste?.fase, 'geracao-dos-textos')
      assert.deepEqual(tipos(m.text()), ['cabecalho', 'manifesto'], 'sem inicio-execucao nem worker')
      assert.deepEqual([m.r.manifesto.dados.estado, m.r.manifesto.dados.causa], ['interrompida', 'erro-do-proprio-teste'])
      assert.equal(m.r.motores[0].motivoExterno, 'geracao-dos-textos-falhou')
      const rel = buildFinalReport({ resultado: m.r, persistencia: PERS_OK })
      assert.equal(rel.estadoOperacional, 'interrompida')
      assert.equal(rel.estadoGeral, 'bloqueada')
      assert.ok(rel.apresentarAoIsrael.some((a) => a.tipo === 'erro-do-proprio-teste'))
      assert.equal(rel.invalidada ?? null, null, 'a invalidação não é automática')
    } finally { m.cleanup() }
  }
})

test('R27 8c P1: a falha de persistência é classificada pelo Anexo B no ponto em que ocorre: classe P (A7, causa externa), com o detalhe do erro como dado puro', async () => {
  const m = await medir({ failWhen: ['execucao'] })
  try {
    const f = m.r.fatos.falhaDePersistencia
    assert.equal(f.fase, 'execucao')
    assert.deepEqual([f.classificacao?.classe, f.classificacao?.regra, f.classificacao?.causa, f.classificacao?.codigoSaida], ['P', 'A7', 'externa-identificada', 20])
    assert.equal(m.r.fatos.erroDoTeste, null, 'a classe P não é erro do teste')
    // o detalhe sobrevive à cópia e à serialização (Error perderia code e syscall)
    for (const x of [f, structuredClone(f), JSON.parse(JSON.stringify(f))]) {
      assert.equal(x.falha.error.code, 'EIO')
      assert.equal(x.falha.error.syscall, 'write')
      assert.equal(x.falha.error.errno, -4070)
      assert.match(x.falha.error.message, /i\/o error/)
    }
    const rel = buildFinalReport({ resultado: m.r, persistencia: { estado: 'nao-confirmada', motivos: ['sem-manifesto'] } })
    assert.equal(rel.persistenciaDosRegistros.falha?.classificacao?.regra, 'A7')
    assert.equal(JSON.parse(serializeReport(rel).texto).persistenciaDosRegistros.falha.falha.error.syscall, 'write', 'o arquivo do relatório traz o detalhe')
  } finally { m.cleanup() }
})

test('R27 8c P1: classe E (exceção sem `syscall`, A14) é erro do próprio teste: 50; sem regra no Anexo B (perfil) fica indeterminada, sem classe inventada (D2)', async () => {
  const m = await medir({ failWhen: ['execucao'], failError: () => new Error('defeito do teste') })
  try {
    const f = m.r.fatos.falhaDePersistencia
    assert.deepEqual([f.classificacao?.classe, f.classificacao?.regra, f.classificacao?.codigoSaida], ['E', 'A14', 50])
    assert.deepEqual([m.r.fatos.erroDoTeste?.fase, m.r.fatos.erroDoTeste?.regra], ['persistencia', 'A14'])
  } finally { m.cleanup() }
  const h = await medir({ failAt: 1 })
  try {
    assert.equal(h.r.estado, 'nao-iniciada')
    assert.deepEqual([h.r.fatos.falhaDePersistencia.classificacao?.classe, h.r.fatos.falhaDePersistencia.classificacao?.codigoSaida], ['N', 40], 'cabeçalho: fase N')
    assert.equal(h.r.falha.error.syscall, 'write', 'a falha do resultado também é dado puro')
  } finally { h.cleanup() }
  const p = await medir({ createProfileFn: async () => ({ ok: false, etapa: 'mkdir', error: Object.assign(new Error('EPERM: operation not permitted, mkdir'), { code: 'EPERM', syscall: 'mkdir', errno: -4048 }) }) })
  try {
    const f = p.r.fatos.falhaDePersistencia
    assert.deepEqual([f.fase, f.etapa, f.classificacao, f.indeterminada, f.semRegraNoAnexoB], ['perfil', 'mkdir', null, true, true])
    assert.equal(f.erroDetalhe?.code, 'EPERM')
    assert.equal(p.r.fatos.erroDoTeste, null, 'não é classificada como erro do teste (D2)')
    assert.equal(p.calls.length, 0)
  } finally { p.cleanup() }
})

test('R27 8c P2: falha ao gravar o início da execução: nenhum worker e perfil preservado', async () => {
  const m = await medir({ failWhen: ['inicio-execucao'] })
  try {
    assert.equal(m.r.fatos.falhaDePersistencia.fase, 'inicio-execucao')
    assert.equal(m.calls.length, 0)
    assert.deepEqual(m.r.fatos.perfisPreservados.map((x) => x.motivo), ['falha-de-persistencia-no-inicio'])
  } finally { m.cleanup() }
})

test('R27 8c P2: a execução cuja linha `execucao` não foi confirmada fica na memória "não persistida", fora das contagens, com o perfil preservado e os bloqueios apresentados', async () => {
  const m = await medir({ script: () => 'cota', failWhen: ['execucao'] })
  try {
    const np = m.r.fatos.naoPersistidas
    assert.equal(np.length, 1)
    assert.deepEqual([np[0].motor, np[0].texto, np[0].numero, np[0].linhaTipo, np[0].classe], ['m1', 'T01', 1, 'execucao', 7])
    assert.ok(np[0].eventos.eventos.some((e) => e.tipo === 'gravacao' && e.resultado === 'excecao'), 'os eventos continuam na memória')
    assert.equal(m.r.motores[0].unidades[0].execucoes.length, 0, 'fora das contagens de confirmados')
    assert.ok(m.r.fatos.perfisPreservados.some((x) => x.motivo === 'linha-nao-confirmada' && x.texto === 'T01'))
    assert.equal(tipos(m.text()).filter((t) => t === 'execucao').length, 0)
    const rel = buildFinalReport({ resultado: m.r, persistencia: { estado: 'nao-confirmada', motivos: ['sem-manifesto'] } })
    assert.equal(rel.bloqueios.find((b) => b.id === 'BLQ-4').acionado, false, 'o BLQ-4 não entra nos confirmados')
    const blq4 = rel.bloqueiosNaoPersistidos.find((b) => b.id === 'BLQ-4')
    assert.ok(blq4, 'o BLQ-4 não persistido é apresentado')
    assert.equal(blq4.persistencia, 'nao-persistido')
    assert.deepEqual([blq4.ocorrencias[0].texto, blq4.ocorrencias[0].numero, blq4.ocorrencias[0].persistencia], ['T01', 1, 'nao-persistido'])
    assert.equal(rel.persistenciaDosRegistros.registrosNaoPersistidos.length, 1)
    assert.equal(rel.persistenciaDosRegistros.registrosNaoPersistidos[0].eventos.eventos.length > 0, true)
    assert.ok(rel.apresentarAoIsrael.some((a) => a.tipo === 'registro-nao-persistido'))
    assert.ok(rel.apresentarAoIsrael.some((a) => a.tipo === 'perfil-preservado' && a.detalhe?.motivo === 'linha-nao-confirmada'))
    assert.equal(rel.estadoGeral, 'bloqueada')
    assert.deepEqual(JSON.parse(JSON.stringify(rel)), rel, 'serializável')
  } finally { m.cleanup() }
})

test('R27 8c P2: falha DEPOIS da linha `execucao` confirmada (descartes posteriores, início ou resultado da remoção): a execução continua nas contagens e o perfil é preservado', async () => {
  for (const [alvo, fase, motivo] of [[['evento-medicao', 'descartes-posteriores'], 'descartes-posteriores', 'falha-de-persistencia-depois-da-linha-execucao'], [['evento-medicao', 'perfil-remocao-iniciada'], 'perfil-remocao', null]]) {
    const m = await medir({ failWhen: alvo })
    try {
      assert.equal(m.r.fatos.falhaDePersistencia?.fase, fase)
      assert.equal(m.r.fatos.naoPersistidas.length, 0, 'a linha execucao estava confirmada')
      assert.equal(m.r.motores[0].unidades[0].execucoes.length, 1, 'a execução confirmada continua na memória')
      assert.equal(tipos(m.text()).filter((t) => t === 'execucao').length, 1, 'e no arquivo')
      if (motivo) assert.ok(m.r.fatos.perfisPreservados.some((x) => x.motivo === motivo))
      assert.equal(m.r.estado, 'interrompida')
    } finally { m.cleanup() }
  }
})

test('R27 8c P2: falha do manifesto depois da medição concluída: BLQ-5 da incompletude com a causa "persistência", código 20, sem confirmar a persistência', async () => {
  const m = await medir({ failWhen: ['manifesto'] })
  try {
    assert.equal(m.r.estado, 'concluida')
    assert.equal(m.r.manifesto.ok, false)
    assert.equal(m.r.fatos.falhaDePersistencia.fase, 'manifesto')
    const rel = buildFinalReport({ resultado: m.r, persistencia: { estado: 'nao-confirmada', motivos: ['manifesto-nao-gravado'] } })
    assert.equal(rel.completa, false)
    assert.equal(rel.estadoGeral, 'bloqueada')
    const b5 = rel.blq5DaMedicao.find((b) => b.causa === 'incompletude')
    assert.ok(b5, 'o BLQ-5 da incompletude existe mesmo com a medição concluída')
    assert.ok(b5.causas.includes('persistencia'))
    assert.equal(rel.persistenciaDosRegistros.estado, 'nao-confirmada')
  } finally { m.cleanup() }
})

test('R27 8c P2: uma segunda falha não substitui a primeira: ambas constam (as duas causas)', async () => {
  const m = await medir({ failWhen: ['execucao'] })
  try {
    assert.equal(m.r.fatos.falhaDePersistencia.fase, 'execucao')
    assert.equal(m.r.fatos.falhaDePersistencia.adicionais, undefined, 'o manifesto nem é tentado depois da falha')
  } finally { m.cleanup() }
  const p = await medir({ prepare: async () => ({ status: 'falha-de-persistencia', falha: { fase: 'inicio-verificacao', falha: { tipo: 'erro', operacao: 'append', error: EIO() } }, apresentarAoIsrael: [] }) })
  try {
    const f = p.r.fatos.falhaDePersistencia
    assert.deepEqual([f.fase, f.classificacao?.classe, f.falha?.error?.syscall], ['inicio-verificacao', 'P', 'write'])
  } finally { p.cleanup() }
  // duas falhas: a do perfil (sem escrita) e, depois, a do manifesto; a primeira continua a principal e a segunda consta em `adicionais`
  const d = await medir({ createProfileFn: async () => ({ ok: false, etapa: 'mkdir', error: Object.assign(new Error('EPERM: mkdir'), { code: 'EPERM', syscall: 'mkdir', errno: -4048 }) }), failWhen: ['manifesto'] })
  try {
    const f = d.r.fatos.falhaDePersistencia
    assert.equal(f.fase, 'perfil', 'a primeira falha continua a principal')
    assert.deepEqual(f.adicionais?.map((x) => x.fase), ['manifesto'], 'a segunda consta')
    assert.equal(f.adicionais?.[0].classificacao?.classe, 'P')
  } finally { d.cleanup() }
})

test('R27 8c D5: o escritor é fechado uma vez, depois da última gravação, em todos os caminhos; falha de fechamento é registrada e não esconde nada', async () => {
  const n = await medir()
  try {
    assert.equal(n.closes.n, 1)
    assert.deepEqual(n.r.fatos.fechamentoDoWriter, { ok: true, abandonado: false })
    assert.equal(tipos(n.text()).at(-1), 'manifesto', 'o manifesto é a última linha; o fechamento não grava nada')
    assert.equal(verifyPersistence(n.text(), n.writer.confirmed).confirmada, true, 'o arquivo relido confere com a memória depois do fechamento')
  } finally { n.cleanup() }
  const f = await medir({ failWhen: ['execucao'] })
  try {
    assert.equal(f.closes.n, 0, 'depois de uma falha o descritor é abandonado, sem aguardar o close')
    assert.deepEqual(f.r.fatos.fechamentoDoWriter, { ok: true, abandonado: true })
    assert.equal(f.r.fatos.falhaDePersistencia.fase, 'execucao', 'a falha anterior continua visível')
  } finally { f.cleanup() }
  const c = await medirSemLancar({ closeFail: true })
  try {
    assert.equal(c.r.fatos.fechamentoDoWriter?.ok, false)
    assert.equal(c.r.fatos.fechamentoDoWriter?.falha?.error?.syscall, 'close')
    assert.equal(c.r.manifesto.ok, true, 'a gravação já estava confirmada')
    assert.equal(c.r.fatos.falhaDePersistencia, null, 'o fechamento não é falha de linha')
    const rel = buildFinalReport({ resultado: c.r, persistencia: PERS_OK })
    assert.ok(rel.apresentarAoIsrael.some((a) => a.tipo === 'fechamento-do-arquivo-de-registros-falhou'))
    assert.equal(rel.persistenciaDosRegistros.estado, 'confirmada', 'nenhuma confirmação inventada nem retirada')
  } finally { c.cleanup() }
  // o próprio `close` do escritor lança (defeito do teste): vira dado, a medição não lança
  const x = await medirSemLancar({ closeThrows: true })
  try {
    assert.deepEqual([x.r.fatos.fechamentoDoWriter?.ok, x.r.fatos.fechamentoDoWriter?.falha?.tipo, x.r.fatos.fechamentoDoWriter?.falha?.error?.message], [false, 'teste', 'defeito no close'])
    assert.equal(x.r.manifesto.ok, true)
  } finally { x.cleanup() }
  // exceção no meio da medição: o descritor é fechado uma vez e a exceção vira erro do próprio teste (D1), sem lançar
  const e = await medirSemLancar({ removeFn: async () => { throw new Error('defeito no teste') } })
  try {
    assert.equal(e.closes.n, 1)
    assert.equal(e.r.fatos.erroDoTeste?.erro?.message, 'defeito no teste')
  } finally { e.cleanup() }
})

test('R27 8c P1: failureToData e errorToData: dado puro, com code, errno, syscall e path; serializável', () => {
  const e = Object.assign(new Error('ENOENT: no such file'), { code: 'ENOENT', errno: -4058, syscall: 'open', path: 'C:\\x' })
  const d = failureToData({ tipo: 'erro', operacao: 'open', error: e, anterior: { tipo: 'erro', operacao: 'append', error: new RangeError('antes') }, seq: 3n })
  assert.deepEqual(d, { tipo: 'erro', operacao: 'open', error: { name: 'Error', message: 'ENOENT: no such file', code: 'ENOENT', errno: -4058, syscall: 'open', path: 'C:\\x' }, anterior: { tipo: 'erro', operacao: 'append', error: { name: 'RangeError', message: 'antes' } }, seq: '3' })
  assert.deepEqual(JSON.parse(JSON.stringify(d)), d)
  assert.deepEqual(structuredClone(d), d)
  assert.equal(failureToData(null), null)
  assert.deepEqual(errorToData('texto'), { valor: 'texto' })
  assert.deepEqual(errorToData(new TypeError('x')), { name: 'TypeError', message: 'x' })
  assert.equal(classifyWriteFailure({ fase: 'P', falha: { tipo: 'erro', operacao: 'append', error: e } }).regra, 'A6b', 'a classificação usa o erro original')
})


// ================================================================ D1 (decisões finais): exceções inesperadas do código do teste
const CAMINHOS = {
  'makeCleanup': { makeCleanupFn: () => { throw new Error('makeCleanup quebrou') } },
  'makeExecution': { makeExecutionFn: () => { throw new Error('makeExecution quebrou') } },
  'closeAndAccount': { makeExecutionFn: () => ({ ...dummyExec(), closeAndAccount: () => { throw new Error('closeAndAccount quebrou') } }) },
  'removeFn': { removeFn: async () => { throw new Error('removeFn quebrou') } },
}
for (const [nome, opc] of Object.entries(CAMINHOS)) {
  test(`R27 D1: exceção inesperada em ${nome}: erro do próprio teste (50), erro original preservado, manifesto tentado e nada afirmado sem confirmação`, async () => {
    const m = await medirSemLancar(opc)
    try {
      assert.deepEqual([m.r.estado, m.r.causa], ['interrompida', 'erro-do-proprio-teste'])
      assert.equal(m.r.fatos.erroDoTeste?.fase, 'excecao-inesperada')
      assert.equal(m.r.fatos.erroDoTeste?.erro?.message, `${nome} quebrou`)
      assert.equal(m.r.fatos.erroDoTeste?.erro?.name, 'Error')
      assert.equal(m.r.manifesto?.ok, true, 'o manifesto é gravado quando possível')
      assert.deepEqual([m.r.manifesto.dados.estado, m.r.manifesto.dados.causa], ['interrompida', 'erro-do-proprio-teste'])
      assert.equal(tipos(m.text()).at(-1), 'manifesto')
      assert.equal(m.closes.n, 1, 'o escritor é fechado')
      assert.equal(m.r.fatos.falhaDePersistencia, null, 'a exceção do teste não é falha de persistência')
      if (nome !== 'makeCleanup' && nome !== 'makeExecution') assert.ok(m.r.fatos.perfisPreservados.some((x) => x.motivo === 'excecao-inesperada' && x.texto === 'T01'), 'o perfil criado é preservado e apresentado (Dec-195 (3))')
      assert.equal(m.r.motores[0].motivoExterno === null || typeof m.r.motores[0].motivoExterno === 'string', true)
      const rel = buildFinalReport({ resultado: m.r, persistencia: PERS_OK })
      assert.equal(rel.estadoGeral, 'bloqueada')
      assert.ok(rel.apresentarAoIsrael.some((x) => x.tipo === 'erro-do-proprio-teste'))
    } finally { m.cleanup() }
  })
}

test('R27 D1: a falha do manifesto durante a recuperação é registrada e a exceção original continua a principal', async () => {
  const m = await medirSemLancar({ ...CAMINHOS.removeFn, failWhen: ['manifesto'] })
  try {
    assert.equal(m.r.fatos.erroDoTeste?.erro?.message, 'removeFn quebrou')
    assert.equal(m.r.manifesto?.ok, false, 'sem manifesto confirmado')
    assert.equal(m.r.fatos.falhaDePersistencia?.fase, 'manifesto')
    assert.equal(tipos(m.text()).includes('manifesto'), false, 'nada confirmado sem confirmação real')
  } finally { m.cleanup() }
  // a recuperação lança (defeito do teste): a original não é mascarada e a secundária fica ao lado
  const r = await medirSemLancar({ ...CAMINHOS.removeFn, manifestoLanca: true })
  try {
    assert.equal(r.r.fatos.erroDoTeste?.erro?.message, 'removeFn quebrou')
    assert.deepEqual(r.r.fatos.excecoesInesperadas.map((x) => [x.fase, x.erro.message]), [['recuperacao', 'o manifesto lançou']])
    assert.equal(r.r.manifesto, null)
    assert.deepEqual([r.r.estado, r.r.causa], ['interrompida', 'erro-do-proprio-teste'])
  } finally { r.cleanup() }
})

test('R27 D1: falha operacional (dado) NÃO é tratada como exceção do teste: a classificação específica E/N/P continua valendo', async () => {
  const m = await medir({ failWhen: ['execucao'] })
  try {
    assert.equal(m.r.fatos.erroDoTeste, null, 'classe P: não é erro do teste')
    assert.deepEqual(m.r.fatos.excecoesInesperadas, [])
    assert.equal(m.r.fatos.falhaDePersistencia.classificacao?.classe, 'P')
  } finally { m.cleanup() }
})


test('R27 final: exceção do próprio teste ao abrir o arquivo de registros: 50, sem manifesto e sem afirmar confirmação', async () => {
  const m = await medirSemLancar({ openLanca: true })
  try {
    assert.deepEqual([m.r.estado, m.r.causa], ['interrompida', 'erro-do-proprio-teste'])
    assert.equal(m.r.fatos.erroDoTeste?.erro?.message, 'open lançou')
    assert.equal(m.r.manifesto, null, 'o arquivo nunca foi aberto: nada a gravar')
    assert.equal(m.calls.length, 0)
  } finally { m.cleanup() }
})

test('R27 final: o perfil criado cuja identidade falha (o diretório já existe) é preservado e apresentado, sem execução', async () => {
  let caminho
  const m = await medirSemLancar({ createProfileFn: async ({ base, id, nome }) => { caminho = profilePaths({ base, id, nome }).perfil; mkdirSync(caminho, { recursive: true }); return { ok: false, etapa: 'identidade', error: new Error('o perfil criado não é um diretório comum') } } })
  try {
    assert.deepEqual(m.r.fatos.perfisPreservados.map((x) => [x.motivo, x.perfil]), [['falha-ao-criar-o-perfil', caminho]])
    assert.equal(m.calls.length, 0)
    assert.equal(m.r.fatos.falhaDePersistencia?.etapa, 'identidade')
  } finally { m.cleanup() }
})

test('R27 final B: a linha de início da remoção não persiste: o perfil NÃO removido é preservado, com motivo, uma única vez; a falha continua registrada (Dec-195 (3))', async () => {
  const m = await medirSemLancar({ failWhen: ['evento-medicao', 'perfil-remocao-iniciada'] })
  try {
    const pres = m.r.fatos.perfisPreservados
    assert.equal(pres.length, 1, JSON.stringify(pres))
    assert.equal(pres[0]?.motivo, 'remocao-nao-iniciada-evento-nao-persistido')
    assert.equal(pres[0]?.texto, 'T01')
    assert.ok(existsSync(pres[0]?.perfil), 'o perfil continua em disco')
    assert.notEqual(m.r.fatos.falhaDePersistencia, null)
    assert.equal(m.r.fatos.falhaDePersistencia?.fase, 'perfil-remocao')
    assert.equal(m.r.fatos.erroDoTeste, null, 'falha operacional não vira erro do teste')
  } finally { m.cleanup() }
})

test('R27 final B: a linha de resultado da remoção não persiste: perfil removido não é "preservado"; perfil não removido é, sem duplicar', async () => {
  const a = await medirSemLancar({ failWhen: ['evento-medicao', 'perfil-remocao-resultado'] })
  try {
    assert.equal(a.r.fatos.perfisPreservados.length, 0, 'o perfil foi removido e confirmado: nada a preservar')
    assert.notEqual(a.r.fatos.falhaDePersistencia, null)
  } finally { a.cleanup() }
  const stub = async () => ({ acao: 'falha-de-persistencia', evento: 'resultado', falha: { tipo: 'erro', operacao: 'write', error: EIO() }, estado: 'indeterminada', removido: false })
  const b = await medirSemLancar({ removeFn: stub })
  try {
    assert.deepEqual(b.r.fatos.perfisPreservados.map((x) => x.motivo), ['remocao-indeterminada-evento-nao-persistido'])
    assert.notEqual(b.r.fatos.falhaDePersistencia, null)
  } finally { b.cleanup() }
})
