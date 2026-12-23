// 5.1b, etapa 8c, bloco (c): o ORQUESTRADOR da medição (Anexo A, passos 3 a 15; Dec-153, Dec-154, Dec-155, Dec-161, Dec-172, Dec-194, Dec-195, Dec-196).
//
// Cumpre a sequência: cabeçalho confirmado (fase N) → preparação (Dec-196 (4)) → por motor, por unidade, por execução: perfil exclusivo,
// `inicio-execucao`, execução (`runExecution`), limpeza obrigatória em `finally` (Dec-154, Dec-196 (3)), cálculo dos eventos, contabilização
// posterior (Dec-194 (2)), linha `execucao`, remoção do perfil (Dec-195) e decisão da política (D1, D2, Dec-155, Dec-161, Dec-172)
// → manifesto. NUNCA lança exceção por falha de E/S; devolve os fatos. Não decide o código de saída (isso é do lançador, Anexo D).
//
// A persistência é a única fonte do "confirmado"; o que não foi confirmado fica na memória, marcado "não persistido" (Dec-194 (4)).
import { runExecution as realRunExecution } from './execucao.mjs'
import { computeEvents } from './eventos.mjs'
import { classifyExecution } from './classes.mjs'
import { Execution } from './controlador.mjs'
import { createCleanup } from './encerramento.mjs'
import { generateTexts, LONG_SIZES } from './textos.mjs'
import { buildManifestData } from './persistencia.mjs'
import { createProfile, idText, removeProfile } from './perfis.mjs'
import { MAX_EXECUCOES, decideAfterExecution, executionFacts, firstUnit, interruptionForReport } from './politica.mjs'
import { ENGINES } from './preparacao.mjs'
import { LIFE_LIMITS, CLEANUP_LIMITS } from './limites.mjs'

export const ORQUESTRADOR_VERSAO = 1
const msg = (e) => String(e?.message ?? e)
const sizeText = (t) => (t === null ? 'sem' : String(t))
export const profileName = (motor, texto, tamanho, numero) => `${motor}-${texto}-${sizeText(tamanho)}-E${numero}`

