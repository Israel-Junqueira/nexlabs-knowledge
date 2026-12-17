// 5.1b, etapa 7: o driver do motor, usado dentro do worker. Cada método é UMA operação do protocolo (Dec-174, Dec-178):
// `length`, cada `key(i)`, cada `getItem` e `setItem` são invocações separadas de `page.evaluate`.
//
// O Playwright é recebido por `engine` (um `BrowserType`), para que o contrato (quais chamadas levam `timeout`, quais não)
// seja testável com um substituto sem navegador. A instalação dos motores não é daqui (etapa 9).
//
// Erros: uma falha de chamada do Playwright vira `DriverError` (com o nome do erro do Playwright, por exemplo
// `TimeoutError`), que o worker informa como origem "playwright". Qualquer outro erro lançado aqui é defeito do próprio
// teste (origem "test"). Exceções do armazenamento da página (`QuotaExceededError` e outras) NÃO são erros: voltam como
// dado (`{ threw: true, name, message }`), porque são a observação que a R27 mede.
//
// Fim do processo do motor (Dec-101, Dec-111; D4 da rodada 38): `onEngineEnd(cb)` recebe `'disconnected'` (evento do navegador:
// `context.browser().on('disconnected')`) ou `'crash'` (evento da página). O fechamento planejado do contexto (`close()`, que
// marca o contexto antes de fechá-lo) NÃO é avisado. Validado só no Chromium até a etapa 9: se `context.browser()` for `null`
// num motor, o `launch` informa `watching.disconnected: false` e o sinal não existe nele.
import { PLAYWRIGHT_TIMEOUT_MS } from './limites.mjs'
import { PREFIX } from './textos.mjs'

/** A página de origem fixa, servida por `page.route`: sem servidor externo e sem código que use o armazenamento. */
export const ORIGIN = 'http://r27-origem.test/'
export const ORIGIN_HTML = '<!doctype html><meta charset="utf-8"><title>R27</title>'

export class DriverError extends Error {
  constructor(pwName, message) {
    super(message)
    this.name = 'DriverError'
    this.pwName = pwName
  }
}

async function pw(fn) {
  try {
    return await fn()
  } catch (e) {
    throw new DriverError(e?.name ?? 'Error', String(e?.message ?? e))
  }
}

// Funções executadas na página. Capturam a exceção do armazenamento e a devolvem como dado.
const inPage = {
  setItem: ({ name, value }) => {
    try {
      localStorage.setItem(name, value)
      return { threw: false }
    } catch (e) {
      return { threw: true, name: e && e.name, message: String((e && e.message) ?? e) }
    }
  },
  length: () => {
    try {
      return { threw: false, value: localStorage.length }
    } catch (e) {
      return { threw: true, name: e && e.name, message: String((e && e.message) ?? e) }
    }
  },
  key: (index) => {
    try {
      return { threw: false, value: localStorage.key(index) }
    } catch (e) {
      return { threw: true, name: e && e.name, message: String((e && e.message) ?? e) }
    }
  },
  getItem: (name) => {
    try {
      return { threw: false, value: localStorage.getItem(name) }
    } catch (e) {
      return { threw: true, name: e && e.name, message: String((e && e.message) ?? e) }
    }
  },
}

export function createPlaywrightDriver(engine) {
  let context = null
  let page = null
  let created = null
  let state = null // por contexto: { planned } (fechamento planejado)
  let onEnd = null
  const emitEnd = (st, signal) => {
    if (st.planned || !onEnd) return
    try {
      onEnd(signal)
    } catch {}
  }
  const needPage = () => {
    if (!page) throw new Error('driver: página não preparada (defeito do teste)')
    return page
  }
  return {
    async launch({ profileDir }) {
      if (typeof profileDir !== 'string' || profileDir === '') throw new Error('driver: perfil ausente (defeito do teste)')
      context = await pw(() => engine.launchPersistentContext(profileDir, { timeout: PLAYWRIGHT_TIMEOUT_MS }))
      page = null
      created = null
      const st = (state = { planned: false })
      const browser = context.browser()
      if (browser) browser.on('disconnected', () => emitEnd(st, 'disconnected'))
      return { watching: { disconnected: browser !== null } }
    },
    onEngineEnd(cb) {
      onEnd = cb
    },
    async newPage() {
      if (!context) throw new Error('driver: motor não iniciado (defeito do teste)')
      created = await pw(() => context.newPage())
      page = created
      const st = state
      created.on('crash', () => emitEnd(st, 'crash'))
      return {}
    },
    async route() {
      await pw(() => needPage().route('**/*', (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: ORIGIN_HTML })))
      return {}
    },
    /** Só devolve a lista (a chamada é síncrona); o critério de falha é a LAC-6 e não é aplicado aqui. */
    async pages() {
      if (!context) throw new Error('driver: motor não iniciado (defeito do teste)')
      const list = await pw(async () => context.pages())
      return { count: list.length, includesNew: list.includes(created) }
    },
    async goto() {
      await pw(() => needPage().goto(ORIGIN, { timeout: PLAYWRIGHT_TIMEOUT_MS }))
      return {}
    },
    async reload() {
      await pw(() => needPage().reload({ timeout: PLAYWRIGHT_TIMEOUT_MS }))
      return {}
    },
    async setItem({ name, value }) {
      // Guarda contra gravação fora do prefixo `held-v1` (nunca a chave do progresso v1 nem a v2): defeito do teste.
      if (typeof name !== 'string' || !name.startsWith(PREFIX) || value !== '') throw new Error('driver: gravação fora do protocolo (defeito do teste)')
      return pw(() => needPage().evaluate(inPage.setItem, { name, value }))
    },
    async length() {
      return pw(() => needPage().evaluate(inPage.length))
    },
    async key({ index }) {
      if (!Number.isInteger(index) || index < 0) throw new Error('driver: índice inválido (defeito do teste)')
      return pw(() => needPage().evaluate(inPage.key, index))
    },
    async getItem({ name }) {
      if (typeof name !== 'string') throw new Error('driver: nome inválido (defeito do teste)')
      return pw(() => needPage().evaluate(inPage.getItem, name))
    },
    async close() {
      const c = context
      if (state) state.planned = true // fechamento planejado: o `disconnected` que se segue não é queda
      context = null
      page = null
      created = null
      if (!c) throw new Error('driver: nada a fechar (defeito do teste)')
      await pw(() => c.close())
      return {}
    },
  }
}

/** Ponto de entrada do worker: carrega o BrowserType do Playwright da pasta `tests/` (a versão do protocolo). */
export async function createDriver(engineName) {
  const pwMod = await import('playwright')
  const engine = pwMod[engineName]
  if (!engine || typeof engine.launchPersistentContext !== 'function') throw new Error(`motor desconhecido: ${engineName}`)
  return createPlaywrightDriver(engine)
}
