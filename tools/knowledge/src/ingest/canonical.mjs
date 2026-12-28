// JSON canônico e hashes do kit de ingestão (contrato: design.md, D4).
//
// Serialização canônica: sem espaços; chaves de objeto em ordem lexicográfica por unidade de código UTF-16
// (`Array.prototype.sort` padrão); ordem dos arrays preservada; strings e números por `JSON.stringify`
// (números finitos; `-0` vira `0`); texto final em UTF-8 na hora do hash. `undefined`, funções, símbolos, BigInt,
// NaN e infinitos são recusados: não existem em JSON.
//
// Dois hashes diferentes (não confundir):
// - `proposalHash`: SHA-256 do JSON canônico do conteúdo INTEIRO de proposal.json (o que o Israel aprova).
// - `catalogHash`: SHA-256 do JSON canônico da árvore do catálogo, `{ 'caminho/relativo.json': valor }`, como
//   `loadTree` a lê (todos os .json fora de `schema/`). É a identidade da BASE sobre a qual a proposta vale.
import { createHash } from 'node:crypto'

export function canonicalize(value) {
  if (value === null) return 'null'
  switch (typeof value) {
    case 'boolean':
      return value ? 'true' : 'false'
    case 'string':
      return JSON.stringify(value)
    case 'number':
      if (!Number.isFinite(value)) throw new TypeError('número não finito não existe em JSON canônico')
      return JSON.stringify(value)
    case 'object': {
      if (Array.isArray(value)) return '[' + value.map(canonicalize).join(',') + ']'
      const keys = Object.keys(value).sort()
      return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalize(value[k])).join(',') + '}'
    }
    default:
      throw new TypeError(`valor do tipo ${typeof value} não existe em JSON canônico`)
  }
}

export const sha256Hex = (text) => createHash('sha256').update(text, 'utf8').digest('hex')

export const proposalHash = (proposal) => sha256Hex(canonicalize(proposal))
export const catalogHash = (tree) => sha256Hex(canonicalize(tree))
export const deepEqual = (a, b) => canonicalize(a) === canonicalize(b)
