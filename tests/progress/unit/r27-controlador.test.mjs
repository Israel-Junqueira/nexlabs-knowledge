// 5.1b, etapa 7: controlador e worker da R27. Os testes de comunicação, limite de vida, veredito, resultado tardio e encerramento
// usam o worker REAL (um processo filho Node) com um driver SIMULADO (`driver-falso.mjs`): não há motor, e nada aqui é medição.
// O contrato do driver do Playwright (quais chamadas levam `timeout`) é conferido com um substituto do `BrowserType`.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { EventEmitter } from 'node:events'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Execution, MARK_LIFE_LIMIT } from '../r27/controlador.mjs'
import { checkProfile, runExecution } from '../r27/execucao.mjs'
import { LIFE_LIMITS, LIMITS_VERSION, OPS, PLAYWRIGHT_TIMEOUT_MS, PLAYWRIGHT_TIMEOUT_OPS, limitFor } from '../r27/limites.mjs'
import { DriverError, ORIGIN, ORIGIN_HTML, createPlaywrightDriver } from '../r27/driver-playwright.mjs'
import { generateTexts, heldName } from '../r27/textos.mjs'
import { observeNames, unitsEqual } from '../r27/comparar.mjs'

const DRIVER = fileURLToPath(new URL('../r27/driver-falso.mjs', import.meta.url))
let n = 0
const created = [] // toda execução criada aqui; as que sobrarem vivas depois de uma asserção falha são encerradas no fim, por PID
after(() => {
  for (const e of created) if (e.child && e.exit === null) kill(e.pid)
})
function make({ fake = [], limits = {}, terminate, driverPath = DRIVER } = {}) {
  const calls = []
  const exec = new Execution({
    run: `t${++n}`,
    engine: 'fake',
    driverPath,
    limits: { ...LIFE_LIMITS, ...limits },
    env: { R27_FAKE: JSON.stringify(fake) },
    terminate: async (t) => {
      calls.push(t)
      if (t.pid === process.pid) throw new Error('terminate recebeu o PID do controlador') // nunca mata o processo de teste
      if (terminate) await terminate(t)
      else process.kill(t.pid, 'SIGKILL')
    },
  })
  created.push(exec)
  return { exec, calls }
}
const kill = (pid) => {
  try {
    process.kill(pid, 'SIGKILL')
  } catch {}
}
const EXIT = 5000
/** Roda uma execução completa sobre o driver simulado. */
async function run(opts, text = 'abc') {
  const { exec, calls } = make(opts)
  const rec = await runExecution(exec, { profileDir: `perfil-${n}`, text, exitLimitMs: EXIT })
  return { rec, exec, calls }
}

// ------------------------------------------------------------------ limites
test('R27 limites: os valores fixos e versionados da Dec-158, e o Playwright (30 000) separado da vida do worker (40 000)', () => {
  assert.equal(LIMITS_VERSION, 1)
  assert.equal(PLAYWRIGHT_TIMEOUT_MS, 30000)
  assert.deepEqual([...PLAYWRIGHT_TIMEOUT_OPS], ['launch', 'goto', 'reload'])
  for (const op of ['launch', 'goto', 'reload']) assert.equal(LIFE_LIMITS[op], 40000, op)
  for (const op of ['newPage', 'route', 'pages', 'setItem', 'length', 'key', 'getItem', 'close', 'handshake']) assert.equal(LIFE_LIMITS[op], 30000, op)
  assert.deepEqual([...OPS].sort(), ['close', 'getItem', 'goto', 'key', 'launch', 'length', 'newPage', 'pages', 'reload', 'route', 'setItem'])
  assert.ok(Object.isFrozen(LIFE_LIMITS))
  assert.equal(limitFor('key'), 30000)
  assert.throws(() => limitFor('desconhecida'), RangeError)
  assert.throws(() => limitFor('key', { key: 0 }), RangeError)
})

// ------------------------------------------------------------------ fluxo normal e transporte
test('R27 execução normal: handshake, início, gravação, L1, recarga, L2, reabertura, L3 e fechamento, cada leitura em chamadas separadas', async () => {
  const { rec, exec, calls } = await run()
  const name = heldName('abc')
  assert.equal(rec.handshake.status, 'ok')
  assert.equal(rec.start.ok, true)
  assert.deepEqual(rec.write, { status: 'ok' })
  const str = (valor) => ({ tipo: 'string', valor })
  for (const L of ['L1', 'L2', 'L3']) assert.deepEqual({ ...rec[L], names: [...rec[L].names], anomalias: [...rec[L].anomalias] }, { status: 'done', length: { tipo: 'number', valor: 1 }, names: [str(name)], value: str(''), exception: null, interruption: null, anomalias: [], enumeracaoAnomala: false }, L)
  assert.equal(rec.reload.status, 'ok')
  assert.equal(rec.closeBeforeReopen.status, 'ok')
  assert.equal(rec.reopen.ok, true)
  assert.equal(rec.finalClose.status, 'ok')
  assert.equal(rec.stoppedBy, null)
  assert.deepEqual(rec.late, [])
  const read = ['length', 'key', 'getItem']
  const start = ['launch', 'newPage', 'route', 'pages', 'goto']
  assert.deepEqual(rec.log.map((l) => l.op), ['handshake', ...start, 'setItem', ...read, 'reload', ...read, 'close', ...start, ...read, 'close'])
  assert.deepEqual(rec.log.slice(1).map((l) => l.seq), Array.from({ length: rec.log.length - 1 }, (_, i) => i + 1), 'numeração contígua')
  assert.ok(rec.log.every((l) => l.status === 'ok' && l.endedAt >= l.emittedAt))
  assert.equal(rec.unexpectedExit, false)
  assert.equal(exec.state, 'finished')
  assert.equal(calls.length, 1, 'ao fim de toda execução o worker ainda vivo é encerrado')
  assert.deepEqual(calls[0], { pid: exec.pid, run: exec.run, reason: 'fim da execução' })
  assert.equal(rec.cleanup.exited, true)
})

