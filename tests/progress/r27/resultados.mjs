// 5.1b, etapa 8b, bloco B3: a CAMADA DE RESULTADOS da R27, calculada só dos registros já classificados (eventos do B1, classes do B2):
// (1) a classe final de cada unidade (texto × tamanho × motor); (2) os critérios de bloqueio BLQ-1 a BLQ-7; (3) o resultado consolidado de
// cada motor; e, como fato à parte, (4) os indícios I-a e I-b da Dec-193. O relatório (`relatorio.mjs`) só organiza estes resultados.
//
// FUNÇÕES PURAS (Dec-191): sem E/S, relógio ou aleatoriedade; a entrada não é alterada; a saída é dado puro serializável.
// A 8b NÃO controla o fluxo: nada aqui decide repetição, avanço de tamanho, interrupção, persistência, autorização, invalidação ou a
// garantia da limpeza (etapa 8c). Os campos `falhaPersistente`, `condicoesDeInterrupcao` e `limitacaoDeCapacidade` são FATOS observados.
//
// Entrada (fornecida pela 8c; a 8b não a produz):
//   medicao = { motores: [ { motor, unidades: [ { texto: 'T01'..'T31', tamanho: null | 1048576 | 524288 | 262144,
//                                               execucoes: [ { numero, eventos: <resultado de computeEvents> } ],
//                                               motivoNaoMedido?: string } ],
//                            interrompido?: { causa } | null, motivoExterno?: string | null } ] }
// `tamanho` é `null` nos 30 textos curtos e um dos três tamanhos no texto longo (T31). `interrompido` é um fato que SÓ a 8c conhece.
//
// O QUE FICA INDETERMINADO (nenhuma regra inventada, Dec-193, Dec-179 e a orientação do Israel):
//  - execução sem classificação definida (B2) torna a classe final da unidade `indeterminada` (nenhuma prioridade é criada);
//  - limpeza `informacao-ausente` não é confirmada nem não confirmada: o motor que seria "medido com sucesso" fica `indeterminado`;
//    nenhum BLQ nem motivo é criado por ela;
//  - o evento `saida-do-worker-no-handshake` não tem critério de bloqueio definido (a lista da BLQ-5 não o traz): vai a `lacunas`;
//  - I-a da Dec-193 só se afirma com mensagem: o handshake expirado não tem mensagem no registro e fica `nao-verificavel`.
import { classifyExecution } from './classes.mjs'
import { R27ContractError } from './eventos.mjs'
import { LONG_SIZES } from './textos.mjs'

export const RESULTADOS_VERSAO = 1
export const TEXTO_LONGO = 'T31'
export const TEXTOS = Object.freeze(Array.from({ length: 31 }, (_, i) => `T${String(i + 1).padStart(2, '0')}`))
/** Prioridade da classe final do texto, por tamanho e motor, entre as classificáveis (protocolo; Dec-108). */
export const PRIORIDADE_DA_CLASSE_FINAL = Object.freeze([6, 7, 3, 4, 5, 8])

const bad = (msg) => {
  throw new R27ContractError(`resultados: ${msg}`)
}
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const NOME = { 1: 'falha-de-infraestrutura', 2: 'falha-de-execucao', 3: 'divergencia-real', 4: 'ausencia-silenciosa', 5: 'falha-de-leitura', 6: 'rejeicao', 7: 'cota', 8: 'igual' }

