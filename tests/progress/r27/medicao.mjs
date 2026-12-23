// 5.1b, etapa 8c: a MEDIÇÃO de ponta a ponta, do lado do controlador (Anexo A, passos 3 a 15). Compõe os módulos da 8c; todas as portas
// (guardas, inspeção, instalador, verificador, sistema de arquivos, relatório) são INJETÁVEIS, de modo que a integração (CV-9) roda com
// driver falso em diretório temporário. NÃO executa a medição oficial: quem a dispara é a etapa 9, com autorização.
// Nunca lança exceção por falha de E/S. Devolve o código efetivo que o controlador informará ao lançador (o oficial é o do lançador).
import { mkdir, readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { createWriter, verifyPersistence } from './persistencia.mjs'
import { runMeasurement } from './orquestrador.mjs'
import { buildFinalReport, serializeReport, persistenceDimension } from './relatorio-final.mjs'
import { finalizeReport } from './arquivo-relatorio.mjs'
import { decideExitCode } from './codigos.mjs'
import { checkBase, generateIdentifier, realPorts } from './guardas.mjs'
import { inspect, checkAuthorization, checkReinspection } from './inspecao.mjs'
import { runPreparation } from './preparacao.mjs'
import { profilePaths } from './perfis.mjs'

export const MEDICAO_VERSAO = 1

/**
 * @param {object} o
 * @param {string} o.base @param {object} o.header `{ commit, versaoDoTeste, plataforma, controlador: {pid, criadoEm}, iniciadoEmMs }`
 * @param {object} o.ports `{ guardas, inspecao: { listProcesses, pidAlive }, installer, verifier, fsp?, ntfsCheck?, now? }`
 * @param {string} o.driverPath @param {string[]} [o.engines] @param {{sha256: string}|null} [o.autorizacao]
 * @param {object} [o.injection] ganchos de teste: `runExec`, `makeCleanup`, `makeExecution`, `removeFn`, `createProfileFn`, `limits`, `cleanupLimits`, `finalizeOptions`, `writerFs`
 */
export async function executeMeasurement({ base, header, ports, driverPath, engines, autorizacao = null, repoRoots = [], env = process.env, minFreeBytes, injection = {}, workerPath }) {
  const stderr = []
  const nao = (causa, detalhe, extra = {}) => ({ codigoEfetivo: decideExitCode({ erroDoTeste: false, naoIniciada: true, relatorio: 'nao-tentado', persistenciaConfirmada: false, completa: false }).codigoEfetivo, estado: 'nao-iniciada', causa, detalhe, semArquivos: true, ...extra })

  // 0. plataforma (Dec-189 (1)): só Windows; nada é criado
  if (header.plataforma !== 'win32') return nao('plataforma-nao-suportada', String(header.plataforma))

  // 1. guardas (Dec-194 (1), Dec-195 (1)): sem criar nada
  const guard = await checkBase({ base, env, repoRoots, ports: ports.guardas ?? realPorts, ...(minFreeBytes !== undefined ? { minFreeBytes } : {}) })
  if (!guard.ok) return nao('guarda-da-base', guard.falhas)

  const exclusoes = [process.pid, process.ppid, header.controlador?.pid].filter(Boolean) // o próprio processo, o lançador e o controlador (Dec-194 (10))

  // 2. inspeção inicial refeita e comparada com a autorizada (passos 4 e 5), sem criar arquivo
  const insp = await inspect({ base, ports: ports.inspecao, excluidos: exclusoes, playwrightBrowsersDir: ports.playwrightBrowsersDir ?? null })
  const outras = (insp.medicoes ?? []).map((m) => ({ autorizacao: m.autorizacaoDoCabecalho ?? null, id: m.id }))
  const aut = checkAuthorization({ atual: insp, autorizacao, cabecalhosDeOutrasMedicoes: ports.cabecalhosDeOutrasMedicoes ? await ports.cabecalhosDeOutrasMedicoes() : outras })
  if (!aut.ok) return nao('inspecao-previa', aut.motivo, { inspecaoSha256: insp.sha256 ?? null })

  // 3. identificador sem repetição (V4) e criação única do diretório e do arquivo (V3)
  let existentes = new Set()
  try { existentes = new Set(await readdir(base)) } catch { /* a guarda já exigiu o diretório */ }
  let id
  try {
    id = ports.id ?? generateIdentifier({ now: ports.now ? ports.now() : new Date(), ...(ports.random ? { random: ports.random } : {}), exists: (x) => existentes.has(x) })
  } catch (e) {
    return nao('identificador', String(e?.message ?? e))
  }
  // prefixo do perfil (Dec-195 (2)): verificado antes do cabeçalho, com o pior nome (execução e verificação)
  try {
    for (const nome of ['x'.repeat(23), 'V-webkit']) profilePaths({ base, id, nome })
  } catch (e) {
    return nao('prefixo-do-perfil', String(e?.message ?? e), { id })
  }
  const dir = join(base, id)
  try {
    await mkdir(dir) // sem `recursive`: EEXIST se já existir
  } catch (e) {
    return nao('criacao-do-diretorio', String(e?.message ?? e), { id })
  }
  const writer = createWriter({ path: join(dir, 'registros.jsonl'), ...(injection.writerFs ? { fsApi: injection.writerFs } : {}) })

  // 4. a medição (cabeçalho, preparação, reinspeção imediatamente antes da primeira execução, execuções, manifesto)
  const cabecalho = { ...header, autorizacao: autorizacao ? { sha256: autorizacao.sha256 } : null, inspecaoSha256: insp.sha256 }
  const prepare = async () => {
    const p = await runPreparation({ installer: ports.installer, verifier: ports.verifier, writer })
    if (p.status !== 'aprovada') return p
    const re = await inspect({ base, ports: ports.inspecao, excluidos: exclusoes, playwrightBrowsersDir: ports.playwrightBrowsersDir ?? null })
    const rr = checkReinspection(re)
    if (!rr.ok) return { ...p, status: 'reprovada', causa: 'preparacao', reinspecao: rr, apresentarAoIsrael: [...(p.apresentarAoIsrael ?? []), `reinspecao:${rr.motivo}`] }
    return p
  }
  const resultado = await runMeasurement({ base, id, writer, fsp: ports.fsp ?? (await import('node:fs/promises')), header: cabecalho, prepare, driverPath, workerPath, engines, ...(injection.runExec ? { runExec: injection.runExec } : {}), ...(injection.makeCleanup ? { makeCleanup: injection.makeCleanup } : {}), ...(injection.makeExecution ? { makeExecution: injection.makeExecution } : {}), ...(injection.removeFn ? { removeFn: injection.removeFn } : {}), ...(injection.createProfileFn ? { createProfileFn: injection.createProfileFn } : {}), ...(injection.limits ? { limits: injection.limits } : {}), ...(injection.cleanupLimits ? { cleanupLimits: injection.cleanupLimits } : {}) })

  // 5. a persistência: releitura do disco contra a memória (Dec-194 (5))
  let persistencia
  if (resultado.estado === 'nao-iniciada' && resultado.fase === 'N') persistencia = { estado: 'nao-confirmada', motivos: ['cabecalho-nao-confirmado'] }
  else if (writer.failed || !resultado.manifesto?.ok) persistencia = { estado: 'nao-confirmada', motivos: [writer.failed ? 'falha-de-persistencia' : 'manifesto-nao-gravado'] }
  else {
    let disk
    try { disk = await (ports.readFile ?? readFile)(join(dir, 'registros.jsonl'), 'utf8') } catch { disk = undefined }
    persistencia = persistenceDimension({ diskText: disk, memoryLines: writer.confirmed, verify: verifyPersistence })
  }

  // 6. o relatório (depois do manifesto) e a sua finalização por `link`
  const rel = buildFinalReport({ resultado, persistencia, identificacao: { id, ...header } })
  let arquivo = { estado: 'nao-tentado', motivo: 'sem-diretorio-da-medicao' }
  if (!(resultado.estado === 'nao-iniciada' && resultado.fase === 'N')) {
    const { texto } = serializeReport(rel)
    arquivo = await finalizeReport({ dir, id, finalName: `relatorio.${id}.json`, content: texto, ...(ports.ntfsCheck ? { ntfsCheck: ports.ntfsCheck } : {}), ...(injection.finalizeOptions ?? {}) })
  }
  rel.arquivoDoRelatorio = { estado: arquivo.estado, caminho: arquivo.final ?? null, sha256: arquivo.sha256Esperado ?? null, ocorrencias: arquivo.ocorrencias ?? [] }

  // 7. o código (Anexo D)
  const cod = decideExitCode({ erroDoTeste: resultado.fatos.erroDoTeste !== null, naoIniciada: resultado.estado === 'nao-iniciada', relatorio: arquivo.estado, persistenciaConfirmada: persistencia.estado === 'confirmada', completa: rel.completa })
  return { ...cod, estado: resultado.estado, causa: resultado.causa, id, dir, relatorio: rel, arquivo, persistencia, resultado, stderr }
}
