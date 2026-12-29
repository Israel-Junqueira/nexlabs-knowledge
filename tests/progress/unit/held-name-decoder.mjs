// Decodificador estrito do nome codificado da cópia preservada da v1 (Dec-198 (5); etapa I2 da A3.5.1b).
// Existe SÓ como ferramenta de teste: não é implementado nem exportado em `src/`, e não importa o codificador do
// produto. É estrito: recusa qualquer escrita que o codificador não produziria.
//
// Escritas válidas: cada unidade de 0x20 a 0x7E, exceto a barra invertida, aparece como o próprio caractere; qualquer
// outra unidade aparece como `\u` e quatro dígitos hexadecimais MINÚSCULOS (o escape de uma unidade que o codificador
// deixaria literal também é recusado).
const literal = (unit) => unit >= 0x20 && unit <= 0x7e && unit !== 0x5c

/** @param {string} name @returns {string} o texto original; lança `RangeError` (ou `TypeError`) numa escrita inválida. */
export function decodeHeldName(name) {
  if (typeof name !== 'string') throw new TypeError('o nome codificado precisa ser uma cadeia')
  let out = ''
  let i = 0
  while (i < name.length) {
    const unit = name.charCodeAt(i)
    if (unit === 0x5c) {
      const m = /^u([0-9a-f]{4})$/.exec(name.slice(i + 1, i + 6))
      if (m === null) throw new RangeError(`escape inválido na posição ${i}`)
      const decoded = parseInt(m[1], 16)
      if (literal(decoded)) throw new RangeError(`escape de unidade literal na posição ${i}`)
      out += String.fromCharCode(decoded)
      i += 6
    } else if (literal(unit)) {
      out += name.charAt(i)
      i += 1
    } else {
      throw new RangeError(`unidade não literal sem escape na posição ${i}`)
    }
  }
  return out
}
