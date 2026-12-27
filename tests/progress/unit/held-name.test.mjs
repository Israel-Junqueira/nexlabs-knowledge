// A3.5.1b, etapa I2: testes do codificador `encodeHeldName` (Dec-198 (4)) e do decodificador estrito de teste (Dec-198 (5)).
//
// Oráculo independente: os resultados esperados NUNCA vêm do codificador do produto. Vêm de (a) vetores escritos à mão,
// (b) uma expressão regular sem a opção `u` (casa uma unidade UTF-16 por vez) e (c) aritmética própria dos dígitos
// (`(0x10000 + unidade).toString(16).slice(1)`). O teste «o oráculo concorda com os vetores» garante que o oráculo é correto.
//
// Controles negativos: as MESMAS conferências que aprovam o codificador do produto são aplicadas a implementações
// incorretas escritas aqui (ponto de código, barra literal, hexadecimal maiúsculo, normalização, UTF-8, truncamento etc.),
// e cada uma precisa ser REPROVADA pela conferência esperada, por divergência de valor e não por erro de execução.
//
// Os 31 textos da R27 entram só como dados de entrada (origem: `tests/progress/r27/textos.mjs`, SHA-256 fixado abaixo).
// Eles não são especificação, critério de aceitação nem prova da família `held-v1e.` (Dec-198 (8)(b)).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { encodeHeldName } from '../../../src/progress/held-name.ts'
import { decodeHeldName } from './held-name-decoder.mjs'
import { generateTexts } from '../r27/textos.mjs'

// ------------------------------------------------------------------------------------------------ oráculo (independente)

const hex4 = (u) => (0x10000 + u).toString(16).slice(1) // quatro dígitos minúsculos, preenchidos com zeros
const esc = (u) => '\\u' + hex4(u)
/** Oráculo: `[^ -\[\]-~]` = fora de 0x20–0x5B e de 0x5D–0x7E; sem `u`, casa uma unidade UTF-16 por vez. */
const oracle = (t) => t.replace(/[^ -\[\]-~]/g, (c) => esc(c.charCodeAt(0)))

/** Vetores escritos à mão (valor de entrada → saída esperada). */
const VECTORS = [
  ['', ''],
  ['a', 'a'],
  [' ', ' '],
  ['~', '~'],
  ['{"a":"b"}', '{"a":"b"}'],
  ['abc XYZ 019 !"#$%&\'()*+,-./:;<=>?@[]^_`{|}', 'abc XYZ 019 !"#$%&\'()*+,-./:;<=>?@[]^_`{|}'],
  ['\x7f', '\\u007f'],
  ['\x1f', '\\u001f'],
  ['\x00', '\\u0000'],
  ['\n', '\\u000a'],
  ['\r\n', '\\u000d\\u000a'],
  ['\t', '\\u0009'],
  ['\\', '\\u005c'],
  ['\\u0041', '\\u005cu0041'],
  ['a\\b', 'a\\u005cb'],
  ['é', '\\u00e9'],
  ['e\u0301', 'e\\u0301'],
  ['日', '\\u65e5'],
  ['\u200d', '\\u200d'],
  ['\ufeff', '\\ufeff'],
  ['\uffff', '\\uffff'],
  ['\u{1F600}', '\\ud83d\\ude00'],
  ['\ud800', '\\ud800'],
  ['\udc00', '\\udc00'],
  ['\udc00\ud800', '\\udc00\\ud800'],
  ['a\ud800', 'a\\ud800'],
]

/** Gerador pseudoaleatório determinístico (mulberry32). */
function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const between = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1))
function randomUnit(r) {
  switch (between(r, 0, 7)) {
    case 0: return between(r, 0x20, 0x7e) // ASCII visível, inclusive a barra invertida
    case 1: return 0x5c
    case 2: return between(r, 0x00, 0x1f)
    case 3: return 0x7f
    case 4: return between(r, 0x80, 0xd7ff)
    case 5: return between(r, 0xd800, 0xdbff)
    case 6: return between(r, 0xdc00, 0xdfff)
    default: return between(r, 0xe000, 0xffff)
  }
}
function randomText(r, maxLength) {
  const n = between(r, 0, maxLength)
  let t = ''
  for (let i = 0; i < n; i++) t += String.fromCharCode(randomUnit(r))
  return t
}

