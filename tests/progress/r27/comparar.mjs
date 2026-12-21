// 5.1b, etapa 6: comparação da R27, "unidade de código por unidade de código". Funções puras, sem navegador.
//
// A comparação é feita por `charCodeAt`, uma unidade de UTF-16 por vez: não normaliza (U+00E9 ≠ e + U+0301), não
// codifica (um surrogate isolado ≠ U+FFFD, que `TextEncoder` e `Buffer` igualariam) e não usa ordem de localidade.
// Observações do protocolo que este módulo calcula, sobre uma enumeração por `length` e `key(i)` já obtida:
//  (b) nome exato presente: sim ou não; (c) nomes alterados: lista; (d) valor nulo ou não nulo.
// O cálculo dos eventos, das classes e dos bloqueios é de etapa posterior e não está aqui.

/** Quantas unidades de código há, e a primeira diferença (índice e as duas unidades), ou null se forem iguais. */
export function firstDifference(expected, actual) {
  if (typeof expected !== 'string' || typeof actual !== 'string') throw new TypeError('a comparação exige duas cadeias')
  const n = Math.min(expected.length, actual.length)
  for (let i = 0; i < n; i++) {
    const e = expected.charCodeAt(i)
    const a = actual.charCodeAt(i)
    if (e !== a) return { index: i, expectedUnit: e, actualUnit: a, expectedLength: expected.length, actualLength: actual.length }
  }
  if (expected.length !== actual.length) {
    return {
      index: n,
      expectedUnit: n < expected.length ? expected.charCodeAt(n) : null,
      actualUnit: n < actual.length ? actual.charCodeAt(n) : null,
      expectedLength: expected.length,
      actualLength: actual.length,
    }
  }
  return null
}

export const unitsEqual = (expected, actual) => firstDifference(expected, actual) === null

/**
 * Observações (b) e (c) de uma enumeração: `names` são as cadeias devolvidas por `key(0..length-1)`, e `expectedName`
 * é o nome gravado. Nome alterado é qualquer nome enumerado diferente do esperado em alguma unidade de código, com ou
 * sem o prefixo `nexlabs.progress.v2.held-v1.` (definição corrigida na rodada 22). Um item que não seja cadeia (por
 * exemplo `null` de `key(i)` dentro do intervalo) é erro do próprio teste, e não uma observação.
 */
export function observeNames(names, expectedName) {
  if (!Array.isArray(names)) throw new TypeError('a enumeração precisa ser uma lista')
  let exactCount = 0
  const altered = []
  for (const name of names) {
    if (typeof name !== 'string') throw new TypeError(`nome enumerado que não é cadeia: ${name === null ? 'null' : typeof name}`)
    const diff = firstDifference(expectedName, name)
    if (diff === null) exactCount++
    else altered.push({ name, firstDifference: diff })
  }
  return { exactPresent: exactCount > 0, exactCount, altered }
}

/**
 * Observações (b) e (c) sobre as observações CODIFICADAS da leitura (Dec-183 (5)): só as de tipo `string` são nomes. As demais são
 * enumeração anômala, já registrada pela leitura, e NUNCA lançam exceção nem são erro do próprio teste (Dec-183 (1)); um nome alterado já
 * observado continua sendo divergência (Dec-183 (2)). `observeNames` não muda: continua exigindo cadeias (defesa contra erro de chamada).
 */
export function observeEnumeration(namesObs, expectedName) {
  if (!Array.isArray(namesObs)) throw new TypeError('a enumeração precisa ser uma lista')
  const texts = []
  let nonTextual = 0
  for (const o of namesObs) {
    if (o !== null && typeof o === 'object' && o.tipo === 'string' && typeof o.valor === 'string') texts.push(o.valor)
    else nonTextual++
  }
  return { ...observeNames(texts, expectedName), nonTextual }
}

/** Observação (d): o valor de `getItem(nome)` é nulo ou não nulo (a existência do valor não se deduz do nome, nem o contrário). */
export const observeValue = (value) => (value === null || value === undefined ? 'null' : 'not-null')

/** Cada unidade de código fora de ASCII imprimível como `\uXXXX`, para o relatório (um surrogate isolado não se perde na saída). */
export function showUnits(s) {
  let out = ''
  for (let i = 0; i < s.length; i++) {
    const u = s.charCodeAt(i)
    out += u >= 0x20 && u < 0x7f ? s[i] : `\\u${u.toString(16).toUpperCase().padStart(4, '0')}`
  }
  return out
}
