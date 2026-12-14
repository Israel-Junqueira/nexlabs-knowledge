import type { Json } from './types.ts'

/**
 * JSON canônico (N12, P2): chaves de todos os objetos em ordem lexicográfica por unidade de código,
 * sem espaços; arrays na ordem; textos e números como o `JSON.stringify` os escreve.
 */
export function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    const s = JSON.stringify(value)
    if (s === undefined) throw new TypeError('valor sem representação JSON')
    return s
  }
  if (Array.isArray(value)) return `[${value.map((v) => canonical(v)).join(',')}]`
  const obj = value as Record<string, unknown>
  const keys = Object.keys(obj).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(obj[k])}`).join(',')}}`
}

/** Identificador de conteúdo (P21, N13): FNV-1a de 32 bits dos bytes UTF-8, 8 dígitos hexadecimais. */
export function contentId(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let h = 0x811c9dc5
  for (const b of bytes) {
    h ^= b
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

/** Verdadeiro se algum número, em qualquer nível, não é finito (Dec-12). */
export function hasNonFinite(value: unknown): boolean {
  if (typeof value === 'number') return !Number.isFinite(value)
  if (value === null || typeof value !== 'object') return false
  if (Array.isArray(value)) return value.some(hasNonFinite)
  return Object.keys(value).some((k) => hasNonFinite((value as Record<string, unknown>)[k]))
}

/** `JSON.parse` sem lançar erro. */
export function tryParse(text: string): { ok: true; value: Json } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) as Json }
  } catch {
    return { ok: false }
  }
}

/** Nó do analisador próprio: mantém as propriedades repetidas de cada objeto (Dec-24). */
export type JsonNode =
  | { t: 'obj'; entries: [string, JsonNode][] }
  | { t: 'arr'; items: JsonNode[] }
  | { t: 'val'; v: Json }

/**
 * Analisador próprio, sem dependência nova (Dec-24): devolve a árvore com as propriedades repetidas,
 * com os nomes já decodificados, ou `null` se o texto não é JSON válido.
 */
export function scan(text: string): JsonNode | null {
  let i = 0
  const n = text.length
  const ws = () => {
    while (i < n) {
      const c = text.charCodeAt(i)
      if (c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0d) i++
      else break
    }
  }
  const fail = (): never => {
    throw new SyntaxError('json')
  }
  const str = (): string => {
    if (text[i] !== '"') fail()
    i++
    let out = ''
    for (;;) {
      if (i >= n) fail()
      const c = text.charCodeAt(i)
      if (c === 0x22) {
        i++
        return out
      }
      if (c < 0x20) fail()
      if (c === 0x5c) {
        const e = text[i + 1]
        i += 2
        if (e === '"' || e === '\\' || e === '/') out += e
        else if (e === 'b') out += '\b'
        else if (e === 'f') out += '\f'
        else if (e === 'n') out += '\n'
        else if (e === 'r') out += '\r'
        else if (e === 't') out += '\t'
        else if (e === 'u') {
          const h = text.slice(i, i + 4)
          if (!/^[0-9a-fA-F]{4}$/.test(h)) fail()
          out += String.fromCharCode(parseInt(h, 16))
          i += 4
        } else fail()
      } else {
        out += text[i]
        i++
      }
    }
  }
  const num = (): number => {
    const m = /^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?/.exec(text.slice(i))
    if (!m) fail()
    i += m![0].length
    return Number(m![0])
  }
  const value = (): JsonNode => {
    ws()
    const c = text[i]
    if (c === '{') {
      i++
      const entries: [string, JsonNode][] = []
      ws()
      if (text[i] === '}') {
        i++
        return { t: 'obj', entries }
      }
      for (;;) {
        ws()
        const k = str()
        ws()
        if (text[i] !== ':') fail()
        i++
        entries.push([k, value()])
        ws()
        if (text[i] === ',') {
          i++
          continue
        }
        if (text[i] === '}') {
          i++
          return { t: 'obj', entries }
        }
        fail()
      }
    }
    if (c === '[') {
      i++
      const items: JsonNode[] = []
      ws()
      if (text[i] === ']') {
        i++
        return { t: 'arr', items }
      }
      for (;;) {
        items.push(value())
        ws()
        if (text[i] === ',') {
          i++
          continue
        }
        if (text[i] === ']') {
          i++
          return { t: 'arr', items }
        }
        fail()
      }
    }
    if (c === '"') return { t: 'val', v: str() }
    if (text.startsWith('true', i)) {
      i += 4
      return { t: 'val', v: true }
    }
    if (text.startsWith('false', i)) {
      i += 5
      return { t: 'val', v: false }
    }
    if (text.startsWith('null', i)) {
      i += 4
      return { t: 'val', v: null }
    }
    return { t: 'val', v: num() }
  }
  try {
    const root = value()
    ws()
    return i === n ? root : null
  } catch (e) {
    // texto inválido: null; outra exceção (profundidade além da pilha) sobe para a classificação (M-3)
    if (e instanceof SyntaxError) return null
    throw e
  }
}

/** Verdadeiro se algum objeto, em qualquer nível, tem duas propriedades com o mesmo nome. */
export function hasDuplicate(node: JsonNode): boolean {
  if (node.t === 'arr') return node.items.some(hasDuplicate)
  if (node.t === 'val') return false
  const seen = new Set<string>()
  for (const [k, v] of node.entries) {
    if (seen.has(k)) return true
    seen.add(k)
    if (hasDuplicate(v)) return true
  }
  return false
}

/** As propriedades de um objeto com aquele nome. */
export function named(node: JsonNode, name: string): JsonNode[] {
  return node.t === 'obj' ? node.entries.filter(([k]) => k === name).map(([, v]) => v) : []
}

/** Converte um nó em valor JSON (só para nós sem propriedades repetidas no caminho usado). */
export function toValue(node: JsonNode): Json {
  if (node.t === 'val') return node.v
  if (node.t === 'arr') return node.items.map(toValue)
  const o: { [k: string]: Json } = {}
  for (const [k, v] of node.entries) Object.defineProperty(o, k, { value: toValue(v), enumerable: true, writable: true, configurable: true })
  return o
}

/** Cópia profunda de um valor JSON, mantendo nomes como `__proto__` como propriedades próprias. */
export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

/** Define uma propriedade própria sem acionar setters herdados (`__proto__`). */
export function put(obj: object, key: string, value: unknown): void {
  Object.defineProperty(obj, key, { value, enumerable: true, writable: true, configurable: true })
}

/** Leitura de propriedade própria. */
export function own(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key)
}
