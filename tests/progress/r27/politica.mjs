// 5.1b, etapa 8c, bloco (c): a POLÍTICA de repetição, avanço e interrupção da medição (protocolo da seção 13; Dec-96, Dec-98, Dec-107,
// Dec-109 a Dec-115, Dec-119, Dec-122, Dec-155, Dec-161, Dec-172, Dec-177, Dec-196 (1) e (2)).
//
// FUNÇÕES PURAS: sem E/S, relógio ou aleatoriedade; a entrada não é alterada. Só DECIDEM; o orquestrador executa.
// Fatos de uma execução vêm do B1 (`computeEvents`) e do B2 (`classifyExecution`), sem recalcular nenhuma classe.
//
// Regras, na ordem em que valem depois de cada execução:
//  1. erro do próprio teste, em qualquer execução: interrompe TODA a medição, sem repetir (Dec-119); o caso ambíguo de carga do Playwright
//     também interrompe tudo e vai ao Israel, sem classificação automática (Dec-193 (3) e (4));
//  2. limpeza não confirmada interrompe a medição antes de qualquer outra execução (Dec-155), exceto depois da última execução do último
//     motor, em que a medição segue até o fim (Dec-161, Dec-172); a limpeza sem informação recebe a marca "indeterminada" e o mesmo
//     tratamento, sem repetição nem avanço, sem invalidação automática, e nunca é erro do teste (Dec-196 (3), P1);
//  3. unidade (texto, tamanho, motor) com medição concluída (alguma execução com `concluida` verdadeiro): encerra as repetições (Dec-100);
//  4. sem medição concluída e com menos de três execuções: repete (Dec-112; D1: a execução indeterminada, com `concluida` nulo ou sem
//     classificação definida, também é repetida, desde que a limpeza esteja confirmada);
//  5. três execuções sem medição concluída: falha persistente, interrompe a medição DAQUELE motor (Dec-109, Dec-113, Dec-115; D2: a
//     indeterminada persistente também), sem os tamanhos seguintes; a contagem não recomeça por mudança de classe ou de causa (Dec-112).
import { classifyExecution } from './classes.mjs'
import { COTA } from './eventos.mjs'
import { LONG_SIZES } from './textos.mjs'
import { TEXTOS, TEXTO_LONGO } from './resultados.mjs'

export const POLITICA_VERSAO = 1
export const MAX_EXECUCOES = 3

/** Os fatos de uma execução que a política usa (de `computeEvents`, B1, e `classifyExecution`, B2). */
export function executionFacts(eventos) {
  const c = classifyExecution(eventos)
  const evs = eventos.eventos
  const tipos = new Set(evs.map((e) => e.tipo))
  return {
    classe: c.classe,
    situacao: c.situacao,
    concluida: c.concluida,
    erroDoTeste: tipos.has('erro-do-proprio-teste'),
    casoAmbiguo: tipos.has('caso-ambiguo-de-carga'),
    excecaoDeLeitura: tipos.has('excecao-de-leitura'),
    quota: evs.some((e) => e.tipo === 'gravacao' && e.resultado === 'excecao' && e.excecao?.classe === 'cota' && e.excecao?.nome === COTA),
    limpeza: eventos.observacoes?.limpeza?.estado ?? 'informacao-ausente',
  }
}

/** Execução indeterminada (D1): `concluida` nulo ou sem classificação definida. */
export const isIndeterminate = (f) => f.concluida === null || f.situacao === 'sem-classificacao-definida'

/** Todas as causas presentes numa falha persistente (a contagem não recomeça; o motivo é o mesmo para as causas misturadas). */
export function persistentCauses(execs) {
  const causas = []
  if (execs.some((f) => f.excecaoDeLeitura)) causas.push('excecao-de-leitura-nao-resolvida')
  if (execs.some((f) => f.classe === 1)) causas.push('falha-de-infraestrutura-persistente')
  if (execs.some((f) => f.classe === 2)) causas.push('encerramento-persistente')
  if (execs.some(isIndeterminate)) causas.push('execucao-indeterminada-persistente')
  return causas.length > 0 ? causas : ['falha-persistente']
}

/**
 * A unidade seguinte do motor, ou `null` se o trabalho do motor terminou. T01 a T30 (tamanho `null`), depois T31 com a sequência de
 * tamanhos: avança 1 Mi → 512 Ki → 256 Ki se ALGUMA execução do tamanho atual teve `QuotaExceededError` na gravação (Dec-98, Dec-106);
 * em 256 Ki a sequência sempre termina. Só se chama depois de uma unidade com medição concluída.
 */
