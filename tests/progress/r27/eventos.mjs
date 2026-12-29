// 5.1b, etapa 8b, bloco B1: os EVENTOS de UMA execução da R27, calculados das observações brutas do registro de `runExecution`
// (protocolo da seção 13 do plano: "Eventos registrados para cada execução"; Dec-91 a Dec-193 citadas em cada regra).
//
// FUNÇÃO PURA (Dec-191): sem E/S, sem relógio, sem aleatoriedade; não altera o registro de entrada; a saída é dado puro, serializável
// (`JSON.stringify` e `structuredClone`). Só registra FATOS: não atribui classe da execução, não calcula bloqueios, não decide repetição,
// avanço de tamanho nem interrupção (isso é do B2 em diante e da etapa 8c) e não consolida nada.
//
// Princípios aplicados:
//  - os eventos de uma execução vêm só das observações DELA (Dec-106, Dec-107); nenhum evento absorve outro (Dec-111);
//  - o erro do próprio teste, no ponto em que ocorre, é o ÚNICO evento calculado (Dec-123); as observações brutas continuam no registro;
//  - cada falha é lida no SLOT do registro em que foi guardada (handshake, início, gravação, L1..L3, recarga, fechamento antes de L3,
//    reabertura, fechamento final): o slot é o contexto da operação (Dec-121, Dec-150 a Dec-152, Dec-158, Dec-160, Dec-162), nunca o texto
//    da mensagem;
//  - a saída é copiada UMA vez, no fim (`cp(eventos)`): nenhum evento guarda referência a objetos do registro de entrada;
//  - um registro fora do contrato lança `R27ContractError`: a exceção das operações do controlador é erro do próprio teste (Dec-192), e
//    quem classifica é o orquestrador (8c); nada é "consertado" em silêncio;
//  - a cota é identificada só por `name === 'QuotaExceededError'` (o único dado do registro). Verificar a identidade da exceção nos
//    motores reais é pendência da etapa 9; nenhum nome alternativo é aceito aqui.
//
// Três situações do worker que NÃO se misturam (orientação do Israel no B1):
//  (1) o worker some depois de o início terminar: `encerramento-inesperado` (item (7) do mecanismo de execução, Dec-101);
//  (2) o worker some no handshake, antes do `hello`: evento DISTINTO `saida-do-worker-no-handshake`, sem classe;
//  (3) a falha ao criar o processo do worker (ENOENT) é o `test-error` que o controlador já registra: `erro-do-proprio-teste`, sem
//      classificação adicional.
import { observeEnumeration } from './comparar.mjs'

export const EVENTOS_VERSAO = 1
/** O nome da exceção de cota (Dec-101). O registro só traz `name` e `message`; a identidade nos motores reais é pendência da etapa 9. */
export const COTA = 'QuotaExceededError'
export const LEITURAS = Object.freeze(['L1', 'L2', 'L3'])

/** O registro de entrada não cumpre o contrato de `runExecution`: é defeito do mecanismo de teste (Dec-192), não um resultado. */
export class R27ContractError extends Error {
  constructor(message) {
    super(message)
    this.name = 'R27ContractError'
  }
}
const bad = (msg) => {
  throw new R27ContractError(msg)
}

/** As operações do início que vêm ANTES do `goto`; `goto` encerra o início. */
const OPS_ANTES_DO_GOTO = new Set(['launch', 'newPage', 'route', 'pages'])
const STATUS = new Set(['ok', 'error', 'life-limit', 'test-error', 'ambiguous-load', 'worker-exit', 'not-executed', 'operational-failure', 'pages-check-failed', 'not-done'])

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const cp = (v) => (v === undefined ? undefined : structuredClone(v))
const errOf = (o) => ({ nome: o?.error?.name ?? null, mensagem: o?.error?.message ?? null })

function validarSlot(rec, k) {
  const v = rec[k]
  if (!isObj(v)) bad(`slot "${k}" ausente ou inválido`)
  return v
}