// ------------------------------------------------------------------------------------------------ conferências

/** `full`: conjunto completo (codificador do produto); sem `full`: conjunto leve, para os controles negativos. */
const CHECKS = {
  vetores(enc) {
    for (const [t, expected] of VECTORS) assert.equal(enc(t), expected, `vetor ${JSON.stringify(t)}`)
  },
  unidades(enc) {
    for (let u = 0; u <= 0xffff; u++) {
      const t = String.fromCharCode(u)
      assert.equal(enc(t), oracle(t), `unidade U+${hex4(u)}`)
    }
  },
  pares(enc, full) {
    const his = full ? null : [0xd800, 0xd83d, 0xdbff]
    const los = full ? null : [0xdc00, 0xde00, 0xdfff]
    const hiList = his ?? Array.from({ length: 1024 }, (_, i) => 0xd800 + i)
    const loList = los ?? Array.from({ length: 1024 }, (_, i) => 0xdc00 + i)
    for (const hi of hiList) {
      for (const lo of loList) {
        // um par válido são duas unidades e doze caracteres, nunca um ponto de código
        assert.equal(enc(String.fromCharCode(hi, lo)), esc(hi) + esc(lo), `par ${hex4(hi)} ${hex4(lo)}`)
      }
    }
  },
  substitutosInvalidos(enc) {
    const cases = [
      ['\ud800', '\\ud800'], ['\udbff', '\\udbff'], ['\udc00', '\\udc00'], ['\udfff', '\\udfff'], // isolados
      ['\udc00\ud800', '\\udc00\\ud800'], // par invertido
      ['\ud800\ud800', '\\ud800\\ud800'], ['\udc00\udc00', '\\udc00\\udc00'], // repetidos
      ['\ud800a', '\\ud800a'], ['a\udc00', 'a\\udc00'], ['a\ud800b', 'a\\ud800b'], // vizinhos ASCII
      ['\ud800\ud83d\ude00', '\\ud800\\ud83d\\ude00'], // isolado seguido de par válido
      ['\ud83d\ude00\udc00', '\\ud83d\\ude00\\udc00'], // par válido seguido de isolado
    ]
    for (const [t, expected] of cases) {
      assert.equal(enc(t), expected, `substitutos ${JSON.stringify(t)}`)
      assert.equal(enc(t), oracle(t))
    }
  },
  barraELiterais(enc) {
    assert.equal(enc('\\'), '\\u005c')
    assert.equal(enc('\\\\'), '\\u005c\\u005c')
    // o texto «\u0041» (seis caracteres) não é o escape da letra A: a barra é escapada e o resto é literal
    assert.equal(enc('\\u0041'), '\\u005cu0041')
    assert.equal(enc('a\\u00e9b'), 'a\\u005cu00e9b')
    // a saída de um texto com escape não pode ser igual à de um texto sem barra: o par «A» e «\u0041» é distinto
    assert.notEqual(enc('A'), enc('\\u0041'))
    assert.notEqual(enc('é'), enc('\\u00e9'))
    assert.equal(enc('\\u00e9'), '\\u005cu00e9')
  },
  vazio(enc) {
    assert.equal(enc(''), '')
  },
  tamanho(enc, full) {
    for (let u = 0; u <= 0xffff; u++) {
      const n = enc(String.fromCharCode(u)).length
      const literal = u >= 0x20 && u <= 0x7e && u !== 0x5c
      assert.equal(n, literal ? 1 : 6, `comprimento de U+${hex4(u)}`)
    }
    const r = rng(0x5eed)
    for (let i = 0; i < (full ? 2000 : 300); i++) {
      const t = randomText(r, 64)
      const out = enc(t)
      assert.ok(out.length >= t.length && out.length <= 6 * t.length, `n ≤ saída ≤ 6n para ${JSON.stringify(t)}`)
      assert.equal(out, oracle(t))
      assert.match(out, /^[ -~]*$/, 'só ASCII imprimível')
    }
    // todas literais: saída idêntica; nenhuma literal: exatamente 6n
    assert.equal(enc('abc def'), 'abc def')
    assert.equal(enc('éééé').length, 24)
  },
  injetividade(enc) {
    const seen = new Map()
    for (let u = 0; u <= 0xffff; u++) {
      const out = enc(String.fromCharCode(u))
      assert.ok(!seen.has(out), `U+${hex4(u)} e U+${hex4(seen.get(out) ?? 0)} geram a mesma saída`)
      seen.set(out, u)
    }
    const CRIT = [0x00, 0x09, 0x0a, 0x1f, 0x20, 0x30, 0x35, 0x36, 0x61, 0x63, 0x66, 0x75, 0x5c, 0x7e, 0x7f, 0x80, 0xe9,
      0x0301, 0x2028, 0xd800, 0xdbff, 0xdc00, 0xdfff, 0xfffd, 0xffff]
    const SMALL = [0x30, 0x35, 0x61, 0x75, 0x5c, 0x7f, 0xe9, 0xd800, 0xdc00, 0x41, 0x20, 0x66]
    const outs = new Map()
    const put = (text) => {
      const out = enc(text)
      if (outs.has(out)) assert.equal(outs.get(out), text, `saída repetida para entradas diferentes: ${JSON.stringify(text)}`)
      outs.set(out, text)
    }
    for (const a of CRIT) for (const b of CRIT) put(String.fromCharCode(a, b))
    for (const a of SMALL) for (const b of SMALL) for (const c of SMALL) put(String.fromCharCode(a, b, c))
    // a codificação de uma concatenação é a concatenação das codificações (código sem prefixo)
    const r = rng(0xc0de)
    for (let i = 0; i < 400; i++) {
      const a = randomText(r, 24)
      const b = randomText(r, 24)
      assert.equal(enc(a + b), enc(a) + enc(b), 'concatenação')
    }
  },
  idaEVolta(enc, full) {
    for (let u = 0; u <= 0xffff; u++) {
      const t = String.fromCharCode(u)
      assert.equal(decodeHeldName(enc(t)), t, `ida e volta de U+${hex4(u)}`)
    }
    const r = rng(0xbeef)
    for (let i = 0; i < (full ? 5000 : 300); i++) {
      const t = randomText(r, 48)
      assert.equal(decodeHeldName(enc(t)), t)
    }
    for (const [hi, lo] of [[0xd800, 0xdc00], [0xd83d, 0xde00], [0xdbff, 0xdfff]]) {
      const t = String.fromCharCode(hi, lo)
      assert.equal(decodeHeldName(enc(t)), t)
    }
  },
  grandes(enc, full) {
    const N = full ? 1048576 : 131072 // 1 Mi de unidades (o tamanho do texto longo da R27)
    const literal = 'a'.repeat(N)
    assert.equal(enc(literal), literal, 'grande, só literais')
    const nonLiteral = 'é'.repeat(N)
    const encodedNon = enc(nonLiteral)
    assert.equal(encodedNon.length, 6 * N, 'grande, nenhuma literal: 6n')
    assert.equal(encodedNon, '\\u00e9'.repeat(N))
    const cycle = [0x61, 0x5c, 0xd83d, 0xde00, 0x7f, 0x41, 0x20, 0x7e, 0xe9, 0x0301, 0x0a, 0xd800]
    const parts = []
    for (let i = 0; i < N; i += cycle.length) parts.push(String.fromCharCode(...cycle))
    const mixed = parts.join('').slice(0, N)
    const encodedMixed = enc(mixed)
    assert.equal(encodedMixed, oracle(mixed), 'grande, misturado')
    assert.ok(encodedMixed.length >= N && encodedMixed.length <= 6 * N)
  },
  textosR27(enc, full) {
    const texts = generateTexts(full ? undefined : 4096)
    assert.equal(texts.length, 31)
    for (const t of texts) {
      const out = enc(t.text)
      assert.equal(out, oracle(t.text), `${t.id} (${t.label})`)
      assert.ok(out.length >= t.text.length && out.length <= 6 * t.text.length, `${t.id}: tamanho`)
      assert.equal(decodeHeldName(out), t.text, `${t.id}: ida e volta`)
    }
  },
}

