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
import { classifyWriteFailure, errorToData } from './persistencia.mjs'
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
  const nao = (causa, detalhe, extra = {}) => ({ codigoEfetivo: decideExitCode({ erroDoTeste: extra.erroDoTeste === true || extra.classificacao?.classe === 'E', naoIniciada: true, relatorio: 'nao-tentado', persistenciaConfirmada: false, completa: false }).codigoEfetivo, estado: 'nao-iniciada', causa, detalhe, semArquivos: true, ...extra })

  // 0. plataforma (Dec-189 (1)): só Windows; nada é criado
  if (header.plataforma !== 'win32') return nao('plataforma-nao-suportada', String(header.plataforma))

  // 1. guardas (Dec-194 (1), Dec-195 (1)): sem criar nada
  // Uma exceção inesperada do código do teste ANTES de qualquer criação (guardas, inspeção, autorização) é erro do próprio teste (50), "não iniciada",
  // sem arquivos: nada existe para ter manifesto ou relatório (Dec-192, D1). Falhas operacionais voltam como dados e seguem nos seus códigos.
  const antes = (fase, e) => nao('excecao-inesperada', String(e?.message ?? e), { erroDoTeste: true, falha: { fase, erro: errorToData(e) } })
  let guard
  try {
    guard = await checkBase({ base, env, repoRoots, ports: ports.guardas ?? realPorts, ...(minFreeBytes !== undefined ? { minFreeBytes } : {}) })
  } catch (e) {
    return antes('guardas', e)
  }
  if (!guard.ok) return nao('guarda-da-base', guard.falhas)

  const exclusoes = [process.pid, process.ppid, header.controlador?.pid].filter(Boolean) // o próprio processo, o lançador e o controlador (Dec-194 (10))

  // 2. inspeção inicial refeita e comparada com a autorizada (passos 4 e 5), sem criar arquivo
  let insp, aut
  try {
    insp = await inspect({ base, ports: ports.inspecao, excluidos: exclusoes, playwrightBrowsersDir: ports.playwrightBrowsersDir ?? null })
    const outras = (insp.medicoes ?? []).map((m) => ({ autorizacao: m.autorizacaoDoCabecalho ?? null, id: m.id }))
    aut = checkAuthorization({ atual: insp, autorizacao, cabecalhosDeOutrasMedicoes: ports.cabecalhosDeOutrasMedicoes ? await ports.cabecalhosDeOutrasMedicoes() : outras })
  } catch (e) {
    return antes('inspecao-previa', e)
  }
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
    await (injection.mkdirFn ?? mkdir)(dir) // sem `recursive`: EEXIST se já existir (`mkdirFn`: gancho de teste)
  } catch (e) {
    // fase N (Anexo B, parte A): a recusa de existência (A3 e A4) e as causas externas (A6 a A8) são "não iniciada" (40); a classe E, se houver, é 50
    let classificacao = null
    try {
      classificacao = classifyWriteFailure({ fase: 'N', falha: { tipo: 'erro', operacao: 'open', error: e } })
    } catch { /* sem classificação: fica indeterminada e "não iniciada" */ }
    return nao('criacao-do-diretorio', String(e?.message ?? e), { id, classificacao, falha: { tipo: 'erro', operacao: 'open', error: errorToData(e) } })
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

  const excecoes = []
  // Dec-194 (6m), Anexo A passo 17: as ocorrências posteriores ao fechamento dos arquivos de registros vão ao resumo do `stderr`
  // (linhas JSON na ordem em que ocorrem; só informam, não alteram o código, que vem do Anexo D)
  const posterior = (origem, dado) => { stderr.push(`OCORRENCIA_POSTERIOR ${JSON.stringify({ origem, ...dado })}\n`) }
  const inesperada = (fase, e) => {
    const reg = { fase, detalhe: String(e?.message ?? e), erro: errorToData(e) }
    posterior('excecao-inesperada', { fase, detalhe: reg.detalhe })
    if (resultado.fatos.erroDoTeste === null) resultado.fatos.erroDoTeste = reg
    else excecoes.push(reg)
    return reg
  }

  // 5. a persistência: releitura do disco contra a memória (Dec-194 (5)). Uma exceção da verificação NÃO confirma a persistência (50, sem afirmar nada)
  let persistencia
  if (resultado.estado === 'nao-iniciada' && resultado.fase === 'N') persistencia = { estado: 'nao-confirmada', motivos: ['cabecalho-nao-confirmado'] }
  else if (writer.failed || !resultado.manifesto?.ok) persistencia = { estado: 'nao-confirmada', motivos: [writer.failed ? 'falha-de-persistencia' : 'manifesto-nao-gravado'] }
  else {
    let disk
    try { disk = await (ports.readFile ?? readFile)(join(dir, 'registros.jsonl'), 'utf8') } catch { disk = undefined }
    try {
      persistencia = persistenceDimension({ diskText: disk, memoryLines: writer.confirmed, verify: injection.verifyFn ?? verifyPersistence }) // `verifyFn`: gancho de teste
    } catch (e) {
      inesperada('verificacao-da-persistencia', e)
      persistencia = { estado: 'nao-confirmada', motivos: ['excecao-inesperada'] }
    }
  }

  // 6. o relatório (depois do manifesto) e a sua finalização por `link`. Uma exceção INESPERADA do código do teste aqui (montagem do relatório,
  // serialização, finalização) é erro do próprio teste (50), com o erro original preservado; o relatório de emergência diz o que se sabe e nada
  // mais, e a exceção secundária de uma recuperação nunca substitui a original (D1). Falhas operacionais continuam voltando como dados.
  if (resultado.fatos.fechamentoDoWriter?.ok === false) posterior('fechamento-do-arquivo-de-registros', { detalhe: String(resultado.fatos.fechamentoDoWriter.falha?.message ?? 'falha ao fechar') })
  const fechamentoFalhou = resultado.fatos.fechamentoDoWriter?.ok === false // D2: o fechamento não confirmado impede o 0 e o 10 (código 20)
  let rel
  try {
    rel = buildFinalReport({ resultado, persistencia, identificacao: { id, ...header } })
  } catch (e) {
    const orig = inesperada('relatorio-final', e)
    rel = { versao: 1, escopo: 'etapa-8c', emergencia: true, identificacao: { id, ...header }, estadoOperacional: resultado.estado, causa: resultado.causa ?? null, estadoGeral: 'bloqueada', completa: false, aprovada: false, persistenciaDosRegistros: { estado: persistencia.estado === 'confirmada' ? 'confirmada' : 'nao-confirmada', detalhe: persistencia, falha: resultado.fatos.falhaDePersistencia ?? null, fechamentoDoEscritor: resultado.fatos.fechamentoDoWriter ?? null }, erroDoProprioTeste: resultado.fatos.erroDoTeste, excecoesInesperadas: [...resultado.fatos.excecoesInesperadas, ...excecoes], observacao: `o relatório completo não pôde ser montado: ${orig.detalhe}` }
  }
  let arquivo = { estado: 'nao-tentado', motivo: 'sem-diretorio-da-medicao' }
  if (!(resultado.estado === 'nao-iniciada' && resultado.fase === 'N')) {
    try {
      const { texto } = serializeReport(rel)
      arquivo = await finalizeReport({ dir, id, finalName: `relatorio.${id}.json`, content: texto, ...(ports.ntfsCheck ? { ntfsCheck: ports.ntfsCheck } : {}), ...(injection.finalizeOptions ?? {}) })
    } catch (e) {
      inesperada('finalizacao-do-relatorio', e)
      arquivo = { estado: 'excecao', motivo: 'excecao-inesperada' }
    }
  }
  for (const o of arquivo.ocorrencias ?? []) posterior('relatorio-em-arquivo', o)
  rel.arquivoDoRelatorio = { estado: arquivo.estado, caminho: arquivo.final ?? null, sha256: arquivo.sha256Esperado ?? null, ocorrencias: arquivo.ocorrencias ?? [] }

  // 7. o código (Anexo D)
  let cod
  try {
    cod = (injection.decideFn ?? decideExitCode)({ erroDoTeste: resultado.fatos.erroDoTeste !== null, naoIniciada: resultado.estado === 'nao-iniciada', relatorio: arquivo.estado, persistenciaConfirmada: persistencia.estado === 'confirmada' && !fechamentoFalhou, completa: rel.completa })
  } catch (e) {
    inesperada('codigo-de-saida', e) // o 50 é o código de maior precedência: nenhum mais importante é sobrescrito
    cod = { codigoEfetivo: 50, condicoes: ['erro-do-proprio-teste'], condicaoDecisiva: 'excecao-ao-decidir-o-codigo' }
  }
  return { ...cod, excecoesInesperadas: excecoes, estado: resultado.estado, causa: resultado.causa, id, dir, relatorio: rel, arquivo, persistencia, resultado, stderr }
}
