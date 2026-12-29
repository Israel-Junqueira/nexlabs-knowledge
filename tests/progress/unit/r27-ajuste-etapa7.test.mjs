// 5.1b, etapa 7: o ajuste das Dec-183 (itens 1 a 5), Dec-184 (item 3), Dec-188 e Dec-193 (itens 3 e 4) sobre o controlador e o worker da
// R27. Como nos demais testes da etapa 7, o worker é REAL (processo Node filho) com um driver SIMULADO: não há motor nem medição.
// Cada bloco abaixo corresponde a um bloqueador da auditoria (B1 e B2, B3, B4, B5). Não confundir quantidade com cobertura: cada teste
// diz qual requisito prova e o mutante de `mutants.mjs` que o derrubaria.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { Execution } from '../r27/controlador.mjs'
import { runExecution } from '../r27/execucao.mjs'
import { LIFE_LIMITS } from '../r27/limites.mjs'
import { observe, createPlaywrightDriver, loadEngine } from '../r27/driver-playwright.mjs'
import { classifyLoadFailure, playwrightLoadError, FASE_DRIVER, FASE_MODULO, FASE_PLAYWRIGHT } from '../r27/carga.mjs'
import { observeEnumeration, observeNames } from '../r27/comparar.mjs'
import { heldName } from '../r27/textos.mjs'
import vm from 'node:vm'

const R27 = fileURLToPath(new URL('../r27/', import.meta.url))
const DRIVER = join(R27, 'driver-falso.mjs')
const URL_FALSO = pathToFileURL(DRIVER).href
const URL_PW = pathToFileURL(join(R27, 'driver-playwright.mjs')).href
const EXIT = 5000
let n = 0
const created = []
const tmp = mkdtempSync(join(tmpdir(), 'r27-ajuste-'))
after(() => {
  for (const e of created) if (e.child && e.exit === null) try { process.kill(e.pid, 'SIGKILL') } catch {}
  rmSync(tmp, { recursive: true, force: true, maxRetries: 3 })
})
function make({ fake = [], limits = {}, driverPath = DRIVER } = {}) {
  const calls = []
  const exec = new Execution({
    run: `a${++n}`,
    engine: 'fake',
    driverPath,
    limits: { ...LIFE_LIMITS, ...limits },
    env: { R27_FAKE: JSON.stringify(fake) },
    terminate: async (t) => {
      calls.push(t)
      if (t.pid === process.pid) throw new Error('terminate recebeu o PID do controlador')
      try { process.kill(t.pid, 'SIGKILL') } catch {}
    },
  })
  created.push(exec)
  return { exec, calls }
}
async function run(opts, text = 'abc') {
  const { exec, calls } = make(opts)
  const rec = await runExecution(exec, { profileDir: join(tmp, `perfil-${n}`), text, exitLimitMs: EXIT })
  return { rec, exec, calls }
}
const str = (valor) => ({ tipo: 'string', valor })
const num = (valor) => ({ tipo: 'number', valor })
const opsOf = (rec) => rec.log.map((l) => l.op)

// ================================================================== B5 (condição da fase A): primeiro, para que uma regressão apareça como asserção
// antes de qualquer teste que dependa de um worker carregar o driver (a importação estática do Playwright pode travar o worker).

