// 5.1b, etapa 8b, bloco B2: a CLASSE de uma execução da R27 e se ela é "concluída", calculadas só dos EVENTOS que `eventos.mjs` produziu
// (protocolo da seção 13: "Classe de cada execução, para o relatório" e "Execução concluída e medição concluída"; Dec-100, Dec-101, Dec-102,
// Dec-111, Dec-121, Dec-123, Dec-151, Dec-160, Dec-167, Dec-169, Dec-183, Dec-184).
//
// FUNÇÃO PURA (Dec-191): sem E/S, relógio ou aleatoriedade; não altera a entrada; a saída é dado puro serializável. Só classifica UMA
// execução: não escolhe classe final do texto, não calcula bloqueio, não decide repetição, avanço de tamanho, interrupção, consolidação nem
// relatório (B3 em diante e etapa 8c). A limpeza NÃO entra na classe (Dec-155: o evento e o seu BLQ continuam; a limpeza acrescenta o seu).
//
// A ordem das regras é a do protocolo, "pela primeira regra que se aplica":
//   1. falha ao iniciar o motor                                  -> classe 1 (Dec-121, 160, 167, 170, 188)
//   2. encerramento inesperado, erro do próprio teste ou falha operacional do Playwright -> classe 2 (Dec-101, 123, 184); vale também com
//      exceção na gravação (Dec-111)
//   3. gravação com exceção: `QuotaExceededError` -> classe 7; qualquer outra, inclusive tempo esgotado em `setItem` -> classe 6 (Dec-101,
//      102, 151), qualquer que seja o resultado das leituras
//   4. gravação sem exceção: nome divergente -> 3; senão ausência silenciosa -> 4; senão exceção de leitura ou enumeração anômala -> 5
//      (Dec-183); senão 8, só com as três leituras completas, o nome exato presente, nenhum nome alterado e valor não nulo
//
// SEM CLASSIFICAÇÃO DEFINIDA (nenhuma regra inventada; a lacuna é devolvida como tal, com o motivo):
//   - `saida-do-worker-no-handshake`: o B0 não achou decisão expressa que a mande para a classe 1 ou 2 (orientação do Israel no B1);
//   - `caso-ambiguo-de-carga`: a Dec-193 (3) o trata como caso ambíguo, com interrupção e consulta ao Israel; classificá-lo seria resolver a
//     Dec-193, o que não cabe neste bloco;
//   - uma execução com gravação sem exceção que nenhuma das regras 1 a 4 cobre (por exemplo, valor ilegível sem nenhum outro evento, ou sem
//     o evento de gravação): o protocolo só define a classe 8 para o conjunto completo de condições.
// Nesses casos `classe` é `null`, `concluida` é `null` (indeterminada, não "falsa"), e nenhum evento é descartado.
import { EVENTOS_VERSAO, R27ContractError } from './eventos.mjs'

export const CLASSES_VERSAO = 1

/** Nomes das classes da tabela do protocolo (seção 13). */
export const NOME_DA_CLASSE = Object.freeze({
  1: 'falha-de-infraestrutura',
  2: 'falha-de-execucao',
  3: 'divergencia-real',
  4: 'ausencia-silenciosa',
  5: 'falha-de-leitura',
  6: 'rejeicao',
  7: 'cota',
  8: 'igual',
})

/** As classes cuja execução é concluída quando NÃO há exceção de leitura (Dec-100): 3, 4, 6, 7 e 8. A 5, a 1 e a 2 nunca. */
export const CLASSES_QUE_PODEM_CONCLUIR = Object.freeze([3, 4, 6, 7, 8])

/** Os tipos de evento que o B1 produz; qualquer outro é entrada fora do contrato. */
const TIPOS = new Set([
  'gravacao', 'leitura', 'nome-divergente', 'ausencia-silenciosa', 'excecao-de-leitura', 'enumeracao-anomala', 'resultado-da-reabertura',
  'falha-ao-iniciar-motor', 'saida-do-worker-no-handshake', 'encerramento-inesperado', 'falha-operacional-do-playwright', 'caso-ambiguo-de-carga',
  'erro-do-proprio-teste',
])
const SEM_CLASSIFICACAO = new Map([
  ['saida-do-worker-no-handshake', 'saida-do-worker-no-handshake-sem-decisao'],
  ['caso-ambiguo-de-carga', 'caso-ambiguo-de-carga-dec-193'],
])
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const bad = (msg) => {
  throw new R27ContractError(`classes: ${msg}`)
}