test('R27 transporte: os 31 textos, inclusive os surrogates isolados e o de 1 Mi, voltam do worker unidade por unidade', async () => {
  const { exec } = make()
  assert.equal((await exec.start()).status, 'ok')
  assert.equal((await exec.command('launch', { profileDir: 'p' })).status, 'ok')
  const texts = generateTexts()
  for (const t of texts) {
    const o = await exec.command('setItem', { name: heldName(t.text), value: '' })
    assert.deepEqual(o.result, { threw: false }, t.id)
  }
  const len = (await exec.command('length')).result.obs
  assert.deepEqual(len, { tipo: 'number', valor: 31 })
  const back = []
  for (let i = 0; i < len.valor; i++) {
    const k = (await exec.command('key', { index: i })).result.obs
    assert.equal(k.tipo, 'string')
    back.push(k.valor)
  }
  for (const t of texts) {
    const r = observeNames(back, heldName(t.text))
    assert.equal(r.exactPresent, true, t.id)
    assert.equal(r.exactCount, 1, t.id)
    const g = await exec.command('getItem', { name: heldName(t.text) })
    assert.deepEqual(g.result.obs, { tipo: 'string', valor: '' }, t.id)
  }
  assert.ok(back.every((b, i) => unitsEqual(b, heldName(texts[i].text))), 'a ordem e as unidades de código chegam iguais')
  await exec.finish({ exitLimitMs: EXIT })
})

test('R27 gravação: a exceção do armazenamento é dado (nome e mensagem), separando QuotaExceededError de outra, e as três leituras são feitas', async () => {
  for (const errName of ['QuotaExceededError', 'SecurityError']) {
    const { rec } = await run({ fake: [{ op: 'setItem', action: 'storage-throw', errName }] })
    assert.equal(rec.write.status, 'threw')
    assert.equal(rec.write.name, errName)
    assert.ok(rec.write.message.length > 0)
    for (const L of ['L1', 'L2', 'L3']) assert.equal(rec[L].status, 'done', `${errName} ${L}`)
    assert.deepEqual(rec.L1.length, { tipo: 'number', valor: 0 })
    assert.deepEqual(rec.L1.value, { tipo: null }, 'nulo: nada foi gravado')
    assert.equal(rec.stoppedBy, null)
  }
})

test('R27 leitura: a exceção encerra só aquela leitura (registra o que obteve antes) e as leituras seguintes continuam', async () => {
  let r = await run({ fake: [{ op: 'key', nth: 1, action: 'storage-throw', errName: 'SecurityError' }] })
  assert.deepEqual({ ...r.rec.L1.exception }, { call: 'key', index: 0, origin: 'storage', name: 'SecurityError', message: 'exceção simulada do armazenamento' })
  assert.deepEqual(r.rec.L1.length, { tipo: 'number', valor: 1 })
  assert.deepEqual([...r.rec.L1.names], [])
  assert.equal(r.rec.L1.value, undefined, 'getItem não é chamado depois da exceção')
  assert.equal(r.rec.L2.status, 'done')
  assert.equal(r.rec.L3.status, 'done')
  assert.equal(r.rec.stoppedBy, null)
  r = await run({ fake: [{ op: 'length', nth: 2, action: 'storage-throw', errName: 'SecurityError' }] })
  assert.equal(r.rec.L1.exception, null)
  assert.equal(r.rec.L2.exception.call, 'length')
  assert.equal(r.rec.L2.length, null)
  assert.equal(r.rec.L3.status, 'done')
  r = await run({ fake: [{ op: 'getItem', nth: 3, action: 'storage-throw', errName: 'SecurityError' }] })
  assert.equal(r.rec.L3.exception.call, 'getItem')
  assert.deepEqual([...r.rec.L3.names], [{ tipo: 'string', valor: heldName('abc') }], 'os nomes obtidos antes da exceção ficam registrados')
})

// ------------------------------------------------------------------ timeout do Playwright, distinto do limite de vida
test('R27: o TimeoutError do Playwright é erro da operação, não o limite de vida; a execução continua (L2 na página como estiver)', async () => {
  const { rec, exec, calls } = await run({ fake: [{ op: 'reload', action: 'pw-error', errName: 'TimeoutError' }] })
  assert.equal(rec.reload.status, 'error')
  assert.equal(rec.reload.error.origin, 'playwright')
  assert.equal(rec.reload.error.name, 'TimeoutError')
  assert.notEqual(rec.reload.status, 'life-limit')
  assert.equal(rec.reload.mark, undefined)
  assert.equal(rec.L2.status, 'done', 'depois do erro no recarregamento, L2 é feita')
  assert.equal(rec.L3.status, 'done')
  assert.equal(rec.stoppedBy, null)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].reason, 'fim da execução', 'o encerramento é o do fim normal, não o de um veredito')
  assert.equal(exec.unexpectedExit, false)
})