// ================================================================ validação
function validarMedicao(medicao) {
  if (!isObj(medicao) || !Array.isArray(medicao.motores)) bad('a medição precisa de `motores`')
  const motores = new Set()
  for (const m of medicao.motores) {
    if (!isObj(m) || typeof m.motor !== 'string' || m.motor === '') bad('motor sem nome')
    if (motores.has(m.motor)) bad(`motor repetido: ${m.motor}`)
    motores.add(m.motor)
    if (!Array.isArray(m.unidades)) bad(`motor ${m.motor} sem unidades`)
    if (m.interrompido !== undefined && m.interrompido !== null && !(isObj(m.interrompido) && typeof m.interrompido.causa === 'string')) bad('`interrompido` inválido')
    const vistas = new Set()
    for (const u of m.unidades) {
      if (!isObj(u) || !TEXTOS.includes(u.texto)) bad(`texto desconhecido: ${String(u?.texto)}`)
      if (u.texto === TEXTO_LONGO ? !LONG_SIZES.includes(u.tamanho) : u.tamanho !== null) bad(`tamanho inválido para ${u.texto}: ${String(u.tamanho)}`)
      const chave = `${u.texto}/${u.tamanho}`
      if (vistas.has(chave)) bad(`unidade repetida: ${chave}`)
      vistas.add(chave)
      if (!Array.isArray(u.execucoes)) bad(`unidade ${chave} sem execuções`)
      const numeros = new Set()
      for (const x of u.execucoes) {
        if (!isObj(x) || !Number.isInteger(x.numero) || x.numero < 1 || numeros.has(x.numero)) bad(`número de execução inválido em ${chave}`)
        numeros.add(x.numero)
        if (!isObj(x.eventos) || !Array.isArray(x.eventos.eventos)) bad(`execução ${x.numero} de ${chave} sem os eventos de computeEvents`)
      }
    }
  }
}

const idEx = (motor, u, x) => ({ motor, texto: u.texto, tamanho: u.tamanho, numero: x.numero })
const evs = (x, tipo) => x.eventos.eventos.filter((e) => e.tipo === tipo)
const limpezaDe = (x) => x.eventos.observacoes?.limpeza?.estado ?? 'informacao-ausente'
const gravacaoDe = (x) => evs(x, 'gravacao')[0] ?? null

// ================================================================ (1) classe final da unidade
/** Fatos e classe final de uma unidade (texto, tamanho, motor), do protocolo: "Classe final do texto, por tamanho e motor". */
export function classifyUnit(unidade) {
  const execucoes = unidade.execucoes.map((x) => {
    const c = classifyExecution(x.eventos)
    return { numero: x.numero, classe: c.classe, nome: c.nome, situacao: c.situacao, regra: c.regra, motivo: c.motivo, concluida: c.concluida }
  })
  const classes = execucoes.map((x) => x.classe)
  const semClassificacao = execucoes.filter((x) => x.classe === null).map((x) => x.numero)
  const classificaveis = classes.filter((c) => c !== null && c >= 3)
  let classeFinal
  if (execucoes.length === 0) classeFinal = { situacao: 'nao-medido', classe: null, nome: null, motivo: unidade.motivoNaoMedido ?? 'motivo-nao-informado' }
  else if (semClassificacao.length > 0) classeFinal = { situacao: 'indeterminada', classe: null, nome: null, motivo: 'execucao-sem-classificacao-definida' }
  else if (classificaveis.length > 0) {
    // as classes 1 e 2 ficam fora do cálculo quando existe execução classificável (Dec-108)
    const c = PRIORIDADE_DA_CLASSE_FINAL.find((p) => classificaveis.includes(p))
    classeFinal = { situacao: 'classificada', classe: c, nome: NOME[c], motivo: null }
  } else {
    // sem classificável: 1 se alguma execução teve classe 1; senão todas tiveram classe 2 (detalhamento técnico do protocolo)
    const c = classes.includes(1) ? 1 : 2
    classeFinal = { situacao: 'classificada', classe: c, nome: NOME[c], motivo: null }
  }
  // medição concluída: pelo menos uma execução concluída (Dec-100, Dec-112); `null` quando alguma execução é indeterminada
  const medicaoConcluida = execucoes.some((x) => x.concluida === true) ? true : execucoes.some((x) => x.concluida === null) ? null : false
  const falhaPersistente = medicaoConcluida === true ? false : medicaoConcluida === null ? null : execucoes.length >= 3
  const gravacoes = unidade.execucoes.map(gravacaoDe).filter((g) => g !== null)
  return {
    texto: unidade.texto,
    tamanho: unidade.tamanho,
    execucoes,
    classeFinal,
    medicaoConcluida,
    falhaPersistente,
    semClassificacao,
    // fatos da cota e da gravação (Dec-98, Dec-106, Dec-118, Dec-151)
    cotaObservada: gravacoes.some((g) => g.resultado === 'excecao' && g.excecao.classe === 'cota'),
    tamanhoEfetivamenteMedido: gravacoes.length > 0,
    gravacaoNaoConfirmada: gravacoes.some((g) => g.resultado === 'excecao' && g.excecao.tempoEsgotado === true),
  }
}