test('R27 Dec-193 (condição da fase A): o módulo do driver e a sua cadeia NÃO resolvem nem importam o Playwright; só `loadEngine` o importa', () => {
  const sem = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')
  const ler = (f) => sem(readFileSync(join(R27, f), 'utf8'))
  // 1) nenhum módulo da cadeia do worker tem importação estática do Playwright
  for (const f of ['worker.mjs', 'driver-playwright.mjs', 'driver-falso.mjs', 'carga.mjs', 'limites.mjs', 'textos.mjs']) {
    const src = ler(f)
    const estaticos = [...src.matchAll(/^\s*import\s+(?:[^'"\n]*?\sfrom\s+)?['"]([^'"]+)['"]/gm)].map((m) => m[1])
    assert.ok(!estaticos.some((s) => s === 'playwright' || s.startsWith('playwright/')), `${f} importa o Playwright estaticamente`)
    assert.ok(!/require\(\s*['"]playwright/.test(src), `${f} usa require do Playwright`)
  }
  // 2) no driver real, o ÚNICO `import()` dinâmico é o de `loadEngine`
  const drv = ler('driver-playwright.mjs')
  const ini = drv.indexOf('export async function loadEngine')
  const fim = drv.indexOf('\n}\n', ini)
  assert.ok(ini > 0 && fim > ini)
  const corpo = drv.slice(ini, fim)
  assert.match(corpo, /await import\(specifier\)/)
  const fora = drv.slice(0, ini) + drv.slice(fim)
  assert.doesNotMatch(fora, /\bimport\s*\(/, 'nenhum import() dinâmico fora de loadEngine')
  assert.equal([...drv.matchAll(/'playwright'/g)].length, 1, 'o nome do pacote aparece uma única vez (o padrão de loadEngine)')
  // 3) o worker só importa dinamicamente o módulo do driver
  const w = ler('worker.mjs')
  assert.equal([...w.matchAll(/\bimport\s*\(/g)].length, 1)
  assert.match(w, /await import\(pathToFileURL\(driverPath\)\.href\)/)
})

test('R27 Dec-193 (condição da fase A, em execução): carregar o módulo do driver não carrega o Playwright; só `loadEngine` o carrega', () => {
  const script = `
    import { createRequire } from 'node:module'
    const cache = () => Object.keys(createRequire(${JSON.stringify(pathToFileURL(join(R27, 'x.mjs')).href)}).cache).filter((k) => /[\\\\/]node_modules[\\\\/]playwright(-core)?[\\\\/]/.test(k)).length
    const antes = cache()
    const m = await import(${JSON.stringify(URL_PW)})
    const depoisDoModulo = cache()
    let carregou = null
    try { await m.loadEngine('chromium'); carregou = true } catch (e) { carregou = e.name }
    console.log(JSON.stringify({ antes, depoisDoModulo, depoisDeLoadEngine: cache(), carregou }))
  `
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8', timeout: 60000, cwd: R27 })
  assert.equal(r.status, 0, r.stderr)
  const o = JSON.parse(r.stdout.trim().split('\n').at(-1))
  assert.equal(o.antes, 0)
  assert.equal(o.depoisDoModulo, 0, 'o módulo do driver (fase A) não carregou o Playwright')
  assert.equal(o.carregou, true)
  assert.ok(o.depoisDeLoadEngine > 0, 'só `loadEngine` (fase B) o carregou')
})

// ================================================================== B1 e B2: Dec-183

/** O codificador REAL da página, contra um `localStorage` simulado que devolve `v`. */
const enc = (v) => {
  globalThis.localStorage = { getItem: () => v, key: () => v, get length() { return v } }
  try {
    return observe({ op: 'getItem', arg: 'x' })
  } finally {
    delete globalThis.localStorage
  }
}
const CASES = [
  ['texto', 'abc', str('abc')],
  ['texto vazio', '', str('')],
  ['unidade isolada U+D800', '\ud800', str('\ud800')],
  ['unidade isolada U+DC00', '\udc00', str('\udc00')],
  ['U+0000', 'a\u0000b', str('a\u0000b')],
  ['decomposto e + U+0301', 'e\u0301', str('e\u0301')],
  ['booleano verdadeiro', true, { tipo: 'boolean', valor: true }],
  ['booleano falso', false, { tipo: 'boolean', valor: false }],
  ['número finito', 1.5, num(1.5)],
  ['zero', 0, num(0)],
  ['menos zero', -0, { tipo: 'number', especial: '-0' }],
  ['NaN', NaN, { tipo: 'number', especial: 'NaN' }],
  ['Infinity', Infinity, { tipo: 'number', especial: 'Infinity' }],
  ['-Infinity', -Infinity, { tipo: 'number', especial: '-Infinity' }],
  ['bigint', 10n, { tipo: 'bigint', valor: '10' }],
  ['bigint além de 2^53', 2n ** 70n, { tipo: 'bigint', valor: '1180591620717411303424' }],
  ['bigint negativo', -(2n ** 64n), { tipo: 'bigint', valor: '-18446744073709551616' }],
  ['undefined', undefined, { tipo: 'undefined' }],
  ['função', () => 1, { tipo: 'function' }],
  ['symbol', Symbol('s'), { tipo: 'symbol' }],
  ['objeto', {}, { tipo: 'object', rotulo: '[object Object]' }],
  ['lista', [], { tipo: 'object', rotulo: '[object Array]' }],
  ['data', new Date(0), { tipo: 'object', rotulo: '[object Date]' }],
  ['null', null, { tipo: null }],
]

test('R27 Dec-183 (5): a codificação na página guarda o tipo e o valor exatos de cada caso, inclusive os especiais, sem simplificar', () => {
  for (const [nome, v, esperado] of CASES) {
    const r = enc(v)
    assert.equal(r.threw, false, nome)
    assert.deepEqual(r.obs, esperado, nome)
  }
  // a distinção que uma simplificação perderia
  assert.notDeepEqual(enc(-0).obs, enc(0).obs, '-0 não é 0')
  assert.notDeepEqual(enc(NaN).obs, enc(null).obs, 'NaN não é null')
  assert.notDeepEqual(enc(undefined).obs, enc(null).obs, 'undefined não é null')
  assert.notDeepEqual(enc(Infinity).obs, enc(-Infinity).obs)
  assert.notDeepEqual(enc(10n).obs, enc(10).obs, 'bigint não é number')
  assert.notDeepEqual(enc('10').obs, enc(10).obs, 'texto não é número')
  // as unidades de código do texto chegam exatas
  assert.equal(enc('\ud800').obs.valor.charCodeAt(0), 0xd800)
  assert.equal(enc('a\u0000b').obs.valor.length, 3)
  // os campos dos casos especiais: sem `valor`, e o tipo continua presente
  assert.deepEqual(Object.keys(enc(NaN).obs).sort(), ['especial', 'tipo'])
  assert.deepEqual(Object.keys(enc(undefined).obs), ['tipo'])
})

test('R27 Dec-183 (5): a codificação nunca lança exceção; a falha ao codificar é `ilegivel`, e a exceção do armazenamento continua sendo dado distinto', () => {
  const ruim = new Proxy({}, { get(_, k) { if (k === Symbol.toStringTag) throw new Error('não'); return undefined } })
  assert.deepEqual(enc(ruim).obs, { tipo: 'ilegivel' })
  // a exceção do armazenamento não passa pelo codificador
  globalThis.localStorage = { getItem() { throw Object.assign(new Error('bloqueado'), { name: 'SecurityError' }) } }
  try {
    assert.deepEqual(observe({ op: 'getItem', arg: 'x' }), { threw: true, name: 'SecurityError', message: 'bloqueado' })
  } finally {
    delete globalThis.localStorage
  }
  // até uma exceção de formato estranho não escapa
  globalThis.localStorage = { getItem() { throw { get message() { throw new Error('x') } } } }
  try {
    const r = observe({ op: 'getItem', arg: 'x' })
    assert.equal(r.threw, true)
  } finally {
    delete globalThis.localStorage
  }
})

test('R27 Dec-183 (5): a função da página é autocontida (o Playwright a serializa pelo texto) e devolve só dados puros', () => {
  const ctx = vm.createContext({ localStorage: { getItem: () => NaN, key: () => 1n, length: 0 } })
  const fora = vm.runInContext(`(${observe.toString()})`, ctx) // sem nada do módulo: se citasse algo de fora, falharia
  const r = fora({ op: 'getItem', arg: 'x' })
  assert.equal(r.threw, false)
  assert.equal(JSON.stringify(r), '{"threw":false,"obs":{"tipo":"number","especial":"NaN"}}')
  assert.equal(JSON.stringify(fora({ op: 'key', arg: 0 })), '{"threw":false,"obs":{"tipo":"bigint","valor":"1"}}')
})

test('R27 Dec-183 (5): ida e volta de cada tipo pelo transporte (worker real), pela cópia estável e pelo relatório serializado', async () => {
  const exprs = [
    ['texto', "'abc'", str('abc')],
    ['unidade isolada', "'\\ud800'", str('\ud800')],
    ['U+0000', "'a\\u0000b'", str('a\u0000b')],
    ['booleano', 'true', { tipo: 'boolean', valor: true }],
    ['número', '2.5', num(2.5)],
    ['menos zero', '-0', { tipo: 'number', especial: '-0' }],
    ['NaN', 'NaN', { tipo: 'number', especial: 'NaN' }],
    ['Infinity', 'Infinity', { tipo: 'number', especial: 'Infinity' }],
    ['-Infinity', '-Infinity', { tipo: 'number', especial: '-Infinity' }],
    ['bigint', '2n ** 70n', { tipo: 'bigint', valor: '1180591620717411303424' }],
    ['undefined', 'undefined', { tipo: 'undefined' }],
    ['função', '(() => 1)', { tipo: 'function' }],
    ['symbol', "Symbol('s')", { tipo: 'symbol' }],
    ['objeto', '({})', { tipo: 'object', rotulo: '[object Object]' }],
    ['data', 'new Date(0)', { tipo: 'object', rotulo: '[object Date]' }],
    ['null', 'null', { tipo: null }],
  ]
  for (const [nome, js, esperado] of exprs) {
    const { rec } = await run({ fake: [{ op: 'getItem', nth: 1, action: 'js', js }] })
    assert.deepEqual(rec.L1.value, esperado, `${nome}: no registro`)
    assert.deepEqual(JSON.parse(JSON.stringify(rec.L1.value)), esperado, `${nome}: no relatório serializado`)
    assert.equal(rec.L1.status, 'done', nome)
    assert.equal(rec.stoppedBy, null, nome)
  }
  // `length` e `key(i)` também chegam codificados e sem perda
  const { rec } = await run({ fake: [{ op: 'length', nth: 1, action: 'js', js: '2' }, { op: 'key', nth: 1, action: 'js', js: "'\\ud800'" }, { op: 'key', nth: 2, action: 'js', js: "'\\u0000'" }] })
  assert.deepEqual(rec.L1.length, num(2))
  assert.deepEqual([...rec.L1.names], [str('\ud800'), str('\u0000')])
  assert.deepEqual(JSON.parse(JSON.stringify(rec.L1)).names, [str('\ud800'), str('\u0000')])
})

test('R27 Dec-183 (1) e (4): `length` inválido é enumeração anômala: não chama `key(i)`, chama `getItem`, não é exceção nem erro do teste, e a execução segue', async () => {
  const invalidos = [
    ['NaN', 'NaN', { tipo: 'number', especial: 'NaN' }],
    ['negativo', '-1', num(-1)],
    ['fracionário', '1.5', num(1.5)],
    ['Infinity', 'Infinity', { tipo: 'number', especial: 'Infinity' }],
    ['texto', "'3'", str('3')],
    ['null', 'null', { tipo: null }],
    ['undefined', 'undefined', { tipo: 'undefined' }],
    ['bigint', '3n', { tipo: 'bigint', valor: '3' }],
  ]
  for (const [nome, js, obs] of invalidos) {
    const { rec } = await run({ fake: [{ op: 'length', nth: 1, action: 'js', js }] })
    assert.equal(rec.L1.status, 'done', nome)
    assert.deepEqual(rec.L1.length, obs, nome)
    assert.deepEqual([...rec.L1.anomalias], [{ causa: 'length', indice: null, valor: obs, length: obs }], nome)
    assert.equal(rec.L1.enumeracaoAnomala, true, nome)
    assert.equal(rec.L1.exception, null, 'não é exceção')
    assert.equal(rec.L1.interruption, null)
    assert.equal(rec.stoppedBy, null, 'não é erro do teste')
    assert.deepEqual([...rec.L1.names], [], 'sem `key(i)`')
    assert.deepEqual(rec.L1.value, str(''), '`getItem(nome)` é chamado')
    const ops = opsOf(rec)
    const l1 = ops.slice(ops.indexOf('setItem') + 1, ops.indexOf('reload'))
    assert.deepEqual(l1, ['length', 'getItem'], `${nome}: a leitura inválida só chama length e getItem`)
    assert.equal(rec.L2.status, 'done')
    assert.equal(rec.L2.enumeracaoAnomala, false, 'as leituras seguintes são normais')
    assert.equal(rec.L3.status, 'done')
    assert.ok(!rec.log.some((l) => l.status === 'test-error'))
  }
  // `-0` é o inteiro 0 (Dec-183 (1): "inteiro maior ou igual a zero"): não é anomalia
  const { rec } = await run({ fake: [{ op: 'length', nth: 1, action: 'js', js: '-0' }] })
  assert.deepEqual(rec.L1.length, { tipo: 'number', especial: '-0' })
  assert.equal(rec.L1.enumeracaoAnomala, false)
  assert.deepEqual([...rec.L1.anomalias], [])
})

test('R27 Dec-183 (1), (2) e (4): `key(i)` que não devolve texto é anomalia com índice, valor e length; a leitura continua até o fim', async () => {
  const fake = [
    { op: 'length', nth: 1, action: 'raw', obs: num(4) },
    { op: 'key', nth: 1, action: 'js', js: 'null' },
    { op: 'key', nth: 2, action: 'js', js: "'nome-normal'" },
    { op: 'key', nth: 3, action: 'js', js: '7' },
    { op: 'key', nth: 4, action: 'js', js: '({})' },
  ]
  const { rec } = await run({ fake })
  const L = rec.L1
  assert.equal(L.status, 'done')
  assert.equal(L.enumeracaoAnomala, true, 'a enumeração dessa leitura não é completa')
  assert.deepEqual([...L.anomalias].map((a) => [a.causa, a.indice]), [['key', 0], ['key', 2], ['key', 3]])
  assert.deepEqual(L.anomalias[0], { causa: 'key', indice: 0, valor: { tipo: null }, length: num(4) })
  assert.deepEqual(L.anomalias[1]?.valor, num(7))
  assert.deepEqual(L.anomalias[2]?.valor, { tipo: 'object', rotulo: '[object Object]' })
  assert.equal(L.names.length, 4, 'todos os `key(i)` válidos foram chamados')
  assert.deepEqual(L.names[1], str('nome-normal'))
  assert.deepEqual(L.value, str(''), '`getItem(nome)` foi chamado')
  assert.equal(L.exception, null)
  assert.equal(rec.stoppedBy, null, 'não é erro do próprio teste')
  assert.equal(opsOf(rec).slice(opsOf(rec).indexOf('setItem') + 1, opsOf(rec).indexOf('reload')).filter((o) => o === 'key').length, 4)
  // com a anomalia, um nome alterado já observado continua sendo divergência (Dec-183 (2)), e nada lança exceção
  const nome = heldName('abc')
  let r
  assert.doesNotThrow(() => { r = observeEnumeration([...L.names, str(heldName('abd'))], nome) })
  assert.equal(r.nonTextual, 3)
  assert.equal(r.exactPresent, false)
  assert.equal(r.altered.length, 2, 'o nome alterado observado é divergência')
  assert.equal(L.names[1]?.valor, 'nome-normal')
})

test('R27 Dec-183: o comparador aceita observações codificadas sem lançar exceção, e `observeNames` continua exigindo cadeias', () => {
  const nome = heldName('a')
  let r
  assert.doesNotThrow(() => { r = observeEnumeration([str(nome), { tipo: null }, { tipo: 'number', especial: 'NaN' }, str(heldName('b')), { tipo: 'ilegivel' }, { tipo: 'bigint', valor: '10' }], nome) })
  assert.deepEqual({ exactPresent: r.exactPresent, exactCount: r.exactCount, altered: r.altered.length, nonTextual: r.nonTextual }, { exactPresent: true, exactCount: 1, altered: 1, nonTextual: 4 })
  assert.doesNotThrow(() => observeEnumeration([null, undefined, 1, 'x', {}], nome))
  assert.deepEqual(observeEnumeration([], nome), { exactPresent: false, exactCount: 0, altered: [], nonTextual: 0 })
  assert.throws(() => observeEnumeration('a', nome), TypeError)
  assert.throws(() => observeNames([null], nome), TypeError) // a função antiga não mudou
})

// ================================================================== B3: Dec-184 (3)

test('R27 Dec-184 (3): a falha operacional do Playwright em setItem, length, key ou getItem termina a execução no ponto da falha', async () => {
  for (const op of ['length', 'key', 'getItem']) {
    const { rec, exec, calls } = await run({ fake: [{ op, nth: 1, action: 'pw-error', errName: 'Error' }] })
    assert.equal(rec.stoppedBy?.status, 'operational-failure', op)
    assert.equal(rec.stoppedBy?.op, op, op)
    assert.equal(rec.L1.status, 'interrupted', op)
    assert.equal(rec.L1.interruption?.call, op, op)
    assert.equal(rec.L1.exception, null, 'não é exceção do armazenamento')
    assert.equal(rec.L1.interruption?.error?.origin, 'playwright', op)
    for (const k of ['reload', 'L2', 'closeBeforeReopen', 'reopen', 'L3', 'finalClose']) {
      assert.equal(rec[k].status, 'not-done', `${op}: ${k}`)
      assert.equal(rec[k].reason, 'não feita, falha operacional', `${op}: ${k}`)
      assert.equal(rec[k].cause, 'operational-failure', `${op}: ${k}`)
    }
    assert.equal(opsOf(rec).at(-1), op, `${op}: nenhum comando depois da falha`)
    assert.ok(!opsOf(rec).includes('reload'), op)
    assert.equal(calls.length, 1, 'o worker é encerrado uma vez')
    assert.equal(exec.state, 'finished')
  }
  const { rec } = await run({ fake: [{ op: 'setItem', nth: 1, action: 'pw-error', errName: 'Error' }] })
  assert.equal(rec.write.status, 'operational-failure')
  assert.equal(rec.stoppedBy?.op, 'setItem')
  for (const k of ['L1', 'reload', 'L2', 'closeBeforeReopen', 'reopen', 'L3', 'finalClose']) assert.equal(rec[k].status, 'not-done', k)
  assert.equal(opsOf(rec).at(-1), 'setItem')
})

test('R27 Dec-184 (3): a falha operacional preserva o que a leitura já observou, com o índice do ponto da falha', async () => {
  const fake = [{ op: 'length', nth: 1, action: 'raw', obs: num(3) }, { op: 'key', nth: 2, action: 'pw-error', errName: 'Error' }]
  const { rec } = await run({ fake })
  assert.deepEqual(rec.L1.length, num(3))
  assert.deepEqual([...rec.L1.names], [str(heldName('abc'))], 'o primeiro key(0) ficou registrado')
  assert.equal(rec.L1.interruption?.call, 'key')
  assert.equal(rec.L1.interruption?.index, 1)
  assert.equal(rec.stoppedBy?.status, 'operational-failure')
})

test('R27 Dec-184 (1) e (3): a distinção é estrutural (status), nunca pelo nome ou texto: a exceção do armazenamento não termina a execução', async () => {
  for (const op of ['setItem', 'length', 'key', 'getItem']) {
    // exceção do armazenamento, com nome e mensagem que "parecem" do Playwright
    const { rec } = await run({ fake: [{ op, nth: 1, action: 'storage-throw', errName: 'TimeoutError' }] })
    assert.equal(rec.stoppedBy, null, op)
    assert.equal(rec.L2.status, 'done', op)
    assert.equal(rec.L3.status, 'done', op)
  }
  // falha do Playwright com nome que parece do armazenamento: continua sendo falha operacional
  const { rec } = await run({ fake: [{ op: 'getItem', nth: 1, action: 'pw-error', errName: 'QuotaExceededError' }] })
  assert.equal(rec.stoppedBy?.status, 'operational-failure')
  assert.equal(rec.L1.exception, null)
  // fora das quatro operações de page.evaluate, o erro do Playwright continua como antes (reload: L2 é feita)
  const r2 = await run({ fake: [{ op: 'reload', action: 'pw-error', errName: 'TimeoutError' }] })
  assert.equal(r2.rec.stoppedBy, null)
  assert.equal(r2.rec.L2.status, 'done')
})

// ================================================================== B4: Dec-188

test('R27 Dec-188: `pages()` sem a página criada por `newPage()` falha a preparação inicial, qualquer que seja a quantidade, sem ir ao `goto`', async () => {
  for (const count of [0, 3]) {
    const r = await run({ fake: [{ op: 'pages', nth: 1, action: 'pages-missing', count }] })
    assert.equal(r.rec.start.ok, false, `count ${count}`)
    assert.equal(r.rec.start.failed?.count, count)
  }
  const { rec, calls } = await run({ fake: [{ op: 'pages', nth: 1, action: 'pages-missing', count: 1 }] })
  assert.equal(rec.start.ok, false)
  assert.equal(rec.start.failed?.status, 'pages-check-failed')
  assert.equal(rec.start.failed?.op, 'pages')
  assert.equal(rec.start.failed?.count, 1)
  assert.deepEqual(rec.start.steps.map((s) => s.op), ['launch', 'newPage', 'route', 'pages'])
  assert.ok(!opsOf(rec).includes('goto'), 'não navega depois da falha')
  for (const k of ['write', 'L1', 'reload', 'L2', 'closeBeforeReopen', 'reopen', 'L3', 'finalClose']) assert.equal(rec[k].status, 'not-done', k)
  assert.equal(rec.write.cause, 'pages-check-failed')
  assert.equal(rec.stoppedBy, null, 'não é abandono nem erro do teste')
  assert.equal(calls.length, 1)
})

test('R27 Dec-188: `pages()` sem a página criada falha também a reabertura: L3 "não feita", L1 e L2 preservadas', async () => {
  const { rec } = await run({ fake: [{ op: 'pages', nth: 2, action: 'pages-missing', count: 1 }] })
  assert.equal(rec.start.ok, true, 'a preparação inicial passou')
  assert.equal(rec.L1.status, 'done')
  assert.equal(rec.L2.status, 'done')
  assert.equal(rec.reopen.ok, false)
  assert.equal(rec.reopen.failed?.status, 'pages-check-failed')
  assert.deepEqual(rec.reopen.steps.map((s) => s.op), ['launch', 'newPage', 'route', 'pages'])
  assert.equal(rec.L3.status, 'not-done')
  assert.equal(rec.L3.cause, 'reopen-failed')
  assert.equal(rec.finalClose.status, 'not-done')
  assert.equal(opsOf(rec).filter((o) => o === 'goto').length, 1, 'só o goto inicial')
  assert.equal(rec.stoppedBy, null)
})

test('R27 Dec-188: a quantidade de páginas é só observação (0, 1 ou 3 com a página criada não é falha) e fica registrada', async () => {
  for (const count of [0, 1, 3]) {
    const { rec } = await run({ fake: [{ op: 'pages', action: 'pages-count', count }] })
    assert.equal(rec.start.ok, true, `count ${count}`)
    assert.equal(rec.reopen.ok, true, `count ${count}`)
    const passo = rec.start.steps.find((s) => s.op === 'pages')
    assert.deepEqual(passo.result, { count, includesNew: true })
    assert.equal(rec.reopen.steps.find((s) => s.op === 'pages').result.count, count)
  }
})

test('R27 Dec-188 (driver): `includesNew` é verdadeiro só quando a página criada por `newPage()` nesta preparação está na lista', async () => {
  const { engine, stub } = stubEngine()
  const d = createPlaywrightDriver(engine)
  await d.launch({ profileDir: 'p' })
  await d.newPage()
  assert.deepEqual(await d.pages(), { count: 1, includesNew: true })
  stub.pagesOverride = () => []
  assert.deepEqual(await d.pages(), { count: 0, includesNew: false })
  stub.pagesOverride = () => [{ outra: true }, { outra2: true }]
  assert.deepEqual(await d.pages(), { count: 2, includesNew: false }, 'duas páginas, nenhuma é a criada')
  stub.pagesOverride = (p) => [{ outra: true }, p]
  assert.deepEqual(await d.pages(), { count: 2, includesNew: true })
})

// ================================================================== B5: Dec-193 (3) e (4)

/** Substituto mínimo do `BrowserType` (sem navegador): só o que `pages()` precisa. */
function stubEngine() {
  const stub = { pagesOverride: null }
  const page = { on() {}, async route() {}, async goto() {}, async reload() {}, async evaluate() {} }
  const context = {
    async newPage() {
      return page
    },
    pages: () => (stub.pagesOverride ? stub.pagesOverride(page) : [page]),
    browser: () => null,
    async close() {},
  }
  return { engine: { async launchPersistentContext() { return context } }, stub }
}

const err = (props) => Object.assign(new Error('mensagem irrelevante'), props)
test('R27 Dec-193 (4): a classificação usa a fase, o código e a origem do módulo, nunca a mensagem do erro', () => {
  const local = pathToFileURL(join(R27, 'x.mjs')).href
  const emNodeModules = pathToFileURL(join(R27, '..', 'node_modules', 'playwright', 'index.js')).href
  const t = (e, fase) => {
    const c = classifyLoadFailure(e, fase)
    return [c.classe, c.origem]
  }
  // fase A (módulo do teste)
  assert.deepEqual(t(new SyntaxError('x'), FASE_MODULO), ['teste', 'proprio'])
  assert.deepEqual(t(err({ code: 'ERR_MODULE_NOT_FOUND', url: local }), FASE_MODULO), ['teste', 'proprio'], 'outro módulo do próprio teste que falta')
  assert.deepEqual(t(err({ code: 'ERR_MODULE_NOT_FOUND' }), FASE_MODULO), ['ambigua', 'indeterminada'], 'pacote que falta: origem não estabelecida')
  assert.deepEqual(t(err({ code: 'ERR_MODULE_NOT_FOUND', url: emNodeModules }), FASE_MODULO), ['ambigua', 'indeterminada'], 'arquivo de dependência instalada')
  assert.deepEqual(t(err({ code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' }), FASE_MODULO), ['ambigua', 'indeterminada'])
  assert.deepEqual(t(err({ code: 'ERR_UNSUPPORTED_DIR_IMPORT', url: local }), FASE_MODULO), ['ambigua', 'indeterminada'], 'código fora dos conhecidos')
  // fase B (Playwright): só o que falhou na própria chamada de importação leva a marca
  assert.deepEqual(t(playwrightLoadError(err({ code: 'ERR_MODULE_NOT_FOUND' })), FASE_PLAYWRIGHT), ['ambigua', 'playwright'])
  assert.deepEqual(t(playwrightLoadError(new SyntaxError('x')), FASE_PLAYWRIGHT), ['ambigua', 'playwright'], 'sem código também é ambígua')
  assert.deepEqual(t(new TypeError('x'), FASE_PLAYWRIGHT), ['teste', 'proprio'], 'defeito do próprio loadEngine')
  // fase C e fase desconhecida
  assert.deepEqual(t(new TypeError('x'), FASE_DRIVER), ['teste', 'proprio'])
  assert.deepEqual(t(new TypeError('x'), 'fase-inventada'), ['ambigua', 'indeterminada'])
  // A MENSAGEM NÃO DECIDE: mensagens trocadas não mudam a classe
  assert.deepEqual(t(err({ message: "Cannot find package 'playwright' imported from x" }), FASE_MODULO), ['teste', 'proprio'], 'cita o playwright, mas é erro do módulo do teste')
  assert.deepEqual(t(Object.assign(new Error("Cannot find module 'tests/progress/r27/driver.mjs'"), { code: 'ERR_MODULE_NOT_FOUND' }), FASE_MODULO), ['ambigua', 'indeterminada'], 'cita um arquivo do projeto, mas a origem não é demonstrável')
  assert.deepEqual(t(playwrightLoadError(Object.assign(new Error('arquivo do projeto ausente'), { code: 'ERR_MODULE_NOT_FOUND' })), FASE_PLAYWRIGHT), ['ambigua', 'playwright'])
  assert.deepEqual(t(Object.assign(new Error("Cannot find package 'playwright'"), { code: 'ERR_MODULE_NOT_FOUND' }), FASE_PLAYWRIGHT), ['teste', 'proprio'], 'sem a marca da importação do Playwright')
  // um erro de formato estranho não derruba a classificação
  assert.doesNotThrow(() => classifyLoadFailure({ get message() { throw new Error('x') } }, FASE_MODULO))
})

/** Escreve um módulo de driver em arquivo temporário e roda o worker real com ele; devolve o desfecho do handshake. */
async function handshakeWith(source, nome) {
  const caminho = join(tmp, nome)
  writeFileSync(caminho, source)
  const { exec, calls } = make({ driverPath: caminho })
  const o = await exec.start()
  await exec.finish({ exitLimitMs: EXIT })
  return { o, exec, calls }
}

test('R27 Dec-193 (1) e (4): outro módulo do próprio teste que falha ao carregar continua sendo erro do teste, qualquer que seja a mensagem', async () => {
  const faltando = await handshakeWith(`import './nao-existe-no-projeto.mjs'\nexport const createDriver = () => ({})`, 'a-faltando.mjs')
  assert.equal(faltando.o.status, 'test-error')
  assert.equal(faltando.o.error?.origin, 'test')
  assert.equal(faltando.o.error?.fase, FASE_MODULO)
  assert.equal(faltando.o.error?.code, 'ERR_MODULE_NOT_FOUND')
  const sintaxe = await handshakeWith(`export const x = (`, 'a-sintaxe.mjs')
  assert.equal(sintaxe.o.status, 'test-error')
  assert.equal(sintaxe.o.error?.name, 'SyntaxError')
  // a mensagem cita o Playwright, mas o erro é lançado ao avaliar um módulo do próprio teste
  const cita = await handshakeWith(`throw new Error("Cannot find package 'playwright' imported from tests")`, 'a-cita.mjs')
  assert.equal(cita.o.status, 'test-error')
  assert.equal(cita.o.error?.classe, 'teste')
  for (const r of [faltando, sintaxe, cita]) {
    assert.equal(r.calls.length, 1, 'o worker é encerrado uma vez')
    assert.equal(r.calls[0]?.reason, 'test-error', 'pelo veredito de erro do teste')
  }
})

test('R27 Dec-193 (3) e (4): a falha de resolução ou importação do Playwright (fase B) é ambígua, por marca e código, e não é erro do teste', async () => {
  const fonte = (corpo) => `import { createDriver as cd } from '${URL_FALSO}'\nimport { loadEngine as real } from '${URL_PW}'\nexport const createDriver = cd\nexport const loadEngine = ${corpo}`
  // a falha real de `import()`: o mesmo código que um módulo do projeto ausente produz, mas com origem Playwright
  const a = await handshakeWith(fonte(`(nome) => real(nome, 'pacote-playwright-inexistente-r27')`), 'b-pw-ausente.mjs')
  assert.equal(a.o.status, 'ambiguous-load')
  assert.equal(a.o.error?.origin, 'load')
  assert.equal(a.o.error?.fase, FASE_PLAYWRIGHT)
  assert.equal(a.o.error?.classe, 'ambigua')
  assert.equal(a.o.error?.origem, 'playwright')
  assert.equal(a.o.error?.code, 'ERR_MODULE_NOT_FOUND')
  assert.equal(a.exec.state, 'ambiguous-load')
  // a mesma falha de importação do Playwright SEM código (um erro ao avaliar o pacote): continua ambígua
  const b = await handshakeWith(`import { playwrightLoadError } from '${pathToFileURL(join(R27, 'carga.mjs')).href}'\nimport { createDriver as cd } from '${URL_FALSO}'\nexport const createDriver = cd\nexport const loadEngine = () => { throw playwrightLoadError(new SyntaxError('qualquer')) }`, 'b-sem-codigo.mjs')
  assert.equal(b.o.status, 'ambiguous-load')
  assert.equal(b.o.error?.code, null)
  // um defeito do próprio loadEngine (não é a importação do Playwright) continua sendo erro do teste
  const c = await handshakeWith(fonte(`() => { throw new TypeError("Cannot find package 'playwright'") }`), 'b-proprio.mjs')
  assert.equal(c.o.status, 'test-error')
  assert.equal(c.o.error?.fase, FASE_PLAYWRIGHT)
  assert.equal(c.o.error?.origem, 'proprio')
  assert.equal(a.calls[0]?.reason, 'ambiguous-load', 'o caso ambíguo encerra o worker pelo próprio veredito')
  assert.equal(b.calls[0]?.reason, 'ambiguous-load')
  assert.equal(c.calls[0]?.reason, 'test-error')
  for (const r of [a, b, c]) assert.equal(r.calls.length, 1, 'o worker é encerrado uma vez')
})

test('R27 Dec-193 (3) e (5): a origem não estabelecida na fase A (pacote ausente, sem origem de arquivo) é tratada como ambígua', async () => {
  const r = await handshakeWith(`import 'pacote-bare-inexistente-r27'\nexport const createDriver = () => ({})`, 'a-bare.mjs')
  assert.equal(r.o.status, 'ambiguous-load')
  assert.equal(r.o.error?.fase, FASE_MODULO)
  assert.equal(r.o.error?.origem, 'indeterminada')
  assert.equal(r.o.error?.code, 'ERR_MODULE_NOT_FOUND')
  // um `fatal` sem a classificação estrutural também não vira erro do teste
  const { exec } = make()
  assert.equal((await exec.start()).status, 'ok')
  const q = exec.command('launch', { profileDir: 'x' })
  exec._onMessage({ type: 'fatal', run: exec.run, error: { name: 'Error', message: 'sem classe' } })
  assert.equal((await q).status, 'ambiguous-load')
  await exec.finish({ exitLimitMs: EXIT })
})

test('R27 Dec-193 (3): o caso ambíguo interrompe a execução no ponto da carga; as operações ficam "não feitas" e não há classificação de erro do teste', async () => {
  const caminho = join(tmp, 'c-completo.mjs')
  writeFileSync(caminho, `import { createDriver as cd } from '${URL_FALSO}'\nimport { loadEngine as real } from '${URL_PW}'\nexport const createDriver = cd\nexport const loadEngine = (n) => real(n, 'pacote-playwright-inexistente-r27')`)
  const { exec, calls } = make({ driverPath: caminho })
  const rec = await runExecution(exec, { profileDir: join(tmp, 'perfil-c'), text: 'abc', exitLimitMs: EXIT })
  assert.equal(rec.handshake.status, 'ambiguous-load')
  assert.equal(rec.stoppedBy?.status, 'ambiguous-load')
  assert.equal(rec.start.ok, false)
  for (const k of ['write', 'L1', 'reload', 'L2', 'closeBeforeReopen', 'reopen', 'L3', 'finalClose']) {
    assert.equal(rec[k].status, 'not-done', k)
    assert.equal(rec[k].cause, 'ambiguous-load', k)
  }
  assert.ok(!rec.log.some((l) => l.status === 'test-error'))
  assert.equal(calls.length, 1)
  assert.equal(rec.cleanup.exited, true)
})

test('R27 Dec-193 (3) e (4) (driver real): `loadEngine` marca só a falha de `import()` do Playwright, com o código original, e não carrega nada em outro lugar', async () => {
  const pegar = async (fn) => {
    try {
      await fn()
      return null
    } catch (e) {
      return e
    }
  }
  const e1 = await pegar(() => loadEngine('chromium', 'pacote-playwright-inexistente-r27'))
  assert.equal(e1?.name, 'PlaywrightLoadError')
  assert.equal(e1?.r27Origem, 'importacao-do-playwright')
  assert.equal(e1?.code, 'ERR_MODULE_NOT_FOUND', 'o código original é preservado')
  assert.equal(typeof e1?.causaMensagem, 'string', 'a mensagem original fica só como evidência')
  // o erro do próprio teste (motor que o pacote não oferece) não leva a marca
  const e2 = await pegar(() => loadEngine('motor-inexistente'))
  assert.equal(e2?.name, 'Error')
  assert.equal(e2?.r27Origem, undefined)
})
