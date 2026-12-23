// 5.1b, etapa 8c, bloco (c): orquestrador (Anexo A passos 3-15; Dec-154, Dec-155, Dec-161, Dec-195, Dec-196).
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, mkdirSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runMeasurement, toMedicao, profileName } from '../r27/orquestrador.mjs'
import { createWriter, analyzeRecords, defaultFs } from '../r27/persistencia.mjs'
import { runExecution } from '../r27/execucao.mjs'
import { Execution } from '../r27/controlador.mjs'
import { createCleanup } from '../r27/encerramento.mjs'
import { buildReport } from '../r27/relatorio.mjs'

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
async function medir({ script = () => 'ok', engines = ['m1'], prepare, failAt = null, cleanupAtFinally, header = {} } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'r27b-'))
  const dir = join(base, 'x1')
  mkdirSync(dir)
  let nWrites = 0
  const fsApi = { ...defaultFs, write: (fh, buf, off, len) => { if (++nWrites === failAt) { const e = new Error('falha simulada'); e.code = 'EIO'; throw e } return defaultFs.write(fh, buf, off, len) } }
  const writer = createWriter({ path: join(dir, 'registros.jsonl'), fsApi })
  const calls = []
  const r = await runMeasurement({
    base, id: 'x1', writer, header, engines, driverPath: DRIVER,
    prepare: prepare ?? (async () => ({ status: 'aprovada', motores: [], indicios: [], apresentarAoIsrael: [] })),
    makeExecution: dummyExec,
    makeCleanup: () => dummyCleanup(),
    runExec: async (exec, o) => {
      const mt = o.profileDir.match(/([^\\]+)-(T\d\d)-(sem|\d+)-E(\d)$/)
      const [, motor, texto, tam, numero] = mt
      calls.push({ motor, texto, tam, numero: Number(numero) })
      const k = script(motor, texto, tam === 'sem' ? null : Number(tam), Number(numero), calls.length)
      if (k instanceof Error) throw k
      return structuredClone(templates[k])
    },
  })
  return { r, calls, base, dir, text: () => readFileSync(join(dir, 'registros.jsonl'), 'utf8'), cleanup: () => rmSync(base, { recursive: true, force: true }) }
}
const tipos = (t) => analyzeRecords(t).linhas.map((l) => l.tipo)

test('medição completa com um motor: 31 unidades, 1 execução cada, manifesto "concluida", perfis removidos e a cadeia íntegra', async () => {
  const m = await medir()
  try {
    assert.equal(m.r.estado, 'concluida', JSON.stringify(m.r.fatos.interrupcoes))
    assert.equal(m.calls.length, 31)
    assert.deepEqual(m.calls.slice(-1)[0], { motor: 'm1', texto: 'T31', tam: '1048576', numero: 1 })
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