// ================================================================ sequência de tamanhos do texto longo (Dec-96, Dec-98, Dec-117, Dec-118)
/** Quais tamanhos do T31 a sequência exige, pelos fatos das unidades (não decide avanço: só confere o que foi medido). */
export function sequenciaDoTextoLongo(unidadesDoLongo) {
  const por = new Map(unidadesDoLongo.map((u) => [u.tamanho, u]))
  const exigidos = []
  let situacao = 'terminada'
  for (let i = 0; i < LONG_SIZES.length; i++) {
    const t = LONG_SIZES[i]
    exigidos.push(t)
    const u = por.get(t)
    if (!u) { situacao = 'tamanho-ausente'; break }
    if (u.medicaoConcluida !== true) { situacao = u.medicaoConcluida === null ? 'tamanho-indeterminado' : 'tamanho-sem-medicao-concluida'; break }
    if (!(u.cotaObservada && i < LONG_SIZES.length - 1)) break // em 256 Ki a sequência sempre termina; sem cota, termina no tamanho atual
  }
  const naoExigidosPresentes = unidadesDoLongo.map((u) => u.tamanho).filter((t) => !exigidos.includes(t))
  const medidosComCota = LONG_SIZES.filter((t) => por.get(t)?.tamanhoEfetivamenteMedido === true && por.get(t)?.cotaObservada === true)
  return {
    exigidos,
    situacao,
    naoExigidosPresentes,
    // limitação de capacidade não resolvida (Dec-117, Dec-118): os três tamanhos efetivamente medidos, cada um com cota
    limitacaoDeCapacidade: medidosComCota.length === LONG_SIZES.length,
  }
}

