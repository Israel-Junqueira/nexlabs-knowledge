// 5.1b, etapa 2: adaptador para `window.localStorage` (Dec-90). Um `Storage` simulado com protótipo, como o do navegador.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { webStorage } from '../../../src/state/web-storage.ts'
import { dismiss, load, setStatus } from '../../../src/progress/session.ts'
import { KEY_V1 } from '../../../src/progress/classify.ts'
import { err, memStorage, T0, T1, X1, v1WriteAttempts } from './helpers.mjs'

/** Como o `Storage` do navegador: os métodos ficam no protótipo, e `length` é um acessor do protótipo. */
class FakeStorage {
  #m = new Map()
  getItem(k) {
    return this.#m.has(k) ? this.#m.get(k) : null
  }
  setItem(k, v) {
    this.#m.set(k, String(v))
  }
  key(i) {
    return [...this.#m.keys()][i] ?? null
  }
  get length() {
    return this.#m.size
  }
}

test('repassa as quatro operações com os mesmos argumentos e resultados, inclusive null', () => {
  const fake = new FakeStorage()
  const w = webStorage(() => fake)
  assert.equal(w.getItem('a'), null)
  assert.equal(w.length, 0)
  assert.equal(w.key(0), null)
  assert.equal(w.setItem('a', '1'), undefined)
  assert.equal(w.setItem('b', ''), undefined)
  assert.equal(w.getItem('a'), '1')
  assert.equal(w.getItem('b'), '')
  assert.equal(w.length, 2)
  assert.deepEqual([w.key(0), w.key(1), w.key(2)], ['a', 'b', null])
  assert.equal(fake.getItem('a'), '1')
})

test('não altera textos: unidades de código e controles chegam e voltam iguais', () => {
  const fake = new FakeStorage()
  const w = webStorage(() => fake)
  const t = 'a\u0000𐀀\udc00\ud800 é😀'
  w.setItem('k', t)
  assert.equal(w.getItem('k'), t)
})

test('não captura exceção de nenhuma das quatro operações: a mesma exceção chega a quem chamou', () => {
  for (const op of ['getItem', 'setItem', 'key', 'length']) {
    const e = err('QuotaExceededError')
    const throwing = {
      getItem: () => 0,
      setItem: () => 0,
      key: () => 0,
      length: 0,
    }
    if (op === 'length') Object.defineProperty(throwing, 'length', { get: () => { throw e } })
    else throwing[op] = () => { throw e }
    const w = webStorage(() => throwing)
    const run = { getItem: () => w.getItem('a'), setItem: () => w.setItem('a', 'b'), key: () => w.key(0), length: () => w.length }[op]
    assert.throws(run, (got) => got === e, op)
  }
})

test('procura o Storage e o método a cada chamada: Storage.prototype substituído depois da criação vale logo', () => {
  const fake = new FakeStorage()
  const w = webStorage(() => fake)
  w.setItem('a', '1')
  const orig = { set: FakeStorage.prototype.setItem, get: FakeStorage.prototype.getItem, key: FakeStorage.prototype.key }
  const lenDesc = Object.getOwnPropertyDescriptor(FakeStorage.prototype, 'length')
  try {
    FakeStorage.prototype.setItem = () => { throw err('QuotaExceededError') }
    FakeStorage.prototype.getItem = () => 'trocado'
    FakeStorage.prototype.key = () => 'nome-trocado'
    Object.defineProperty(FakeStorage.prototype, 'length', { configurable: true, get: () => 7 })
    assert.throws(() => w.setItem('b', '2'), { name: 'QuotaExceededError' })
    assert.equal(w.getItem('a'), 'trocado')
    assert.equal(w.key(0), 'nome-trocado')
    assert.equal(w.length, 7)
  } finally {
    FakeStorage.prototype.setItem = orig.set
    FakeStorage.prototype.getItem = orig.get
    FakeStorage.prototype.key = orig.key
    Object.defineProperty(FakeStorage.prototype, 'length', lenDesc)
  }
  assert.equal(w.getItem('a'), '1')
})

test('a fonte só é consultada nas operações: criar o adaptador não acessa o Storage; o erro do acesso surge na operação', () => {
  let calls = 0
  const e = err('SecurityError')
  let w
  assert.doesNotThrow(() => {
    w = webStorage(() => {
      calls++
      throw e
    })
  })
  assert.equal(calls, 0)
  for (const f of [() => w.getItem('a'), () => w.setItem('a', 'b'), () => w.key(0), () => w.length]) assert.throws(f, (got) => got === e)
  assert.equal(calls, 4)
})

test('superfície mínima: só as quatro operações, sem removeItem nem clear', () => {
  const w = webStorage(() => new FakeStorage())
  assert.deepEqual(Object.getOwnPropertyNames(w).sort(), ['getItem', 'key', 'length', 'setItem'])
  assert.equal(w.removeItem, undefined)
  assert.equal(w.clear, undefined)
})

test('R3 pelo adaptador: carga, status e fechamento de aviso nunca gravam nem apagam a v1; a v1 fica intacta', () => {
  const v1 = JSON.stringify({ alpha: 'mastered', beta: 'learning', ghost: 'learning' })
  const spy = memStorage({ [KEY_V1]: v1 })
  const w = webStorage(() => spy)
  const s = load(w, [X1], T0)
  assert.equal(setStatus(s, 'demo:gamma@x1', 'learning', T1), true)
  dismiss(s, 'dados-ilegiveis', [], T1)
  assert.equal(spy.data.get(KEY_V1), v1)
  assert.ok(!spy.sets().includes(KEY_V1))
  assert.ok(!spy.log.some((l) => l[0] === 'remove' || l[0] === 'clear'))
  assert.ok(spy.sets().includes('nexlabs.progress.v2'))
  assert.equal(v1WriteAttempts.length, 0)
})

test('R3 pelo adaptador: com a gravação da v2 falhando, a v1 continua sem gravação e a falha chega ao protocolo', () => {
  const v1 = JSON.stringify({ alpha: 'mastered' })
  const spy = memStorage({ [KEY_V1]: v1 })
  spy.fail.set = () => err('QuotaExceededError')
  const s = load(webStorage(() => spy), [X1], T0)
  assert.equal(s.writeFailed, true)
  assert.equal(spy.data.get(KEY_V1), v1)
  assert.equal(v1WriteAttempts.length, 0)
})
