/**
 * Nome codificado da cópia preservada da v1 (Dec-198 (4); etapa I1 da A3.5.1b).
 *
 * Função pura e total sobre cadeias de unidades UTF-16, percorridas uma unidade por vez (nunca por ponto de código,
 * para que um par de substitutos válido seja duas unidades e um substituto isolado nunca seja trocado nem unido):
 * a unidade de 0x20 a 0x7E, exceto a barra invertida (0x5C), permanece como está; qualquer outra unidade (a própria
 * barra invertida, controles, DEL, não ASCII, substitutos isolados e cada metade de um par válido) vira `\u` seguido
 * do valor da unidade em exatamente quatro dígitos hexadecimais minúsculos.
 *
 * A saída é só ASCII imprimível. Para uma entrada de `n` unidades, a saída tem de `n` (todas literais) a `6n`
 * unidades (nenhuma literal); a entrada vazia dá saída vazia. É determinística, injetiva e reversível.
 *
 * É usada pelo produto: o `readHeld` (`session.ts`) monta o nome da cópia preservada como `PREFIX_HELD_V1E` seguido da saída
 * desta função (etapa I3, commit `5e2ce87`). A família antiga `held-v1.`, com o texto literal no nome, não é mais gravada,
 * lida, interpretada nem apagada (Dec-198 (6)).
 */
const HEX = '0123456789abcdef'

export function encodeHeldName(text: string): string {
  let out = ''
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i)
    if (unit >= 0x20 && unit <= 0x7e && unit !== 0x5c) {
      out += text.charAt(i)
    } else {
      out +=
        '\\u' +
        HEX.charAt((unit >> 12) & 15) +
        HEX.charAt((unit >> 8) & 15) +
        HEX.charAt((unit >> 4) & 15) +
        HEX.charAt(unit & 15)
    }
  }
  return out
}