// ================================================================ (2) bloqueios BLQ-1 a BLQ-7
/** Os critérios de bloqueio, sobre os eventos de TODAS as execuções, resolvidas ou não pela repetição (Dec-103, 106, 107, 111). */
export function computeBlocks(medicao, consolidacoes = null) {
  validarMedicao(medicao)
  const ocorr = { 'BLQ-1': [], 'BLQ-2': [], 'BLQ-3': [], 'BLQ-4': [], 'BLQ-5': [], 'BLQ-7': [] }
  const lacunas = []
  const blq6 = []
  for (const m of medicao.motores) {
    const unidades = m.unidades.map((u) => classifyUnit(u))
    for (const u of m.unidades) {
      for (const x of u.execucoes) {
        const id = idEx(m.motor, u, x)
        const add = (blq, causa, extra = {}) => ocorr[blq].push({ ...id, causa, ...extra })
        for (const e of x.eventos.eventos) {
          if (e.tipo === 'nome-divergente') add('BLQ-1', 'nome-divergente', { leitura: e.leitura })
          else if (e.tipo === 'ausencia-silenciosa') add('BLQ-2', 'ausencia-silenciosa', { leitura: e.leitura })
          else if (e.tipo === 'excecao-de-leitura') add('BLQ-3', 'excecao-de-leitura', { origem: e.origem, leitura: e.leitura ?? null })
          else if (e.tipo === 'enumeracao-anomala') add('BLQ-3', 'enumeracao-anomala', { leitura: e.leitura })
          else if (e.tipo === 'gravacao' && e.resultado === 'excecao') {
            const tempo = e.excecao.tempoEsgotado === true
            if (u.texto !== TEXTO_LONGO) add('BLQ-4', tempo ? 'tempo-esgotado-em-setItem' : e.excecao.classe === 'cota' ? 'cota' : 'rejeicao')
            else if (e.excecao.classe === 'rejeicao') add('BLQ-7', tempo ? 'tempo-esgotado-em-setItem' : 'rejeicao') // a cota do texto longo é do BLQ-6
          } else if (e.tipo === 'falha-ao-iniciar-motor') add('BLQ-5', 'falha-ao-iniciar-motor')
          else if (e.tipo === 'encerramento-inesperado') add('BLQ-5', 'encerramento-inesperado')
          else if (e.tipo === 'erro-do-proprio-teste') add('BLQ-5', 'erro-do-proprio-teste')
          else if (e.tipo === 'falha-operacional-do-playwright') add('BLQ-5', 'falha-operacional-do-playwright')
          else if (e.tipo === 'caso-ambiguo-de-carga') add('BLQ-5', 'dependencia-playwright-nao-resolvida')
          else if (e.tipo === 'saida-do-worker-no-handshake') lacunas.push({ ...id, tipo: 'saida-do-worker-no-handshake', motivo: 'sem-criterio-de-bloqueio-definido' })
        }
        const limpeza = limpezaDe(x)
        if (limpeza === 'nao-confirmada') add('BLQ-5', 'limpeza-nao-confirmada', { motivos: [...(x.eventos.observacoes.limpeza.motivos ?? [])] })
        else if (limpeza === 'informacao-ausente') lacunas.push({ ...id, tipo: 'limpeza-sem-informacao', motivo: 'nao-e-confirmada-nem-nao-confirmada' })
        if (classifyExecution(x.eventos).classe === null) lacunas.push({ ...id, tipo: 'execucao-sem-classificacao', motivo: classifyExecution(x.eventos).motivo })
      }
    }
    // BLQ-6, por motor (Dec-117, Dec-118)
    const longo = unidades.filter((u) => u.texto === TEXTO_LONGO)
    const seq = sequenciaDoTextoLongo(longo)
    blq6.push({ motor: m.motor, acionado: seq.limitacaoDeCapacidade, tamanhos: LONG_SIZES.map((t) => { const u = longo.find((y) => y.tamanho === t); return { tamanho: t, efetivamenteMedido: u?.tamanhoEfetivamenteMedido ?? false, cota: u?.cotaObservada ?? false } }) })
  }
  // BLQ-5 do motor: incompleto ou não medido com sucesso (Dec-103 (5), Dec-122, Dec-180)
  const cons = consolidacoes ?? medicao.motores.map((m) => consolidateMotor(m))
  for (const c of cons) if (c.resultado === 'incompleto' || c.resultado === 'nao-medido-com-sucesso') ocorr['BLQ-5'].push({ motor: c.motor, texto: null, tamanho: null, numero: null, causa: `motor-${c.resultado}`, motivos: [...c.motivos] })
  const bloq = (id, origem) => ({ id, acionado: ocorr[id].length > 0, ocorrencias: ocorr[id], origem })
  return {
    bloqueios: [
      bloq('BLQ-1', ['Dec-103 (1)', 'Dec-83', 'Dec-106', 'Dec-111']),
      bloq('BLQ-2', ['Dec-103 (2)', 'Dec-106', 'Dec-111']),
      bloq('BLQ-3', ['Dec-103 (3)', 'Dec-100', 'Dec-107', 'Dec-111', 'Dec-116', 'Dec-150', 'Dec-152', 'Dec-162', 'Dec-183']),
      bloq('BLQ-4', ['Dec-103 (4)', 'Dec-106', 'Dec-111', 'Dec-151']),
      bloq('BLQ-5', ['Dec-103 (5)', 'Dec-89', 'Dec-107', 'Dec-109', 'Dec-115', 'Dec-119', 'Dec-122', 'Dec-123', 'Dec-153 a Dec-155', 'Dec-157', 'Dec-161', 'Dec-180', 'Dec-184', 'Dec-193']),
      { id: 'BLQ-6', acionado: blq6.some((b) => b.acionado), porMotor: blq6, origem: ['Dec-96', 'Dec-98', 'Dec-103', 'Dec-109', 'Dec-117', 'Dec-118'] },
      bloq('BLQ-7', ['Dec-105', 'Dec-111', 'Dec-151']),
    ],
    lacunas,
  }
}

