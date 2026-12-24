// 5.1b, etapa 9, Dec-197: a AUTORIZAÇÃO DE MEDIÇÃO. Toda medição exige a autorização expressa do Israel, independentemente da inspeção; é distinta da
// autorização de processos (Dec-194 (10)); está vinculada à base, ao commit, à árvore limpa, à versão do teste, aos motores, à inspeção e às medições
// existentes; vale para uma única medição; o modo `inspecionar` só apresenta o valor. NADA aqui é a medição oficial: driver falso, base temporária
// que este arquivo cria e remove, e nenhum teste chama a entrada real com uma base válida.
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { executeMeasurement } from '../r27/medicao.mjs'
import { canonicalEngineList, checkMeasurementAuthorization, inspect, inspectionSha256, isMeasurementAuthorizationFormat, measurementAuthorizationValue } from '../r27/inspecao.mjs'
import { buildRunConfig, parseArgs, readRepoState, runInspectMode } from '../r27/entrada.mjs'
import { ENGINES } from '../r27/preparacao.mjs'
import { runExecution } from '../r27/execucao.mjs'
import { Execution } from '../r27/controlador.mjs'
import { createCleanup } from '../r27/encerramento.mjs'

const UNIT = dirname(fileURLToPath(import.meta.url))
const R27 = join(UNIT, '..', 'r27')
const DRIVER = join(R27, 'driver-falso.mjs')
const COMMIT = 'a'.repeat(40)
const OUTRO_COMMIT = 'b'.repeat(40)
const SHA = 'c'.repeat(64)
const sha256 = (s) => createHash('sha256').update(s, 'utf8').digest('hex')

// ---------- o valor: forma canônica, determinismo e cada elemento do vínculo
const CONFIG = { base: 'C:\\nexlabs-medicoes', commit: COMMIT, arvoreLimpa: true, versaoDoTeste: 1, motores: ['chromium', 'firefox', 'webkit'], inspecaoSha256: SHA, medicoesExistentes: ['m1', 'm2'] }

test('Dec-197 (3): o valor é o SHA-256 do UTF-8 da forma canônica, com chaves ordenadas, base normalizada, motores e identificadores ordenados', () => {
  const esperadoTexto = `{"arvoreLimpa":true,"base":"c:\\\\nexlabs-medicoes","commit":"${COMMIT}","inspecaoSha256":"${SHA}","medicoesExistentes":["m1","m2"],"motores":["chromium","firefox","webkit"],"tipo":"autorizacao-de-medicao","versao":1,"versaoDoTeste":1}`
  const v = measurementAuthorizationValue(CONFIG)
  assert.equal(v.ok, true)
  assert.equal(v.sha256, sha256(esperadoTexto), 'o cálculo é reproduzível por fora, com a serialização acima')
  assert.match(v.sha256, /^[0-9a-f]{64}$/)
  assert.deepEqual(Object.keys(v.configuracao), ['arvoreLimpa', 'base', 'commit', 'inspecaoSha256', 'medicoesExistentes', 'motores', 'tipo', 'versao', 'versaoDoTeste'])
  // a mesma configuração dá sempre o mesmo valor; ordem e repetição dos motores e dos identificadores e a forma da base não mudam o valor
  const mesma = measurementAuthorizationValue({ ...CONFIG, base: 'C:/NexLabs-Medicoes/', motores: ['webkit', 'chromium', 'firefox', 'chromium'], medicoesExistentes: ['m2', 'm1', 'm2'] })
  assert.equal(mesma.sha256, v.sha256)
  assert.deepEqual(mesma.configuracao.motores, ['chromium', 'firefox', 'webkit'])
  assert.deepEqual(mesma.configuracao.medicoesExistentes, ['m1', 'm2'])
  assert.equal(measurementAuthorizationValue(CONFIG).sha256, v.sha256)
})

test('Dec-197 (3): qualquer mudança em base, commit, versão do teste, motores, inspeção ou medições existentes muda o valor', () => {
  const v0 = measurementAuthorizationValue(CONFIG).sha256
  const variantes = {
    base: { base: 'D:\\nexlabs-medicoes' },
    commit: { commit: OUTRO_COMMIT },
    versaoDoTeste: { versaoDoTeste: 2 },
    versaoTexto: { versaoDoTeste: '1' },
    motores: { motores: ['chromium', 'firefox'] },
    inspecao: { inspecaoSha256: 'd'.repeat(64) },
    medicoes: { medicoesExistentes: ['m1', 'm2', 'm3'] },
    semMedicoes: { medicoesExistentes: [] },
  }
  const vistos = new Set([v0])
  for (const [nome, mud] of Object.entries(variantes)) {
    const v = measurementAuthorizationValue({ ...CONFIG, ...mud })
    assert.equal(v.ok, true, nome)
    assert.notEqual(v.sha256, v0, nome)
    vistos.add(v.sha256)
  }
  assert.equal(vistos.size, Object.keys(variantes).length + 1, 'nenhum par de variantes coincide')
})

test('Dec-197 (3): campo ausente, de tipo errado ou fora do formato não é substituído por padrão: o valor não é calculado', () => {
  const recusa = (mud, campo) => {
    const v = measurementAuthorizationValue({ ...CONFIG, ...mud })
    assert.deepEqual([v.ok, v.motivo], [false, `configuracao-invalida:${campo}`], JSON.stringify(mud))
  }
  for (const b of [undefined, null, '', 5]) recusa({ base: b }, 'base')
  for (const c of [undefined, null, '', 'abc', 'A'.repeat(40), 'a'.repeat(39), 'a'.repeat(41), 'g'.repeat(40), 5]) recusa({ commit: c }, 'commit')
  for (const t of [undefined, false, 'true', 1, null]) recusa({ arvoreLimpa: t }, 'arvoreLimpa')
  for (const t of [undefined, null, '', 1.5, 0 / 0, {}]) recusa({ versaoDoTeste: t }, 'versaoDoTeste')
  for (const m of [undefined, null, 'chromium', [], [''], ['chromium', ''], [1]]) recusa({ motores: m }, 'motores')
  for (const s of [undefined, null, '', 'c'.repeat(63), 'C'.repeat(64), 'z'.repeat(64)]) recusa({ inspecaoSha256: s }, 'inspecaoSha256')
  for (const m of [undefined, null, 'm1', [''], [1]]) recusa({ medicoesExistentes: m }, 'medicoesExistentes')
  assert.deepEqual(measurementAuthorizationValue(), { ok: false, motivo: 'configuracao-invalida:base' })
})