test('R27 início: erro do Playwright no goto inicial é falha do início, sem leituras, sem veredito de vida', async () => {
  const { rec } = await run({ fake: [{ op: 'goto', nth: 1, action: 'pw-error', errName: 'TimeoutError' }] })
  assert.equal(rec.start.ok, false)
  assert.equal(rec.start.failed.error.name, 'TimeoutError')
  assert.equal(rec.write.status, 'not-done')
  assert.equal(rec.L1.status, 'not-done')
  assert.equal(rec.stoppedBy, null)
})

// ------------------------------------------------------------------ limite de vida, veredito e encerramento
test('R27 limite de vida: expira no tempo contado da emissão, com a marca; o worker daquela execução é encerrado uma só vez', async () => {
  const { exec, calls } = make({ fake: [{ op: 'key', action: 'hang' }], limits: { key: 250 } })
  await exec.start()
  await exec.command('launch', { profileDir: 'p' })
  await exec.command('setItem', { name: heldName('abc'), value: '' })
  await exec.command('length')
  const t0 = performance.now()
  const o = await exec.command('key', { index: 0 })
  const elapsed = performance.now() - t0
  assert.equal(o.status, 'life-limit')
  assert.equal(o.mark, MARK_LIFE_LIMIT)
  assert.equal(o.limitMs, 250)
  assert.equal(o.op, 'key')
  assert.ok(elapsed >= 240 && elapsed < 1500, `veredito em ${elapsed} ms`)
  assert.equal(exec.state, 'abandoned')
  assert.equal(exec.unexpectedExit, false)
  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0], { pid: exec.pid, run: exec.run, reason: 'life-limit' })
  assert.notEqual(calls[0].pid, process.pid, 'o controlador nunca é o alvo')
  const after = await Promise.race([exec.command('getItem', { name: 'x' }), new Promise((r) => setTimeout(() => r({ status: 'pendurado' }), 2000))])
  assert.deepEqual(after, { status: 'not-executed', op: 'getItem', reason: 'abandoned' })
  const f = await exec.finish({ exitLimitMs: EXIT })
  assert.equal(f.exited, true)
  assert.equal(calls.length, 1, 'não encerra duas vezes')
  assert.equal(exec.unexpectedExit, false, 'o encerramento forçado depois do veredito não é encerramento inesperado')
  assert.equal(exec.log.at(-1).status, 'life-limit')
})

test('R27 limite de vida: conta da emissão, e não da mensagem de início do worker, que chega no meio do limite', async () => {
  // `busy-after` bloqueia o worker 100 ms depois de responder `pages`, por 350 ms. O `goto` é emitido em t=150 e só é lido em t≈450
  // (o início chega aí) e dura 250 ms. Contado da emissão, o limite de 400 ms expira em t≈550, antes do fim (t≈700);
  // se o relógio recomeçasse no início, o comando terminaria dentro do novo limite e daria "ok".
  const fake = [{ op: 'pages', action: 'busy-after', ms: 350 }, { op: 'goto', action: 'delay', ms: 250 }]
  const { exec, calls } = make({ fake, limits: { goto: 400 } })
  await exec.start()
  await exec.command('launch', { profileDir: 'p' })
  await exec.command('newPage')
  await exec.command('route')
  assert.equal((await exec.command('pages')).status, 'ok')
  await new Promise((r) => setTimeout(r, 150))
  const t0 = performance.now()
  const o = await exec.command('goto')
  const elapsed = performance.now() - t0
  assert.equal(o.status, 'life-limit')
  assert.equal(o.limitMs, 400)
  assert.ok(elapsed >= 390 && elapsed < 640, `veredito em ${elapsed} ms, contado da emissão`)
  await exec.finish({ exitLimitMs: EXIT })
  assert.equal(calls.length, 1)
})

test('R27 execução abandonada: as leituras seguintes ficam "não feitas, operação abandonada" e o resto da execução não é refeito', async () => {
  const { rec, exec, calls } = await run({ fake: [{ op: 'key', nth: 1, action: 'hang' }], limits: { key: 200 } })
  assert.equal(rec.L1.status, 'interrupted')
  assert.equal(rec.L1.interruption.status, 'life-limit')
  assert.equal(rec.L1.interruption.mark, MARK_LIFE_LIMIT)
  assert.equal(rec.stoppedBy.status, 'life-limit')
  for (const k of ['reload', 'L2', 'closeBeforeReopen', 'reopen', 'L3', 'finalClose']) {
    assert.equal(rec[k].status, 'not-done', k)
    assert.equal(rec[k].reason, 'não feita, operação abandonada', k)
  }
  assert.equal(rec.write.status, 'ok', 'a gravação anterior ao abandono continua registrada')
  assert.equal(calls.length, 1)
  assert.equal(exec.unexpectedExit, false)
})

test('R27 abandono na gravação e no fechamento final: a gravação fica abandonada e o fechamento final só é observação sobre leituras já feitas', async () => {
  let r = await run({ fake: [{ op: 'setItem', action: 'hang' }], limits: { setItem: 200 } })
  assert.equal(r.rec.write.status, 'life-limit')
  assert.equal(r.rec.L1.status, 'not-done')
  assert.equal(r.rec.L1.reason, 'não feita, operação abandonada')
  r = await run({ fake: [{ op: 'close', nth: 2, action: 'hang' }], limits: { close: 200 } })
  assert.equal(r.rec.finalClose.status, 'life-limit')
  for (const L of ['L1', 'L2', 'L3']) assert.equal(r.rec[L].status, 'done', L)
  assert.equal(r.calls.length, 1)
})

