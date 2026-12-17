// 5.1b, etapa 6: os 31 textos da medição da R27 (protocolo, tabela de grupos e ordem T01 a T31), gerados por código,
// sem aleatoriedade e sem relógio (determinísticos e versionados com o repositório). Cada texto vira a chave
// `nexlabs.progress.v2.held-v1.<texto>` (`heldName`), gravada com o valor "" (Resultado da gravação: `setItem(nome, "")`).
//
// Sem execução de motor: este módulo só produz as cadeias. O comparador está em `comparar.mjs`.
//
// Detalhes que a tabela não fixa e que ficam aqui, como detalhamento técnico da implementação (não são decisão nova):
//  - T01: uma v1 no formato real (objeto `id → estado`), com três identificadores do M01;
//  - os caracteres especiais soltos entre `a` e `b` (`a<c>b`), para que o nome não termine nem comece no caractere e o
//    caractere fique no meio do nome; as exceções são os casos em que a tabela diz "sozinho", "no fim" ou define o texto;
//  - T31: objeto JSON `{"id-0000001":"learning",...,"pad":"xxx…"}` com o preenchimento final ajustado para dar exatamente
//    o número de unidades de código pedido.
export const PREFIX = 'nexlabs.progress.v2.held-v1.'
/** A sequência de tamanhos do texto longo, em unidades de código, na ordem da medição (Dec-96, Dec-98): 1 Mi, 512 Ki, 256 Ki. */
export const LONG_SIZES = Object.freeze([1048576, 524288, 262144])

const STATES = ['learning', 'mastered']

/** v1 em JSON com exatamente `units` unidades de código (todas ASCII). Determinística: depende só de `units`. */
export function longJson(units) {
  if (!Number.isInteger(units) || units < 64) throw new RangeError(`tamanho inválido: ${units}`)
  const tail = ',"pad":"' // o preenchimento final fecha o objeto: `,"pad":"` + `x`*n + `"}`
  const parts = []
  let len = 1 // `{`
  for (let i = 1; ; i++) {
    const entry = `${i === 1 ? '' : ','}"id-${String(i).padStart(7, '0')}":"${STATES[i % 2]}"`
    // sobra para `tail`, ao menos um `x` e `"}`
    if (len + entry.length + tail.length + 1 + 2 > units) break
    parts.push(entry)
    len += entry.length
  }
  const pad = units - len - tail.length - 2
  return `{${parts.join('')}${tail}${'x'.repeat(pad)}"}`
}

/** Os 31 textos, na ordem fixa do protocolo. `long` é o texto T31 com o tamanho dado (padrão: 1 Mi). */
export function generateTexts(longUnits = LONG_SIZES[0]) {
  const c = (u) => String.fromCodePoint(u)
  const mid = (u) => `a${c(u)}b`
  const list = [
    // Básico (6)
    ['Básico', 'v1 realista em JSON', '{"route53":"mastered","cloudfront":"learning","vpc":"mastered"}'],
    ['Básico', 'espaços no início, no fim e repetidos', '   a  b   c   '],
    ['Básico', 'aspas', 'a"b"c\'d'],
    ['Básico', '/ e \\', 'a/b\\c'],
    ['Básico', 'pontos', 'a.b..c...'],
    ['Básico', 'o próprio prefixo repetido', PREFIX + PREFIX],
    // Unicode do plano básico (10)
    ['Unicode do plano básico', 'é composto (U+00E9)', c(0x00e9)],
    ['Unicode do plano básico', 'é decomposto (e + U+0301)', 'e' + c(0x0301)],
    ['Unicode do plano básico', 'CJK', '日本語中文한국어'],
    ['Unicode do plano básico', 'árabe', 'مرحبا'],
    ['Unicode do plano básico', 'hebraico', 'שלום'],
    ['Unicode do plano básico', 'U+200D', mid(0x200d)],
    ['Unicode do plano básico', 'U+FEFF', mid(0xfeff)],
    ['Unicode do plano básico', 'U+FFFD', mid(0xfffd)],
    ['Unicode do plano básico', 'U+FFFF', mid(0xffff)],
    ['Unicode do plano básico', 'U+2028 e U+2029', `a${c(0x2028)}b${c(0x2029)}c`],
    // Fora do plano básico (3)
    ['Fora do plano básico', 'U+1F600', c(0x1f600)],
    ['Fora do plano básico', 'emojis unidos por U+200D', [0x1f468, 0x200d, 0x1f469, 0x200d, 0x1f467, 0x200d, 0x1f466].map(c).join('')],
    ['Fora do plano básico', 'U+10FFFF', c(0x10ffff)],
    // Surrogates isolados (4)
    ['Surrogates isolados', 'U+D800 sozinho', '\ud800'],
    ['Surrogates isolados', 'U+DC00 sozinho', '\udc00'],
    ['Surrogates isolados', 'par invertido (U+DC00 e U+D800)', '\udc00\ud800'],
    ['Surrogates isolados', 'U+D800 isolado no fim', 'a\ud800'],
    // Controle (7)
    ['Controle', 'U+0000 no meio', 'a\u0000b'],
    ['Controle', 'U+0000 no fim', 'a\u0000'],
    ['Controle', 'U+0001', mid(0x01)],
    ['Controle', 'TAB', mid(0x09)],
    ['Controle', 'LF, CR e CRLF', 'a\nb\rc\r\nd'],
    ['Controle', 'U+007F', mid(0x7f)],
    ['Controle', 'U+0085', mid(0x85)],
    // Texto longo (1)
    ['Texto longo', `v1 JSON com ${longUnits} unidades de código`, longJson(longUnits)],
  ]
  return list.map(([group, label, text], i) => ({ id: `T${String(i + 1).padStart(2, '0')}`, group, label, text }))
}

/** O nome da chave gravada para um texto. */
export const heldName = (text) => PREFIX + text
