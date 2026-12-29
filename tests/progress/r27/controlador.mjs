// 5.1b, etapa 7: o controlador de UMA execução da R27 (Dec-149 a Dec-152, Dec-156, Dec-158). Cria o worker (processo Node
// filho), comanda uma operação de cada vez e mede o limite de vida de cada uma, contado da EMISSÃO do comando (no
// handshake, da criação do processo), não da mensagem de início enviada pelo worker.
//
// Resultado de cada comando (sempre um objeto, nunca uma exceção do worker):
//   { status: 'ok', op, seq, result }
//   { status: 'error', op, seq, error: { origin: 'playwright', name, message } }  erro do Playwright (inclui `TimeoutError`
//                                                                                  do `timeout` do Playwright: NÃO é o limite de vida)
//   { status: 'life-limit', op, seq, limitMs, mark }   limite de vida do worker excedido: a execução é abandonada
//   { status: 'test-error', op, seq, error }           defeito do próprio teste (origem "test", worker fatal ou falha ao criar):
//                                                      a execução termina no ponto do erro
//   { status: 'ambiguous-load', op, seq, error }       falha de resolução ou importação do Playwright (ou de origem não estabelecida):
//                                                      caso ambíguo (Dec-193 (3)); NÃO é erro do teste e não tem classificação aqui
//   { status: 'worker-exit', op, seq, code, signal }   o worker ou o motor caiu antes do veredito (encerramento inesperado)
//   { status: 'not-executed', op, reason }             a execução já está fechada ('abandoned', 'test-error', 'exited')
//
// Depois de um veredito de limite de vida ou de erro do teste, o controlador pede o encerramento do worker daquela execução
// por `terminate({ pid, run, reason })`, uma só vez; qualquer mensagem posterior é descartada e contabilizada (`late`).
// O VEREDITO NÃO DEPENDE do `terminate`: ele é entregue assim que é dado, e o encerramento corre em segundo plano (o seu erro
// fica em `terminateError`; `finish` espera o fim do worker por, no máximo, `exitLimitMs`, e nunca o retorno do `terminate`).
//
// Fim do processo do motor (Dec-101, Dec-111; D4 da rodada 38): o worker avisa com uma mensagem `engine-end` (`disconnected` do
// navegador ou `crash` da página; o fechamento planejado do contexto não avisa). O controlador só REGISTRA o sinal em
// `engineEnds`, com a operação em curso e se foi antes do veredito; não decide nada e não impede o veredito de tempo esgotado
// (os dois eventos podem coexistir). A classificação é da LAC-1.
// O ENCERRAMENTO REAL da árvore de processos (`encerramento.mjs`, etapa 8, LAC-4) é injetado em `terminate`, que é obrigatório; o
// controlador só o chama com o PID do worker (nunca o seu próprio), guarda o instante da emissão (`terminateCalls[].at`), o que o
// `terminate` devolveu (`terminateResult`) e o horário de parede do fim do worker (`exit.wall`). A identidade do worker (PID e data de criação reais) é capturada pela etapa 8, fora daqui.
import { spawn } from 'node:child_process'
import { performance } from 'node:perf_hooks'
import { fileURLToPath } from 'node:url'
import { LIFE_LIMITS, OPS, limitFor } from './limites.mjs'

export const MARK_LIFE_LIMIT = 'limite de vida do worker excedido'
export const WORKER_PATH = fileURLToPath(new URL('./worker.mjs', import.meta.url))

