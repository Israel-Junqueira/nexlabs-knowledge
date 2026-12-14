import type { Json } from './types.ts'

// F-1 a F-3 (terceira rodada): todas as funções deste arquivo que percorrem valores ou textos JSON são
// iterativas, com pilha explícita. O resultado não depende da profundidade do aninhamento nem da pilha de chamadas
// de quem as chama; `JSON.parse` (do motor) já é iterativo.

/** Marca um valor ainda por escrever na pilha de `write` (o que não é `Pending` é texto pronto). */
class Pending {
  readonly v: unknown
  constructor(v: unknown) {
    this.v = v
  }
}

/**
 * Escrita iterativa de um valor JSON. `canon`: chaves em ordem e erro para valor sem representação (N12);
 * senão, as mesmas regras do `JSON.stringify` (propriedade sem representação omitida, item dela vira `null`).
 */
function write(value: unknown, canon: boolean): string {
  const out: string[] = []
  const stack: (string | Pending)[] = [new Pending(value)]
  const representable = (x: unknown) => x !== undefined && typeof x !== 'function' && typeof x !== 'symbol'
  while (stack.length > 0) {
    const t = stack.pop()!
    if (typeof t === 'string') {
      out.push(t)
      continue
    }
    const v = t.v
    if (v === null || typeof v !== 'object') {
      const s = JSON.stringify(v)
      if (s === undefined && canon) throw new TypeError('valor sem representação JSON')
      out.push(s ?? 'null')
      continue
    }
    if (Array.isArray(v)) {
      stack.push(']')
      for (let i = v.length - 1; i >= 0; i--) {
        stack.push(new Pending(v[i]))
        if (i > 0) stack.push(',')
      }
      stack.push('[')
      continue
    }
    const obj = v as Record<string, unknown>
    const keys = canon ? Object.keys(obj).sort() : Object.keys(obj).filter((k) => representable(obj[k]))
    stack.push('}')
    for (let i = keys.length - 1; i >= 0; i--) {
      stack.push(new Pending(obj[keys[i]]))
      stack.push(`${JSON.stringify(keys[i])}:`)
      if (i > 0) stack.push(',')
    }
    stack.push('{')
  }
  return out.join('')
}

/**
 * JSON canônico (N12, P2): chaves de todos os objetos em ordem lexicográfica por unidade de código,
 * sem espaços; arrays na ordem; textos e números como o `JSON.stringify` os escreve.
 */
export function canonical(value: unknown): string {
  return write(value, true)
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
  const stack: unknown[] = [value]
  while (stack.length > 0) {
    const v = stack.pop()
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) return true
    } else if (v !== null && typeof v === 'object') {
      if (Array.isArray(v)) for (const x of v) stack.push(x)
      else for (const k of Object.keys(v)) stack.push((v as Record<string, unknown>)[k])
    }
  }
  return false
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

type Container = Extract<JsonNode, { t: 'obj' } | { t: 'arr' }>

/**
 * Analisador próprio, sem dependência nova (Dec-24): devolve a árvore com as propriedades repetidas,
 * com os nomes já decodificados, ou `null` se o texto não é JSON válido. Iterativo: aceita qualquer profundidade.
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
  const leaf = (): JsonNode => {
    if (text[i] === '"') return { t: 'val', v: str() }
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
  /** Lê `"nome":` e abre a propriedade, cujo valor vem a seguir. */
  const key = (o: Extract<JsonNode, { t: 'obj' }>) => {
    ws()
    const k = str()
    ws()
    if (text[i] !== ':') fail()
    i++
    o.entries.push([k, { t: 'val', v: null }])
  }
  const stack: Container[] = []
  let root: JsonNode | null = null
  /** Põe um valor completo no contêiner aberto (ou como raiz). */
  const attach = (v: JsonNode) => {
    const top = stack[stack.length - 1]
    if (top === undefined) root = v
    else if (top.t === 'arr') top.items.push(v)
    else top.entries[top.entries.length - 1][1] = v
  }
  try {
    let expectValue = true
    for (;;) {
      if (expectValue) {
        ws()
        const c = text[i]
        if (c === '{' || c === '[') {
          i++
          const node: Container = c === '{' ? { t: 'obj', entries: [] } : { t: 'arr', items: [] }
          ws()
          if (text[i] === (c === '{' ? '}' : ']')) {
            i++
            attach(node)
            expectValue = false
            continue
          }
          stack.push(node)
          if (node.t === 'obj') key(node)
          continue
        }
        attach(leaf())
        expectValue = false
        continue
      }
      const top = stack[stack.length - 1]
      if (top === undefined) break
      ws()
      if (text[i] === ',') {
        i++
        if (top.t === 'obj') key(top)
        expectValue = true
        continue
      }
      if (text[i] === (top.t === 'obj' ? '}' : ']')) {
        i++
        stack.pop()
        attach(top)
        continue
      }
      fail()
    }
    ws()
    return i === n ? root : null
  } catch (e) {
    if (e instanceof SyntaxError) return null
    throw e
  }
}

/** Verdadeiro se algum objeto, em qualquer nível, tem duas propriedades com o mesmo nome. */
export function hasDuplicate(node: JsonNode): boolean {
  const stack: JsonNode[] = [node]
  while (stack.length > 0) {
    const x = stack.pop()!
    if (x.t === 'arr') for (const it of x.items) stack.push(it)
    else if (x.t === 'obj') {
      const seen = new Set<string>()
      for (const [k, v] of x.entries) {
        if (seen.has(k)) return true
        seen.add(k)
        stack.push(v)
      }
    }
  }
  return false
}

/** As propriedades de um objeto com aquele nome. */
export function named(node: JsonNode, name: string): JsonNode[] {
  return node.t === 'obj' ? node.entries.filter(([k]) => k === name).map(([, v]) => v) : []
}

/** Converte um nó em valor JSON (só para nós sem propriedades repetidas no caminho usado). */
export function toValue(node: JsonNode): Json {
  const shell = (x: JsonNode): Json => (x.t === 'val' ? x.v : x.t === 'arr' ? [] : {})
  const root = shell(node)
  const stack: [JsonNode, Json][] = [[node, root]]
  while (stack.length > 0) {
    const [x, target] = stack.pop()!
    if (x.t === 'arr') {
      for (const it of x.items) {
        const v = shell(it)
        ;(target as Json[]).push(v)
        if (it.t !== 'val') stack.push([it, v])
      }
    } else if (x.t === 'obj') {
      for (const [k, it] of x.entries) {
        const v = shell(it)
        put(target as object, k, v)
        if (it.t !== 'val') stack.push([it, v])
      }
    }
  }
  return root
}

/** Cópia profunda de um valor JSON, mantendo nomes como `__proto__` como propriedades próprias. */
export function clone<T>(value: T): T {
  return JSON.parse(write(value, false)) as T
}

/** Define uma propriedade própria sem acionar setters herdados (`__proto__`). */
export function put(obj: object, key: string, value: unknown): void {
  Object.defineProperty(obj, key, { value, enumerable: true, writable: true, configurable: true })
}

/** Leitura de propriedade própria. */
export function own(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key)
}