test('Dec-197 (6): `checkMeasurementAuthorization`: ausente, malformada, indisponível, já usada, divergente e válida, nesta precedência', () => {
  const esperado = measurementAuthorizationValue(CONFIG)
  const check = (fornecido, extra = {}) => checkMeasurementAuthorization({ esperado, fornecido, ...extra })
  for (const f of [undefined, null, '', { sha256: null }, { sha256: '' }, {}]) assert.deepEqual(check(f), { ok: false, motivo: 'sem-autorizacao-de-medicao' }, JSON.stringify(f))
  for (const f of ['abc', esperado.sha256.toUpperCase(), esperado.sha256.slice(1), `${esperado.sha256}0`, 'z'.repeat(64), { sha256: 'abc' }]) assert.equal(check(f).motivo, 'autorizacao-de-medicao-malformada', JSON.stringify(f))
  assert.equal(check('1'.repeat(64)).motivo, 'autorizacao-de-medicao-divergente')
  assert.equal(check({ sha256: '1'.repeat(64) }).motivo, 'autorizacao-de-medicao-divergente')
  for (const n of [1, 8, 32, 63]) { // o valor inteiro conta: o mesmo começo com outro fim, ou o mesmo fim com outro começo, é divergente
    const quase = esperado.sha256.slice(0, n) + (esperado.sha256[n] === '0' ? '1' : '0').repeat(64 - n)
    assert.equal(check(quase).motivo, 'autorizacao-de-medicao-divergente', `prefixo de ${n}`)
    const quaseFim = (esperado.sha256[63 - n] === '0' ? '1' : '0').repeat(64 - n) + esperado.sha256.slice(64 - n)
    assert.equal(check(quaseFim).motivo, 'autorizacao-de-medicao-divergente', `sufixo de ${n}`)
  }
  assert.equal(checkMeasurementAuthorization({ esperado: { ok: false, motivo: 'x' }, fornecido: SHA }).motivo, 'autorizacao-de-medicao-indisponivel:x')
  assert.equal(checkMeasurementAuthorization({ esperado: undefined, fornecido: SHA }).motivo, 'autorizacao-de-medicao-indisponivel:sem-configuracao')
  assert.equal(check(esperado.sha256, { outras: [{ autorizacaoDeMedicao: { sha256: esperado.sha256 } }] }).motivo, 'autorizacao-de-medicao-ja-usada')
  assert.equal(check(esperado.sha256, { outras: [{ autorizacaoDeMedicao: esperado.sha256 }] }).motivo, 'autorizacao-de-medicao-ja-usada')
  assert.deepEqual(check(esperado.sha256, { outras: [{ autorizacaoDeMedicao: { sha256: SHA } }, { autorizacaoDeMedicao: null }, {}] }), { ok: true, motivo: 'autorizada' })
  assert.deepEqual(check({ sha256: esperado.sha256 }), { ok: true, motivo: 'autorizada' })
  assert.equal(isMeasurementAuthorizationFormat(esperado.sha256), true)
  assert.equal(isMeasurementAuthorizationFormat(5), false)
})

// ---------- a medição com driver falso (nada oficial)
const ok = { status: 'exit', code: 0, signal: null, stderr: '', truncado: false, ms: 3, encerramentoDoAuxiliar: { enviado: false, saidaObservada: false } }
const stubRun = async (spec) => {
  if (spec.kind === 'identidade') return { kind: 'identidade', ...ok, auxPid: 901, stdout: JSON.stringify({ versao: 1, completo: true, consultaPid: 901, processo: { pid: spec.pid, ppid: process.pid, name: 'node.exe', cmd: `node.exe "${join(R27, 'worker.mjs')}"`, created: 1 } }) }
  if (spec.kind === 'taskkill') { try { process.kill(Number(spec.args[1]), 'SIGKILL') } catch {} return { kind: 'taskkill', ...ok, auxPid: 1, stdout: '' } }
  return { kind: 'consulta', ...ok, auxPid: 900, stdout: JSON.stringify({ versao: 1, completo: true, consultaPid: 900, processos: [{ pid: 7, ppid: 0, name: 'a.exe', cmd: 'a', created: 1 }] }) }
}
let root
const tpl = {}
before(async () => {
  root = mkdtempSync(join(tmpdir(), 'r27a-'))
  const dir = join(root, 'tpl')
  mkdirSync(dir)
  const limpeza = createCleanup({ run: stubRun, limits: { exit: 5000, verificacao: 5000, identidade: 5000 } })
  const exec = new Execution({ run: 'tpl', engine: 'fake', driverPath: DRIVER, terminate: limpeza.terminate, env: { R27_FAKE: '[]' } })
  tpl.ok = await runExecution(exec, { profileDir: dir, text: 'abc', exitLimitMs: 5000, limpeza })
})
test.after(() => rmSync(root, { recursive: true, force: true }))

const OKI = { resultado: 'instalado', encerramentoConfirmado: true, codigo: 0 }
const dummyExec = () => ({ pid: null, finish: async () => {}, closeAndAccount: () => ({ descartes: { total: 0, byReason: {} }, tardias: 0, deOutraExecucao: 0, malformadas: 0, canal: 'ja-fechado', erroAoFechar: null }) })
const dummyCleanup = () => ({ terminate: async () => ({ status: 'ok' }), captureIdentity: async () => ({}), registry: [], finalize: async () => ({ veredito: { situacao: 'confirmada', motivos: [] } }) })
const FAST = { runExec: async () => structuredClone(tpl.ok), makeExecution: dummyExec, makeCleanup: dummyCleanup }
const HEADER = { commit: COMMIT, arvoreLimpa: true, versaoDoTeste: 1, plataforma: 'win32', controlador: { pid: process.pid, criadoEm: 1 }, iniciadoEmMs: 1 }
const MOTORES = ['e1', 'e2', 'e3']
const CONHECIDOS = ['e1', 'e2', 'e3'] // os motores falsos deste arquivo; a entrada real nunca informa `motoresConhecidos` (padrão: ENGINES)

/** Portas com espiões: `chamadas` conta cada uso, para provar o que aconteceu antes da recusa. */
function portas({ repo = { commit: COMMIT, limpa: true, alteracoes: [] }, processos = [], semRepositorio = false } = {}) {
  const chamadas = { guardas: 0, inspecao: 0, repositorio: 0, instalador: 0 }
  const nomes = { instalados: [], verificados: [] } // os motores que a preparação instalou e verificou, na ordem
  const p = {
    guardas: { isDirectory: async () => { chamadas.guardas += 1; return true }, fileSystemOf: async () => 'NTFS', freeBytes: async () => 5 * 1024 ** 3 },
    inspecao: { listProcesses: async () => { chamadas.inspecao += 1; return processos }, pidAlive: async () => false },
    installer: { async install(m) { chamadas.instalador += 1; nomes.instalados.push(m); return { motor: m, ...OKI } } },
    verifier: { async verify(m) { nomes.verificados.push(m); return { motor: m, etapas: {}, pids: {}, perfil: null, resultado: 'sucesso', limpeza: 'confirmada' } } },
  }
  if (!semRepositorio) p.repositorio = async () => { chamadas.repositorio += 1; return typeof repo === 'function' ? repo(chamadas.repositorio) : repo }
  return { ports: p, chamadas, nomes }
}

