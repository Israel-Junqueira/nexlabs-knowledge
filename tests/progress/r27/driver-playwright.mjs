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
import { playwrightLoadError } from './carga.mjs'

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

// Função executada NA PÁGINA, uma por invocação de `page.evaluate` (Dec-174, Dec-178). Autocontida: o Playwright a serializa pelo texto,
// então não pode depender de nada fora dela. Captura a exceção do armazenamento e a devolve como dado, e CODIFICA o valor
// devolvido por `length`, `key(i)` e `getItem(nome)` no ponto da observação, antes de qualquer transporte (Dec-183 (5)):
// dado puro `{ tipo, valor }`, em que `tipo` é o resultado de `typeof` (ou `null`). A codificação nunca lança exceção, não converte
// valor especial em `null`, não omite campo e não descarta o tipo; uma falha ao codificar vira `{ tipo: 'ilegivel' }`.
export const observe = ({ op, arg }) => {
  const enc = (v) => {
    try {
      const t = v === null ? null : typeof v
      if (t === null) return { tipo: null }
      if (t === 'string') return { tipo: 'string', valor: v }
      if (t === 'boolean') return { tipo: 'boolean', valor: v }
      if (t === 'number') {
        if (Number.isFinite(v) && !Object.is(v, -0)) return { tipo: 'number', valor: v }
        return { tipo: 'number', especial: Number.isNaN(v) ? 'NaN' : v === Infinity ? 'Infinity' : v === -Infinity ? '-Infinity' : '-0' }
      }
      if (t === 'bigint') return { tipo: 'bigint', valor: String(v) }
      if (t === 'undefined' || t === 'function' || t === 'symbol') return { tipo: t }
      if (t === 'object') return { tipo: 'object', rotulo: Object.prototype.toString.call(v) }
      return { tipo: 'ilegivel' }
    } catch {
      return { tipo: 'ilegivel' }
    }
  }
  try {
    if (op === 'setItem') {
      localStorage.setItem(arg.name, arg.value)
      return { threw: false }
    }
    let v
    if (op === 'length') v = localStorage.length
    else if (op === 'key') v = localStorage.key(arg)
    else if (op === 'getItem') v = localStorage.getItem(arg)
    return { threw: false, obs: enc(v) }
  } catch (e) {
    let name
    let message
    try {
      name = e && e.name
      message = String((e && e.message) ?? e)
    } catch {
      message = ''
    }
    return { threw: true, name, message }
  }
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
    /** Só devolve a lista (a chamada é síncrona) e se ela contém a página criada por `newPage()` nesta preparação; o critério de falha (Dec-188) é de `execucao.mjs`. */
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
      return pw(() => needPage().evaluate(observe, { op: 'setItem', arg: { name, value } }))
    },
    async length() {
      return pw(() => needPage().evaluate(observe, { op: 'length' }))
    },
    async key({ index }) {
      if (!Number.isInteger(index) || index < 0) throw new Error('driver: índice inválido (defeito do teste)')
      return pw(() => needPage().evaluate(observe, { op: 'key', arg: index }))
    },
    async getItem({ name }) {
      if (typeof name !== 'string') throw new Error('driver: nome inválido (defeito do teste)')
      return pw(() => needPage().evaluate(observe, { op: 'getItem', arg: name }))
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

/**
 * Fase B do worker (Dec-193): o ÚNICO lugar que resolve e importa o Playwright da pasta `tests/` (a versão do protocolo). A falha de
 * `import()` sai com a marca estrutural de `carga.mjs` (caso ambíguo, Dec-193 (3)); o resto desta função é código do teste.
 * `specifier` existe só para o autoteste provocar a falha de resolução sem desinstalar nada.
 */
export async function loadEngine(engineName, specifier = 'playwright') {
  let pwMod
  try {
    pwMod = await import(specifier)
  } catch (e) {
    throw playwrightLoadError(e)
  }
  const engine = pwMod[engineName]
  if (!engine || typeof engine.launchPersistentContext !== 'function') throw new Error(`motor desconhecido: ${engineName}`)
  return engine
}

/** Fase C do worker: cria o driver com o motor que a fase B carregou. Não importa módulo nenhum. */
export async function createDriver(engineName, engine) {
  if (!engine) throw new Error('driver: motor não carregado (defeito do teste)')
  return createPlaywrightDriver(engine)
}