/** Os fatos que o lançador usa para o código de saída (Anexo D) e o relatório. */
function newFacts() {
  return { falhaDePersistencia: null, erroDoTeste: null, preparacao: null, interrupcoes: [], apresentarAoIsrael: [], limpezas: [], perfisPreservados: [], removals: [], descartesPosteriores: [], marcas: [] }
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
  const { base, id, writer, fsp, header, prepare, driverPath, workerPath, engines = ENGINES, runExec = realRunExecution, removeFn = removeProfile, createProfileFn = createProfile, limits = LIFE_LIMITS, cleanupLimits = CLEANUP_LIMITS, maxExecucoes = MAX_EXECUCOES } = cfg
  const makeCleanup = cfg.makeCleanup ?? (() => createCleanup({ limits: cleanupLimits }))
  const makeExecution = cfg.makeExecution ?? ((o) => new Execution(o))
  const fatos = newFacts()
  const motoresEntrada = engines.map((motor) => ({ motor, unidades: [], interrompido: null, motivoExterno: null }))
  const out = (estado, causa, extra = {}) => ({ estado, causa, motores: motoresEntrada, fatos, manifesto: null, ...extra })

  // ---- fase N: o cabeçalho (Dec-190: antes da verificação, da instalação e de qualquer execução)
  const op = await writer.open()
  if (!op.ok) return out('nao-iniciada', 'persistencia-no-cabecalho', { falha: op.falha, fase: 'N' })
  const cab = await writer.append('cabecalho', { ...header, id, motores: engines })
  if (!cab.ok) return out('nao-iniciada', 'persistencia-no-cabecalho', { falha: cab.falha, fase: 'N' })

  // ---- preparação (Dec-196 (4)); a medição só começa com os três motores verificados
  let prep
  try {
    prep = await prepare()
  } catch (e) {
    prep = { status: 'erro-do-teste', causa: 'preparacao', excecao: msg(e), motores: [], indicios: [], apresentarAoIsrael: [] }
  }
  fatos.preparacao = prep
  fatos.apresentarAoIsrael.push(...(prep.apresentarAoIsrael ?? []))
  if (prep.status === 'falha-de-persistencia') {
    fatos.falhaDePersistencia = prep.falha
    return await finalizar('interrompida', 'persistencia', { fase: 'P' })
  }
  if (prep.status !== 'aprovada') {
    if (prep.status === 'erro-do-teste') fatos.erroDoTeste = { fase: 'preparacao', detalhe: prep.excecao ?? null }
    for (const m of motoresEntrada) m.motivoExterno = 'preparacao-nao-aprovada'
    // "não iniciada" (BLQ-5 existente), causa preparação (Dec-196 (4)); o manifesto fecha o arquivo já iniciado
    return await finalizar('nao-iniciada', 'preparacao', {})
  }

  // ---- as execuções
  const textos = new Map()
  const textoDe = (texto, tamanho) => {
    const k = `${texto}/${sizeText(tamanho)}`
    if (!textos.has(k)) textos.set(k, generateTexts(tamanho ?? LONG_SIZES[0]).find((t) => t.id === texto))
    return textos.get(k)
  }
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
        if (r.persistenciaFalhou) {
          parada = { acao: 'interromper-medicao', causas: ['persistencia'] }
          break motorLoop
        }
        unidade.execucoes.push({ numero, eventos: r.eventos })
        execs.push(r.fatos)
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
    const base0 = { persistenciaFalhou: false, eventos: null, fatos: null }
    const prof = await createProfileFn({ fsp, base, id, nome })
    if (!prof.ok) {
      // sem o perfil exclusivo não há execução: defeito do ambiente de teste, tratado como falha de persistência/ambiente indeterminada
      fatos.falhaDePersistencia = { fase: 'perfil', etapa: prof.etapa, erro: msg(prof.error), indeterminada: true }
      return { ...base0, persistenciaFalhou: true }
    }
    const ini = await writer.append('inicio-execucao', { motor, texto: unit.texto, tamanho: unit.tamanho, numero, nome, perfil: prof.perfil, identidade: idText(prof.identidade) })
    if (!ini.ok) {
      fatos.falhaDePersistencia = { fase: 'inicio-execucao', falha: ini.falha }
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
      fatos.falhaDePersistencia = { fase: 'execucao', falha: exLinha.falha, naoPersistido: { motor, texto: unit.texto, tamanho: unit.tamanho, numero } }
      return { ...base0, eventos, fatos: f, persistenciaFalhou: true }
    }
    // o evento "descartes posteriores", montado da cópia feita antes (Dec-194 (2))
    const dp = await writer.append('evento-medicao', { subtipo: 'descartes-posteriores', motor, texto: unit.texto, tamanho: unit.tamanho, numero, ...contab })
    if (!dp.ok) {
      fatos.falhaDePersistencia = { fase: 'descartes-posteriores', falha: dp.falha }
      return { ...base0, eventos, fatos: f, persistenciaFalhou: true }
    }
    // remoção do perfil (Dec-195): só com a limpeza confirmada e a linha confirmada
    const rm = await removeFn({ writer, fsp, paths: prof, identidade: prof.identidade, nome, limpeza: f.limpeza, linhaConfirmada: true })
    fatos.removals.push({ motor, texto: unit.texto, tamanho: unit.tamanho, numero, acao: rm.acao, resultado: rm.estado ?? null })
    if (rm.acao === 'preservado') fatos.perfisPreservados.push({ motor, texto: unit.texto, tamanho: unit.tamanho, numero, perfil: prof.perfil, motivo: rm.motivo ?? f.limpeza })
    if (rm.acao === 'falha-de-persistencia') {
      fatos.falhaDePersistencia = { fase: 'perfil-remocao', falha: rm.falha, evento: rm.evento }
      return { ...base0, eventos, fatos: f, persistenciaFalhou: true }
    }
    if (rm.acao === 'tentada' && rm.estado !== 'confirmada') fatos.perfisPreservados.push({ motor, texto: unit.texto, tamanho: unit.tamanho, numero, perfil: prof.perfil, motivo: `remocao-${rm.estado}` })
    return { ...base0, eventos, fatos: f }
  }

  // ------------------------------------------------------------------------------------------------ o fim: manifesto
  async function finalizar(estado, causa, extra) {
    const confirmadas = writer.confirmed
    const estadoManifesto = estado === 'concluida' ? 'concluida' : 'interrompida'
    let manifesto = null
    if (!writer.failed && writer.opened) {
      const md = buildManifestData({ confirmedLines: confirmadas, estado: estadoManifesto, causa })
      const r = await writer.append('manifesto', md)
      manifesto = r.ok ? { ok: true, dados: md } : { ok: false, falha: r.falha }
      if (!r.ok && fatos.falhaDePersistencia === null) fatos.falhaDePersistencia = { fase: 'manifesto', falha: r.falha }
    }
    return out(estado, causa, { manifesto, ...extra, preparacao: prep })
  }
}

/** Entrada do B3 (`computeResults`/`buildReport`) a partir do resultado da orquestração. */
export function toMedicao(result) {
  return { motores: result.motores.map((m) => ({ motor: m.motor, unidades: m.unidades.map((u) => ({ texto: u.texto, tamanho: u.tamanho, execucoes: u.execucoes })), ...(m.interrompido ? { interrompido: m.interrompido } : {}), ...(m.motivoExterno ? { motivoExterno: m.motivoExterno } : {}) })) }
}