// ================================================================ (3) resultado consolidado do motor
/** Medido com sucesso, incompleto, não medido com sucesso ou INDETERMINADO (Dec-89, Dec-109, Dec-115, Dec-119, Dec-122, Dec-161, Dec-179). */
export function consolidateMotor(motorEntrada) {
  const unidades = motorEntrada.unidades.map((u) => classifyUnit(u))
  const execs = motorEntrada.unidades.flatMap((u) => u.execucoes.map((x) => ({ id: idEx(motorEntrada.motor, u, x), x })))
  const motivos = []
  const base = { motor: motorEntrada.motor, unidades: unidades.length, execucoes: execs.length }
  const resultado = (r, ms, extra = {}) => ({ ...base, resultado: r, motivos: ms, condicoesDeInterrupcao: condicoes, textosNaoMedidos: faltantes, ...extra })

  // fatos que exigem interrupção (a 8c decide e executa): falha persistente (Dec-112, Dec-115) e erro do próprio teste (Dec-119)
  const condicoes = []
  for (const u of unidades) if (u.falhaPersistente === true) condicoes.push({ causa: 'falha-persistente', texto: u.texto, tamanho: u.tamanho })
  for (const { id, x } of execs) if (evs(x, 'erro-do-proprio-teste').length > 0) condicoes.push({ causa: 'erro-do-proprio-teste', texto: id.texto, tamanho: id.tamanho, numero: id.numero })
  if (motorEntrada.interrompido) condicoes.push({ causa: motorEntrada.interrompido.causa, informadaPelaOrquestracao: true })

  // o que falta medir (textos ausentes, tamanhos exigidos e unidades sem medição concluída)
  const faltantes = []
  const pendencias = []
  for (const t of TEXTOS.filter((x) => x !== TEXTO_LONGO)) {
    const u = unidades.find((y) => y.texto === t)
    if (!u) faltantes.push({ texto: t, tamanho: null, motivo: 'texto-ausente' })
    else if (u.medicaoConcluida === false) faltantes.push({ texto: t, tamanho: null, motivo: 'sem-medicao-concluida' })
    else if (u.medicaoConcluida === null) pendencias.push(`${t}: execucao-indeterminada`)
  }
  const longo = unidades.filter((u) => u.texto === TEXTO_LONGO)
  const seq = sequenciaDoTextoLongo(longo)
  if (longo.length === 0) faltantes.push({ texto: TEXTO_LONGO, tamanho: LONG_SIZES[0], motivo: 'texto-ausente' })
  else if (seq.situacao === 'tamanho-ausente') faltantes.push({ texto: TEXTO_LONGO, tamanho: seq.exigidos[seq.exigidos.length - 1], motivo: 'tamanho-exigido-ausente' })
  else if (seq.situacao === 'tamanho-sem-medicao-concluida') faltantes.push({ texto: TEXTO_LONGO, tamanho: seq.exigidos[seq.exigidos.length - 1], motivo: 'sem-medicao-concluida' })
  else if (seq.situacao === 'tamanho-indeterminado') pendencias.push(`${TEXTO_LONGO}: execucao-indeterminada`)
  if (seq.naoExigidosPresentes.length > 0) pendencias.push(`${TEXTO_LONGO}: tamanho-nao-exigido-pela-sequencia`)

  if (execs.length === 0) return resultado('nao-medido-com-sucesso', ['sem-execucoes', ...(motorEntrada.motivoExterno ? [motorEntrada.motivoExterno] : [])])
  // limpeza não confirmada: "não medido com sucesso", mesmo com os 31 textos medidos e mesmo com interrupção (Dec-155, Dec-161, Dec-179)
  const naoConfirmadas = execs.filter(({ x }) => limpezaDe(x) === 'nao-confirmada').map(({ id }) => id)
  if (naoConfirmadas.length > 0) return resultado('nao-medido-com-sucesso', ['limpeza-nao-confirmada', ...(condicoes.length > 0 ? ['tambem-ha-condicao-de-interrupcao'] : [])], { execucoesComLimpezaNaoConfirmada: naoConfirmadas })
  if (condicoes.length > 0) return resultado('incompleto', ['medicao-interrompida'])
  // sem condição de interrupção: só se prova sucesso com tudo determinado e a limpeza confirmada em todas as execuções
  const ausentes = execs.filter(({ x }) => limpezaDe(x) === 'informacao-ausente').map(({ id }) => id)
  if (ausentes.length > 0) pendencias.push('limpeza-sem-informacao')
  if (faltantes.length > 0) pendencias.push('faltam-textos-ou-tamanhos-sem-interrupcao-informada')
  if (pendencias.length > 0) return resultado('indeterminado', pendencias, { execucoesSemInformacaoDeLimpeza: ausentes })
  motivos.push('31-textos-medidos-e-limpeza-confirmada')
  return resultado('medido-com-sucesso', motivos)
}