/** O valor que o Israel autorizaria para ESTA configuração (calculado com as mesmas portas; a inspeção é só leitura). */
async function valorPara(base, ports, mud = {}, motores = MOTORES) {
  const insp = await inspect({ base, ports: ports.inspecao, excluidos: [process.pid, process.ppid, HEADER.controlador.pid], playwrightBrowsersDir: null })
  const v = measurementAuthorizationValue({ base, commit: COMMIT, arvoreLimpa: true, versaoDoTeste: 1, motores, inspecaoSha256: insp.sha256, medicoesExistentes: insp.medicoes.map((m) => m.id), ...mud })
  assert.equal(v.ok, true, JSON.stringify(v))
  return v.sha256
}
const mede = (base, ports, o = {}) => executeMeasurement({ base, header: HEADER, ports, driverPath: DRIVER, engines: MOTORES, repoRoots: [], env: {}, injection: { ...FAST, motoresConhecidos: CONHECIDOS }, ...o })
const comBase = async (fn) => {
  const base = mkdtempSync(join(tmpdir(), 'r27a-'))
  try { return await fn(base) } finally { rmSync(base, { recursive: true, force: true }) }
}
const naoIniciada = (r, causa, detalhe) => {
  assert.deepEqual([r.codigoEfetivo, r.estado, r.causa, r.semArquivos], [40, 'nao-iniciada', causa, true])
  if (detalhe !== undefined) assert.equal(r.detalhe, detalhe)
}

test('Dec-197 (1) e (6): sem autorização de medição não inicia, mesmo com a inspeção vazia: código 40, nada criado e nenhuma operação no sistema', async () => {
  await comBase(async (base) => {
    for (const aut of [undefined, null, { sha256: null }, { sha256: '' }]) {
      const { ports, chamadas } = portas()
      const r = await mede(base, ports, aut === undefined ? {} : { autorizacaoDeMedicao: aut })
      naoIniciada(r, 'sem-autorizacao-de-medicao')
      assert.deepEqual(readdirSync(base), [], 'nada foi criado')
      assert.deepEqual(chamadas, { guardas: 0, inspecao: 0, repositorio: 0, instalador: 0 }, 'a presença é conferida antes de qualquer operação (Dec-197 (6))')
    }
  })
})

test('Dec-197 (6): valor malformado é recusado no passo 0, antes de qualquer operação', async () => {
  await comBase(async (base) => {
    for (const f of ['abc', 'A'.repeat(64), 'c'.repeat(63), 'z'.repeat(64), 5]) {
      const { ports, chamadas } = portas()
      const r = await mede(base, ports, { autorizacaoDeMedicao: { sha256: f } })
      naoIniciada(r, 'autorizacao-de-medicao-malformada')
      assert.deepEqual(readdirSync(base), [])
      assert.equal(chamadas.guardas + chamadas.inspecao + chamadas.repositorio, 0)
    }
  })
})

test('Dec-197 (6): valor bem formado, mas diferente do esperado, é recusado depois da reinspeção e antes da criação de qualquer arquivo', async () => {
  await comBase(async (base) => {
    const { ports, chamadas } = portas()
    const r = await mede(base, ports, { autorizacaoDeMedicao: { sha256: '1'.repeat(64) } })
    naoIniciada(r, 'autorizacao-de-medicao', 'autorizacao-de-medicao-divergente')
    assert.equal(typeof r.inspecaoSha256, 'string')
    assert.deepEqual(readdirSync(base), [], 'nada foi criado')
    assert.ok(chamadas.guardas >= 1 && chamadas.inspecao >= 1 && chamadas.repositorio === 1, 'a igualdade vem depois da inspeção, com o repositório conferido uma vez')
    assert.equal(chamadas.instalador, 0)
  })
})

test('Dec-197 (3): a autorização calculada para outra base, outro commit, outros motores, outra inspeção ou outras medições existentes é recusada', async () => {
  await comBase(async (base) => {
    const { ports } = portas()
    const variantes = {
      base: { base: join(base, 'outra') },
      commit: { commit: OUTRO_COMMIT },
      versaoDoTeste: { versaoDoTeste: 2 },
      motores: { motores: ['e1', 'e2'] },
      inspecao: { inspecaoSha256: 'd'.repeat(64) },
      medicoesExistentes: { medicoesExistentes: ['m-que-nao-existe'] },
    }
    for (const [nome, mud] of Object.entries(variantes)) {
      const r = await mede(base, ports, { autorizacaoDeMedicao: { sha256: await valorPara(base, ports, mud) } })
      naoIniciada(r, 'autorizacao-de-medicao', 'autorizacao-de-medicao-divergente')
      assert.deepEqual(readdirSync(base), [], nome)
    }
  })
})

test('Dec-197 (3): a mudança real da inspeção depois da autorização a invalida (a autorização de processos, correta, não basta)', async () => {
  await comBase(async (base) => {
    const vazia = portas().ports
    const valorDaInspecaoVazia = await valorPara(base, vazia)
    const candidato = { pid: 4242, ppid: 1, name: 'x.exe', exe: 'x.exe', cmd: `x.exe ${base}\\m\\perfis\\p`, created: 5 }
    const comCandidato = portas({ processos: [candidato] }).ports
    const insp = await inspect({ base, ports: comCandidato.inspecao, excluidos: [process.pid, process.ppid, HEADER.controlador.pid], playwrightBrowsersDir: null })
    assert.equal(insp.vazio, false)
    const r = await mede(base, comCandidato, { autorizacao: { sha256: insp.sha256 }, autorizacaoDeMedicao: { sha256: valorDaInspecaoVazia } })
    naoIniciada(r, 'autorizacao-de-medicao', 'autorizacao-de-medicao-divergente')
    assert.deepEqual(readdirSync(base), [])
  })
})