test('R27 handshake: o limite conta da criação do processo; expirado, o worker é encerrado e o comando seguinte não é executado', async () => {
  const { exec, calls } = make({ fake: [{ op: 'hello', action: 'hang' }], limits: { handshake: 300 } })
  const o = await exec.start()
  assert.equal(o.status, 'life-limit')
  assert.equal(o.op, 'handshake')
  assert.equal(o.limitMs, 300)
  assert.equal(o.mark, MARK_LIFE_LIMIT)
  assert.deepEqual((await exec.command('launch', { profileDir: 'p' })).status, 'not-executed')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].pid, exec.pid)
  assert.equal((await exec.finish({ exitLimitMs: EXIT })).exited, true)
})

test('R27 worker que cai: antes do handshake e no meio de uma operação, sem pedido do controlador, é encerramento inesperado', async () => {
  const m = make({ fake: [{ op: 'hello', action: 'exit' }] })
  const o = await m.exec.start()
  assert.equal(o.status, 'worker-exit')
  assert.equal(o.code, 3)
  assert.equal(m.exec.unexpectedExit, true)
  assert.equal(m.calls.length, 0, 'não há o que encerrar')
  const { rec, exec, calls } = await run({ fake: [{ op: 'getItem', nth: 2, action: 'exit' }] })
  assert.equal(rec.L1.status, 'done')
  assert.equal(rec.L2.status, 'interrupted')
  assert.equal(rec.L2.interruption.status, 'worker-exit')
  assert.equal(rec.unexpectedExit, true)
  assert.equal(rec.L3.reason, 'não feita, encerramento do motor')
  assert.equal(calls.length, 0)
  assert.equal(exec.state, 'exited')
})

test('R27 resultado tardio: a resposta que chega depois do veredito é descartada e contabilizada, e nunca vira resultado', async () => {
  const slowKill = (t) => new Promise((r) => setTimeout(() => (kill(t.pid), r()), 900))
  const { exec } = make({ fake: [{ op: 'key', action: 'delay', ms: 500 }], limits: { key: 150 }, terminate: slowKill })
  await exec.start()
  await exec.command('launch', { profileDir: 'p' })
  await exec.command('setItem', { name: heldName('abc'), value: '' })
  const o = await exec.command('key', { index: 0 })
  assert.equal(o.status, 'life-limit')
  await new Promise((r) => setTimeout(r, 700))
  assert.ok(exec.late.some((m) => m.type === 'res' && m.op === 'key'), JSON.stringify(exec.late))
  assert.equal(exec.log.at(-1).status, 'life-limit', 'o registro do comando não muda')
  assert.equal(exec.state, 'abandoned')
  await exec.finish({ exitLimitMs: EXIT })
  assert.equal(exec.unexpectedExit, false)
})

test('R27 mensagens de outra execução são descartadas e contabilizadas, sem afetar a operação em curso', async () => {
  const { exec } = make({ fake: [{ op: 'pages', action: 'foreign' }] })
  await exec.start()
  await exec.command('launch', { profileDir: 'p' })
  await exec.command('newPage')
  await exec.command('route')
  const o = await exec.command('pages')
  assert.equal(o.status, 'ok')
  assert.equal(exec.foreign.length, 1)
  assert.equal(exec.foreign[0].run, 'outra-execucao')
  await exec.finish({ exitLimitMs: EXIT })
})

// ------------------------------------------------------------------ erro do próprio teste
test('R27 erro do próprio teste: defeito no worker encerra a execução no ponto do erro; leituras restantes "não feitas", sem outros eventos', async () => {
  const { rec, exec, calls } = await run({ fake: [{ op: 'key', nth: 1, action: 'test-error' }] })
  assert.equal(rec.L1.status, 'interrupted')
  assert.equal(rec.L1.interruption.status, 'test-error')
  assert.equal(rec.L1.interruption.error.origin, 'test')
  assert.equal(rec.stoppedBy?.status, 'test-error')
  assert.equal(rec.L2.reason, 'não feita, erro do próprio teste')
  assert.equal(rec.L3.status, 'not-done')
  assert.equal(exec.state, 'test-error')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].reason, 'test-error')
})

test('R27 erro do próprio teste: o driver que não carrega é erro do teste já no handshake', async () => {
  const { exec } = make({ driverPath: fileURLToPath(new URL('../r27/nao-existe.mjs', import.meta.url)) })
  const o = await exec.start()
  assert.equal(o.status, 'test-error')
  assert.equal(o.op, 'handshake')
  assert.equal(o.error.origin, 'test')
  await exec.finish({ exitLimitMs: EXIT })
})

test('R27: o comando desconhecido ou fora de ordem é recusado pelo controlador; a falha do `terminate` fica registrada e não esconde o veredito', async () => {
  const { exec } = make()
  assert.throws(() => exec.command('launch'), /não foi iniciada/)
  await exec.start()
  assert.throws(() => exec.command('apagarTudo'), RangeError)
  const first = exec.command('launch', { profileDir: 'p' })
  assert.throws(() => exec.command('newPage'), /em andamento/)
  await first
  await exec.finish({ exitLimitMs: EXIT })
  assert.throws(() => new Execution({ run: 'x', engine: 'e', driverPath: 'd' }), TypeError)
  assert.throws(() => new Execution({ run: '', engine: 'e', driverPath: 'd', terminate() {} }), TypeError)
  const bad = make({
    fake: [{ op: 'launch', action: 'hang' }],
    limits: { launch: 150 },
    terminate: () => {
      throw new Error('taskkill falhou')
    },
  })
  await bad.exec.start()
  const o = await bad.exec.command('launch', { profileDir: 'p' })
  assert.equal(o.status, 'life-limit')
  await new Promise((r) => setImmediate(r)) // o encerramento corre em segundo plano: o veredito não o espera
  assert.equal(bad.exec.terminateError, 'taskkill falhou')
  kill(bad.exec.pid)
  await bad.exec.finish({ exitLimitMs: EXIT })
})

