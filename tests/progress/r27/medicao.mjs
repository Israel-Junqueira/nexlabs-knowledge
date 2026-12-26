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
import { inspect, canonicalEngineList, checkAuthorization, checkReinspection, checkMeasurementAuthorization, isMeasurementAuthorizationFormat, measurementAuthorizationValue } from './inspecao.mjs'
import { ENGINES, runPreparation } from './preparacao.mjs'
import { profilePaths } from './perfis.mjs'

export const MEDICAO_VERSAO = 1

/**
 * Dec-197: o retorno da porta `repositorio` normalizado. Objeto (não nulo, não arranjo): usado como veio, mesmo incompleto (a conferência o recusa pelos campos).
 * `null`, `undefined` ou qualquer outro tipo: repositório NÃO VERIFICÁVEL (`null`). A exceção lançada pela porta NÃO é tratada aqui: cada ponto de conferência
 * mantém a sua classificação (antes de criar: erro do próprio teste, 50; imediatamente antes da primeira execução: recusa "não iniciada", 40).
 */
async function lerRepositorio(ports) {
  if (typeof ports.repositorio !== 'function') return null
  const r = await ports.repositorio()
  return r !== null && typeof r === 'object' && !Array.isArray(r) ? r : null
}

/**
 * @param {object} o
 * @param {string} o.base @param {object} o.header `{ commit, versaoDoTeste, plataforma, controlador: {pid, criadoEm}, iniciadoEmMs }`
 * @param {object} o.ports `{ guardas, inspecao: { listProcesses, pidAlive }, installer, verifier, fsp?, ntfsCheck?, now? }`
 * @param {string} o.driverPath @param {string[]} [o.engines] @param {{sha256: string}|null} [o.autorizacao] a autorização dos PROCESSOS (Dec-194 (10))
 * @param {{sha256: string}|null} [o.autorizacaoDeMedicao] a autorização da MEDIÇÃO (Dec-197): exigida SEMPRE; `ports.repositorio` devolve `{ commit, limpa, alteracoes }` ao vivo
 * @param {object} [o.injection] ganchos de teste: `runExec`, `makeCleanup`, `makeExecution`, `removeFn`, `createProfileFn`, `limits`, `cleanupLimits`, `finalizeOptions`, `writerFs`
 */