/** Roda uma conferência: null se passou; `{ kind: 'divergencia' }` se uma asserção falhou; `{ kind: 'erro' }` se lançou outro erro. */
function run(name, enc, full) {
  try {
    CHECKS[name](enc, full)
    return null
  } catch (e) {
    return { kind: e?.code === 'ERR_ASSERTION' ? 'divergencia' : 'erro', message: String(e?.message ?? e).split('\n')[0] }
  }
}

// ------------------------------------------------------------------------------------------------ o codificador do produto

for (const name of Object.keys(CHECKS)) {
  test(`I2, codificador: ${name}`, () => {
    CHECKS[name](encodeHeldName, true)
  })
}

test('I2, oráculo: o oráculo independente concorda com os vetores escritos à mão', () => {
  for (const [t, expected] of VECTORS) assert.equal(oracle(t), expected, JSON.stringify(t))
  assert.equal(hex4(0), '0000')
  assert.equal(hex4(0xffff), 'ffff')
  assert.equal(hex4(0xa5), '00a5')
})

test('I2, codificador: é determinístico e não guarda estado entre chamadas', () => {
  const r = rng(0x1234)
  const texts = Array.from({ length: 200 }, () => randomText(r, 40))
  const first = texts.map((t) => encodeHeldName(t))
  const second = texts.slice().reverse().map((t) => encodeHeldName(t)).reverse()
  assert.deepEqual(second, first)
})

