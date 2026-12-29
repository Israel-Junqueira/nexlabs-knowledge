// 5.1b, etapa 7: driver SIMULADO, só para os testes do controlador e do worker. Não é motor, não mede nada da R27 e os seus
// resultados nunca valem como medição. Guarda os "armazenamentos" num mapa por perfil (sobrevive ao fechamento e à
// reabertura do mesmo perfil, como um perfil persistente) e executa comportamentos programados por `R27_FAKE`:
//   [{ "op": "key", "nth": 2, "action": "hang" | "delay" | "pw-error" | "test-error" | "exit" | "foreign" | "storage-throw" | "engine-end" | "duplicate" | "stray"
//                                | "raw" | "js" | "pages-missing" | "pages-count" | "load-error",
//      "ms": 100, "errName": "TimeoutError", "signal": "disconnected" | "crash", "obs": {...}, "js": "<expressão>", "count": 1, "code": "ERR_MODULE_NOT_FOUND" }]
// `raw` devolve a observação codificada `obs` tal qual; `js` avalia a expressão e a faz passar pelo codificador REAL do driver
// (`observe`, Dec-183 (5)) contra um `localStorage` simulado; `pages-missing` faz `pages()` devolver uma lista sem a página criada (Dec-188);
// `load-error` (em `op: "loadEngine"`, fase B) lança a falha de importação do Playwright com a marca estrutural (Dec-193 (3)).
// `engine-end` avisa o fim do motor (como o driver real) e segue; o fechamento (`close`) planejado nunca avisa.
// `op` pode ser qualquer comando ou `hello` (antes do handshake); `nth` conta as chamadas daquele comando (1, 2, ...).
import { DriverError, observe } from './driver-playwright.mjs'
import { playwrightLoadError } from './carga.mjs'

const behaviors = JSON.parse(process.env.R27_FAKE ?? '[]')
const calls = {}
const stores = new Map()
let onEnd = null
let lastSeq = 0
process.on('message', (m) => {
  if (m && m.type === 'cmd') lastSeq = m.seq // só para forjar duplicatas e mensagens de outra operação
})
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function hook(op) {
  calls[op] = (calls[op] ?? 0) + 1
  for (const b of behaviors) {
    if (b.op !== op || (b.nth !== undefined && b.nth !== calls[op])) continue
    if (b.action === 'hang') await new Promise(() => setInterval(() => {}, 1000)) // o timer mantém o processo vivo
    else if (b.action === 'delay') await sleep(b.ms)
    else if (b.action === 'pw-error') throw new DriverError(b.errName ?? 'TimeoutError', 'erro simulado do Playwright')
    else if (b.action === 'test-error') throw new TypeError('defeito simulado do código do teste')
    else if (b.action === 'busy-after') setTimeout(() => {
      const t0 = Date.now() // bloqueia o worker logo depois desta resposta
      while (Date.now() - t0 < b.ms);
    }, 100)
    else if (b.action === 'duplicate') process.send({ type: 'res', run: process.argv[4], seq: lastSeq, op, ok: true, result: {} }) // a resposta real vem depois
    else if (b.action === 'stray') process.send({ type: 'res', run: process.argv[4], seq: 999, op: 'goto', ok: true, result: {} })
    else if (b.action === 'engine-end') onEnd?.(b.signal ?? 'disconnected')
    else if (b.action === 'exit') process.exit(3)
    else if (b.action === 'foreign') process.send({ type: 'res', run: 'outra-execucao', seq: 1, op, ok: true, result: {} })
    else if (b.action === 'storage-throw') return { threw: true, name: b.errName ?? 'QuotaExceededError', message: 'exceção simulada do armazenamento' }
    else if (b.action === 'raw') return { __raw: b.obs }
    else if (b.action === 'js') return { __js: b.js }
    else if (b.action === 'pages-missing') return { __pages: { count: b.count ?? 1, includesNew: false } }
    else if (b.action === 'pages-count') return { __pages: { count: b.count, includesNew: true } }
    else if (b.action === 'load-error') throw playwrightLoadError(Object.assign(new Error(b.message ?? 'falha simulada'), { code: b.code }))
  }
  return null
}

/** Fase B simulada (`loadEngine`): só executa o comportamento programado para `op: "loadEngine"`. */
export async function loadEngine() {
  await hook('loadEngine')
}

export async function createDriver() {
  let profile = null
  const store = () => {
    if (!profile) throw new Error('driver falso: motor não iniciado')
    if (!stores.has(profile)) stores.set(profile, new Map())
    return stores.get(profile)
  }
  // roda o codificador REAL do driver (a função da página) contra o armazenamento simulado; `over` troca o valor devolvido
  const viaObserve = (op, arg, over) => {
    const ls = {
      setItem: (k, v) => store().set(k, v),
      getItem: (k) => (over ? over() : store().has(k) ? store().get(k) : null),
      key: (i) => (over ? over() : [...store().keys()][i] ?? null),
      get length() {
        return over ? over() : store().size
      },
    }
    globalThis.localStorage = ls
    try {
      return observe({ op, arg })
    } finally {
      delete globalThis.localStorage
    }
  }
  const read = (op, arg, t) => {
    if (t?.__raw !== undefined) return { threw: false, obs: t.__raw }
    if (t?.__js !== undefined) return viaObserve(op, arg, () => new Function(`return (${t.__js})`)())
    return t ?? viaObserve(op, arg)
  }
  return {
    beforeHello: () => hook('hello'),
    onEngineEnd(cb) {
      onEnd = cb
    },
    async launch({ profileDir }) {
      await hook('launch')
      profile = profileDir
      return {}
    },
    async newPage() {
      await hook('newPage')
      return {}
    },
    async route() {
      await hook('route')
      return {}
    },
    async pages() {
      const t = await hook('pages')
      return t?.__pages ?? { count: 2, includesNew: true }
    },
    async goto() {
      await hook('goto')
      return {}
    },
    async reload() {
      await hook('reload')
      return {}
    },
    async setItem({ name, value }) {
      const t = await hook('setItem')
      if (t) return t
      return viaObserve('setItem', { name, value })
    },
    async length() {
      return read('length', undefined, await hook('length'))
    },
    async key({ index }) {
      return read('key', index, await hook('key'))
    },
    async getItem({ name }) {
      return read('getItem', name, await hook('getItem'))
    },
    async close() {
      await hook('close')
      profile = null
      return {}
    },
  }
}
