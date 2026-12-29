// 5.1b, etapa 7: uma execução completa da R27 sobre o controlador (item "Execução, em cada motor" do protocolo): início do motor
// e da página de origem; `setItem(nome, "")`; L1; `page.reload` e L2; fechamento do contexto, reabertura no mesmo perfil e L3;
// fechamento final. Em cada leitura: `length`, cada `key(i)` e `getItem(nome)`, cada um uma invocação separada (Dec-178).
//
// Só REGISTRA observações brutas (exceção e em qual chamada; nomes enumerados como o worker os devolveu; valor devolvido).
// NÃO calcula eventos, classes nem bloqueios, não compara os nomes e não decide repetições ou interrupções de motor: isso
// depende da LAC-1 (comparação, serialização, cálculo e relatório) e da sequência de textos, que não são desta etapa.
// O texto chega pronto em `text`: onde ele é gerado é a LAC-2 e não é decidido aqui.
//
// Regras de continuação do protocolo, aplicadas aqui:
//  - uma exceção numa leitura encerra aquela leitura (registra o que ela obteve antes) e não impede as seguintes;
//  - uma exceção ou o `TimeoutError` do Playwright no recarregamento não impede L2 (feita na página como estiver);
//  - se a reabertura não abre a página, L3 não é feita e fica "não feita";
//  - o fim do processo, o erro do próprio teste, o limite de vida excedido, a falha operacional do Playwright em `setItem`, `length`,
//    `key` ou `getItem` (Dec-184 (3)) e a falha ambígua de carga do Playwright (Dec-193 (3)) encerram a execução: as leituras
//    restantes ficam "não feitas" (operação abandonada, encerramento do motor, erro do teste, falha operacional ou falha de carga),
//    sem reaproveitar página, contexto nem perfil;
//  - a exceção do ARMAZENAMENTO (devolvida como dado) nunca encerra a execução; a falha operacional do PLAYWRIGHT (rejeição de
//    `page.evaluate` que não é exceção do armazenamento) a encerra: a distinção é estrutural (`status`), nunca pela mensagem;
//  - enumeração anômala (Dec-183): `length` que não é inteiro maior ou igual a zero, ou `key(i)` (com `i` menor que um `length` válido)
//    que não devolve texto, é observação bruta com índice, valor e `length`; não é exceção nem erro do teste, e a leitura continua
//    (com `length` inválido, `key(i)` não é chamado e `getItem(nome)` é; o cálculo da equiparação à exceção de leitura é da etapa 8b);
//  - os valores de `length`, `key(i)` e `getItem` ficam no registro como chegaram, codificados na página (`{ tipo, valor }`, Dec-183 (5));
//  - a gravação e as três leituras são feitas mesmo quando a gravação lançou exceção;
//  - o fechamento final depois de L3 é só observação;
//  - perfil não vazio, que não seja diretório ou ilegível é erro do PRÓPRIO TESTE e impede o início (D6, rodada 38): a verificação
//    é no sistema de arquivos, antes de criar o worker, e não acrescenta nenhuma chamada ao armazenamento do navegador;
//  - o registro entregue é uma CÓPIA ESTÁVEL (`structuredClone`): nada nele aponta para listas vivas do controlador.
import { existsSync, readdirSync, statSync } from 'node:fs'
import { heldName } from './textos.mjs'

const STOP = new Set(['life-limit', 'worker-exit', 'test-error', 'not-executed', 'operational-failure', 'ambiguous-load'])
/** As operações de `page.evaluate` (Dec-174, Dec-184 (1)): a rejeição que não é exceção do armazenamento é falha operacional do Playwright. */
const EVALUATE_OPS = new Set(['setItem', 'length', 'key', 'getItem'])
const WHY = {
  'life-limit': 'não feita, operação abandonada',
  'worker-exit': 'não feita, encerramento do motor',
  'test-error': 'não feita, erro do próprio teste',
  'not-executed': 'não feita, execução já fechada',
  'operational-failure': 'não feita, falha operacional',
  'ambiguous-load': 'não feita, falha ambígua de carga do Playwright',
  'pages-check-failed': 'não feita, pages() não contém a página criada',
}
/** Falha operacional do Playwright (Dec-184 (3)): a rejeição de `page.evaluate` em `setItem`, `length`, `key` ou `getItem`. */
const isOperational = (o) => o.status === 'error' && EVALUATE_OPS.has(o.op)
const operational = (o) => ({ status: 'operational-failure', op: o.op, seq: o.seq, error: o.error })
const notDone = (outcome) => ({ status: 'not-done', reason: WHY[outcome?.status] ?? 'não feita', cause: outcome?.status ?? null })