test('R27 fim da execução: encerra o worker ainda vivo uma vez; se ele já saiu, não encerra; o limite da espera é obrigatório', async () => {
  const { exec, calls } = make()
  await exec.start()
  await exec.command('launch', { profileDir: 'p' })
  await assert.rejects(() => exec.finish({}), RangeError)
  const f = await exec.finish({ exitLimitMs: EXIT })
  assert.deepEqual({ terminateCalled: f.terminateCalled, exited: f.exited }, { terminateCalled: true, exited: true })
  assert.equal(calls.length, 1)
  assert.deepEqual(await exec.finish({ exitLimitMs: EXIT }), { terminateCalled: true, exited: true, waitedMs: 0 })
  assert.equal(calls.length, 1)
  const ghost = make({ fake: [{ op: 'hello', action: 'exit' }] })
  await ghost.exec.start()
  const g = await ghost.exec.finish({ exitLimitMs: EXIT })
  assert.equal(g.terminateCalled, false)
  assert.equal(ghost.calls.length, 0)
})

// ------------------------------------------------------------------ continuação da execução
test('R27 reabertura: falha ao abrir a página deixa L3 "não feita"; falha no fechamento antes de L3 também (Dec-152); nenhuma é abandono', async () => {
  let r = await run({ fake: [{ op: 'launch', nth: 2, action: 'pw-error', errName: 'TimeoutError' }] })
  assert.equal(r.rec.L2.status, 'done')
  assert.equal(r.rec.reopen.ok, false)
  assert.equal(r.rec.reopen.failed.error.name, 'TimeoutError')
  assert.equal(r.rec.L3.status, 'not-done')
  assert.equal(r.rec.L3.cause, 'reopen-failed')
  assert.equal(r.rec.stoppedBy, null)
  r = await run({ fake: [{ op: 'close', nth: 1, action: 'pw-error', errName: 'Error' }] })
  assert.equal(r.rec.closeBeforeReopen.status, 'error')
  assert.equal(r.rec.reopen.status, 'not-done')
  assert.equal(r.rec.L3.status, 'not-done')
  assert.equal(r.rec.stoppedBy, null)
  r = await run({ fake: [{ op: 'route', nth: 2, action: 'hang' }], limits: { route: 200 } })
  assert.equal(r.rec.reopen.failed.status, 'life-limit', 'a preparação refeita na reabertura tem o seu limite de vida')
  assert.equal(r.rec.stoppedBy.status, 'life-limit')
  assert.equal(r.rec.L3.reason, 'não feita, operação abandonada')
})

test('R27 início: cada operação da preparação da página tem o seu limite de vida, na ordem newPage, route, pages', async () => {
  for (const op of ['newPage', 'route', 'pages']) {
    const r = await run({ fake: [{ op, nth: 1, action: 'hang' }], limits: { [op]: 150 } })
    assert.equal(r.rec.start.failed.status, 'life-limit', op)
    assert.equal(r.rec.start.failed.op, op)
    assert.equal(r.rec.write.status, 'not-done', op)
    assert.equal(r.rec.stoppedBy.op, op)
  }
  const r = await run({ fake: [{ op: 'route', nth: 1, action: 'hang' }], limits: { route: 150 } })
  assert.deepEqual(r.rec.start.steps.map((s) => s.op), ['launch', 'newPage', 'route'], '`pages()` não é chamada depois de uma falha anterior')
})

// ------------------------------------------------------------------ driver do Playwright (contrato, com substituto do BrowserType)
function stubEngine() {
  const calls = []
  const store = new Map()
  const fakeLocalStorage = {
    setItem(k, v) {
      if (store.has('__quota')) throw Object.assign(new Error('cota'), { name: 'QuotaExceededError' })
      store.set(k, v)
    },
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    key: (i) => [...store.keys()][i] ?? null,
    get length() {
      return store.size
    },
  }
  const pageEv = new EventEmitter()
  const browserEv = new EventEmitter()
  const browser = { on: (e, f) => browserEv.on(e, f) }
  const page = {
    on: (e, f) => pageEv.on(e, f),
    async route(...a) {
      calls.push(['route', a.length, a[0]])
      page.handler = a[1]
    },
    async goto(url, o) {
      calls.push(['goto', url, o])
      if (page.failGoto) throw Object.assign(new Error('Timeout 30000ms exceeded'), { name: 'TimeoutError' })
    },
    async reload(o) {
      calls.push(['reload', o])
    },
    async evaluate(fn, arg) {
      calls.push(['evaluate'])
      globalThis.localStorage = fakeLocalStorage
      try {
        return fn(arg)
      } finally {
        delete globalThis.localStorage
      }
    },
  }
  const context = {
    async newPage(...a) {
      calls.push(['newPage', a.length])
      return page
    },
    pages(...a) {
      calls.push(['pages', a.length])
      return [page]
    },
    browser: () => (stub.nullBrowser ? null : browser),
    async close() {
      calls.push(['close'])
      browserEv.emit('disconnected') // como o Chromium: o fechamento planejado também desconecta o navegador
    },
  }
  const stub = { nullBrowser: false }
  const engine = {
    async launchPersistentContext(dir, o) {
      calls.push(['launch', dir, o])
      return context
    },
  }
  return { engine, calls, page, store, pageEv, browserEv, stub }
}