export function nextUnit(unit, execs) {
  if (unit.texto !== TEXTO_LONGO) {
    const i = TEXTOS.indexOf(unit.texto)
    if (i < 0) throw new RangeError(`texto desconhecido: ${String(unit.texto)}`)
    const texto = TEXTOS[i + 1]
    return { texto, tamanho: texto === TEXTO_LONGO ? LONG_SIZES[0] : null }
  }
  const i = LONG_SIZES.indexOf(unit.tamanho)
  if (i < 0) throw new RangeError(`tamanho desconhecido: ${String(unit.tamanho)}`)
  if (execs.some((f) => f.quota) && i < LONG_SIZES.length - 1) return { texto: TEXTO_LONGO, tamanho: LONG_SIZES[i + 1] }
  return null
}

/** A primeira unidade de um motor. */
export const firstUnit = () => ({ texto: TEXTOS[0], tamanho: null })

/**
 * Decide depois de uma execução.
 * @param {{ unit: {texto: string, tamanho: number|null}, execs: ReturnType<typeof executionFacts>[], ultimoMotor: boolean, maxExecucoes?: number }} i
 *   `execs` são as execuções da unidade, a atual por último. `ultimoMotor`: o motor é o último da ordem.
 * @returns {{ acao: 'repetir'|'proxima-unidade'|'fim-do-motor'|'interromper-motor'|'interromper-medicao'|'fim-da-medicao-com-limpeza-pendente',
 *   causas: string[], marca: 'indeterminada'|null, proxima: {texto: string, tamanho: number|null}|null, limpeza: string, ultimaDoUltimoMotor: boolean, apresentarAoIsrael: string[] }}
 */
export function decideAfterExecution({ unit, execs, ultimoMotor, maxExecucoes = MAX_EXECUCOES }) {
  if (!Array.isArray(execs) || execs.length === 0) throw new RangeError('politica: sem execuções')
  const atual = execs[execs.length - 1]
  const saida = (acao, causas, extra = {}) => ({ acao, causas, marca: null, proxima: null, limpeza: atual.limpeza, ultimaDoUltimoMotor: false, apresentarAoIsrael: [], ...extra })

  // 1. erro do próprio teste e caso ambíguo de carga: interrompem toda a medição, sem repetir
  if (execs.some((f) => f.erroDoTeste)) return saida('interromper-medicao', ['erro-do-proprio-teste'])
  if (execs.some((f) => f.casoAmbiguo)) return saida('interromper-medicao', ['caso-ambiguo-de-carga'], { apresentarAoIsrael: ['caso-ambiguo-de-carga'] })

  // o que aconteceria sem o efeito da limpeza (para saber se a execução encerra o protocolo do último motor, Dec-172 e Dec-177)
  let sem
  if (execs.some((f) => f.concluida === true)) {
    const prox = nextUnit(unit, execs)
    sem = prox === null ? { acao: 'fim-do-motor', causas: [], proxima: null } : { acao: 'proxima-unidade', causas: [], proxima: prox }
  } else if (execs.length < maxExecucoes) sem = { acao: 'repetir', causas: [], proxima: null }
  else sem = { acao: 'interromper-motor', causas: persistentCauses(execs), proxima: null }

  // 2. a limpeza prevalece: sem confirmação, nenhuma repetição nem avanço (P1); a segurança da árvore de processos vem primeiro
  if (atual.limpeza !== 'confirmada') {
    const naoConfirmada = atual.limpeza === 'nao-confirmada'
    const causa = naoConfirmada ? 'limpeza-nao-confirmada' : 'limpeza-sem-informacao'
    const marca = naoConfirmada ? null : 'indeterminada'
    const apresentar = naoConfirmada ? ['perfil-preservado'] : ['limpeza-sem-informacao', 'perfil-preservado']
    // Dec-181: só o fim NORMAL do último motor (Dec-172) segue a Dec-161; a interrupção do motor é anterior à conclusão e segue a Dec-155
    const ultima = ultimoMotor && sem.acao === 'fim-do-motor'
    if (ultima) return saida('fim-da-medicao-com-limpeza-pendente', [causa], { marca, ultimaDoUltimoMotor: true, apresentarAoIsrael: apresentar })
    return saida('interromper-medicao', [causa, ...(sem.acao === 'interromper-motor' ? sem.causas : [])], { marca, apresentarAoIsrael: apresentar })
  }
  return saida(sem.acao, sem.causas, { proxima: sem.proxima, apresentarAoIsrael: sem.acao === 'interromper-motor' && sem.causas.includes('execucao-indeterminada-persistente') ? ['execucao-indeterminada-persistente'] : [] })
}

/** O estado do motor ao fim, para o B3 (`interrompido`): só a 8c conhece a interrupção (resultados.mjs). */
export const interruptionForReport = (acao, causas) => (acao === 'interromper-motor' || acao === 'interromper-medicao' ? { causa: causas[0] ?? acao } : null)
