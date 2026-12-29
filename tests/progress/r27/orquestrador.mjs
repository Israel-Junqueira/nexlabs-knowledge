// 5.1b, etapa 8c, bloco (c): o ORQUESTRADOR da medição (Anexo A, passos 3 a 15; Dec-153, Dec-154, Dec-155, Dec-161, Dec-172, Dec-194, Dec-195, Dec-196).
//
// Cumpre a sequência: cabeçalho confirmado (fase N) → preparação (Dec-196 (4)) → por motor, por unidade, por execução: perfil exclusivo,
// `inicio-execucao`, execução (`runExecution`), limpeza obrigatória em `finally` (Dec-154, Dec-196 (3)), cálculo dos eventos, contabilização
// posterior (Dec-194 (2)), linha `execucao`, remoção do perfil (Dec-195) e decisão da política (D1, D2, Dec-155, Dec-161, Dec-172)
// → manifesto. NUNCA lança exceção por falha de E/S; devolve os fatos. Não decide o código de saída (isso é do lançador, Anexo D).
//
// A persistência é a única fonte do "confirmado"; o que não foi confirmado fica na memória, marcado "não persistido" (Dec-194 (4)): a execução cuja
// linha `execucao` falhou NÃO entra em `unidades` (só as confirmadas contam), mas os seus eventos, a classe e a limpeza ficam em
// `fatos.naoPersistidas`, e o relatório apresenta os bloqueios que ela acionaria como "não persistidos" (relatorio-final.mjs). Toda falha de
// persistência é convertida em dado puro e classificada (Anexo B, parte A) no ponto em que ocorre. A geração dos textos é uma só, antes da
// primeira execução (Dec-191, Anexo A passo 9), e a sua falha é erro do próprio teste (Dec-122, Dec-129). O escritor é fechado em todos os caminhos.
import { runExecution as realRunExecution } from './execucao.mjs'
import { computeEvents } from './eventos.mjs'
import { classifyExecution } from './classes.mjs'
import { Execution } from './controlador.mjs'
import { createCleanup } from './encerramento.mjs'
import { generateTexts, LONG_SIZES } from './textos.mjs'
import { buildManifestData, classifyWriteFailure, errorToData, failureToData } from './persistencia.mjs'
import { createProfile, idText, profilePaths, removeProfile } from './perfis.mjs'
import { MAX_EXECUCOES, decideAfterExecution, executionFacts, firstUnit, interruptionForReport } from './politica.mjs'
import { ENGINES } from './preparacao.mjs'
import { LIFE_LIMITS, CLEANUP_LIMITS } from './limites.mjs'

export const ORQUESTRADOR_VERSAO = 1
const TEXTOS_ESPERADOS = Object.freeze(Array.from({ length: 31 }, (_, i) => `T${String(i + 1).padStart(2, '0')}`))
const msg = (e) => String(e?.message ?? e)
const sizeText = (t) => (t === null ? 'sem' : String(t))
export const profileName = (motor, texto, tamanho, numero) => `${motor}-${texto}-${sizeText(tamanho)}-E${numero}`

/** Os fatos que o lançador usa para o código de saída (Anexo D) e o relatório. */
function newFacts() {
  return { falhaDePersistencia: null, naoPersistidas: [], excecoesInesperadas: [], fechamentoDoWriter: null, erroDoTeste: null, preparacao: null, interrupcoes: [], apresentarAoIsrael: [], limpezas: [], perfisPreservados: [], removals: [], descartesPosteriores: [], marcas: [] }
}

/**
 * @param {object} cfg
 * @param {string} cfg.base diretório-base. @param {string} cfg.id identificador. @param {object} cfg.writer o escritor de `registros.jsonl` (aberto aqui).
 * @param {object} cfg.fsp fs/promises (ou simulado). @param {object} cfg.header dados do `cabecalho` (sem `motores`, acrescentados aqui).
 * @param {() => Promise<object>} cfg.prepare a preparação (Dec-196 (4)); devolve `{status, ...}`.
 * @param {string} cfg.driverPath @param {string} [cfg.workerPath]
 * @param {string[]} [cfg.engines] @param {Function} [cfg.runExec] @param {Function} [cfg.makeCleanup] @param {Function} [cfg.makeExecution]
 * @param {Function} [cfg.removeFn] @param {Function} [cfg.createProfileFn] @param {object} [cfg.limits] @param {object} [cfg.cleanupLimits]
 * @param {number} [cfg.maxExecucoes]
 */