test('Dec-197 (1): a autorização correta permite prosseguir, e o `cabecalho` registra a autorização de medição e a árvore limpa', async () => {
  await comBase(async (base) => {
    const { ports } = portas()
    const valor = await valorPara(base, ports)
    const r = await mede(base, ports, { autorizacaoDeMedicao: { sha256: valor } })
    assert.equal(r.codigoEfetivo, 0, JSON.stringify(r.condicoes ?? r.detalhe))
    const dirs = readdirSync(base)
    assert.equal(dirs.length, 1)
    const registros = readFileSync(join(base, dirs[0], 'registros.jsonl'), 'utf8')
    assert.ok(registros.includes(`"autorizacaoDeMedicao":{"sha256":"${valor}"}`), 'o cabeçalho registra a autorização de medição')
    assert.ok(registros.includes('"arvoreLimpa":true'))
  })
})

test('Dec-197 (4): o valor usado não vale para outra medição; depois de uma medição a configuração muda e exige nova autorização', async () => {
  await comBase(async (base) => {
    const { ports } = portas()
    const primeiro = await valorPara(base, ports)
    assert.equal((await mede(base, ports, { autorizacaoDeMedicao: { sha256: primeiro } })).codigoEfetivo, 0)
    const reuso = await mede(base, ports, { autorizacaoDeMedicao: { sha256: primeiro } })
    naoIniciada(reuso, 'autorizacao-de-medicao', 'autorizacao-de-medicao-ja-usada')
    assert.equal(readdirSync(base).length, 1, 'a recusa não criou outra medição')
    const segundo = await valorPara(base, ports)
    assert.notEqual(segundo, primeiro, 'a medição existente entra no vínculo')
    assert.equal((await mede(base, ports, { autorizacaoDeMedicao: { sha256: segundo } })).codigoEfetivo, 0)
    assert.equal(readdirSync(base).length, 2)
  })
})

test('Dec-197 (1.1 do Israel): commit ilegível, árvore suja ou não verificável, commit diferente do cabeçalho ou repositório não verificável impedem a medição antes da criação', async () => {
  await comBase(async (base) => {
    const base0 = portas().ports
    const aut = { sha256: await valorPara(base, base0) }
    const casos = [
      ['árvore suja', { repo: { commit: COMMIT, limpa: false, alteracoes: [' M x'] } }, 'arvore-de-trabalho-nao-limpa'],
      ['árvore não verificável', { repo: { commit: COMMIT, limpa: null, alteracoes: [] } }, 'arvore-de-trabalho-nao-limpa'],
      ['commit diferente do cabeçalho', { repo: { commit: OUTRO_COMMIT, limpa: true } }, 'commit-diferente-do-cabecalho'],
      ['commit ilegível', { repo: { commit: null, limpa: true } }, 'commit-diferente-do-cabecalho'],
      ['sem a porta do repositório', { semRepositorio: true }, 'repositorio-nao-verificavel'],
      ['a porta devolve nada', { repo: null }, 'repositorio-nao-verificavel'],
    ]
    for (const [nome, cfg, motivo] of casos) {
      const r = await mede(base, portas(cfg).ports, { autorizacaoDeMedicao: aut })
      naoIniciada(r, 'autorizacao-de-medicao', `autorizacao-de-medicao-indisponivel:${motivo}`)
      assert.deepEqual(readdirSync(base), [], nome)
    }
    const lanca = await mede(base, portas({ repo: () => { throw new Error('git sumiu') } }).ports, { autorizacaoDeMedicao: aut })
    assert.equal(lanca.codigoEfetivo, 50, 'exceção do código do teste antes de criar: 50, "não iniciada", sem arquivos (Dec-192)')
    assert.deepEqual(readdirSync(base), [])
  })
})

test('Dec-197 (1.1 do Israel): o repositório é conferido de novo antes da primeira execução; a mudança interrompe como "não iniciada" (40, preparação)', async () => {
  await comBase(async (base) => {
    const { ports, chamadas } = portas({ repo: (n) => (n >= 2 ? { commit: COMMIT, limpa: false, alteracoes: ['?? novo.txt'] } : { commit: COMMIT, limpa: true, alteracoes: [] }) })
    const r = await mede(base, ports, { autorizacaoDeMedicao: { sha256: await valorPara(base, ports) } })
    assert.deepEqual([r.codigoEfetivo, r.estado, r.causa], [40, 'nao-iniciada', 'preparacao'])
    assert.equal(chamadas.repositorio, 2, 'uma conferência antes de criar e outra imediatamente antes da primeira execução')
    assert.ok(r.relatorio.apresentarAoIsrael.some((a) => String(a.detalhe).includes('repositorio:alterado-depois-da-autorizacao')))
    const outro = portas({ repo: (n) => (n >= 2 ? { commit: OUTRO_COMMIT, limpa: true } : { commit: COMMIT, limpa: true }) })
    const r2 = await mede(base, outro.ports, { autorizacaoDeMedicao: { sha256: await valorPara(base, outro.ports) } })
    assert.deepEqual([r2.codigoEfetivo, r2.causa], [40, 'preparacao'], 'o commit diferente na segunda conferência também interrompe')
  })
})

test('Dec-197 (2): as duas autorizações são independentes: nenhuma substitui a outra', async () => {
  await comBase(async (base) => {
    const candidato = { pid: 4242, ppid: 1, name: 'x.exe', exe: 'x.exe', cmd: `x.exe ${base}\\m\\perfis\\p`, created: 5 }
    // (a) a autorização de processos, sozinha, não autoriza a medição (nem com a inspeção vazia, em que ela é dispensada)
    const vazia = portas()
    const a1 = await mede(base, vazia.ports, { autorizacao: { sha256: SHA } })
    naoIniciada(a1, 'sem-autorizacao-de-medicao')
    assert.equal(vazia.chamadas.guardas, 0)
    // (b) a autorização de medição, sozinha, não autoriza os candidatos
    const com = portas({ processos: [candidato] })
    const valor = await valorPara(base, com.ports)
    const b1 = await mede(base, com.ports, { autorizacaoDeMedicao: { sha256: valor } })
    naoIniciada(b1, 'inspecao-previa', 'candidatos-sem-autorizacao')
    // (c) as duas, corretas, permitem
    const insp = await inspect({ base, ports: com.ports.inspecao, excluidos: [process.pid, process.ppid, HEADER.controlador.pid], playwrightBrowsersDir: null })
    assert.equal(insp.sha256, inspectionSha256(insp.candidatos))
    const c1 = await mede(base, com.ports, { autorizacao: { sha256: insp.sha256 }, autorizacaoDeMedicao: { sha256: valor } })
    assert.equal(c1.estado === 'nao-iniciada' && c1.causa === 'inspecao-previa', false, 'a inspeção autorizada e a medição autorizada passam pelos dois portões')
  })
})