test('R27 driver: `timeout: 30000` explícito em launchPersistentContext, goto e reload; newPage, route e pages sem opção de timeout (Dec-121, Dec-170)', async () => {
  const s = stubEngine()
  const d = createPlaywrightDriver(s.engine)
  await d.launch({ profileDir: 'perfil-x' })
  await d.newPage()
  await d.route()
  assert.deepEqual(await d.pages(), { count: 1, includesNew: true })
  await d.goto()
  await d.reload()
  await d.close()
  assert.deepEqual(s.calls[0], ['launch', 'perfil-x', { timeout: 30000 }])
  assert.deepEqual(s.calls.find((c) => c[0] === 'goto'), ['goto', ORIGIN, { timeout: 30000 }])
  assert.deepEqual(s.calls.find((c) => c[0] === 'reload'), ['reload', { timeout: 30000 }])
  assert.deepEqual(s.calls.find((c) => c[0] === 'newPage'), ['newPage', 0])
  assert.deepEqual(s.calls.find((c) => c[0] === 'route'), ['route', 2, '**/*'])
  assert.deepEqual(s.calls.find((c) => c[0] === 'pages'), ['pages', 0])
  assert.deepEqual(s.calls.map((c) => c[0]), ['launch', 'newPage', 'route', 'pages', 'goto', 'reload', 'close'], 'a ordem das chamadas')
})

test('R27 driver: a página de origem é fixa, servida por route, e não usa o armazenamento', async () => {
  const s = stubEngine()
  const d = createPlaywrightDriver(s.engine)
  await d.launch({ profileDir: 'p' })
  await d.newPage()
  await d.route()
  let fulfilled = null
  await s.page.handler({ fulfill: async (o) => (fulfilled = o) })
  assert.equal(fulfilled.status, 200)
  assert.equal(fulfilled.body, ORIGIN_HTML)
  assert.doesNotMatch(ORIGIN_HTML, /localStorage|sessionStorage|<script/i)
})

test('R27 driver: setItem, length, key e getItem são invocações separadas de page.evaluate, com a exceção da página devolvida como dado', async () => {
  const s = stubEngine()
  const d = createPlaywrightDriver(s.engine)
  await d.launch({ profileDir: 'p' })
  await d.newPage()
  const name = heldName('a')
  assert.deepEqual(await d.setItem({ name, value: '' }), { threw: false })
  assert.deepEqual(await d.length(), { threw: false, obs: { tipo: 'number', valor: 1 } })
  assert.deepEqual(await d.key({ index: 0 }), { threw: false, obs: { tipo: 'string', valor: name } })
  assert.deepEqual(await d.key({ index: 5 }), { threw: false, obs: { tipo: null } })
  assert.deepEqual(await d.getItem({ name }), { threw: false, obs: { tipo: 'string', valor: '' } })
  assert.equal(s.calls.filter((c) => c[0] === 'evaluate').length, 5, 'uma invocação por operação')
  s.store.set('__quota', '1')
  const q = await d.setItem({ name: heldName('b'), value: '' })
  assert.equal(q.threw, true)
  assert.equal(q.name, 'QuotaExceededError')
})

test('R27 driver: erro do Playwright vira DriverError com o nome original; qualquer outro erro é defeito do teste', async () => {
  const s = stubEngine()
  const d = createPlaywrightDriver(s.engine)
  await d.launch({ profileDir: 'p' })
  await d.newPage()
  s.page.failGoto = true
  await assert.rejects(() => d.goto(), (e) => e instanceof DriverError && e.pwName === 'TimeoutError')
  await assert.rejects(() => d.key({ index: -1 }), (e) => !(e instanceof DriverError))
  await assert.rejects(() => d.getItem({ name: 1 }), (e) => !(e instanceof DriverError))
  await assert.rejects(() => d.launch({}), (e) => !(e instanceof DriverError))
  const fresh = createPlaywrightDriver(stubEngine().engine)
  await assert.rejects(() => fresh.newPage(), (e) => !(e instanceof DriverError), 'sem motor iniciado é defeito do teste')
  await assert.rejects(() => fresh.close(), (e) => !(e instanceof DriverError))
})

test('R3/R27 driver: só grava chave held-v1 com valor "" — nunca a chave do progresso v1 nem a v2', async () => {
  const s = stubEngine()
  const d = createPlaywrightDriver(s.engine)
  await d.launch({ profileDir: 'p' })
  await d.newPage()
  for (const name of ['nexlabs.progress.v1', 'nexlabs.progress.v2', 'nexlabs.progress.v2.backup-v1.x', 'qualquer', '']) {
    await assert.rejects(() => d.setItem({ name, value: '' }), (e) => !(e instanceof DriverError), name)
  }
  await assert.rejects(() => d.setItem({ name: heldName('a'), value: '{"x":1}' }), (e) => !(e instanceof DriverError))
  assert.equal(s.store.size, 0, 'nada foi gravado')
})

test('R3/R27: o código do controlador e do worker nunca cita a chave `nexlabs.progress.v1` nem usa o armazenamento do app', () => {
  const dir = new URL('../r27/', import.meta.url)
  for (const f of readdirSync(dir)) {
    const src = readFileSync(new URL(f, dir), 'utf8')
    assert.doesNotMatch(src, /nexlabs\.progress\.v1\b/, f)
    assert.doesNotMatch(src, /src\/progress|src\/state|\.\.\/\.\.\/\.\.\/src/, f)
  }
})