/** Uma leitura (L1, L2 ou L3): `length`, `key(i)` para cada índice, e `getItem(nome)`; encerra na primeira exceção ou interrupção. */
/** A observação codificada do resultado (Dec-183 (5)); um resultado sem ela não lança exceção: fica `ilegivel`. */
const obsOf = (o) => (o.result && typeof o.result.obs === 'object' && o.result.obs !== null ? o.result.obs : { tipo: 'ilegivel' })
/** `length` válido (Dec-183 (1)): inteiro maior ou igual a zero (o `-0` é o inteiro 0). */
const validLength = (obs) => obs.tipo === 'number' && (obs.especial === '-0' || (obs.especial === undefined && Number.isInteger(obs.valor) && obs.valor >= 0))

async function readStorage(exec, expectedName) {
  const rec = { status: 'done', length: null, names: [], value: undefined, exception: null, interruption: null, anomalias: [], enumeracaoAnomala: false }
  const fail = (call, o, index) => {
    if (isOperational(o)) o = operational(o) // Dec-184 (3): falha operacional do Playwright, não exceção do armazenamento
    if (STOP.has(o.status)) {
      rec.status = 'interrupted'
      rec.interruption = { call, ...(index === undefined ? {} : { index }), ...o }
    } else rec.exception = { call, index, origin: 'storage', name: o.result.name, message: o.result.message }
    rec.enumeracaoAnomala = rec.anomalias.length > 0
    return rec
  }
  const bad = (o) => o.status !== 'ok' || o.result.threw
  let o = await exec.command('length')
  if (bad(o)) return fail('length', o)
  rec.length = obsOf(o)
  if (!validLength(rec.length)) rec.anomalias.push({ causa: 'length', indice: null, valor: rec.length, length: rec.length })
  else {
    for (let i = 0; i < (rec.length.valor ?? 0); i++) {
      o = await exec.command('key', { index: i })
      if (bad(o)) return fail('key', o, i)
      const obs = obsOf(o)
      rec.names.push(obs)
      if (obs.tipo !== 'string') rec.anomalias.push({ causa: 'key', indice: i, valor: obs, length: rec.length })
    }
  }
  o = await exec.command('getItem', { name: expectedName })
  if (bad(o)) return fail('getItem', o)
  rec.value = obsOf(o)
  rec.enumeracaoAnomala = rec.anomalias.length > 0
  return rec
}

const stopped = (o) => STOP.has(o.status)

/** Perfil exclusivo da execução (item (6) do protocolo): não pode existir com conteúdo. `null` = conforme; senão, o defeito do teste. */
export function checkProfile(dir) {
  if (typeof dir !== 'string' || dir === '') return { name: 'ProfileInvalid', message: 'perfil ausente ou inválido' }
  try {
    if (!existsSync(dir)) return null
    if (!statSync(dir).isDirectory()) return { name: 'ProfileNotDirectory', message: 'o perfil existe e não é um diretório' }
    if (readdirSync(dir).length > 0) return { name: 'ProfileNotEmpty', message: 'o perfil já tem conteúdo (reaproveitado indevidamente)' }
  } catch (e) {
    return { name: 'ProfileUnreadable', message: String(e?.message ?? e) }
  }
  return null
}

/**
 * Preparação da página de origem, na ordem `newPage()`, `page.route()` e `pages()`; cada operação com o seu limite. Vale no início e
 * na reabertura (Dec-188): `pages()` FALHA quando a lista não contém a página criada por `newPage()` nesta mesma preparação. A quantidade
 * de páginas é só observação informativa (fica no resultado do passo), sem critério de falha.
 */
async function preparePage(exec) {
  const steps = []
  for (const op of ['newPage', 'route', 'pages']) {
    const o = await exec.command(op)
    steps.push(o)
    if (o.status !== 'ok') return { ok: false, failed: o, steps }
    if (op === 'pages' && o.result?.includesNew !== true) {
      const failed = { status: 'pages-check-failed', op: 'pages', seq: o.seq, count: o.result?.count ?? null, reason: 'a página criada por newPage() não consta em pages()' }
      return { ok: false, failed, steps }
    }
  }
  return { ok: true, steps }
}