// ---------- entrada, modo `inspecionar` e estado do repositório
test('Dec-197 (5): `--autorizacao-medicao` é aceito em `medir` e repassado; em `inspecionar` o argumento é recusado', () => {
  const m = parseArgs(['--base', 'C:\\b', '--autorizacao-medicao', SHA])
  assert.equal(m.autorizacaoDeMedicao, SHA)
  assert.equal(m.modo, 'medir')
  assert.equal(parseArgs(['--base', 'C:\\b']).autorizacaoDeMedicao, null)
  assert.match(parseArgs(['--base', 'C:\\b', '--modo', 'inspecionar', '--autorizacao-medicao', SHA]).erro, /inspecionar nunca inicia nem consome autorização de medição/)
  assert.equal(parseArgs(['--base', 'C:\\b', '--modo', 'inspecionar']).erro, undefined)
})

test('Dec-197 (5): o modo `inspecionar` apresenta só o valor a autorizar, com o aviso, sem criar arquivo, sem aplicá-lo e sem iniciar a medição', async () => {
  await comBase(async (base) => {
    mkdirSync(join(base, 'm-antiga'))
    const saida = []
    const ports = portas().ports.inspecao
    const r = await runInspectMode({ base, ports, out: (s) => saida.push(s), repo: () => ({ commit: COMMIT, limpa: true, alteracoes: [] }), engines: ['chromium', 'webkit'] })
    assert.equal(r.ok, true)
    const j = JSON.parse(saida.join(''))
    const a = j.autorizacaoDeMedicao
    assert.match(a.aviso, /VALOR A AUTORIZAR; NÃO É UMA AUTORIZAÇÃO/)
    assert.match(a.aviso, /Nenhum agente o fornece, assume ou aplica em nome do Israel/)
    const esperado = measurementAuthorizationValue({ base, commit: COMMIT, arvoreLimpa: true, versaoDoTeste: 1, motores: ['chromium', 'webkit'], inspecaoSha256: j.sha256, medicoesExistentes: ['m-antiga'] })
    assert.equal(a.valorAAutorizar, esperado.sha256)
    assert.deepEqual(a.configuracao, esperado.configuracao)
    assert.deepEqual(a.repositorio, { commit: COMMIT, limpa: true, alteracoes: [], totalDeAlteracoes: 0 })
    assert.equal(a.motivoSemValor, null)
    assert.deepEqual(readdirSync(base), ['m-antiga'], 'a inspeção não cria nem altera nada')
    // sem `--motores`, os três motores padrão
    const s2 = []
    await runInspectMode({ base, ports, out: (s) => s2.push(s), repo: () => ({ commit: COMMIT, limpa: true, alteracoes: [] }) })
    assert.deepEqual(JSON.parse(s2.join('')).autorizacaoDeMedicao.configuracao.motores, [...ENGINES].sort())
  })
})

test('Dec-197 (1.1 do Israel): sem commit legível ou com a árvore suja ou não verificável, o `inspecionar` não apresenta valor e diz o motivo e as alterações', async () => {
  await comBase(async (base) => {
    const ports = portas().ports.inspecao
    const roda = async (repo) => { const o = []; await runInspectMode({ base, ports, out: (s) => o.push(s), repo: () => repo }); return JSON.parse(o.join('')).autorizacaoDeMedicao }
    const suja = await roda({ commit: COMMIT, limpa: false, alteracoes: ['?? .claude/launch.json', ' M a.mjs'], totalDeAlteracoes: 2 })
    assert.deepEqual([suja.valorAAutorizar, suja.motivoSemValor, suja.configuracao], [null, 'arvore-de-trabalho-nao-limpa-ou-nao-verificavel', null])
    assert.deepEqual(suja.repositorio.alteracoes, ['?? .claude/launch.json', ' M a.mjs'], 'as alterações, inclusive as não rastreadas, são apresentadas ao Israel')
    const nv = await roda({ commit: COMMIT, limpa: null, alteracoes: [] })
    assert.equal(nv.valorAAutorizar, null)
    const sem = await roda({ commit: null, commitErro: 'x', limpa: true, alteracoes: [] })
    assert.deepEqual([sem.valorAAutorizar, sem.motivoSemValor], [null, 'commit-ilegivel'])
  })
})

test('Dec-197: `buildRunConfig` liga a autorização de medição, a árvore limpa e a conferência do repositório ao vivo', async () => {
  let vivas = 0
  const repo = () => { vivas += 1; return { commit: COMMIT, limpa: true, alteracoes: [] } }
  const args = parseArgs(['--base', 'C:\\base', '--autorizacao-medicao', SHA])
  const cfg = await buildRunConfig(args, 1, { list: async () => [], repo, readDir: async () => [], cliPath: async () => 'C:\\cli.js' })
  assert.deepEqual(cfg.autorizacaoDeMedicao, { sha256: SHA })
  assert.deepEqual([cfg.header.commit, cfg.header.arvoreLimpa], [COMMIT, true])
  assert.equal(vivas, 1)
  assert.deepEqual(await cfg.ports.repositorio(), { commit: COMMIT, limpa: true, alteracoes: [] })
  assert.equal(vivas, 2, 'a porta consulta o repositório a cada uso')
  const suja = await buildRunConfig(parseArgs(['--base', 'C:\\base']), 1, { list: async () => [], repo: () => ({ commit: COMMIT, limpa: false, alteracoes: [' M x'] }), readDir: async () => [], cliPath: async () => 'C:\\cli.js' })
  assert.deepEqual([suja.header.arvoreLimpa, suja.autorizacaoDeMedicao], [false, null])
  const ilegivel = await buildRunConfig(parseArgs(['--base', 'C:\\base']), 1, { list: async () => [], repo: () => ({ commit: null, commitErro: 'x', limpa: null, alteracoes: [] }), readDir: async () => [], cliPath: async () => 'C:\\cli.js' })
  assert.deepEqual([ilegivel.header.commit, ilegivel.header.commitErro, ilegivel.header.arvoreLimpa], [null, 'x', false])
})