// ================================================================ (4) indícios da Dec-193 (fatos; sem classificação automática)
function falhasDaExecucao(x) {
  const r = []
  for (const e of evs(x, 'falha-operacional-do-playwright')) r.push({ falha: 'falha-operacional', operacao: e.operacao ?? null, mensagem: e.mensagem ?? null })
  for (const e of evs(x, 'falha-ao-iniciar-motor')) for (const c of e.causas) if (c.causa === 'handshake-expirado') r.push({ falha: 'handshake-expirado', operacao: 'handshake', mensagem: null })
  return r
}
/** I-a: mesma falha, operação e mensagem nas três execuções de uma unidade. I-b: mesma falha e operação em dois motores. */
export function computeIndicios(medicao) {
  validarMedicao(medicao)
  const ia = []
  const porChave = new Map()
  for (const m of medicao.motores) {
    for (const u of m.unidades) {
      const listas = u.execucoes.map(falhasDaExecucao)
      for (const l of listas) for (const f of l) {
        const k = `${f.falha}|${f.operacao}`
        if (!porChave.has(k)) porChave.set(k, { falha: f.falha, operacao: f.operacao, motores: new Set() })
        porChave.get(k).motores.add(m.motor)
      }
      if (u.execucoes.length !== 3) continue
      const candidatas = new Map(listas[0].map((f) => [`${f.falha}|${f.operacao}`, f]))
      for (const [k, f0] of candidatas) {
        const todas = listas.map((l) => l.find((f) => `${f.falha}|${f.operacao}` === k))
        if (todas.some((f) => !f)) continue
        let situacao
        if (f0.falha === 'handshake-expirado' || todas.some((f) => f.mensagem === null)) situacao = 'nao-verificavel' // o registro não tem mensagem (Dec-193 (2), I-a)
        else situacao = todas.every((f) => f.mensagem === f0.mensagem) ? 'presente' : 'ausente'
        ia.push({ indicio: 'I-a', motor: m.motor, texto: u.texto, tamanho: u.tamanho, falha: f0.falha, operacao: f0.operacao, situacao, motivo: situacao === 'nao-verificavel' ? 'sem-mensagem-no-registro' : null })
      }
    }
  }
  const ib = [...porChave.values()].filter((c) => c.motores.size >= 2).map((c) => ({ indicio: 'I-b', falha: c.falha, operacao: c.operacao, motores: [...c.motores].sort(), situacao: 'presente' }))
  return { indicios: [...ia, ...ib], classificacaoAutomatica: false }
}

// ================================================================ composição
/** Resultados de uma medição: unidades, sequência do texto longo, consolidação, bloqueios, indícios e lacunas. */
export function computeResults(medicao) {
  validarMedicao(medicao)
  const motores = medicao.motores.map((m) => {
    const unidades = m.unidades.map((u) => classifyUnit(u))
    return { motor: m.motor, unidades, sequenciaTextoLongo: sequenciaDoTextoLongo(unidades.filter((u) => u.texto === TEXTO_LONGO)), consolidacao: consolidateMotor(m) }
  })
  const { bloqueios, lacunas } = computeBlocks(medicao, motores.map((m) => m.consolidacao))
  return { versao: RESULTADOS_VERSAO, motores, bloqueios, indicios: computeIndicios(medicao), lacunas }
}
