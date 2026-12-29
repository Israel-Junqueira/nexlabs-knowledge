// 5.1b, etapa 8c: `Execution.closeAndAccount` (contabilização posterior, Dec-194 (2)): método ADITIVO do controlador.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Execution } from '../r27/controlador.mjs'

const R27 = join(dirname(fileURLToPath(import.meta.url)), '..', 'r27')
const nova = (fake = []) => new Execution({ run: 'c1', engine: 'fake', driverPath: join(R27, 'driver-falso.mjs'), terminate: async () => ({ status: 'ok' }), env: { R27_FAKE: JSON.stringify(fake) } })
const matar = async (exec) => { try { process.kill(exec.pid, 'SIGKILL') } catch {} await exec.waitForExit(3000) }

test('sem worker: devolve a cópia vazia, nunca lança, e é idempotente', () => {
  const e = nova()
  const a = e.closeAndAccount()
  assert.deepEqual([a.canal, a.descartes.total, a.erroAoFechar], ['nao-aberto', 0, null])
  assert.equal(e.closeAndAccount(), a, 'idempotente: a mesma cópia')
})

test('com worker vivo: remove os ouvintes de mensagens, copia os contadores de descarte e fecha o canal, tudo de forma síncrona', async () => {
  const e = nova([{ op: 'goto', action: 'stray' }, { op: 'goto', action: 'foreign' }])
  try {
    assert.equal((await e.start()).status, 'ok')
    await e.command('launch', { profileDir: 'x' }).catch(() => {})
    await e.command('goto')
    await new Promise((r) => setTimeout(r, 100))
    assert.ok(e.child.listenerCount('message') >= 1)
    const antes = e.discarded()
    let voltou = false
    const c = e.closeAndAccount()
    voltou = true
    assert.equal(voltou, true)
    assert.equal(e.child.listenerCount('message'), 0, 'ouvintes removidos')
    assert.equal(e.child.connected, false, 'canal fechado')
    assert.equal(c.canal, 'fechado-por-disconnect')
    assert.deepEqual(c.descartes, antes, 'a cópia traz os descartes já contabilizados')
    assert.ok(c.descartes.total >= 1)
    assert.equal(c.deOutraExecucao + c.tardias + c.malformadas, c.descartes.total)
    // depois do fechamento, nada mais é contabilizado: a cópia não muda
    const novo = e.closeAndAccount()
    assert.equal(novo, c)
  } finally { await matar(e) }
})

test('canal que já estava fechado é declarado "ja-fechado", sem erro', async () => {
  const e = nova()
  try {
    await e.start()
    e.child.disconnect()
    const c = e.closeAndAccount()
    assert.deepEqual([c.canal, c.erroAoFechar], ['ja-fechado', null])
  } finally { await matar(e) }
})

test('exceção ao fechar o canal vira registro, não exceção', () => {
  const e = nova()
  e.child = { removeAllListeners() { throw new Error('quebrou') }, connected: true, disconnect() {} }
  let c
  assert.doesNotThrow(() => { c = e.closeAndAccount() })
  assert.equal(c.erroAoFechar, 'quebrou')
})