// ------------------------------------------------------------------ rodada 38: correções da revisão complementar da etapa 7
const never = () => new Promise(() => {})
const within = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r('SEM RESPOSTA'), ms))])
async function prime(exec) {
  await exec.start()
  await exec.command('launch', { profileDir: 'p' })
  await exec.command('setItem', { name: heldName('abc'), value: '' })
}

test('R27 defeito 1: o veredito de vida não depende de o `terminate` terminar (com um encerramento que nunca volta, sai no limite)', async () => {
  const { exec, calls } = make({ fake: [{ op: 'key', action: 'hang' }], limits: { key: 200 }, terminate: never })
  await prime(exec)
  const t0 = Date.now()
  const o = await within(exec.command('key', { index: 0 }), 2500)
  const waited = Date.now() - t0
  kill(exec.pid)
  assert.notEqual(o, 'SEM RESPOSTA', 'o veredito ficou preso ao `terminate`')
  assert.equal(o.status, 'life-limit')
  assert.ok(waited < 1500, `o veredito levou ${waited} ms`)
  assert.equal(calls.length, 1, 'o encerramento foi pedido uma vez')
  assert.equal(exec.terminateReturned, false)
  await exec.finish({ exitLimitMs: EXIT })
})

test('R27 defeito 1: o `finish` espera só o fim do worker, por no máximo `exitLimitMs`, e não o retorno do `terminate`', async () => {
  const { exec } = make({ terminate: never })
  await prime(exec)
  const f = await within(exec.finish({ exitLimitMs: 300 }), 3000)
  kill(exec.pid)
  assert.notEqual(f, 'SEM RESPOSTA', 'o `finish` ficou preso ao `terminate`')
  assert.deepEqual({ terminateCalled: f.terminateCalled, exited: f.exited }, { terminateCalled: true, exited: false })
  assert.ok(f.waitedMs >= 250 && f.waitedMs < 2000, String(f.waitedMs))
})

test('R27 defeito 2: o registro entregue por `runExecution` é uma cópia estável, sem listas vivas do controlador', async () => {
  const { rec, exec } = await run({ fake: [{ op: 'pages', nth: 1, action: 'foreign' }, { op: 'goto', nth: 1, action: 'engine-end', signal: 'crash' }] })
  assert.equal(rec.foreign.length, 1)
  assert.equal(rec.engineEnds.length, 1)
  for (const k of ['late', 'foreign', 'invalid', 'log', 'engineEnds']) assert.notEqual(rec[k], exec[k], k)
  const before = JSON.stringify(rec)
  exec.late.push({ forjada: true })
  exec.foreign.push({ forjada: true })
  exec.invalid.push({ forjada: true })
  exec.engineEnds.push({ signal: 'forjado' })
  exec.log[0].status = 'forjado'
  exec.log.push({ forjado: true })
  assert.equal(JSON.stringify(rec), before, 'o registro entregue mudou depois da entrega')
})

test('R27 descartes: cada mensagem descartada tem o motivo, e o total (exigido pelo protocolo) inclui outra execução e malformadas', async () => {
  const { rec, exec } = await run({ fake: [{ op: 'route', nth: 1, action: 'duplicate' }, { op: 'pages', nth: 1, action: 'stray' }, { op: 'goto', nth: 1, action: 'foreign' }] })
  assert.deepEqual(rec.discarded, { total: 3, byReason: { duplicate: 1, 'other-operation': 1, 'other-run': 1 } })
  assert.deepEqual(rec.late.map((l) => l.reason).sort(), ['duplicate', 'other-operation'])
  exec._onMessage('lixo') // malformada
  exec._onMessage({ type: 'res', run: exec.run, seq: 1, op: 'launch', ok: true, result: {} }) // depois do fim da execução
  assert.deepEqual(exec.discarded(), { total: 5, byReason: { duplicate: 1, 'other-operation': 1, 'other-run': 1, malformed: 1, 'after-verdict': 1 } })
})

test('R27 defeito 3: o fim do motor é registrado com a operação em curso e coexiste com o tempo esgotado (Dec-101, Dec-111)', async () => {
  const { exec } = make({ fake: [{ op: 'key', action: 'engine-end', signal: 'crash' }, { op: 'key', action: 'hang' }], limits: { key: 250 } })
  await prime(exec)
  const o = await exec.command('key', { index: 0 })
  assert.equal(o.status, 'life-limit', 'o tempo esgotado continua sendo dado')
  assert.deepEqual(exec.engineEnds, [{ signal: 'crash', during: { op: 'key', seq: exec.log.at(-1).seq }, afterOp: 'setItem', beforeVerdict: true }])
  assert.equal(exec.late.length, 0, 'o aviso não é resultado tardio')
  await exec.finish({ exitLimitMs: EXIT })
})

test('R27 defeito 3: o fim do motor chega ao registro da execução sem decidir nada (a classificação é da LAC-1); depois do veredito, `beforeVerdict` é falso', async () => {
  const { rec } = await run({ fake: [{ op: 'reload', action: 'engine-end', signal: 'disconnected' }] })
  assert.deepEqual(rec.engineEnds.map((e) => [e.signal, e.during?.op, e.beforeVerdict]), [['disconnected', 'reload', true]])
  assert.equal(rec.unexpectedExit, false, 'o worker não caiu')
  assert.equal(rec.L3.status, 'done', 'a execução não é decidida aqui')
  const { exec } = make({ fake: [{ op: 'key', action: 'hang' }], limits: { key: 150 } })
  await prime(exec)
  assert.equal((await exec.command('key', { index: 0 })).status, 'life-limit')
  exec._onMessage({ type: 'engine-end', run: exec.run, signal: 'disconnected' })
  assert.equal(exec.engineEnds.at(-1).beforeVerdict, false)
  assert.equal(exec.late.length, 0)
  await exec.finish({ exitLimitMs: EXIT })
})