function validarRegistro(rec) {
  if (!isObj(rec)) bad('o registro da execução precisa ser um objeto')
  if (typeof rec.name !== 'string') bad('registro sem o nome da chave')
  if (typeof rec.engine !== 'string') bad('registro sem o motor')
  if (!Array.isArray(rec.engineEnds)) bad('registro sem `engineEnds`')
  for (const k of ['handshake', 'start', 'write', 'L1', 'reload', 'L2', 'closeBeforeReopen', 'reopen', 'L3', 'finalClose']) validarSlot(rec, k)
  for (const k of ['handshake', 'write', 'reload', 'closeBeforeReopen', 'finalClose']) {
    const s = rec[k].status
    if (!STATUS.has(s) && !(k === 'write' && s === 'threw')) bad(`status desconhecido em "${k}": ${String(s)}`)
  }
  for (const k of LEITURAS) if (!['done', 'interrupted', 'not-done'].includes(rec[k].status)) bad(`status desconhecido em "${k}": ${String(rec[k].status)}`)
  if (typeof rec.start.ok !== 'boolean' && rec.start.status !== 'not-done') bad('slot "start" sem `ok`')
  if (rec.reopen.ok === undefined && rec.reopen.status !== 'not-done') bad('slot "reopen" sem `ok` nem `status`')
}

/** O primeiro desfecho `test-error` do registro, na ordem dos slots (Dec-123, Dec-187, Dec-193 (1)); `null` se não houver. */
function acharErroDoTeste(rec) {
  const candidatos = [rec.handshake, rec.start.failed, rec.write.outcome, rec.L1.interruption, rec.reload, rec.L2.interruption, rec.closeBeforeReopen, rec.reopen.failed, rec.L3.interruption, rec.finalClose, rec.stoppedBy]
  return candidatos.find((o) => isObj(o) && o.status === 'test-error') ?? null
}

/** Em que fase do ciclo uma saída do motor ocorreu (`inicio` ou `apos-inicio`), só pelos dados do registro. */
function faseDoSinal(rec, e) {
  if (rec.start.ok !== true) return { fase: 'inicio', incerta: false } // o início nunca terminou
  const sequenciasDoInicio = new Set((rec.start.steps ?? []).map((s) => s.seq))
  if (e.during && Number.isInteger(e.during.seq)) return { fase: sequenciasDoInicio.has(e.during.seq) ? 'inicio' : 'apos-inicio', incerta: false }
  if (e.afterOp === null || e.afterOp === undefined) return { fase: 'inicio', incerta: false }
  if (OPS_ANTES_DO_GOTO.has(e.afterOp)) {
    // entre duas operações, com o nome da última igual ao de uma operação do início: sem a reabertura é o início; com ela, o nome não distingue
    const reabriu = rec.closeBeforeReopen.status !== 'not-done'
    return reabriu ? { fase: 'apos-inicio', incerta: true } : { fase: 'inicio', incerta: false }
  }
  return { fase: 'apos-inicio', incerta: false }
}

function estadoDoValor(value) {
  if (value === undefined || value === null) return { estado: 'nao-lido', tipo: null }
  if (!isObj(value)) bad('observação do valor inválida')
  if (value.tipo === null) return { estado: 'nulo', tipo: null }
  if (value.tipo === 'ilegivel') return { estado: 'ilegivel', tipo: 'ilegivel' }
  return { estado: 'nao-nulo', tipo: value.tipo ?? null }
}

/**
 * Calcula os eventos de uma execução.
 * @param {object} rec o registro devolvido por `runExecution` (não é alterado)
 * @returns {{ versao: number, modo: 'completo' | 'erro-do-proprio-teste', eventos: object[], observacoes: object }}
 */