test('Dec-197: `readRepoState` usa `git status --porcelain --untracked-files=all`; a árvore só é limpa com a saída vazia; falha nunca é "limpa"', () => {
  const chamadas = []
  const run = (cmd, args) => {
    chamadas.push([cmd, ...args])
    if (args[0] === 'rev-parse') return { status: 0, stdout: `${COMMIT}\n` }
    return run.status
  }
  run.status = { status: 0, stdout: '' }
  assert.deepEqual(readRepoState('C:\\x', run), { commit: COMMIT, limpa: true, alteracoes: [], totalDeAlteracoes: 0 })
  assert.deepEqual(chamadas[1], ['git', 'status', '--porcelain', '--untracked-files=all'], 'inclui staged, unstaged e não rastreados')
  run.status = { status: 0, stdout: ' M a.mjs\r\nM  b.mjs\n?? c.txt\n' }
  const suja = readRepoState('C:\\x', run)
  assert.deepEqual([suja.limpa, suja.alteracoes, suja.totalDeAlteracoes], [false, [' M a.mjs', 'M  b.mjs', '?? c.txt'], 3])
  run.status = { status: 0, stdout: '?? so-nao-rastreado\n' }
  assert.equal(readRepoState('C:\\x', run).limpa, false, 'arquivo não rastreado também suja')
  run.status = { status: 0, stdout: Array.from({ length: 60 }, (_, i) => `?? f${i}`).join('\n') }
  const muitas = readRepoState('C:\\x', run)
  assert.deepEqual([muitas.alteracoes.length, muitas.totalDeAlteracoes], [50, 60])
  for (const ruim of [{ status: 128, stdout: '' }, { status: null, stdout: '', error: new Error('ENOENT') }, { status: 0, stdout: undefined }]) {
    run.status = ruim
    const s = readRepoState('C:\\x', run)
    assert.equal(s.limpa, null, JSON.stringify(ruim))
    assert.equal(typeof s.statusErro, 'string')
  }
  const lanca = readRepoState('C:\\x', () => { throw new Error('sem git') })
  assert.deepEqual([lanca.commit, lanca.limpa], [null, null])
  const semCommit = readRepoState('C:\\x', (cmd, args) => (args[0] === 'rev-parse' ? { status: 128, stdout: '' } : { status: 0, stdout: '' }))
  assert.deepEqual([semCommit.commit, semCommit.limpa], [null, true])
})

test('Dec-197: `readRepoState` real lê o commit e o estado do repositório sem alterar nada', () => {
  const s = readRepoState()
  assert.match(s.commit, /^[0-9a-f]{40}$/)
  assert.equal(typeof s.limpa, 'boolean')
  assert.ok(Array.isArray(s.alteracoes))
})

// ---------- nenhum teste inicia a medição oficial
test('Dec-197: nenhum arquivo de teste chama o lançador ou a entrada reais com uma base que exista', () => {
  const alvos = ['lancador-' + 'cli', "'--modo', '" + 'medir', '--modo ' + 'medir', 'controllerPath: ' + 'entrada']
  const falhas = []
  for (const pasta of [UNIT, join(UNIT, '..', 'real')]) {
    if (!existsSync(pasta)) continue // a cópia do executor de mutantes só tem `unit/`
    for (const f of readdirSync(pasta).filter((x) => x.endsWith('.test.mjs') && x !== 'r27-autorizacao-medicao.test.mjs')) {
      const t = readFileSync(join(pasta, f), 'utf8')
      if (alvos.some((a) => t.includes(a)) && !t.includes('nao-existe')) falhas.push(f)
    }
  }
  assert.deepEqual(falhas, [], 'quem usa a entrada real só pode usar base inexistente (`nao-existe`)')
  const lanc = readFileSync(join(UNIT, 'r27-lancador.test.mjs'), 'utf8')
  assert.ok(lanc.includes("const base = join(pai, 'nao-existe')") && lanc.includes('existsSync(base), false'), 'o teste real do lançador usa base inexistente e confirma que ela segue inexistente')
})