export async function executeMeasurement({ base, header, ports, driverPath, engines, autorizacao = null, autorizacaoDeMedicao = null, repoRoots = [], env = process.env, minFreeBytes, injection = {}, workerPath }) {
  const stderr = []
  const nao = (causa, detalhe, extra = {}) => ({ codigoEfetivo: decideExitCode({ erroDoTeste: extra.erroDoTeste === true || extra.classificacao?.classe === 'E', naoIniciada: true, relatorio: 'nao-tentado', persistenciaConfirmada: false, completa: false }).codigoEfetivo, estado: 'nao-iniciada', causa, detalhe, semArquivos: true, ...extra })

  // 0. plataforma (Dec-189 (1)): só Windows; nada é criado
  if (header.plataforma !== 'win32') return nao('plataforma-nao-suportada', String(header.plataforma))

  // 0b. Dec-197 (6): a autorização de MEDIÇÃO é exigida sempre, antes de qualquer operação no sistema de arquivos (presença e formato); a igualdade vem depois da reinspeção
  const fornecidaDeMedicao = autorizacaoDeMedicao?.sha256 ?? null
  if (fornecidaDeMedicao === null || fornecidaDeMedicao === '') return nao('sem-autorizacao-de-medicao', 'toda medição exige a autorização expressa do Israel (Dec-197)')
  if (!isMeasurementAuthorizationFormat(fornecidaDeMedicao)) return nao('autorizacao-de-medicao-malformada', 'o valor deve ter 64 hexadecimais minúsculos (Dec-197)')

  // 0c. Dec-197 (3): a lista de motores é canonicalizada UMA vez, sem E/S, e é ESSA lista que a autorização vincula, que a preparação prepara e verifica, e que a
  // execução, o cabeçalho e o manifesto usam. Lista ausente (padrão: ENGINES), vazia ou com nome inválido ou desconhecido: "não iniciada" (40), sem arquivos.
  // `injection.motoresConhecidos` (gancho de teste, nunca informado pela entrada) permite nomes de motores falsos.
  const listaDeMotores = canonicalEngineList(engines ?? ENGINES, injection.motoresConhecidos ?? ENGINES)
  if (!listaDeMotores.ok) return nao('motores-invalidos', listaDeMotores.motivo)
  const motoresCanonicos = listaDeMotores.motores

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

  // 2b. Dec-197 (6): o ÚNICO ponto de igualdade, depois da reinspeção e antes da criação de qualquer arquivo. O repositório é conferido AO VIVO (commit legível e
  // árvore limpa, com alterações staged, unstaged e não rastreadas) e deve ser o mesmo commit do cabeçalho; sem a porta, não há como verificar e a medição não começa.
  let repo, esperadoDeMedicao, autMedicao
  try {
    repo = await lerRepositorio(ports)
    const repoOk = repo !== null && repo.limpa === true && typeof repo.commit === 'string' && repo.commit === header.commit
    esperadoDeMedicao = repoOk
      ? measurementAuthorizationValue({ base, commit: repo.commit, arvoreLimpa: true, versaoDoTeste: header.versaoDoTeste, motores: motoresCanonicos, inspecaoSha256: insp.sha256, medicoesExistentes: (insp.medicoes ?? []).map((m) => m.id) })
      : { ok: false, motivo: repo === null ? 'repositorio-nao-verificavel' : repo.limpa !== true ? 'arvore-de-trabalho-nao-limpa' : 'commit-diferente-do-cabecalho' }
    const outrasDeMedicao = ports.cabecalhosDeOutrasMedicoes ? await ports.cabecalhosDeOutrasMedicoes() : (insp.medicoes ?? []).map((m) => ({ autorizacaoDeMedicao: m.autorizacaoDeMedicaoDoCabecalho ?? null, id: m.id }))
    autMedicao = checkMeasurementAuthorization({ esperado: esperadoDeMedicao, fornecido: autorizacaoDeMedicao, outras: outrasDeMedicao })
  } catch (e) {
    return antes('autorizacao-de-medicao', e)
  }
  if (!autMedicao.ok) return nao('autorizacao-de-medicao', autMedicao.motivo, { inspecaoSha256: insp.sha256 ?? null })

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
  const cabecalho = { ...header, autorizacao: autorizacao ? { sha256: autorizacao.sha256 } : null, autorizacaoDeMedicao: { sha256: fornecidaDeMedicao }, arvoreLimpa: true, inspecaoSha256: insp.sha256 }
  const prepare = async () => {
    const p = await runPreparation({ engines: motoresCanonicos, installer: ports.installer, verifier: ports.verifier, writer })
    if (p.status !== 'aprovada') return p
    const re = await inspect({ base, ports: ports.inspecao, excluidos: exclusoes, playwrightBrowsersDir: ports.playwrightBrowsersDir ?? null })
    const rr = checkReinspection(re)
    if (!rr.ok) return { ...p, status: 'reprovada', causa: 'preparacao', reinspecao: rr, apresentarAoIsrael: [...(p.apresentarAoIsrael ?? []), `reinspecao:${rr.motivo}`] }
    // Dec-197 (1.1 do Israel): o commit e a árvore limpa são conferidos de novo imediatamente antes da primeira execução; a mudança interrompe como "não iniciada"
    let r2
    try { r2 = await lerRepositorio(ports) } catch { r2 = null }
    if (!(r2 !== null && r2.limpa === true && r2.commit === header.commit)) return { ...p, status: 'reprovada', causa: 'preparacao', repositorio: r2 ?? null, apresentarAoIsrael: [...(p.apresentarAoIsrael ?? []), 'repositorio:alterado-depois-da-autorizacao'] }
    return p
  }
  const resultado = await runMeasurement({ base, id, writer, fsp: ports.fsp ?? (await import('node:fs/promises')), header: cabecalho, prepare, driverPath, workerPath, engines: motoresCanonicos, ...(injection.runExec ? { runExec: injection.runExec } : {}), ...(injection.makeCleanup ? { makeCleanup: injection.makeCleanup } : {}), ...(injection.makeExecution ? { makeExecution: injection.makeExecution } : {}), ...(injection.removeFn ? { removeFn: injection.removeFn } : {}), ...(injection.createProfileFn ? { createProfileFn: injection.createProfileFn } : {}), ...(injection.limits ? { limits: injection.limits } : {}), ...(injection.cleanupLimits ? { cleanupLimits: injection.cleanupLimits } : {}) })

  const excecoes = []
  // Dec-194 (6m), Anexo A passo 17: as ocorrências posteriores ao fechamento dos arquivos de registros vão ao resumo do `stderr`
  // (linhas JSON na ordem em que ocorrem; só informam, não alteram o código, que vem do Anexo D). A falha de fechamento do arquivo de registros
  // é uma delas: falha operacional independente da persistência (Dec-194 (5): manifesto, releitura e consolidado), que não produz o 20 sozinha.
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
    cod = (injection.decideFn ?? decideExitCode)({ erroDoTeste: resultado.fatos.erroDoTeste !== null, naoIniciada: resultado.estado === 'nao-iniciada', relatorio: arquivo.estado, persistenciaConfirmada: persistencia.estado === 'confirmada', completa: rel.completa })
  } catch (e) {
    inesperada('codigo-de-saida', e) // o 50 é o código de maior precedência: nenhum mais importante é sobrescrito
    cod = { codigoEfetivo: 50, condicoes: ['erro-do-proprio-teste'], condicaoDecisiva: 'excecao-ao-decidir-o-codigo' }
  }
  return { ...cod, excecoesInesperadas: excecoes, estado: resultado.estado, causa: resultado.causa, id, dir, relatorio: rel, arquivo, persistencia, resultado, stderr }
}