test('I2, fonte: o codificador de `src/` só usa charCodeAt e não usa APIs que unem pares ou trocam substitutos isolados', () => {
  const source = readFileSync(new URL('../../../src/progress/held-name.ts', import.meta.url), 'utf8')
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  assert.match(code, /\bcharCodeAt\b/)
  for (const forbidden of [/\bcodePointAt\b/, /\bfromCodePoint\b/, /\bnormalize\b/, /\bTextEncoder\b/, /\bTextDecoder\b/,
    /\btoWellFormed\b/, /\bisWellFormed\b/, /\.\.\./, /\bfor\s*\([^)]*\bof\b/, /\bSymbol\.iterator\b/, /\bArray\.from\b/]) {
    assert.doesNotMatch(code, forbidden)
  }
  assert.doesNotMatch(code, /^\s*import\b/m, 'função pura: sem importações')
})

test('I2, R27 como dados: origem e hash do módulo dos 31 textos (não é especificação nem critério da família `held-v1e.`)', () => {
  const file = new URL('../r27/textos.mjs', import.meta.url)
  const hash = createHash('sha256').update(readFileSync(file)).digest('hex')
  // o mesmo hash do módulo congelado no commit 968d158 e na conferência de integridade das Missões 87 e 88
  assert.equal(hash, 'b64fdc09995c74b6c092c248d8acd4bbe39d0a2031069c77f21c4f751d42771e')
  const texts = generateTexts()
  assert.deepEqual(texts.map((t) => t.id), Array.from({ length: 31 }, (_, i) => `T${String(i + 1).padStart(2, '0')}`))
  assert.equal(texts[30].text.length, 1048576)
})

// ------------------------------------------------------------------------------------------------ controles negativos (codificador)