// ---------- Dec-197 (3): a lista canônica de motores é a MESMA na autorização, na preparação, na execução, no cabeçalho e no manifesto
const registrosDe = (base) => {
  const dir = readdirSync(base).sort().at(-1)
  return readFileSync(join(base, dir, 'registros.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l.slice(l.indexOf(' ') + 1)))
}
const motoresDosInicios = (reg) => reg.filter((r) => r.tipo === 'inicio-execucao').map((r) => r.dados.motor)
const emOrdemDePrimeiraAparicao = (v) => [...new Set(v)]

test('Dec-197 (3): `canonicalEngineList`: padrão, subconjunto, fora de ordem, repetição, vazia, inválida e desconhecida; pura e sem lançar', () => {
  const real = ['chromium', 'firefox', 'webkit']
  assert.deepEqual(canonicalEngineList(real, real), { ok: true, motores: real }, 'a lista padrão')
  assert.deepEqual(canonicalEngineList(['webkit', 'chromium'], real), { ok: true, motores: ['chromium', 'webkit'] }, 'subconjunto válido, ordenado')
  assert.deepEqual(canonicalEngineList(['webkit', 'firefox', 'chromium'], real).motores, real, 'fora de ordem')
  assert.deepEqual(canonicalEngineList(['firefox', 'firefox', 'chromium', 'firefox'], real).motores, ['chromium', 'firefox'], 'repetidos eliminados')
  assert.deepEqual(canonicalEngineList(['b', 'a', 'B'], null).motores, ['B', 'a', 'b'], 'ordem de unidades de código UTF-16, e a estrutura basta sem a lista de conhecidos')
  const entrada = ['webkit', 'chromium', 'webkit']
  canonicalEngineList(entrada, real)
  assert.deepEqual(entrada, ['webkit', 'chromium', 'webkit'], 'a lista recebida não é alterada')
  const recusa = (v, motivo, conhecidos = real) => assert.deepEqual(canonicalEngineList(v, conhecidos), { ok: false, motivo }, JSON.stringify(v))
  for (const v of [undefined, null, [], 'chromium', {}, 5]) recusa(v, 'lista-ausente-ou-vazia')
  for (const v of [[''], ['chromium', ''], [1], ['chromium', null], [undefined], [['chromium']], [{}]]) recusa(v, 'nome-de-motor-invalido')
  recusa(['chromium', 'netscape'], 'motor-desconhecido:netscape')
  recusa(['Chromium'], 'motor-desconhecido:Chromium') // sem normalizar caixa
  recusa([' chromium'], 'motor-desconhecido: chromium') // sem aparar espaços
  recusa(['e1'], 'motor-desconhecido:e1', real)
  assert.equal(canonicalEngineList(['e1'], ['e1']).ok, true, 'só os nomes informados como conhecidos passam')
})

test('Dec-197 (3): `measurementAuthorizationValue` usa a mesma canonicalização: lista fora de ordem ou repetida dá o valor da canônica; lista inválida não gera valor', () => {
  const v0 = measurementAuthorizationValue(CONFIG)
  for (const motores of [['webkit', 'firefox', 'chromium'], ['firefox', 'webkit', 'chromium', 'firefox']]) assert.equal(measurementAuthorizationValue({ ...CONFIG, motores }).sha256, v0.sha256)
  assert.notEqual(measurementAuthorizationValue({ ...CONFIG, motores: ['chromium', 'webkit'] }).sha256, v0.sha256, 'subconjunto é outra autorização')
  for (const motores of [[], [''], 'chromium', [1], undefined]) assert.deepEqual(measurementAuthorizationValue({ ...CONFIG, motores }), { ok: false, motivo: 'configuracao-invalida:motores' })
})

test('Dec-197 (3): sem `--motores` a lista é ENGINES; o comportamento dos três motores não muda e a entrada real não informa motores conhecidos', async () => {
  await comBase(async (base) => {
    const { ports, nomes } = portas()
    const real = ['chromium', 'firefox', 'webkit']
    const valor = await valorPara(base, ports, {}, real)
    const r = await executeMeasurement({ base, header: HEADER, ports, driverPath: DRIVER, repoRoots: [], env: {}, injection: FAST, autorizacaoDeMedicao: { sha256: valor } }) // sem `engines` nem `motoresConhecidos`
    assert.equal(r.codigoEfetivo, 0, JSON.stringify(r.detalhe ?? r.condicoes))
    assert.deepEqual(nomes.instalados, real)
    assert.deepEqual(nomes.verificados, real)
    const reg = registrosDe(base)
    assert.deepEqual(reg.find((x) => x.tipo === 'cabecalho').dados.motores, real)
    assert.deepEqual(emOrdemDePrimeiraAparicao(motoresDosInicios(reg)), real)
    assert.deepEqual(parseArgs(['--base', 'C:\\b']).engines, null, 'sem `--motores`, a entrada deixa o padrão')
  })
})

test('Dec-197 (3): subconjunto válido: só os motores do subconjunto são autorizados, preparados e executados, em ordem canônica', async () => {
  await comBase(async (base) => {
    const { ports, nomes } = portas()
    const valor = await valorPara(base, ports, {}, ['chromium', 'webkit'])
    const r = await executeMeasurement({ base, header: HEADER, ports, driverPath: DRIVER, engines: ['webkit', 'chromium'], repoRoots: [], env: {}, injection: FAST, autorizacaoDeMedicao: { sha256: valor } })
    assert.equal(r.codigoEfetivo, 0, JSON.stringify(r.detalhe ?? r.condicoes))
    assert.deepEqual(nomes.instalados, ['chromium', 'webkit'], 'o firefox não é preparado nem verificado')
    assert.deepEqual(nomes.verificados, ['chromium', 'webkit'])
    const reg = registrosDe(base)
    assert.deepEqual(reg.find((x) => x.tipo === 'cabecalho').dados.motores, ['chromium', 'webkit'])
    assert.deepEqual(emOrdemDePrimeiraAparicao(motoresDosInicios(reg)), ['chromium', 'webkit'])
  })
})

test('Dec-197 (3): lista fora de ordem e com repetição: autorização, preparação, execução, cabeçalho e manifesto usam a mesma lista canônica, sem execução duplicada', async () => {
  await comBase(async (base) => {
    const { ports, nomes } = portas()
    const valor = await valorPara(base, ports) // calculado para a lista canônica
    assert.equal(valor, await valorPara(base, ports, {}, ['e3', 'e1', 'e3', 'e2', 'e1']), 'a lista informada como veio dá o mesmo valor')
    const r = await mede(base, ports, { engines: ['e3', 'e1', 'e3', 'e2', 'e1'], autorizacaoDeMedicao: { sha256: valor } })
    assert.equal(r.codigoEfetivo, 0, JSON.stringify(r.detalhe ?? r.condicoes))
    assert.deepEqual(nomes.instalados, MOTORES)
    assert.deepEqual(nomes.verificados, MOTORES)
    const reg = registrosDe(base)
    assert.deepEqual(reg.find((x) => x.tipo === 'cabecalho').dados.motores, MOTORES, 'cabeçalho')
    const inicios = motoresDosInicios(reg)
    assert.deepEqual(emOrdemDePrimeiraAparicao(inicios), MOTORES, 'execução, na ordem canônica')
    const contagem = Object.fromEntries(MOTORES.map((m) => [m, inicios.filter((x) => x === m).length]))
    assert.ok(contagem.e1 > 0 && contagem.e1 === contagem.e2 && contagem.e2 === contagem.e3, `cada motor executa o mesmo protocolo uma só vez: ${JSON.stringify(contagem)}`)
    const manifesto = reg.find((x) => x.tipo === 'manifesto')
    assert.ok(manifesto, 'o manifesto foi gravado')
    const execucoes = reg.filter((x) => x.tipo === 'execucao').length
    assert.equal(manifesto.dados.contagemExecucao, execucoes, 'o manifesto conta as execuções gravadas')
    assert.equal(execucoes, inicios.length, 'cada início de execução tem a sua linha `execucao`: nenhuma execução duplicada')
  })
})

test('Dec-197 (3): a autorização calculada para outro conjunto de motores é recusada; a calculada para o mesmo conjunto, em qualquer ordem, vale', async () => {
  await comBase(async (base) => {
    const { ports } = portas()
    const doSubconjunto = await valorPara(base, ports, {}, ['e1', 'e2'])
    const r = await mede(base, ports, { engines: ['e3', 'e2', 'e1'], autorizacaoDeMedicao: { sha256: doSubconjunto } })
    naoIniciada(r, 'autorizacao-de-medicao', 'autorizacao-de-medicao-divergente')
    const r2 = await mede(base, ports, { engines: ['e2', 'e1'], autorizacaoDeMedicao: { sha256: await valorPara(base, ports, {}, ['e1', 'e2']) } })
    assert.equal(r2.codigoEfetivo, 0)
  })
})

test('Dec-197 (3): lista de motores vazia, inválida ou desconhecida: "não iniciada" (40), nada criado e nenhuma operação no sistema', async () => {
  await comBase(async (base) => {
    const casos = [
      ['vazia', [], 'lista-ausente-ou-vazia'],
      ['texto em vez de arranjo', 'e1', 'lista-ausente-ou-vazia'],
      ['nome vazio', ['e1', ''], 'nome-de-motor-invalido'],
      ['nome que não é texto', ['e1', 7], 'nome-de-motor-invalido'],
      ['motor desconhecido', ['e1', 'netscape'], 'motor-desconhecido:netscape'],
    ]
    for (const [nome, engines, motivo] of casos) {
      const { ports, chamadas, nomes } = portas()
      const r = await mede(base, ports, { engines, autorizacaoDeMedicao: { sha256: '1'.repeat(64) } })
      naoIniciada(r, 'motores-invalidos', motivo)
      assert.deepEqual(readdirSync(base), [], nome)
      assert.deepEqual(chamadas, { guardas: 0, inspecao: 0, repositorio: 0, instalador: 0 }, `${nome}: antes de qualquer operação`)
      assert.deepEqual(nomes, { instalados: [], verificados: [] }, nome)
    }
    // sem a injeção de motores falsos, só os três motores reais são conhecidos (a entrada real nunca injeta)
    const { ports, chamadas } = portas()
    const r = await executeMeasurement({ base, header: HEADER, ports, driverPath: DRIVER, engines: ['e1', 'e2', 'e3'], repoRoots: [], env: {}, injection: FAST, autorizacaoDeMedicao: { sha256: '1'.repeat(64) } })
    naoIniciada(r, 'motores-invalidos', 'motor-desconhecido:e1')
    assert.equal(chamadas.guardas + chamadas.inspecao + chamadas.instalador, 0)
    // a CLI: `--motores ''` dá um nome vazio e `--motores` sem valor dá um nome que não existe; ambos são recusados; sem `--motores` vale o padrão
    assert.deepEqual(parseArgs(['--base', 'C:\\b', '--motores', '']).engines, [''])
    assert.equal(canonicalEngineList(parseArgs(['--base', 'C:\\b', '--motores', '']).engines, ['chromium']).ok, false)
    assert.equal(canonicalEngineList(parseArgs(['--base', 'C:\\b', '--motores']).engines, ['chromium', 'firefox', 'webkit']).ok, false)
  })
})

// ---------- Dec-197: a porta `repositorio` normalizada nos dois pontos de conferência
const REPO_OK = { commit: COMMIT, limpa: true, alteracoes: [] }
const RETORNOS_INVALIDOS = [['null', null], ['undefined', undefined], ['número', 5], ['texto', 'limpa'], ['booleano', true], ['arranjo', [REPO_OK]], ['função', () => () => REPO_OK]]
const INCOMPLETOS = [
  ['objeto vazio', {}, 'arvore-de-trabalho-nao-limpa'],
  ['sem `commit`', { limpa: true }, 'commit-diferente-do-cabecalho'],
  ['sem `limpa`', { commit: COMMIT }, 'arvore-de-trabalho-nao-limpa'],
  ['`limpa` que não é booleano', { commit: COMMIT, limpa: 'true' }, 'arvore-de-trabalho-nao-limpa'],
  ['`commit` que não é texto', { commit: 7, limpa: true }, 'commit-diferente-do-cabecalho'],
]

test('Dec-197 (repositório), 1.º ponto: retorno inválido é repositório não verificável (40), objeto incompleto é recusado pelos campos, sem TypeError, e nada é criado', async () => {
  await comBase(async (base) => {
    const aut = { sha256: await valorPara(base, portas().ports) }
    for (const [nome, valor] of RETORNOS_INVALIDOS) {
      const { ports, chamadas } = portas({ repo: () => valor })
      const r = await mede(base, ports, { autorizacaoDeMedicao: aut })
      naoIniciada(r, 'autorizacao-de-medicao', 'autorizacao-de-medicao-indisponivel:repositorio-nao-verificavel')
      assert.deepEqual(readdirSync(base), [], nome)
      assert.equal(chamadas.instalador, 0, nome)
    }
    for (const [nome, valor, motivo] of INCOMPLETOS) {
      const r = await mede(base, portas({ repo: () => valor }).ports, { autorizacaoDeMedicao: aut })
      naoIniciada(r, 'autorizacao-de-medicao', `autorizacao-de-medicao-indisponivel:${motivo}`)
      assert.deepEqual(readdirSync(base), [], nome)
    }
    // retorno válido: segue
    assert.equal((await mede(base, portas().ports, { autorizacaoDeMedicao: aut })).codigoEfetivo, 0)
  })
})

test('Dec-197 (repositório), 1.º ponto: a exceção lançada pela porta mantém a classificação existente: erro do próprio teste (50), "não iniciada", sem arquivos', async () => {
  await comBase(async (base) => {
    const aut = { sha256: await valorPara(base, portas().ports) }
    const { ports, chamadas } = portas({ repo: () => { throw new Error('git sumiu') } })
    const r = await mede(base, ports, { autorizacaoDeMedicao: aut })
    assert.deepEqual([r.codigoEfetivo, r.estado, r.semArquivos], [50, 'nao-iniciada', true])
    assert.deepEqual(readdirSync(base), [])
    assert.equal(chamadas.instalador, 0)
  })
})

test('Dec-197 (repositório), 2.º ponto (antes da primeira execução): retorno inválido ou incompleto interrompe como "não iniciada" (40, preparação), sem TypeError e sem execução', async () => {
  const depoisDoPrimeiro = (valor) => (n) => (n >= 2 ? valor : REPO_OK)
  await comBase(async (base) => {
    const casos = [...RETORNOS_INVALIDOS.map(([nome, v]) => [nome, v]), ...INCOMPLETOS.map(([nome, v]) => [nome, v])]
    for (const [nome, valor] of casos) {
      const antes = readdirSync(base)
      const { ports, chamadas, nomes } = portas({ repo: depoisDoPrimeiro(valor) })
      const aut = { sha256: await valorPara(base, ports) }
      const r = await mede(base, ports, { autorizacaoDeMedicao: aut })
      assert.deepEqual([r.codigoEfetivo, r.estado, r.causa], [40, 'nao-iniciada', 'preparacao'], nome)
      assert.ok(r.relatorio.apresentarAoIsrael.some((a) => String(a.detalhe).includes('repositorio:alterado-depois-da-autorizacao')), nome)
      assert.equal(chamadas.repositorio, 2, `${nome}: uma conferência antes de criar e outra antes da primeira execução`)
      assert.deepEqual(nomes.instalados, MOTORES, `${nome}: a preparação já tinha terminado`)
      const novos = readdirSync(base).filter((d) => !antes.includes(d))
      assert.equal(novos.length, 1, `${nome}: só o diretório da própria medição interrompida, como em qualquer interrupção na preparação`)
      const reg = registrosDe(base)
      assert.equal(reg.some((x) => x.tipo === 'inicio-execucao' || x.tipo === 'execucao'), false, `${nome}: nenhuma execução começou`)
      assert.ok(reg.some((x) => x.tipo === 'manifesto'), `${nome}: o manifesto fecha o arquivo`)
    }
  })
})

test('Dec-197 (repositório), 2.º ponto: a exceção lançada pela porta mantém a classificação existente: "não iniciada" (40, preparação)', async () => {
  await comBase(async (base) => {
    const { ports, chamadas } = portas({ repo: (n) => { if (n >= 2) throw new Error('git sumiu'); return REPO_OK } })
    const r = await mede(base, ports, { autorizacaoDeMedicao: { sha256: await valorPara(base, ports) } })
    assert.deepEqual([r.codigoEfetivo, r.estado, r.causa], [40, 'nao-iniciada', 'preparacao'])
    assert.equal(chamadas.repositorio, 2)
  })
})