function validar(entrada) {
  if (!isObj(entrada)) bad('a entrada precisa ser o resultado de computeEvents')
  if (entrada.versao !== EVENTOS_VERSAO) bad(`versão de eventos desconhecida: ${String(entrada.versao)}`)
  if (entrada.modo !== 'completo' && entrada.modo !== 'erro-do-proprio-teste') bad(`modo desconhecido: ${String(entrada.modo)}`)
  if (!Array.isArray(entrada.eventos)) bad('a entrada não tem a lista de eventos')
  for (const e of entrada.eventos) {
    if (!isObj(e) || typeof e.tipo !== 'string') bad('evento inválido')
    if (!TIPOS.has(e.tipo)) bad(`tipo de evento desconhecido: ${e.tipo}`)
  }
  const n = (tipo) => entrada.eventos.filter((e) => e.tipo === tipo).length
  if (n('gravacao') > 1) bad('mais de um evento de gravação')
  if (n('resultado-da-reabertura') > 1) bad('mais de um resultado da reabertura')
  if (n('falha-ao-iniciar-motor') > 1) bad('mais de um evento de falha ao iniciar')
  const leituras = entrada.eventos.filter((e) => e.tipo === 'leitura').map((e) => e.leitura)
  if (new Set(leituras).size !== leituras.length) bad('leitura repetida')
  for (const l of leituras) if (!['L1', 'L2', 'L3'].includes(l)) bad(`leitura desconhecida: ${String(l)}`)
  const erros = n('erro-do-proprio-teste')
  if (entrada.modo === 'erro-do-proprio-teste' && !(erros === 1 && entrada.eventos.length === 1)) bad('o modo do erro do teste exige exatamente esse único evento (Dec-123)')
  if (entrada.modo === 'completo' && erros > 0) bad('erro do próprio teste fora do modo próprio (Dec-123)')
  const g = entrada.eventos.find((e) => e.tipo === 'gravacao')
  if (g && g.resultado !== 'sem-excecao' && g.resultado !== 'excecao') bad(`resultado da gravação desconhecido: ${String(g.resultado)}`)
  if (g && g.resultado === 'excecao' && !(isObj(g.excecao) && (g.excecao.classe === 'cota' || g.excecao.classe === 'rejeicao'))) bad('exceção de gravação sem classe')
}

/** A leitura é "perfeita" para a classe 8: completa, nome exato presente, nenhum nome alterado, nenhum nome não textual, valor não nulo. */
const leituraIgual = (l) =>
  l.completa === true && l.nomeExatoPresente === true && Array.isArray(l.nomesAlterados) && l.nomesAlterados.length === 0 && l.naoTextuais === 0 && isObj(l.valor) && l.valor.estado === 'nao-nulo'

/**
 * Classifica uma execução a partir do resultado de `computeEvents`.
 * @returns {{ versao: number, situacao: 'classificada' | 'sem-classificacao-definida', classe: number | null, nome: string | null, concluida: boolean | null,
 *   regra: string, motivo: string | null, eventos: Record<string, number>, pendencias: string[] }}
 */
export function classifyExecution(entrada) {
  validar(entrada)
  const ev = entrada.eventos
  const tem = (tipo) => ev.some((e) => e.tipo === tipo)
  const contagem = {}
  for (const e of ev) contagem[e.tipo] = (contagem[e.tipo] ?? 0) + 1
  const saida = (classe, regra, concluida) => ({
    versao: CLASSES_VERSAO,
    situacao: 'classificada',
    classe,
    nome: NOME_DA_CLASSE[classe],
    concluida,
    regra,
    motivo: null,
    eventos: contagem,
    pendencias: [],
  })
  const semClasse = (regra, motivo, pendencias) => ({
    versao: CLASSES_VERSAO, situacao: 'sem-classificacao-definida', classe: null, nome: null, concluida: null, regra, motivo, eventos: contagem, pendencias,
  })

  // casos sem decisão: nenhum deles é classificado, e nenhum outro evento os apaga nem é apagado por eles
  const pendencias = [...SEM_CLASSIFICACAO].filter(([tipo]) => tem(tipo)).map(([, p]) => p)
  if (pendencias.length > 0) return semClasse('sem-classificacao-definida', pendencias.join(', '), pendencias)

  // 1. falha ao iniciar o motor
  if (tem('falha-ao-iniciar-motor')) return saida(1, 'R1-falha-ao-iniciar', false)

  // 2. encerramento inesperado, erro do próprio teste ou falha operacional do Playwright (também com exceção na gravação: Dec-111)
  if (tem('encerramento-inesperado') || tem('erro-do-proprio-teste') || tem('falha-operacional-do-playwright')) return saida(2, 'R2-falha-de-execucao', false)

  const g = ev.find((e) => e.tipo === 'gravacao')
  const excecaoDeLeitura = tem('excecao-de-leitura') || tem('enumeracao-anomala') // Dec-183: a enumeração anômala equivale à exceção de leitura

  // 3. gravação com exceção: a cota é 7, qualquer outra é 6; vale qualquer que seja o resultado das leituras (Dec-101, Dec-102)
  if (g && g.resultado === 'excecao') {
    const cota = g.excecao.classe === 'cota'
    return saida(cota ? 7 : 6, cota ? 'R3-cota' : 'R3-rejeicao', !excecaoDeLeitura)
  }

  // 4. gravação sem exceção
  if (g && g.resultado === 'sem-excecao') {
    if (tem('nome-divergente')) return saida(3, 'R4-nome-divergente', !excecaoDeLeitura)
    if (tem('ausencia-silenciosa')) return saida(4, 'R4-ausencia-silenciosa', !excecaoDeLeitura)
    if (excecaoDeLeitura) return saida(5, 'R4-excecao-de-leitura', false)
    const leituras = ['L1', 'L2', 'L3'].map((k) => ev.find((e) => e.tipo === 'leitura' && e.leitura === k))
    const reabertura = ev.find((e) => e.tipo === 'resultado-da-reabertura')
    if (leituras.every((l) => l && leituraIgual(l)) && reabertura && reabertura.concluida === true && reabertura.excecao === false) return saida(8, 'R4-igual', true)
    return semClasse('sem-classificacao-definida', 'gravacao-sem-excecao-sem-regra-aplicavel', ['gravacao-sem-excecao-sem-regra-aplicavel'])
  }
  return semClasse('sem-classificacao-definida', 'sem-evento-de-gravacao-e-sem-falha', ['sem-evento-de-gravacao-e-sem-falha'])
}