export class Execution {
  /**
   * @param {object} o
   * @param {string} o.run identificador da execução (as mensagens de outra execução são descartadas)
   * @param {string} o.engine 'chromium' | 'firefox' | 'webkit' (repassado ao driver)
   * @param {string} o.driverPath módulo do driver (`createDriver(engine)`)
   * @param {(t: {pid: number, run: string, reason: string}) => unknown} o.terminate encerra o worker daquela execução e a sua árvore
   * @param {object} [o.limits] limites de vida (padrão: os fixos e versionados; só o autoteste injeta tempos curtos)
   */
  constructor({ run, engine, driverPath, terminate, limits = LIFE_LIMITS, env = {}, nodePath = process.execPath, workerPath = WORKER_PATH }) {
    if (typeof run !== 'string' || run === '') throw new TypeError('identificador da execução ausente')
    if (typeof terminate !== 'function') throw new TypeError('terminate é obrigatório (o encerramento real é da etapa 8)')
    this.run = run
    this.engine = engine
    this.driverPath = driverPath
    this.terminate = terminate
    this.limits = limits
    this.env = env
    this.nodePath = nodePath
    this.workerPath = workerPath
    this.state = 'new' // new | running | abandoned | test-error | ambiguous-load | exited | finished
    this.child = null
    this.pid = null
    this.seq = 0
    this.pending = null
    this.log = [] // { seq, op, emittedAt, endedAt, status }
    this.late = [] // mensagens descartadas ({ seq, type, op, reason }): depois do veredito, de outra operação ou duplicadas
    this.engineEnds = [] // sinais de fim do processo do motor, informados pelo worker (observação bruta)
    this.settled = new Set() // sequências já encerradas (0 = handshake), para reconhecer duplicatas
    this.terminating = null // promessa do encerramento em segundo plano (nunca é esperada pelo veredito)
    this.terminateReturned = false
    this.foreign = [] // mensagens com identificador de outra execução
    this.invalid = [] // mensagens que não são objetos com `type`
    this.workerStarts = [] // mensagens `start` do worker (informativas)
    this.terminateCalls = []
    this.terminateError = null
    this.terminateResult = undefined // o que o `terminate` devolveu (só observação; o veredito de vida não depende dele)
    this.unexpectedExit = false // fim do worker antes do veredito, sem ter sido pedido pelo controlador
    this.forced = false
    this.exit = null // { code, signal, at }
    this.stderr = ''
    this._exitWaiters = []
  }