export function computeEvents(rec) {
  validarRegistro(rec)

  const eventos = []
  const naoFeitas = []
  const sinaisNaoContados = []
  const evidenciasDeEncerramento = []
  const causasDeFalhaAoIniciar = []
  let abandono = null
  let saidaDoWorkerExplicada = false

  const abandonar = (o) => {
    abandono ??= { operacao: o.op, sequencia: o.seq ?? null, limiteMs: o.limitMs ?? null, marca: o.mark ?? null }
  }
  const registrarNaoFeita = (passo, slot) => {
    if (slot.status === 'not-done') naoFeitas.push({ passo, causa: slot.cause ?? null, motivo: slot.reason ?? null })
  }
  const saidaDoWorker = (o, extra) => {
    saidaDoWorkerExplicada = true
    evidenciasDeEncerramento.push({ fonte: 'saida-do-worker', operacao: o.op ?? null, status: o.status, codigo: o.code ?? null, sinal: o.signal ?? null, ...extra })
  }

  const observacoesComuns = () => ({
    naoFeitas,
    descartes: { total: rec.discarded?.total ?? 0, porMotivo: cp(rec.discarded?.byReason ?? {}) },
    limpeza: estadoDaLimpeza(rec),
    encerramentoDoWorker: { emitido: rec.cleanup?.terminateCalled ?? null, saiu: rec.cleanup?.exited ?? null },
  })

  // ---------------------------------------------------------------- erro do próprio teste: o único evento (Dec-123)
  const t = acharErroDoTeste(rec)
  if (t !== null) {
    for (const [passo, k] of [['write', 'write'], ['L1', 'L1'], ['reload', 'reload'], ['L2', 'L2'], ['closeBeforeReopen', 'closeBeforeReopen'], ['reopen', 'reopen'], ['L3', 'L3'], ['finalClose', 'finalClose']]) registrarNaoFeita(passo, rec[k])
    if (rec.handshake.status === 'not-done') naoFeitas.unshift({ passo: 'handshake', causa: rec.handshake.cause ?? null, motivo: rec.handshake.reason ?? null })
    return {
      versao: EVENTOS_VERSAO,
      modo: 'erro-do-proprio-teste',
      eventos: [{ tipo: 'erro-do-proprio-teste', operacao: t.op ?? null, sequencia: t.seq ?? null, origem: t.error?.origin ?? null, ...errOf(t) }],
      observacoes: { ...observacoesComuns(), operacaoAbandonada: null, recarga: { resultado: 'nao-calculada' }, fechamentoFinal: { resultado: 'nao-calculado' }, sinaisNaoContados: [] },
    }
  }

  // ---------------------------------------------------------------- sinais do motor (Dec-101, Dec-185): só os anteriores ao veredito contam
  for (const e of rec.engineEnds) {
    if (!isObj(e)) bad('`engineEnds` com item inválido')
    if (e.beforeVerdict !== true) {
      sinaisNaoContados.push({ sinal: e.signal ?? null, durante: cp(e.during ?? null), aposOperacao: e.afterOp ?? null })
      continue
    }
    const f = faseDoSinal(rec, e)
    const evidencia = { sinal: e.signal ?? null, durante: e.during ?? null, aposOperacao: e.afterOp ?? null, fase: f.fase, ...(f.incerta ? { faseIncerta: true } : {}) }
    if (f.fase === 'inicio') causasDeFalhaAoIniciar.push({ causa: 'sinal-do-motor-no-inicio', ...evidencia })
    else evidenciasDeEncerramento.push({ fonte: 'sinal-do-motor', ...evidencia })
  }

  // ---------------------------------------------------------------- handshake e início
  const hs = rec.handshake
  if (hs.status === 'life-limit') {
    abandonar(hs)
    causasDeFalhaAoIniciar.unshift({ causa: 'handshake-expirado', operacao: 'handshake', limiteMs: hs.limitMs ?? null, marca: hs.mark ?? null })
  } else if (hs.status === 'worker-exit') {
    saidaDoWorkerExplicada = true
    eventos.push({ tipo: 'saida-do-worker-no-handshake', codigo: hs.code ?? null, sinal: hs.signal ?? null })
  } else if (hs.status === 'ambiguous-load') {
    eventos.push({ tipo: 'caso-ambiguo-de-carga', operacao: hs.op ?? 'handshake', carga: hs.error ?? null })
  } else if (hs.status !== 'ok') bad(`desfecho do handshake fora do contrato: ${hs.status}`)

  if (hs.status === 'ok' && rec.start.ok === false) {
    const f = rec.start.failed
    if (!isObj(f)) bad('início falho sem o desfecho da falha')
    if (f.status === 'error') causasDeFalhaAoIniciar.unshift({ causa: 'excecao-do-playwright', operacao: f.op, ...errOf(f) })
    else if (f.status === 'life-limit') {
      abandonar(f)
      causasDeFalhaAoIniciar.unshift({ causa: 'limite-de-vida-do-worker', operacao: f.op, limiteMs: f.limitMs ?? null, marca: f.mark ?? null })
    } else if (f.status === 'pages-check-failed') causasDeFalhaAoIniciar.unshift({ causa: 'pages-sem-a-pagina-criada', operacao: f.op, contagem: f.count ?? null, motivo: f.reason ?? null })
    else if (f.status === 'worker-exit' || f.status === 'not-executed') {
      saidaDoWorkerExplicada = true
      causasDeFalhaAoIniciar.unshift({ causa: 'saida-do-worker-no-inicio', operacao: f.op, codigo: f.code ?? null, sinal: f.signal ?? null })
    } else bad(`desfecho do início fora do contrato: ${f.status}`)
  }
  if (causasDeFalhaAoIniciar.length > 0) eventos.push({ tipo: 'falha-ao-iniciar-motor', causas: causasDeFalhaAoIniciar })

  // ---------------------------------------------------------------- gravação (Dec-101, Dec-149, Dec-151, Dec-184)
  const w = rec.write
  registrarNaoFeita('write', w)
  if (w.status === 'ok') eventos.push({ tipo: 'gravacao', resultado: 'sem-excecao', excecao: null })
  else if (w.status === 'threw') {
    eventos.push({
      tipo: 'gravacao',
      resultado: 'excecao',
      excecao: { classe: w.name === COTA ? 'cota' : 'rejeicao', nome: w.name ?? null, mensagem: w.message ?? null, tempoEsgotado: false, conclusaoNaoConfirmada: false },
    })
  } else if (w.status !== 'not-done') {
    const o = w.outcome
    if (!isObj(o)) bad('gravação sem o desfecho da operação')
    if (o.status === 'life-limit') {
      abandonar(o)
      // o tempo esgotado em `setItem` é exceção na gravação que NÃO é `QuotaExceededError` (Dec-151)
      eventos.push({ tipo: 'gravacao', resultado: 'excecao', excecao: { classe: 'rejeicao', nome: null, mensagem: null, tempoEsgotado: true, conclusaoNaoConfirmada: true } })
    } else if (o.status === 'operational-failure') {
      // a rejeição de `page.evaluate` que não é exceção do armazenamento: não é resultado da gravação (Dec-184 (1))
      eventos.push({ tipo: 'falha-operacional-do-playwright', operacao: o.op, contexto: 'gravacao', ...errOf(o) })
    } else if (o.status === 'worker-exit' || o.status === 'not-executed') saidaDoWorker(o, { contexto: 'gravacao' })
    else bad(`desfecho da gravação fora do contrato: ${o.status}`)
  }

  // ---------------------------------------------------------------- leituras, com a recarga e a reabertura entre elas
  const nomesExatosAteAgora = { visto: false }
  const lerLeitura = (k) => {
    const L = rec[k]
    registrarNaoFeita(k, L)
    if (L.status === 'not-done') return // nada foi observado: não há evento (o passo consta em `naoFeitas`)
    if (!Array.isArray(L.names) || !Array.isArray(L.anomalias)) bad(`leitura ${k} sem a lista de nomes ou de anomalias`)
    const en = observeEnumeration(L.names, rec.name)
    const valor = estadoDoValor(L.value)
    const completa = L.status === 'done' && L.exception === null && L.enumeracaoAnomala !== true
    if (en.exactPresent) nomesExatosAteAgora.visto = true
    eventos.push({
      tipo: 'leitura',
      leitura: k,
      completa,
      comprimento: L.length ?? null,
      nomeExatoPresente: en.exactPresent,
      nomesAlterados: en.altered.map((a) => ({ nome: a.name, primeiraDiferenca: a.firstDifference })),
      naoTextuais: en.nonTextual,
      valor,
      excecao: L.exception ? { chamada: L.exception.call, indice: L.exception.index ?? null, origem: L.exception.origin ?? null, nome: L.exception.name ?? null, mensagem: L.exception.message ?? null } : null,
      interrompidaPor: L.interruption ? { chamada: L.interruption.call, status: L.interruption.status } : null,
    })
    // nome divergente (protocolo): um nome alterado na enumeração, mesmo com exceção depois; ou, com a enumeração completa, valor não nulo sem o nome exato
    const motivos = []
    if (en.altered.length > 0) motivos.push('nome-alterado')
    if (completa && valor.estado === 'nao-nulo' && !en.exactPresent) motivos.push('valor-sem-nome-exato')
    if (motivos.length > 0) eventos.push({ tipo: 'nome-divergente', leitura: k, motivos, nomesAlterados: en.altered.map((a) => ({ nome: a.name, primeiraDiferenca: a.firstDifference })) })
    // ausência silenciosa: valor nulo, com a gravação sem exceção ou com o nome exato presente nesta leitura ou numa anterior
    if (valor.estado === 'nulo') {
      const porGravacao = w.status === 'ok'
      const porNome = nomesExatosAteAgora.visto
      if (porGravacao || porNome) eventos.push({ tipo: 'ausencia-silenciosa', leitura: k, gravacaoSemExcecao: porGravacao, nomeExatoPresente: porNome })
    }
    // exceção de leitura do armazenamento (Dec-93, Dec-182)
    if (L.exception) {
      eventos.push({ tipo: 'excecao-de-leitura', leitura: k, origem: 'armazenamento', chamada: L.exception.call, indice: L.exception.index ?? null, nome: L.exception.name ?? null, mensagem: L.exception.message ?? null })
    }
    // enumeração anômala: evento distinto (Dec-183)
    if (L.enumeracaoAnomala === true) eventos.push({ tipo: 'enumeracao-anomala', leitura: k, anomalias: L.anomalias })
    // a leitura interrompida por um desfecho que não é exceção do armazenamento
    if (L.status === 'interrupted') {
      const o = L.interruption
      if (!isObj(o)) bad(`leitura ${k} interrompida sem o desfecho`)
      if (o.status === 'life-limit') {
        abandonar(o)
        eventos.push({ tipo: 'excecao-de-leitura', leitura: k, origem: 'tempo-esgotado', chamada: o.call, indice: o.index ?? null, limiteMs: o.limitMs ?? null, marca: o.mark ?? null })
      } else if (o.status === 'operational-failure') eventos.push({ tipo: 'falha-operacional-do-playwright', operacao: o.op, contexto: 'leitura', leitura: k, indice: o.index ?? null, ...errOf(o) })
      else if (o.status === 'worker-exit' || o.status === 'not-executed') saidaDoWorker(o, { contexto: 'leitura', leitura: k })
      else bad(`desfecho da leitura ${k} fora do contrato: ${o.status}`)
    }
  }

  lerLeitura('L1')

  // recarga (Dec-116): exceção ou tempo esgotado antes de L2 é exceção de leitura
  const rl = rec.reload
  registrarNaoFeita('reload', rl)
  let recarga = { resultado: rl.status === 'ok' ? 'ok' : rl.status === 'not-done' ? 'nao-feita' : 'excecao' }
  if (rl.status === 'error') eventos.push({ tipo: 'excecao-de-leitura', origem: 'recarga', operacao: 'reload', ...errOf(rl) })
  else if (rl.status === 'life-limit') {
    abandonar(rl)
    eventos.push({ tipo: 'excecao-de-leitura', origem: 'recarga', operacao: 'reload', limiteMs: rl.limitMs ?? null, marca: rl.mark ?? null })
  } else if (rl.status === 'worker-exit' || rl.status === 'not-executed') {
    recarga = { resultado: 'encerramento' }
    saidaDoWorker(rl, { contexto: 'recarga' })
  } else if (rl.status !== 'ok' && rl.status !== 'not-done') bad(`desfecho da recarga fora do contrato: ${rl.status}`)

  lerLeitura('L2')

  // fechamento antes de L3 e reabertura (Dec-93, Dec-121, Dec-152, Dec-162, Dec-188)
  const fc = rec.closeBeforeReopen
  const ro = rec.reopen
  registrarNaoFeita('closeBeforeReopen', fc)
  registrarNaoFeita('reopen', ro)
  const reabertura = { tipo: 'resultado-da-reabertura', concluida: false, excecao: false, encerramentoInesperado: false, naoFeita: false, causa: null }
  if (fc.status === 'error' || fc.status === 'life-limit') {
    if (fc.status === 'life-limit') abandonar(fc)
    eventos.push({ tipo: 'excecao-de-leitura', origem: 'reabertura', operacao: 'close', ...(fc.status === 'life-limit' ? { limiteMs: fc.limitMs ?? null, marca: fc.mark ?? null } : errOf(fc)) })
    reabertura.excecao = true
    reabertura.causa = 'falha-no-fechamento-antes-de-L3'
  } else if (fc.status === 'worker-exit' || fc.status === 'not-executed') {
    saidaDoWorker(fc, { contexto: 'fechamento-antes-de-L3' })
    reabertura.encerramentoInesperado = true
  } else if (fc.status === 'not-done') {
    reabertura.naoFeita = true
    reabertura.causa = fc.cause ?? null
  } else if (fc.status !== 'ok') bad(`desfecho do fechamento antes de L3 fora do contrato: ${fc.status}`)
  if (fc.status === 'ok') {
    if (ro.ok === true) reabertura.concluida = true
    else if (ro.ok === false) {
      const f = ro.failed
      if (!isObj(f)) bad('reabertura falha sem o desfecho da falha')
      if (f.status === 'error' || f.status === 'life-limit' || f.status === 'pages-check-failed') {
        if (f.status === 'life-limit') abandonar(f)
        eventos.push({
          tipo: 'excecao-de-leitura',
          origem: 'reabertura',
          operacao: f.op,
          ...(f.status === 'life-limit' ? { limiteMs: f.limitMs ?? null, marca: f.mark ?? null } : f.status === 'pages-check-failed' ? { contagem: f.count ?? null, motivo: f.reason ?? null } : errOf(f)),
        })
        reabertura.excecao = true
        reabertura.causa = f.status
      } else if (f.status === 'worker-exit' || f.status === 'not-executed') {
        saidaDoWorker(f, { contexto: 'reabertura' })
        reabertura.encerramentoInesperado = true
      } else bad(`desfecho da reabertura fora do contrato: ${f.status}`)
    } else if (ro.status === 'not-done') {
      reabertura.naoFeita = true
      reabertura.causa = ro.cause ?? null
    } else bad('slot "reopen" sem `ok` nem `status`')
  }
  if (!reabertura.naoFeita) eventos.push(reabertura) // a reabertura não feita não observou nada: consta em `naoFeitas`

  lerLeitura('L3')

  // fechamento final: só observação (a limpeza decide); a saída do worker ou do motor em qualquer momento antes do veredito conta
  const ff = rec.finalClose
  registrarNaoFeita('finalClose', ff)
  const fechamentoFinal = { resultado: ff.status === 'ok' ? 'ok' : ff.status === 'not-done' ? 'nao-feito' : ff.status === 'error' ? 'excecao' : ff.status === 'life-limit' ? 'abandonado' : 'encerramento' }
  if (ff.status === 'life-limit') abandonar(ff)
  else if (ff.status === 'worker-exit' || ff.status === 'not-executed') saidaDoWorker(ff, { contexto: 'fechamento-final' })
  else if (ff.status !== 'ok' && ff.status !== 'error' && ff.status !== 'not-done') bad(`desfecho do fechamento final fora do contrato: ${ff.status}`)

  // saída do worker sem comando pendente (nenhum slot a explica)
  if (rec.unexpectedExit === true && !saidaDoWorkerExplicada) evidenciasDeEncerramento.push({ fonte: 'saida-do-worker', operacao: null, status: 'saida-sem-comando-pendente', codigo: null, sinal: null })

  if (evidenciasDeEncerramento.length > 0) eventos.push({ tipo: 'encerramento-inesperado', evidencias: evidenciasDeEncerramento })

  return {
    versao: EVENTOS_VERSAO,
    modo: 'completo',
    eventos: cp(eventos),
    observacoes: { ...observacoesComuns(), operacaoAbandonada: abandono, recarga, fechamentoFinal, sinaisNaoContados },
  }
}

/** Os três estados da limpeza (orientação do Israel): confirmada, não confirmada e informação ausente. A ausência NUNCA vira confirmação,
 *  não cria motivo atômico e não aciona nada por si (a consequência sobre o motor é decisão pendente). Os motivos são os do veredito, sem alteração. */
function estadoDaLimpeza(rec) {
  const l = rec.limpeza
  if (l === undefined || l === null) return { estado: 'informacao-ausente', motivos: [] }
  const v = l.veredito
  if (!isObj(v) || !Array.isArray(v.motivos)) bad('registro de limpeza sem veredito')
  if (v.situacao === 'confirmada') return { estado: 'confirmada', motivos: [] }
  if (v.situacao === 'nao-confirmada') return { estado: 'nao-confirmada', motivos: [...v.motivos] }
  return bad(`situação da limpeza fora do contrato: ${String(v.situacao)}`)
}