test('R27 defeito 3 (driver): `disconnected` e `crash` são avisados, o fechamento planejado não é queda, e a marca é por contexto', async () => {
  const s = stubEngine()
  const d = createPlaywrightDriver(s.engine)
  const seen = []
  d.onEngineEnd((x) => seen.push(x))
  assert.deepEqual(await d.launch({ profileDir: 'p' }), { watching: { disconnected: true } })
  await d.newPage()
  s.browserEv.emit('disconnected')
  s.pageEv.emit('crash')
  assert.deepEqual(seen, ['disconnected', 'crash'])
  seen.length = 0
  await d.close() // o stub desconecta o navegador, como o Chromium: planejado, não é queda
  assert.deepEqual(seen, [])
  await d.launch({ profileDir: 'p' })
  await d.newPage()
  s.browserEv.emit('disconnected') // o ouvinte do contexto já fechado continua silencioso; o do novo contexto avisa
  assert.deepEqual(seen, ['disconnected'])
  const sem = stubEngine()
  sem.stub.nullBrowser = true
  const d2 = createPlaywrightDriver(sem.engine)
  assert.deepEqual(await d2.launch({ profileDir: 'p' }), { watching: { disconnected: false } })
})

test('R27 D6: perfil não vazio, que não é diretório ou inválido é erro do próprio teste e impede o início, sem criar o worker', async () => {
  const base = mkdtempSync(join(tmpdir(), 'r27-perfil-'))
  try {
    const cheio = join(base, 'cheio')
    mkdirSync(cheio)
    writeFileSync(join(cheio, 'Default'), 'x')
    const arquivo = join(base, 'arquivo')
    writeFileSync(arquivo, 'x')
    const vazio = join(base, 'vazio')
    mkdirSync(vazio)
    assert.equal(checkProfile(join(base, 'nao-existe')), null)
    assert.equal(checkProfile(vazio), null)
    assert.equal(checkProfile(cheio)?.name, 'ProfileNotEmpty')
    assert.equal(checkProfile(arquivo)?.name, 'ProfileNotDirectory')
    assert.equal(checkProfile('')?.name, 'ProfileInvalid')
    assert.equal(checkProfile(undefined)?.name, 'ProfileInvalid')
    for (const dir of [cheio, arquivo]) {
      const { exec } = make()
      const rec = await runExecution(exec, { profileDir: dir, text: 'abc', exitLimitMs: EXIT })
      assert.equal(rec.stoppedBy?.status, 'test-error')
      assert.equal(rec.stoppedBy?.op, 'profile-check')
      assert.equal(rec.stoppedBy?.error.origin, 'test')
      assert.equal(rec.profileCheck?.ok, false)
      assert.equal(exec.pid, null, 'o worker não pode ser criado')
      assert.equal(exec.log.length, 0, 'nenhuma operação do protocolo')
      for (const k of ['handshake', 'write', 'L1', 'reload', 'L2', 'reopen', 'L3', 'finalClose']) assert.equal(rec[k]?.status, 'not-done', k)
      assert.equal(rec.cleanup.terminateCalled, false)
    }
    const { exec } = make()
    const rec = await runExecution(exec, { profileDir: vazio, text: 'abc', exitLimitMs: EXIT })
    assert.equal(rec.profileCheck.ok, true)
    assert.equal(rec.stoppedBy, null)
    assert.equal(rec.L3.status, 'done')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('R27: o protocolo oficial não ganhou operações (sequência exata de uma execução; a verificação de perfil não chama o navegador)', async () => {
  const { rec, exec } = await run()
  const triple = ['length', 'key', 'getItem']
  const start = ['launch', 'newPage', 'route', 'pages', 'goto']
  assert.deepEqual(rec.log.map((e) => e.op), ['handshake', ...start, 'setItem', ...triple, 'reload', ...triple, 'close', ...start, ...triple, 'close'])
  assert.equal(rec.log.length, 24)
  const d = createPlaywrightDriver(stubEngine().engine)
  assert.deepEqual(Object.keys(d).sort(), [...OPS, 'onEngineEnd'].sort(), 'o driver só tem as operações do protocolo e o aviso de fim do motor')
  assert.equal(exec.engineEnds.length, 0)
})

test('R27 D1: uma exceção de leitura encerra aquela leitura (sem `getItem`) e as leituras seguintes da execução continuam', async () => {
  const { rec } = await run({ fake: [{ op: 'key', nth: 1, action: 'storage-throw', errName: 'SecurityError' }] })
  assert.equal(rec.L1.status, 'done')
  assert.equal(rec.L1.exception.call, 'key')
  assert.equal(rec.L1.exception.name, 'SecurityError')
  assert.equal(rec.L1.value, undefined, '`getItem` não é chamado depois da exceção')
  assert.equal(rec.L2.exception, null)
  assert.equal(rec.L3.exception, null)
  assert.equal(rec.log.filter((e) => e.op === 'getItem').length, 2, 'só L2 e L3 chamam getItem')
})