/** Implementação por unidade, parametrizada: `isLiteral(u)` e `escape(u)`. */
const unitwise = (isLiteral, escape) => (text) => {
  let out = ''
  for (let i = 0; i < text.length; i++) {
    const u = text.charCodeAt(i)
    out += isLiteral(u) ? text.charAt(i) : escape(u)
  }
  return out
}
const okLiteral = (u) => u >= 0x20 && u <= 0x7e && u !== 0x5c
const okEscape = (u) => '\\u' + (0x10000 + u).toString(16).slice(1)
const correct = unitwise(okLiteral, okEscape)

/** Cada implementação incorreta precisa ser reprovada pela conferência indicada, por divergência de valor. */
const WRONG = [
  ['a barra invertida fica literal', unitwise((u) => u >= 0x20 && u <= 0x7e, okEscape), 'barraELiterais'],
  ['DEL (0x7F) fica literal', unitwise((u) => u >= 0x20 && u <= 0x7f && u !== 0x5c, okEscape), 'unidades'],
  ['o espaço (0x20) é escapado', unitwise((u) => u >= 0x21 && u <= 0x7e && u !== 0x5c, okEscape), 'unidades'],
  ['o til (0x7E) é escapado', unitwise((u) => u >= 0x20 && u <= 0x7d && u !== 0x5c, okEscape), 'unidades'],
  ['controles ficam literais', unitwise((u) => u >= 0x09 && u <= 0x7e && u !== 0x5c, okEscape), 'unidades'],
  ['qualquer unidade não ASCII fica literal', unitwise((u) => u >= 0x20 && u !== 0x5c, okEscape), 'unidades'],
  ['nada fica literal', unitwise(() => false, okEscape), 'vetores'],
  ['hexadecimal maiúsculo', unitwise(okLiteral, (u) => '\\u' + (0x10000 + u).toString(16).slice(1).toUpperCase()), 'unidades'],
  ['sem preenchimento com zeros', unitwise(okLiteral, (u) => '\\u' + u.toString(16)), 'unidades'],
  ['prefixo `\\x` em vez de `\\u`', unitwise(okLiteral, (u) => '\\x' + (0x10000 + u).toString(16).slice(1)), 'vetores'],
  ['byte menos significativo primeiro', unitwise(okLiteral, (u) => '\\u' + (0x100 + (u & 255)).toString(16).slice(1) + (0x100 + (u >> 8)).toString(16).slice(1)), 'unidades'],
  ['sete caracteres por escape', unitwise(okLiteral, (u) => '\\u0' + (0x10000 + u).toString(16).slice(1)), 'tamanho'],
  ['todas as unidades não literais viram o mesmo escape (não injetiva)', unitwise(okLiteral, () => '\\ufffd'), 'injetividade'],
  [
    'por ponto de código (junta os pares)',
    (text) => {
      let out = ''
      for (const ch of text) {
        const cp = ch.codePointAt(0)
        out += cp > 0xffff ? '\\u{' + cp.toString(16) + '}' : okLiteral(cp) ? ch : okEscape(cp)
      }
      return out
    },
    'pares',
  ],
  ['substituto isolado trocado por U+FFFD (toWellFormed)', (t) => correct(t.toWellFormed()), 'substitutosInvalidos'],
  ['conversão por UTF-8 (TextEncoder)', (t) => correct(new TextDecoder().decode(new TextEncoder().encode(t))), 'substitutosInvalidos'],
  ['normalização NFC', (t) => correct(t.normalize('NFC')), 'vetores'],
  ['trunca entradas grandes', (t) => correct(t.slice(0, 65536)), 'grandes'],
  ['a entrada vazia vira um caractere', (t) => (t === '' ? '_' : correct(t)), 'vazio'],
]

test('I2, controle negativo: a implementação correta escrita no teste passa todas as conferências (valida as conferências)', () => {
  for (const name of Object.keys(CHECKS)) assert.equal(run(name, correct, false), null, name)
})