/**
 * @param {import('./controlador.mjs').Execution} exec  já criada, ainda não iniciada
 * @param {{ profileDir: string, text: string, exitLimitMs: number, limpeza?: { finalize: Function } }} o  perfil exclusivo desta
 *   execução e o texto já gerado. `limpeza` (opcional, etapa 8, `createCleanup()` de `encerramento.mjs`, cujo `terminate` é o do `Execution`):
 *   ao fim de toda execução (Dec-154) acrescenta `rec.limpeza` com os registros separados da espera pelo `exit`, do `taskkill`, da
 *   verificação e o veredito. Sem ela, nada muda: o registro `cleanup` da etapa 7 e todos os demais campos continuam iguais.
 */
export async function runExecution(exec, { profileDir, text, exitLimitMs, limpeza }) {
  const name = heldName(text)
  const rec = {
    run: exec.run,
    engine: exec.engine,
    name,
    handshake: null,
    start: null,
    write: null,
    L1: null,
    reload: null,
    L2: null,
    closeBeforeReopen: null,
    reopen: null,
    L3: null,
    finalClose: null,
    stoppedBy: null,
    profileCheck: null,
  }
  const halt = (o) => {
    rec.stoppedBy = o
    return rec
  }
  const rest = (o, ...keys) => {
    for (const k of keys) if (rec[k] === null) rec[k] = notDone(o)
  }
  const finishAll = async () => {
    rec.cleanup = await exec.finish({ exitLimitMs })
    if (limpeza) {
      try {
        rec.limpeza = await limpeza.finalize({ exec, profileDir })
      } catch (e) {
        // a limpeza nunca fica sem registro: uma falha ao executá-la é limpeza NÃO confirmada (Dec-153), não erro do teste
        rec.limpeza = { veredito: { situacao: 'nao-confirmada', motivos: ['limpeza-falhou-ao-executar'] }, erro: { name: e?.name ?? null, message: String(e?.message ?? e) } }
      }
    }
    rec.late = exec.late
    rec.foreign = exec.foreign
    rec.invalid = exec.invalid
    rec.discarded = exec.discarded()
    rec.engineEnds = exec.engineEnds
    rec.unexpectedExit = exec.unexpectedExit
    rec.terminateError = exec.terminateError
    rec.log = exec.log
    return structuredClone(rec) // cópia estável: o registro entregue não muda se o controlador mudar depois
  }

  const bad = checkProfile(profileDir)
  if (bad) {
    const o = { status: 'test-error', op: 'profile-check', seq: 0, error: { origin: 'test', ...bad } }
    rec.profileCheck = { ok: false, ...bad }
    halt(o)
    rec.start = { ok: false, failed: o, steps: [] }
    rest(o, 'handshake', 'write', 'L1', 'reload', 'L2', 'closeBeforeReopen', 'reopen', 'L3', 'finalClose')
    return finishAll() // o worker nem foi criado
  }
  rec.profileCheck = { ok: true }

  rec.handshake = await exec.start()
  if (rec.handshake.status !== 'ok') {
    halt(rec.handshake)
    rec.start = { ok: false, failed: rec.handshake, steps: [] }
    rest(rec.handshake, 'write', 'L1', 'reload', 'L2', 'closeBeforeReopen', 'reopen', 'L3', 'finalClose')
    return finishAll()
  }

  // identidade do worker (etapa 8): PID e data de criação reais, depois do handshake e ANTES do `launch`; a captura nunca lança e o
  // resultado fica com a limpeza (a falta da identidade, com o `launch` emitido, torna a limpeza não confirmada)
  if (limpeza?.captureIdentity) {
    try {
      await limpeza.captureIdentity({ exec })
    } catch {
      // sem identidade comprovada: o veredito da limpeza registra a indisponibilidade
    }
  }

  // início: o motor abre a página de origem (falha aqui é "falha ao iniciar o motor", classificada fora daqui)
  const startSteps = []
  let o = await exec.command('launch', { profileDir })
  startSteps.push(o)
  let prep = null
  if (o.status === 'ok') {
    prep = await preparePage(exec)
    startSteps.push(...prep.steps)
    if (prep.ok) {
      o = await exec.command('goto')
      startSteps.push(o)
    } else o = prep.failed
  }
  rec.start = { ok: o.status === 'ok' && (prep?.ok ?? false), failed: o.status === 'ok' ? null : o, steps: startSteps }
  if (!rec.start.ok) {
    if (stopped(o)) halt(o)
    rest(o, 'write', 'L1', 'reload', 'L2', 'closeBeforeReopen', 'reopen', 'L3', 'finalClose')
    return finishAll()
  }

  // gravação: a exceção do armazenamento é dado, e as leituras são feitas mesmo assim
  o = await exec.command('setItem', { name, value: '' })
  if (isOperational(o)) o = operational(o) // Dec-184 (3): termina a execução no ponto da falha
  rec.write = o.status === 'ok' ? (o.result.threw ? { status: 'threw', name: o.result.name, message: o.result.message } : { status: 'ok' }) : { status: o.status, outcome: o }
  if (stopped(o)) {
    halt(o)
    rest(o, 'L1', 'reload', 'L2', 'closeBeforeReopen', 'reopen', 'L3', 'finalClose')
    return finishAll()
  }

  rec.L1 = await readStorage(exec, name)
  if (rec.L1.status === 'interrupted') {
    halt(rec.L1.interruption)
    rest(rec.L1.interruption, 'reload', 'L2', 'closeBeforeReopen', 'reopen', 'L3', 'finalClose')
    return finishAll()
  }

  o = await exec.command('reload')
  rec.reload = o
  if (stopped(o)) {
    halt(o)
    rest(o, 'L2', 'closeBeforeReopen', 'reopen', 'L3', 'finalClose')
    return finishAll()
  }
  rec.L2 = await readStorage(exec, name)
  if (rec.L2.status === 'interrupted') {
    halt(rec.L2.interruption)
    rest(rec.L2.interruption, 'closeBeforeReopen', 'reopen', 'L3', 'finalClose')
    return finishAll()
  }

  // reabertura no mesmo perfil: fechar, reabrir, refazer a preparação da página e navegar
  o = await exec.command('close')
  rec.closeBeforeReopen = o
  if (stopped(o)) {
    halt(o)
    rest(o, 'reopen', 'L3', 'finalClose')
    return finishAll()
  }
  if (o.status !== 'ok') {
    // falha em `context.close()` antes de L3: L3 "não feita" e o motor não é reaberto (Dec-152)
    rec.reopen = { status: 'not-done', reason: 'não reaberta: falha em context.close()', cause: o.status }
    rec.L3 = { status: 'not-done', reason: 'não feita, a reabertura não ocorreu', cause: 'close-failed' }
    rec.finalClose = { status: 'not-done', reason: 'não feito, o contexto não foi fechado', cause: 'close-failed' }
    return finishAll()
  }
  const reSteps = []
  o = await exec.command('launch', { profileDir })
  reSteps.push(o)
  let rprep = null
  if (o.status === 'ok') {
    rprep = await preparePage(exec)
    reSteps.push(...rprep.steps)
    if (rprep.ok) {
      o = await exec.command('goto')
      reSteps.push(o)
    } else o = rprep.failed
  }
  const reopened = o.status === 'ok' && (rprep?.ok ?? false)
  rec.reopen = { ok: reopened, failed: o.status === 'ok' ? null : o, steps: reSteps }
  if (!reopened) {
    if (stopped(o)) {
      halt(o)
      rest(o, 'L3', 'finalClose')
    } else {
      // a reabertura não abriu a página (exceção do Playwright): L3 não é feita
      rec.L3 = { status: 'not-done', reason: 'não feita, a reabertura não abriu a página', cause: 'reopen-failed' }
      rec.finalClose = { status: 'not-done', reason: 'não feito, o contexto não foi reaberto', cause: 'reopen-failed' }
    }
    return finishAll()
  }
  rec.L3 = await readStorage(exec, name)
  if (rec.L3.status === 'interrupted') {
    halt(rec.L3.interruption)
    rest(rec.L3.interruption, 'finalClose')
    return finishAll()
  }

  // fechamento final: só observação ("encerramento final forçado" se falhar, com a limpeza confirmada na etapa 8)
  rec.finalClose = await exec.command('close')
  if (stopped(rec.finalClose)) halt(rec.finalClose)
  return finishAll()
}
