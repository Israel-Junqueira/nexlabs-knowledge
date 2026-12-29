// 5.1b, etapa 7: o worker da R27. Um processo Node filho independente por execução (`child_process`, não `worker_threads`;
// Dec-149 a Dec-152, item (1)). Contém o motor, o contexto, a página e todas as operações da execução; o controlador não
// contém nenhuma página. O worker NÃO mede tempo: o relógio é do controlador (item (2), Dec-158).
//
// Uso (pelo controlador): node worker.mjs <caminho do módulo do driver> <motor> <identificador da execução>
// Mensagens do worker: hello (handshake), start (início de uma operação), res (fim: ok com `result`, ou erro com `error`),
// fatal (o driver não carregou: leva a classificação ESTRUTURAL da falha, `carga.mjs`, Dec-193 (1), (3) e (4)), engine-end (o motor terminou sem o fechamento planejado: `disconnected` ou `crash`). O worker nunca grava nada fora do que o driver faz por comando.
import { pathToFileURL } from 'node:url'
import { OPS } from './limites.mjs'
import { FASE_DRIVER, FASE_MODULO, FASE_PLAYWRIGHT, classifyLoadFailure } from './carga.mjs'

const [driverPath, engineName, run] = process.argv.slice(2)
const send = (m) => process.send({ run, ...m })

// Três fases, cada uma num ponto de chamada próprio (Dec-193): A carrega o módulo do driver e NUNCA o Playwright; B (`loadEngine`) é o
// único lugar que resolve e importa o Playwright; C cria o driver. A fase em curso é o que separa a origem da falha.
let driver
let fase = FASE_MODULO
try {
  if (!process.send) throw new Error('worker sem canal de comunicação')
  const mod = await import(pathToFileURL(driverPath).href)
  fase = FASE_PLAYWRIGHT
  const engine = typeof mod.loadEngine === 'function' ? await mod.loadEngine(engineName) : undefined
  fase = FASE_DRIVER
  driver = await mod.createDriver(engineName, engine)
  await driver.beforeHello?.()
} catch (e) {
  // só sai depois de a mensagem ser entregue
  process.send({ run, type: 'fatal', error: classifyLoadFailure(e, fase) }, () => process.exit(1))
  await new Promise(() => {})
}

// fim do processo do motor (desconexão do navegador ou queda da página): só o aviso; quem classifica é o controlador/LAC-1
driver.onEngineEnd?.((signal) => {
  try {
    send({ type: 'engine-end', signal })
  } catch {}
})

let chain = Promise.resolve()
process.on('message', (m) => {
  chain = chain.then(() => handle(m))
})

async function handle(m) {
  if (!m || m.type !== 'cmd') return
  const { seq, op, args } = m
  send({ type: 'start', seq, op })
  try {
    if (!OPS.includes(op)) throw new Error(`comando desconhecido: ${String(op)}`)
    const result = await driver[op](args ?? {})
    send({ type: 'res', seq, op, ok: true, result })
  } catch (e) {
    const origin = e && e.name === 'DriverError' ? 'playwright' : 'test'
    send({ type: 'res', seq, op, ok: false, error: { origin, name: origin === 'playwright' ? e.pwName : e?.name, message: String(e?.message ?? e) } })
  }
}

send({ type: 'hello' })