for (const [label, wrong, expected] of WRONG) {
  test(`I2, controle negativo (codificador): ${label} é reprovada por «${expected}»`, () => {
    const result = run(expected, wrong, false)
    assert.notEqual(result, null, `a conferência «${expected}» deveria reprovar: ${label}`)
    assert.equal(result.kind, 'divergencia', `reprovada por erro de execução, não por divergência: ${result.message}`)
  })
}

// ------------------------------------------------------------------------------------------------ decodificador estrito

const VALID_ENCODINGS = [
  ['', ''], ['abc', 'abc'], ['\\u005c', '\\'], ['\\u005cu0041', '\\u0041'], ['a\\u00e9b', 'aéb'], ['\\ud800', '\ud800'],
  ['\\udc00\\ud800', '\udc00\ud800'], ['\\ud83d\\ude00', '\u{1F600}'], ['\\u0000\\u007f', '\x00\x7f'],
]
const INVALID_ENCODINGS = [
  'a\\', '\\u', '\\u12', '\\u12g4', '\\u00E9', '\\uD800', // fim abrupto, curto, não hexadecimal, maiúsculas
  '\\u0041', '\\u007e', '\\u0020', // escape de unidade que o codificador deixaria literal
  '\\x41', '\\n', '\\\\', '\\ ', // outros escapes e barras
  'é', '\x7f', '\n', '\t', '\ud800', '日', // unidades não literais sem escape
]

/** Conferência do decodificador. */
function checkDecoder(decode) {
  for (const [encoded, text] of VALID_ENCODINGS) assert.equal(decode(encoded), text, `decodificar ${JSON.stringify(encoded)}`)
  for (const encoded of INVALID_ENCODINGS) assert.throws(() => decode(encoded), undefined, `deveria recusar ${JSON.stringify(encoded)}`)
}

/** Decodificador complacente, com cada tolerância ligável (controle negativo do decodificador). */
function lenientDecoder({ upper = false, escapedLiteral = false, rawNonLiteral = false, loneBackslash = false, shortEscape = false }) {
  return (name) => {
    let out = ''
    let i = 0
    while (i < name.length) {
      const unit = name.charCodeAt(i)
      if (unit === 0x5c) {
        const digits = upper ? '0-9a-fA-F' : '0-9a-f'
        const m = new RegExp(`^u([${digits}]{${shortEscape ? '1,4' : '4'}})`).exec(name.slice(i + 1, i + 6))
        if (m === null) {
          if (loneBackslash) { out += '\\'; i += 1; continue }
          throw new RangeError('escape inválido')
        }
        const decoded = parseInt(m[1], 16)
        if (okLiteral(decoded) && !escapedLiteral) throw new RangeError('escape de unidade literal')
        out += String.fromCharCode(decoded)
        i += 1 + m[0].length
      } else if (okLiteral(unit) || rawNonLiteral) {
        out += name.charAt(i)
        i += 1
      } else throw new RangeError('unidade não literal')
    }
    return out
  }
}

test('I2, decodificador: o decodificador estrito aceita as escritas do codificador e recusa as outras', () => {
  checkDecoder(decodeHeldName)
  assert.throws(() => decodeHeldName(/** @type {any} */ (42)), TypeError)
})

test('I2, controle negativo (decodificador): a versão estrita escrita no teste passa a conferência (valida a conferência)', () => {
  checkDecoder(lenientDecoder({}))
})

for (const [label, options] of [
  ['aceita hexadecimal maiúsculo', { upper: true }],
  ['aceita o escape de uma unidade literal', { escapedLiteral: true }],
  ['aceita unidade não literal sem escape', { rawNonLiteral: true }],
  ['aceita barra invertida solta', { loneBackslash: true }],
  ['aceita escape curto (menos de quatro dígitos)', { shortEscape: true }],
]) {
  test(`I2, controle negativo (decodificador): o decodificador que ${label} é reprovado`, () => {
    assert.throws(() => checkDecoder(lenientDecoder(options)), assert.AssertionError)
  })
}