  /** Cria o worker e espera o handshake, com o limite de vida do handshake contado da criação do processo. */
  start() {
    if (this.state !== 'new') throw new Error('a execução já foi iniciada')
    this.state = 'running'
    const limitMs = limitFor('handshake', this.limits)
    return new Promise((resolve) => {
      let child
      try {
        child = spawn(this.nodePath, [this.workerPath, this.driverPath, this.engine, this.run], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'], env: { ...process.env, ...this.env } })
      } catch (e) {
        this.state = 'test-error'
        resolve({ status: 'test-error', op: 'handshake', seq: 0, error: { origin: 'test', name: e?.name, message: String(e?.message ?? e) } })
        return
      }
      this.child = child
      this.pid = child.pid
      child.stderr.on('data', (d) => {
        if (this.stderr.length < 4000) this.stderr += String(d)
      })
      child.on('message', (m) => this._onMessage(m))
      child.on('exit', (code, signal) => this._onExit(code, signal))
      child.on('error', (e) => {
        if (this.pending?.op === 'handshake') this._settle({ status: 'test-error', op: 'handshake', seq: 0, error: { origin: 'test', name: e?.name, message: String(e?.message ?? e) } }, 'test-error')
      })
      this._arm('handshake', 0, limitMs, resolve)
    })
  }

  /** Emite um comando e espera o fim dele ou o veredito do limite de vida (contado da emissão). */
  command(op, args = {}) {
    if (!OPS.includes(op)) throw new RangeError(`comando desconhecido: ${String(op)}`)
    if (this.state === 'new') throw new Error('a execução não foi iniciada')
    if (this.state !== 'running') return Promise.resolve({ status: 'not-executed', op, reason: this.state })
    if (this.pending) throw new Error('já há um comando em andamento: os comandos são sequenciais')
    const limitMs = limitFor(op, this.limits)
    const seq = ++this.seq
    return new Promise((resolve) => {
      this._arm(op, seq, limitMs, resolve)
      const entry = this.log[this.log.length - 1]
      entry.emittedAt = performance.now()
      try {
        this.child.send({ type: 'cmd', run: this.run, seq, op, args }, (err) => {
          if (err && this.pending?.seq === seq) this._settle({ status: 'worker-exit', op, seq, code: this.exit?.code ?? null, signal: this.exit?.signal ?? null, sendError: String(err.message) }, 'exited', true)
        })
      } catch (e) {
        if (this.pending?.seq === seq) this._settle({ status: 'worker-exit', op, seq, code: this.exit?.code ?? null, signal: this.exit?.signal ?? null, sendError: String(e?.message ?? e) }, 'exited', true)
      }
    })
  }

  /**
   * Fim normal da execução (ou limpeza depois de um veredito): se o worker ainda está vivo, pede o encerramento da sua árvore
   * (ao fim de toda execução, item (5)) e espera o `exit` até `exitLimitMs` (o limite da limpeza é da etapa 8, por isso obrigatório).
   */
  async finish({ exitLimitMs }) {
    if (!Number.isFinite(exitLimitMs) || exitLimitMs <= 0) throw new RangeError('exitLimitMs é obrigatório')
    const t0 = performance.now()
    if (this.state === 'new') return { terminateCalled: false, exited: true, waitedMs: 0 }
    if (this.state === 'running') {
      this.forced = true
      this.state = 'finished'
    }
    if (!this._alive()) return { terminateCalled: this.terminateCalls.length > 0, exited: true, waitedMs: 0 }
    this.forced = true
    if (this.terminateCalls.length === 0) this.terminating = this._terminate('fim da execução') // sem esperar o retorno
    const exited = await this._waitExit(exitLimitMs)
    return { terminateCalled: this.terminateCalls.length > 0, exited, waitedMs: Math.round(performance.now() - t0) }
  }

  // ---- internos
  _alive() {
    return this.child !== null && this.exit === null
  }

  _arm(op, seq, limitMs, resolve) {
    const entry = { seq, op, emittedAt: performance.now(), endedAt: null, status: null }
    this.log.push(entry)
    const timer = setTimeout(() => {
      if (this.pending?.seq !== seq || this.pending.op !== op) return
      this._settle({ status: 'life-limit', op, seq, limitMs, mark: MARK_LIFE_LIMIT }, 'abandoned', false, true)
    }, limitMs)
    this.pending = { op, seq, timer, resolve, entry }
  }

  _settle(outcome, nextState, fromExit = false, terminateNow = false) {
    const p = this.pending
    if (!p) return
    clearTimeout(p.timer)
    this.pending = null
    this.settled.add(p.seq)
    p.entry.endedAt = performance.now()
    p.entry.status = outcome.status
    if (nextState) this.state = nextState
    if (fromExit && !this.forced) this.unexpectedExit = true
    // o veredito é entregue já; o encerramento do worker corre em segundo plano (a sua falha não esconde o veredito)
    if (terminateNow || nextState === 'test-error' || nextState === 'ambiguous-load') this.terminating = this._terminate(outcome.status)
    p.resolve(outcome)
  }

  async _terminate(reason) {
    if (this.terminateCalls.length > 0 || !this._alive()) return
    this.forced = true
    this.terminateCalls.push({ pid: this.pid, run: this.run, reason, at: performance.now() })
    try {
      this.terminateResult = (await this.terminate({ pid: this.pid, run: this.run, reason })) ?? null
      this.terminateReturned = true
    } catch (e) {
      this.terminateError = String(e?.message ?? e)
    }
  }

  /** Contagem dos descartes (resultados tardios, de outra execução e malformados), com o motivo; o total é o exigido pelo protocolo. */
  discarded() {
    const byReason = {}
    const add = (r) => (byReason[r] = (byReason[r] ?? 0) + 1)
    for (const l of this.late) add(l.reason)
    for (const _ of this.foreign) add('other-run')
    for (const _ of this.invalid) add('malformed')
    return { total: this.late.length + this.foreign.length + this.invalid.length, byReason }
  }

  _discard(m) {
    // 'after-verdict': a execução já está fechada; 'duplicate': a sequência já foi encerrada; 'other-operation': não é a em curso
    const reason = this.state !== 'running' ? 'after-verdict' : this.settled.has(m.seq ?? 0) ? 'duplicate' : 'other-operation'
    this.late.push({ seq: m.seq ?? null, type: m.type, op: m.op ?? null, reason })
  }

  _onMessage(m) {
    if (m === null || typeof m !== 'object' || typeof m.type !== 'string') {
      this.invalid.push({ run: this.run })
      return
    }
    if (m.run !== this.run) {
      this.foreign.push({ run: m.run, seq: m.seq ?? null, type: m.type })
      return
    }
    const p = this.pending
    if (m.type === 'engine-end') {
      // observação, não resultado de operação: nunca é descartada nem decide nada aqui
      const last = this.log.filter((e) => e.endedAt !== null).at(-1)
      this.engineEnds.push({ signal: m.signal, during: p ? { op: p.op, seq: p.seq } : null, afterOp: last?.op ?? null, beforeVerdict: this.state === 'running' && !this.forced })
      return
    }
    if (m.type === 'start') {
      if (p && p.seq === m.seq) this.workerStarts.push({ seq: m.seq, op: m.op })
      else this._discard(m)
      return
    }
    if (this.state !== 'running' || !p) {
      this._discard(m)
      return
    }
    if (m.type === 'hello' && p.op === 'handshake') return this._settle({ status: 'ok', op: 'handshake', seq: 0, result: {} })
    if (m.type === 'fatal') {
      // a classe vem da classificação estrutural do worker (`carga.mjs`); sem ela a origem não está estabelecida, e isso é ambíguo
      const err = m.error ?? {}
      if (err.classe === 'teste') return this._settle({ status: 'test-error', op: p.op, seq: p.seq, error: { origin: 'test', ...err } }, 'test-error')
      return this._settle({ status: 'ambiguous-load', op: p.op, seq: p.seq, error: { origin: 'load', ...err } }, 'ambiguous-load')
    }
    if (m.type === 'res' && m.seq === p.seq && m.op === p.op) {
      if (m.ok === true) return this._settle({ status: 'ok', op: p.op, seq: p.seq, result: m.result })
      const err = m.error ?? {}
      if (err.origin === 'playwright') return this._settle({ status: 'error', op: p.op, seq: p.seq, error: { origin: 'playwright', name: err.name, message: err.message } })
      return this._settle({ status: 'test-error', op: p.op, seq: p.seq, error: { origin: 'test', name: err.name, message: err.message } }, 'test-error')
    }
    this._discard(m)
  }

  _onExit(code, signal) {
    this.exit = { code, signal, at: performance.now(), wall: Date.now() }
    if (this.state === 'running') {
      if (this.pending) this._settle({ status: 'worker-exit', op: this.pending.op, seq: this.pending.seq, code, signal }, 'exited', true)
      else {
        if (!this.forced) this.unexpectedExit = true
        this.state = 'exited'
      }
    }
    for (const w of this._exitWaiters.splice(0)) w()
  }

  /**
   * Contabilização posterior (Dec-194 (2); etapa 8c; método ADITIVO, sem alterar nenhum outro). Num bloco SÍNCRONO, sem espera: remove os
   * ouvintes de mensagens do worker, copia os contadores de descarte já existentes e fecha o canal IPC; nada espera um processo
   * sobrevivente. Idempotente. As mensagens em trânsito no instante do fechamento ou posteriores a ele podem não ser observáveis nem
   * contabilizadas. Devolve a cópia dos descartes; nunca lança exceção.
   */
  closeAndAccount() {
    if (this._closedAccount) return this._closedAccount
    const copia = { descartes: this.discarded(), tardias: this.late.length, deOutraExecucao: this.foreign.length, malformadas: this.invalid.length, canal: 'nao-aberto', erroAoFechar: null }
    try {
      if (this.child) {
        this.child.removeAllListeners('message')
        copia.canal = this.child.connected ? 'fechado-por-disconnect' : 'ja-fechado'
        if (this.child.connected) this.child.disconnect()
      }
    } catch (e) {
      copia.erroAoFechar = String(e?.message ?? e)
    }
    this._closedAccount = copia
    return copia
  }

  /** Espera pelo `exit` do worker por até `ms` (a etapa 8 completa a janela da espera A, contada da emissão do encerramento). */
  waitForExit(ms) {
    return this._waitExit(ms)
  }

  _waitExit(ms) {
    if (!this._alive()) return Promise.resolve(true)
    return new Promise((resolve) => {
      const t = setTimeout(() => resolve(false), ms)
      this._exitWaiters.push(() => {
        clearTimeout(t)
        resolve(true)
      })
    })
  }
}