export async function runMeasurement(cfg) {
  let resultado
  try {
    resultado = await runMeasurementBody(cfg)
    return resultado
  } finally {
    // Dec-194 (2): o descritor é liberado em todos os caminhos, depois da última gravação (o `append` só devolve depois do `fsync`); depois de
    // uma falha o descritor é abandonado sem aguardar o `close()`. O fechamento não grava linha, não confirma nada e não oculta a falha anterior.
    const fim = await closeWriter(cfg.writer)
    if (resultado) resultado.fatos.fechamentoDoWriter = fim
  }
}

async function closeWriter(writer) {
  try {
    const r = await writer.close()
    return r.ok ? { ok: true, abandonado: r.abandonado === true } : { ok: false, falha: failureToData(r.falha) }
  } catch (e) {
    return { ok: false, falha: failureToData({ tipo: 'teste', operacao: 'close', error: e }) }
  }
}

async function runMeasurementBody(cfg) {
  const { base, id, writer, fsp, header, prepare, driverPath, workerPath, engines = ENGINES, runExec = realRunExecution, removeFn = removeProfile, createProfileFn = createProfile, generate = generateTexts, limits = LIFE_LIMITS, cleanupLimits = CLEANUP_LIMITS, maxExecucoes = MAX_EXECUCOES } = cfg
  const makeCleanup = cfg.makeCleanup ?? (() => createCleanup({ limits: cleanupLimits }))
  const makeExecution = cfg.makeExecution ?? ((o) => new Execution(o))
  const fatos = newFacts()
  const motoresEntrada = engines.map((motor) => ({ motor, unidades: [], interrompido: null, motivoExterno: null }))
  const out = (estado, causa, extra = {}) => ({ estado, causa, motores: motoresEntrada, fatos, manifesto: null, ...extra })

  // A falha de persistência como dado puro e classificada UMA vez, no ponto em que ocorre (Dec-194 (3) e (4); Anexo B, parte A). Classe E
  // (violação efetiva de invariante ou exceção do próprio teste) é erro do próprio teste (código 50); N e P seguem a fase. A primeira falha é a
  // principal; as seguintes ficam em `adicionais` (valem as duas causas). Sem regra no Anexo B (falha ao criar o perfil), a classificação é
  // nula e o caso fica "indeterminado", sem classe inventada.
  const registrarFalha = (fase, falha, extra = {}, fasePersist = 'P') => {
    const reg = { fase, ...extra }
    if (falha) {
      reg.falha = failureToData(falha)
      try {
        reg.classificacao = classifyWriteFailure({ fase: fasePersist, falha })
      } catch (e) {
        reg.classificacao = null
        reg.classificacaoErro = msg(e)
      }
      if (reg.classificacao?.classe === 'E' && fatos.erroDoTeste === null) fatos.erroDoTeste = { fase: 'persistencia', regra: reg.classificacao.regra, detalhe: reg.classificacao.detalhe }
    }
    if (fatos.falhaDePersistencia === null) fatos.falhaDePersistencia = reg
    else fatos.falhaDePersistencia.adicionais = [...(fatos.falhaDePersistencia.adicionais ?? []), reg]
    return reg
  }

  let prep = null
  // ------------------------------------------------------------------------------------------------ o fim: manifesto (também usado na recuperação)
  async function finalizar(estado, causa, extra) {
    const confirmadas = writer.confirmed
    const estadoManifesto = estado === 'concluida' ? 'concluida' : 'interrompida'
    let manifesto = null
    if (!writer.failed && writer.opened) {
      const md = buildManifestData({ confirmedLines: confirmadas, estado: estadoManifesto, causa })
      const r = await writer.append('manifesto', md)
      manifesto = r.ok ? { ok: true, dados: md } : { ok: false, falha: failureToData(r.falha) }
      if (!r.ok) registrarFalha('manifesto', r.falha)
    }
    return out(estado, causa, { manifesto, ...extra, preparacao: prep })
  }

  // O `try` cobre também o cabeçalho: o escritor nunca lança por falha de E/S, mas uma exceção do próprio teste não pode escapar (D1)
  let perfilCorrente = null // o perfil da execução em andamento: preservado se uma exceção inesperada interromper (Dec-195 (3))
  try {
  // ---- fase N: o cabeçalho (Dec-190: antes da verificação, da instalação e de qualquer execução)
  const op = await writer.open()
  if (!op.ok) {
    registrarFalha('cabecalho', op.falha, {}, 'N')
    return out('nao-iniciada', 'persistencia-no-cabecalho', { falha: failureToData(op.falha), fase: 'N' })
  }
  const cab = await writer.append('cabecalho', { ...header, id, motores: engines })
  if (!cab.ok) {
    registrarFalha('cabecalho', cab.falha, {}, 'N')
    return out('nao-iniciada', 'persistencia-no-cabecalho', { falha: failureToData(cab.falha), fase: 'N' })
  }

  // ---- geração dos textos: UMA vez, antes da primeira execução (Dec-191; Anexo A, passo 9). Falha é erro do próprio teste e interrompe toda a
  // medição, sem invalidar (Dec-122, Dec-129, Dec-192); nenhuma execução começa
  const listas = new Map() // tamanho do texto longo -> Map(id -> texto)
  try {
    for (const tamanho of LONG_SIZES) {
      const lista = generate(tamanho)
      if (!Array.isArray(lista) || lista.length !== 31) throw new Error(`a geração devolveu ${Array.isArray(lista) ? lista.length : typeof lista} textos, e não 31`)
      const mapa = new Map()
      for (const t of lista) {
        if (typeof t?.id !== 'string' || typeof t.text !== 'string') throw new Error('texto gerado sem id ou sem conteúdo')
        mapa.set(t.id, t)
      }
      for (const id31 of TEXTOS_ESPERADOS) if (!mapa.has(id31)) throw new Error(`texto ausente na geração: ${id31}`)
      listas.set(tamanho, mapa)
    }
  } catch (e) {
    fatos.erroDoTeste = { fase: 'geracao-dos-textos', detalhe: msg(e) }
    for (const m of motoresEntrada) m.motivoExterno = 'geracao-dos-textos-falhou'
    return await finalizar('interrompida', 'erro-do-proprio-teste', {})
  }

  // ---- preparação (Dec-196 (4)); a medição só começa com os três motores verificados
  try {
    prep = await prepare()
  } catch (e) {
    prep = { status: 'erro-do-teste', causa: 'preparacao', excecao: msg(e), motores: [], indicios: [], apresentarAoIsrael: [] }
  }
  fatos.preparacao = prep
  fatos.apresentarAoIsrael.push(...(prep.apresentarAoIsrael ?? []))
  if (prep.status === 'falha-de-persistencia') {
    const { fase: pf, falha: pfalha = null, ...resto } = prep.falha ?? {}
    registrarFalha(pf ?? 'preparacao', pfalha, resto)
    return await finalizar('interrompida', 'persistencia', { fase: 'P' })
  }
  if (prep.status !== 'aprovada') {
    if (prep.status === 'erro-do-teste') fatos.erroDoTeste = { fase: 'preparacao', detalhe: prep.excecao ?? null }
    for (const m of motoresEntrada) m.motivoExterno = 'preparacao-nao-aprovada'
    // "não iniciada" (BLQ-5 existente), causa preparação (Dec-196 (4)); o manifesto fecha o arquivo já iniciado
    return await finalizar('nao-iniciada', 'preparacao', {})
  }

  // ---- as execuções
  const textoDe = (texto, tamanho) => listas.get(tamanho ?? LONG_SIZES[0]).get(texto) // só consulta: a geração já foi feita, uma vez
  let parada = null // { acao, causas, marca }
  for (let mi = 0; mi < engines.length && parada === null; mi++) {
    const motor = engines[mi]
    const entrada = motoresEntrada[mi]
    const ultimoMotor = mi === engines.length - 1
    let unit = firstUnit()
    motorLoop: while (unit !== null) {
      const execs = []
      const unidade = { texto: unit.texto, tamanho: unit.tamanho, execucoes: [] }
      entrada.unidades.push(unidade)
      for (let numero = 1; ; numero++) {
        const r = await oneExecution({ motor, unit, numero })
        perfilCorrente = null // voltou normalmente: cada caminho de retorno já preservou ou removeu o perfil
        // só a execução cuja linha `execucao` foi CONFIRMADA entra nas contagens; a não confirmada fica em `fatos.naoPersistidas` (Dec-194 (4))
        if (r.eventos && r.execucaoConfirmada) {
          unidade.execucoes.push({ numero, eventos: r.eventos })
          execs.push(r.fatos)
        }
        if (r.persistenciaFalhou) {
          parada = { acao: 'interromper-medicao', causas: ['persistencia'] }
          break motorLoop
        }
        const d = decideAfterExecution({ unit, execs, ultimoMotor, maxExecucoes })
        if (d.marca) fatos.marcas.push({ motor, texto: unit.texto, tamanho: unit.tamanho, numero, marca: d.marca })
        fatos.apresentarAoIsrael.push(...d.apresentarAoIsrael.map((a) => `${a}:${motor}:${unit.texto}`))
        if (d.acao === 'repetir') continue
        if (d.acao === 'proxima-unidade') {
          unit = d.proxima
          break
        }
        if (d.acao === 'fim-do-motor') {
          unit = null
          break
        }
        if (d.acao === 'interromper-motor') {
          entrada.interrompido = interruptionForReport(d.acao, d.causas)
          fatos.interrupcoes.push({ motor, nivel: 'motor', causas: d.causas, texto: unit.texto, tamanho: unit.tamanho })
          unit = null
          break
        }
        if (d.acao === 'fim-da-medicao-com-limpeza-pendente') {
          fatos.interrupcoes.push({ motor, nivel: 'fim-com-limpeza-pendente', causas: d.causas, texto: unit.texto, tamanho: unit.tamanho })
          if (d.causas.length > 1) entrada.interrompido = interruptionForReport('interromper-motor', d.causas.slice(1))
          unit = null
          parada = { acao: d.acao, causas: d.causas, fimNormal: true }
          break
        }
        // interromper-medicao
        entrada.interrompido = interruptionForReport(d.acao, d.causas)
        fatos.interrupcoes.push({ motor, nivel: 'medicao', causas: d.causas, texto: unit.texto, tamanho: unit.tamanho })
        if (d.causas.includes('erro-do-proprio-teste')) fatos.erroDoTeste = { fase: 'execucao', motor, texto: unit.texto, tamanho: unit.tamanho }
        parada = { acao: d.acao, causas: d.causas }
        break motorLoop
      }
    }
  }
  for (const m of motoresEntrada) if (m.unidades.length === 0 && m.motivoExterno === null) m.motivoExterno = parada ? 'medicao-interrompida-antes-do-motor' : 'sem-execucoes'
  if (parada?.causas.includes('persistencia')) return await finalizar('interrompida', 'persistencia', { fase: 'P' })
  if (parada && !parada.fimNormal) return await finalizar('interrompida', parada.causas[0], {})
  return await finalizar('concluida', parada?.causas[0] ?? null, {})

  // ------------------------------------------------------------------------------------------------ uma execução
  async function oneExecution({ motor, unit, numero }) {
    const nome = profileName(motor, unit.texto, unit.tamanho, numero)
    const texto = textoDe(unit.texto, unit.tamanho)
    const base0 = { persistenciaFalhou: false, eventos: null, fatos: null, execucaoConfirmada: false }
    const preservar = (perfil, motivo) => fatos.perfisPreservados.push({ motor, texto: unit.texto, tamanho: unit.tamanho, numero, perfil, motivo }) // Dec-195 (3)
    const prof = await createProfileFn({ fsp, base, id, nome })
    if (!prof.ok) {
      // o diretório pode já existir (falha depois do `mkdir`): preservado e apresentado, sem remoção (Dec-195 (3))
      if (prof.etapa === 'identidade' || prof.etapa === 'criacao') {
        const caminho = profilePaths({ base, id, nome }).perfil
        try { await fsp.lstat(caminho); preservar(caminho, 'falha-ao-criar-o-perfil') } catch { /* não existe: nada a preservar */ }
      }
      // sem o perfil exclusivo não há execução: defeito do ambiente de teste, tratado como falha de persistência/ambiente indeterminada
      registrarFalha('perfil', null, { etapa: prof.etapa, erro: msg(prof.error), erroDetalhe: errorToData(prof.error), classificacao: null, semRegraNoAnexoB: true, indeterminada: true })
      return { ...base0, persistenciaFalhou: true }
    }
    perfilCorrente = { motor, texto: unit.texto, tamanho: unit.tamanho, numero, perfil: prof.perfil }
    const ini = await writer.append('inicio-execucao', { motor, texto: unit.texto, tamanho: unit.tamanho, numero, nome, perfil: prof.perfil, identidade: idText(prof.identidade) })
    if (!ini.ok) {
      registrarFalha('inicio-execucao', ini.falha)
      preservar(prof.perfil, 'falha-de-persistencia-no-inicio')
      return { ...base0, persistenciaFalhou: true }
    }
    const limpeza = makeCleanup()
    const runId = `${id}-${motor}-${unit.texto}-${sizeText(unit.tamanho)}-E${numero}`
    const exec = makeExecution({ run: runId, engine: motor, driverPath, terminate: limpeza.terminate, limits, ...(workerPath ? { workerPath } : {}) })
    let rec = null
    let erroDeExecucao = null
    try {
      rec = await runExec(exec, { profileDir: prof.perfil, text: texto.text, exitLimitMs: cleanupLimits.exit, limpeza })
    } catch (e) {
      erroDeExecucao = e
    } finally {
      // Dec-154 e Dec-196 (3): a limpeza é obrigatória e sempre executa; a exceção original é preservada e a falha da limpeza é registrada
      if (rec === null || rec.limpeza === undefined) {
        const fb = { estado: 'informacao-ausente', erro: null }
        try {
          await exec.finish({ exitLimitMs: cleanupLimits.exit })
          const f = await limpeza.finalize({ exec, profileDir: prof.perfil })
          fb.estado = f.veredito.situacao
          fb.completo = f
        } catch (e2) {
          fb.erro = msg(e2)
        }
        fatos.limpezas.push({ motor, texto: unit.texto, tamanho: unit.tamanho, numero, origem: 'finally', ...fb, completo: undefined })
        if (rec !== null) rec.limpeza = fb.completo ?? undefined
        else rec = { __semRegistro: true, limpezaFinally: fb }
      }
    }
    // contabilização posterior, síncrona, antes de qualquer espera (Dec-194 (2))
    const contab = exec.closeAndAccount()
    fatos.descartesPosteriores.push({ motor, texto: unit.texto, tamanho: unit.tamanho, numero, ...contab })

    let eventos
    if (erroDeExecucao !== null || rec.__semRegistro) {
      // exceção no próprio código do teste: classe E por fundamento em decisão vigente (Dec-119, Dec-192); a limpeza já foi tentada
      eventos = { versao: 1, modo: 'erro-do-proprio-teste', eventos: [{ tipo: 'erro-do-proprio-teste', origem: 'orquestrador', mensagem: erroDeExecucao ? msg(erroDeExecucao) : 'registro-ausente' }], observacoes: { naoFeitas: [], descartes: { total: contab.descartes.total, porMotivo: contab.descartes.byReason }, limpeza: { estado: rec?.limpezaFinally?.estado === 'confirmada' ? 'confirmada' : rec?.limpezaFinally?.estado === 'nao-confirmada' ? 'nao-confirmada' : 'informacao-ausente', motivos: [] }, encerramentoDoWorker: { emitido: null, saiu: null } } }
    } else {
      try {
        eventos = computeEvents(rec)
      } catch (e) {
        eventos = { versao: 1, modo: 'erro-do-proprio-teste', eventos: [{ tipo: 'erro-do-proprio-teste', origem: 'calculo-dos-eventos', mensagem: msg(e) }], observacoes: { naoFeitas: [], descartes: { total: 0, porMotivo: {} }, limpeza: { estado: 'informacao-ausente', motivos: [] }, encerramentoDoWorker: { emitido: null, saiu: null } } }
      }
    }
    const f = executionFacts(eventos)
    const linha = { motor, texto: unit.texto, tamanho: unit.tamanho, numero, nome, perfil: prof.perfil, pidDoWorker: exec.pid ?? null, classe: f.classe, situacao: f.situacao, concluida: f.concluida, limpeza: f.limpeza, eventos: eventos.eventos, observacoes: eventos.observacoes, }
    const exLinha = await writer.append('execucao', linha)
    if (!exLinha.ok) {
      const naoPersistido = { motor, texto: unit.texto, tamanho: unit.tamanho, numero }
      registrarFalha('execucao', exLinha.falha, { naoPersistido })
      // os eventos, a classe e a limpeza continuam na memória, marcados "não persistidos", fora das contagens de confirmados (Dec-194 (4))
      fatos.naoPersistidas.push({ ...naoPersistido, linhaTipo: 'execucao', classe: f.classe, situacao: f.situacao, concluida: f.concluida, limpeza: f.limpeza, eventos })
      preservar(prof.perfil, 'linha-nao-confirmada') // a remoção só depois da linha confirmada (Dec-195 (3))
      return { ...base0, eventos, fatos: f, persistenciaFalhou: true, execucaoConfirmada: false }
    }
    // o evento "descartes posteriores", montado da cópia feita antes (Dec-194 (2))
    const dp = await writer.append('evento-medicao', { subtipo: 'descartes-posteriores', motor, texto: unit.texto, tamanho: unit.tamanho, numero, ...contab })
    if (!dp.ok) {
      registrarFalha('descartes-posteriores', dp.falha)
      preservar(prof.perfil, 'falha-de-persistencia-depois-da-linha-execucao') // a linha `execucao` já estava confirmada
      return { ...base0, eventos, fatos: f, persistenciaFalhou: true, execucaoConfirmada: true }
    }
    // remoção do perfil (Dec-195): só com a limpeza confirmada e a linha confirmada
    const rm = await removeFn({ writer, fsp, paths: prof, identidade: prof.identidade, nome, limpeza: f.limpeza, linhaConfirmada: true })
    perfilCorrente = null // a decisão sobre o perfil foi tomada (removido, preservado ou registrado)
    fatos.removals.push({ motor, texto: unit.texto, tamanho: unit.tamanho, numero, acao: rm.acao, resultado: rm.estado ?? null })
    if (rm.acao === 'preservado') fatos.perfisPreservados.push({ motor, texto: unit.texto, tamanho: unit.tamanho, numero, perfil: prof.perfil, motivo: rm.motivo ?? f.limpeza })
    if (rm.acao === 'falha-de-persistencia') {
      registrarFalha('perfil-remocao', rm.falha, { evento: rm.evento })
      // Dec-195 (3): o perfil que não foi removido (o evento de início não persistiu, ou a remoção não se confirmou) é preservado e apresentado
      if (rm.removido !== true) preservar(prof.perfil, rm.evento === 'iniciada' ? 'remocao-nao-iniciada-evento-nao-persistido' : `remocao-${rm.estado ?? 'indeterminada'}-evento-nao-persistido`)
      return { ...base0, eventos, fatos: f, persistenciaFalhou: true, execucaoConfirmada: true }
    }
    if (rm.acao === 'tentada' && rm.estado !== 'confirmada') fatos.perfisPreservados.push({ motor, texto: unit.texto, tamanho: unit.tamanho, numero, perfil: prof.perfil, motivo: `remocao-${rm.estado}` })
    return { ...base0, eventos, fatos: f, execucaoConfirmada: true }
  }
  } catch (e) {
    // Exceção INESPERADA do código do teste (`makeCleanup`, `closeAndAccount`, `removeFn`, `executionFacts` e afins), fora dos tratamentos específicos.
    // Falhas OPERACIONAIS não chegam aqui: voltam como dados (`{ ok: false }`) e já são classificadas. É erro do próprio teste (código 50); o erro
    // original e os seus detalhes são preservados (a primeira causa nunca é substituída); o manifesto é tentado, sem afirmar nada não confirmado.
    const original = { fase: 'excecao-inesperada', detalhe: msg(e), erro: errorToData(e) }
    if (fatos.erroDoTeste === null) fatos.erroDoTeste = original
    else fatos.excecoesInesperadas.push(original)
    if (perfilCorrente !== null) fatos.perfisPreservados.push({ ...perfilCorrente, motivo: 'excecao-inesperada' })
    for (const m of motoresEntrada) if (m.unidades.length === 0 && m.motivoExterno === null) m.motivoExterno = 'medicao-interrompida-antes-do-motor'
    try {
      return await finalizar('interrompida', 'erro-do-proprio-teste', {})
    } catch (e2) {
      // a recuperação falhou: a exceção original continua a principal; a secundária fica registrada ao lado
      fatos.excecoesInesperadas.push({ fase: 'recuperacao', detalhe: msg(e2), erro: errorToData(e2) })
      return out('interrompida', 'erro-do-proprio-teste', { manifesto: null, preparacao: prep })
    }
  }
}

/** Entrada do B3 (`computeResults`/`buildReport`) a partir do resultado da orquestração. */
export function toMedicao(result) {
  return { motores: result.motores.map((m) => ({ motor: m.motor, unidades: m.unidades.map((u) => ({ texto: u.texto, tamanho: u.tamanho, execucoes: u.execucoes })), ...(m.interrompido ? { interrompido: m.interrompido } : {}), ...(m.motivoExterno ? { motivoExterno: m.motivoExterno } : {}) })) }
}
