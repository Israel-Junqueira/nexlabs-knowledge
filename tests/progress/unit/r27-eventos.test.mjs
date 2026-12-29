// 5.1b, etapa 8b, bloco B1: os EVENTOS de uma execução da R27 (tests/progress/r27/eventos.mjs). Só eventos: nada de classe, BLQ,
// repetição, consolidação nem relatório (B2 em diante). Os registros de entrada são montados à mão (puros, sem worker nem motor), com a
// FORMA exata que `runExecution` devolve (confirmada no B0 com o driver falso); poucos testes ao fim rodam o `runExecution` real com o
// driver falso, para provar que o contrato continua o mesmo. Cada teste diz a decisão que prova. A relação MUTANTE → TESTE
// está em `mutants.mjs`: cada mutante "R27 etapa 8b, eventos: …" traz, como 6º campo, o arquivo e o trecho do nome do teste que o derruba; o
// executor roda só esses testes e exige a detecção por asserção, sem erro de execução.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { COTA, EVENTOS_VERSAO, R27ContractError, computeEvents } from '../r27/eventos.mjs'
import { Execution } from '../r27/controlador.mjs'
import { runExecution } from '../r27/execucao.mjs'
import { LIFE_LIMITS } from '../r27/limites.mjs'
import { heldName } from '../r27/textos.mjs'

const DRIVER = fileURLToPath(new URL('../r27/driver-falso.mjs', import.meta.url))
const TEXTO = 'T-unico'
const NOME = heldName(TEXTO)
const tmp = mkdtempSync(join(tmpdir(), 'r27-ev-'))
const criadas = []
after(() => {
  for (const e of criadas) if (e.child && e.exit === null) try { process.kill(e.pid, 'SIGKILL') } catch {}
  rmSync(tmp, { recursive: true, force: true, maxRetries: 3 })
})

// ---------------------------------------------------------------- construtores de registros
const passo = (op, seq, extra = {}) => ({ status: 'ok', op, seq, result: {}, ...extra })
const inicio = (s0) => ({ ok: true, failed: null, steps: ['launch', 'newPage', 'route', 'pages', 'goto'].map((op, i) => passo(op, s0 + i)) })
const obs = (valor) => ({ tipo: 'string', valor })
const leitura = (over = {}) => ({
  status: 'done', length: { tipo: 'number', valor: 1 }, names: [obs(NOME)], value: obs('x'), exception: null, interruption: null, anomalias: [], enumeracaoAnomala: false, ...over,
})
const naoFeita = (cause = 'x') => ({ status: 'not-done', reason: 'não feita', cause })
const naoFeito = (cause = 'x') => ({ status: 'not-done', reason: 'não feito', cause })
const nulo = { tipo: null }

function base(over = {}) {
  return structuredClone({
    run: 'r1', engine: 'fake', name: NOME,
    handshake: { status: 'ok', op: 'handshake', seq: 0, result: {} },
    start: inicio(1), profileCheck: { ok: true },
    write: { status: 'ok' },
    L1: leitura(), reload: passo('reload', 10), L2: leitura(),
    closeBeforeReopen: passo('close', 14), reopen: inicio(15), L3: leitura(), finalClose: passo('close', 23),
    stoppedBy: null, cleanup: { terminateCalled: true, exited: true, waitedMs: 5 },
    late: [], foreign: [], invalid: [], discarded: { total: 0, byReason: {} }, engineEnds: [], unexpectedExit: false, terminateError: null, log: [],
    ...over,
  })
}
const eventosDe = (rec) => computeEvents(rec).eventos
const tipos = (rec) => eventosDe(rec).map((e) => e.tipo)
const um = (rec, tipo, filtro = () => true) => {
  const r = eventosDe(rec).filter((e) => e.tipo === tipo && filtro(e))
  assert.equal(r.length, 1, `esperava exatamente um evento "${tipo}", há ${r.length}: ${JSON.stringify(tipos(rec))}`)
  return r[0]
}
const nenhum = (rec, tipo) => assert.equal(tipos(rec).includes(tipo), false, `não devia haver evento "${tipo}"`)
const leitura1 = (rec, k) => um(rec, 'leitura', (e) => e.leitura === k)
const excLeitura = { call: 'length', index: null, origin: 'storage', name: 'SecurityError', message: 'negado' }
const interrompida = (status, o = {}) => ({ ...naoFeita(), status: 'interrupted', length: null, names: [], value: null, exception: null, interruption: { status, op: o.call ?? 'key', seq: 8, call: 'key', index: 0, ...o }, anomalias: [], enumeracaoAnomala: false })
const apos = (L) => ({ ...naoFeita('life-limit'), ...L })

// ================================================================ execução normal
test('R27 B1 (Dec-106, Dec-107): uma execução normal tem só o evento da gravação, as três leituras e a reabertura concluída', () => {
  const r = computeEvents(base())
  assert.equal(r.versao, EVENTOS_VERSAO)
  assert.equal(r.modo, 'completo')
  assert.deepEqual(r.eventos.map((e) => e.tipo), ['gravacao', 'leitura', 'leitura', 'resultado-da-reabertura', 'leitura'])
  assert.deepEqual(r.eventos[0], { tipo: 'gravacao', resultado: 'sem-excecao', excecao: null })
  assert.deepEqual(r.eventos.filter((e) => e.tipo === 'leitura').map((e) => [e.leitura, e.completa, e.nomeExatoPresente]), [['L1', true, true], ['L2', true, true], ['L3', true, true]])
  assert.equal(r.eventos.find((e) => e.tipo === 'resultado-da-reabertura').concluida, true)
  assert.equal(r.observacoes.operacaoAbandonada, null)
})

// ================================================================ gravação (Dec-101, Dec-149, Dec-151, Dec-184)
test('R27 B1 (Dec-101): QuotaExceededError na gravação é cota; qualquer outra exceção é rejeição; só o nome decide', () => {
  assert.equal(COTA, 'QuotaExceededError')
  const quota = um(base({ write: { status: 'threw', name: 'QuotaExceededError', message: 'cheio' } }), 'gravacao').excecao
  assert.deepEqual(quota, { classe: 'cota', nome: 'QuotaExceededError', mensagem: 'cheio', tempoEsgotado: false, conclusaoNaoConfirmada: false })
  for (const nome of ['SecurityError', 'quotaexceedederror', 'DOMException', 'QuotaExceededError ', null]) {
    const e = um(base({ write: { status: 'threw', name: nome, message: 'QuotaExceededError: cheio' } }), 'gravacao').excecao
    assert.equal(e.classe, 'rejeicao', `nome ${JSON.stringify(nome)}`)
    assert.equal(e.nome, nome)
  }
})

test('R27 B1 (Dec-151): tempo esgotado em setItem é exceção de gravação que NÃO é cota, com a conclusão não confirmada', () => {
  const r = base({ write: { status: 'life-limit', outcome: { status: 'life-limit', op: 'setItem', seq: 6, limitMs: 30000, mark: 'm' } }, L1: apos(naoFeita('life-limit')), reload: naoFeito('life-limit'), L2: naoFeita('life-limit'), closeBeforeReopen: naoFeito('life-limit'), reopen: { status: 'not-done', reason: 'r', cause: 'life-limit' }, L3: naoFeita('life-limit'), finalClose: naoFeito('life-limit'), stoppedBy: { status: 'life-limit', op: 'setItem', seq: 6 } })
  const e = um(r, 'gravacao')
  assert.deepEqual(e.excecao, { classe: 'rejeicao', nome: null, mensagem: null, tempoEsgotado: true, conclusaoNaoConfirmada: true })
  const o = computeEvents(r).observacoes
  assert.deepEqual(o.operacaoAbandonada, { operacao: 'setItem', sequencia: 6, limiteMs: 30000, marca: 'm' })
  assert.deepEqual(o.naoFeitas.map((n) => n.passo), ['L1', 'reload', 'L2', 'closeBeforeReopen', 'reopen', 'L3', 'finalClose'])
  assert.equal(eventosDe(r).some((e) => e.tipo === 'leitura'), false) // nada observado, nenhum evento de leitura
})

test('R27 B1 (Dec-184 (1)): a falha operacional do Playwright na gravação não é resultado da gravação', () => {
  const r = base({ write: { status: 'operational-failure', outcome: { status: 'operational-failure', op: 'setItem', seq: 6, error: { origin: 'playwright', name: 'Error', message: 'fechou' } } }, L1: naoFeita('operational-failure'), stoppedBy: { status: 'operational-failure', op: 'setItem', seq: 6 } })
  nenhum(r, 'gravacao')
  const e = um(r, 'falha-operacional-do-playwright')
  assert.deepEqual([e.contexto, e.operacao, e.nome, e.mensagem], ['gravacao', 'setItem', 'Error', 'fechou'])
})

// ================================================================ leituras: nome divergente, ausência, exceção, enumeração
test('R27 B1 (Dec-103 (1), Dec-111 (1)): nome alterado e exceção de leitura na mesma leitura são dois eventos; nenhum absorve o outro', () => {
  const alterado = obs(NOME + 'X')
  const r = base({ L1: leitura({ names: [alterado], value: null, exception: { ...excLeitura, call: 'getItem' } }) })
  const d = um(r, 'nome-divergente', (e) => e.leitura === 'L1')
  assert.deepEqual(d.motivos, ['nome-alterado'])
  assert.equal(d.nomesAlterados[0].nome, NOME + 'X')
  assert.equal(d.nomesAlterados[0].primeiraDiferenca.index, NOME.length)
  assert.equal(um(r, 'excecao-de-leitura').chamada, 'getItem')
  assert.equal(leitura1(r, 'L1').completa, false)
})

test('R27 B1 (Dec-103 (1)): o nome divergente vale também depois de uma gravação com exceção (incondicional)', () => {
  const r = base({ write: { status: 'threw', name: COTA, message: 'q' }, L2: leitura({ names: [obs(NOME + 'X')], value: nulo }) })
  assert.deepEqual(um(r, 'nome-divergente').leitura, 'L2')
  assert.equal(um(r, 'gravacao').excecao.classe, 'cota')
})

test('R27 B1 (protocolo, nome divergente): leitura completa, valor não nulo e nenhum nome exato é divergência; sem nomes por exceção não é', () => {
  const sem = base({ L1: leitura({ names: [], length: { tipo: 'number', valor: 0 } }) })
  assert.deepEqual(um(sem, 'nome-divergente').motivos, ['valor-sem-nome-exato'])
  const comExcecao = base({ L1: leitura({ names: [], exception: excLeitura }) })
  nenhum(comExcecao, 'nome-divergente')
  const nulo0 = base({ L1: leitura({ names: [], value: nulo, length: { tipo: 'number', valor: 0 } }) })
  nenhum(nulo0, 'nome-divergente')
})

test('R27 B1 (protocolo): ausência silenciosa é valor nulo com gravação sem exceção ou com o nome exato presente; nunca só com a cota', () => {
  // nulo desde a primeira leitura, sem nome exato: a gravação sem exceção basta
  const semNome = base({ L1: leitura({ names: [], value: nulo, length: { tipo: 'number', valor: 0 } }) })
  const sn = um(semNome, 'ausencia-silenciosa', (e) => e.leitura === 'L1')
  assert.deepEqual([sn.gravacaoSemExcecao, sn.nomeExatoPresente], [true, false])
  const nuloOk = base({ L2: leitura({ value: nulo }) })
  const a = um(nuloOk, 'ausencia-silenciosa')
  assert.deepEqual([a.leitura, a.gravacaoSemExcecao, a.nomeExatoPresente], ['L2', true, true])
  // gravação com exceção e nada de nome exato: ausência esperada, não é evento
  const cota = base({ write: { status: 'threw', name: COTA, message: 'q' }, L1: leitura({ names: [], value: nulo, length: { tipo: 'number', valor: 0 } }), L2: leitura({ names: [], value: nulo, length: { tipo: 'number', valor: 0 } }), L3: leitura({ names: [], value: nulo, length: { tipo: 'number', valor: 0 } }) })
  nenhum(cota, 'ausencia-silenciosa')
  // gravação com exceção, mas o nome exato apareceu em L1 e sumiu em L2
  const sumiu = base({ write: { status: 'threw', name: 'SecurityError', message: 'x' }, L2: leitura({ names: [], value: nulo, length: { tipo: 'number', valor: 0 } }) })
  const s = um(sumiu, 'ausencia-silenciosa')
  assert.deepEqual([s.leitura, s.gravacaoSemExcecao, s.nomeExatoPresente], ['L2', false, true])
})

test('R27 B1 (Dec-93, Dec-182): a exceção de leitura de length, key e getItem é evento próprio, mesmo com o status da leitura "done"', () => {
  for (const call of ['length', 'key', 'getItem']) {
    const r = base({ L1: leitura({ exception: { ...excLeitura, call, index: call === 'key' ? 0 : null } }) })
    const e = um(r, 'excecao-de-leitura')
    assert.deepEqual([e.leitura, e.origem, e.chamada, e.nome, e.mensagem], ['L1', 'armazenamento', call, 'SecurityError', 'negado'])
    assert.equal(leitura1(r, 'L1').completa, false)
    assert.equal(computeEvents(r).modo, 'completo')
  }
})

test('R27 B1 (Dec-183): a enumeração anômala é evento distinto, com as anomalias, e a leitura não é completa', () => {
  const an = [{ causa: 'length-nao-finito', indice: null, valor: { tipo: 'number', especial: 'NaN' }, length: { tipo: 'number', especial: 'NaN' } }]
  const r = base({ L1: leitura({ length: { tipo: 'number', especial: 'NaN' }, names: [], anomalias: an, enumeracaoAnomala: true }) })
  assert.deepEqual(um(r, 'enumeracao-anomala').anomalias, an)
  nenhum(r, 'excecao-de-leitura')
  assert.equal(leitura1(r, 'L1').completa, false)
  // a enumeração anômala não vira nome divergente por falta de nome exato
  nenhum(r, 'nome-divergente')
})

test('R27 B1 (Dec-150): a leitura interrompida por tempo esgotado é exceção de leitura; a falha operacional é evento próprio', () => {
  const t = base({ L1: interrompida('life-limit', { call: 'length', index: null, limitMs: 30000, mark: 'm' }), reload: naoFeito('life-limit'), L2: naoFeita('life-limit'), closeBeforeReopen: naoFeito('life-limit'), reopen: { status: 'not-done', reason: 'r', cause: 'life-limit' }, L3: naoFeita('life-limit'), finalClose: naoFeito('life-limit') })
  const e = um(t, 'excecao-de-leitura')
  assert.deepEqual([e.leitura, e.origem, e.chamada, e.limiteMs], ['L1', 'tempo-esgotado', 'length', 30000])
  assert.equal(computeEvents(t).observacoes.operacaoAbandonada?.operacao, 'length')
  const f = base({ L1: interrompida('operational-failure', { error: { origin: 'playwright', name: 'Error', message: 'caiu' } }), reload: naoFeito('operational-failure'), L2: naoFeita('operational-failure'), closeBeforeReopen: naoFeito('operational-failure'), reopen: { status: 'not-done', reason: 'r', cause: 'operational-failure' }, L3: naoFeita('operational-failure'), finalClose: naoFeito('operational-failure') })
  nenhum(f, 'excecao-de-leitura')
  const o = um(f, 'falha-operacional-do-playwright')
  assert.deepEqual([o.contexto, o.leitura, o.mensagem], ['leitura', 'L1', 'caiu'])
})

// ================================================================ recarga, fechamento e reabertura (Dec-116, Dec-121, Dec-152, Dec-162)
test('R27 B1 (Dec-116): a falha da recarga, por exceção ou por tempo esgotado, é exceção de leitura da recarga', () => {
  const erro = base({ reload: { status: 'error', op: 'reload', seq: 10, error: { origin: 'playwright', name: 'TimeoutError', message: 'lento' } } })
  const e = um(erro, 'excecao-de-leitura')
  assert.deepEqual([e.origem, e.operacao, e.nome, e.mensagem], ['recarga', 'reload', 'TimeoutError', 'lento'])
  const vida = base({ reload: { status: 'life-limit', op: 'reload', seq: 10, limitMs: 40000, mark: 'm' }, L2: naoFeita('life-limit'), closeBeforeReopen: naoFeito('life-limit'), reopen: { status: 'not-done', reason: 'r', cause: 'life-limit' }, L3: naoFeita('life-limit'), finalClose: naoFeito('life-limit') })
  const v = um(vida, 'excecao-de-leitura')
  assert.deepEqual([v.origem, v.limiteMs], ['recarga', 40000])
  assert.equal(computeEvents(vida).observacoes.operacaoAbandonada?.operacao, 'reload')
  assert.equal(computeEvents(base()).observacoes.recarga.resultado, 'ok')
})

test('R27 B1 (Dec-152): a falha do fechamento antes de L3 é exceção de leitura na reabertura, e a reabertura não ocorre', () => {
  assert.doesNotThrow(() => computeEvents(base({ closeBeforeReopen: { status: 'error', op: 'close', seq: 14, error: { origin: 'playwright', name: 'Error', message: 'x' } }, reopen: { status: 'not-done', reason: 'r', cause: 'error' }, L3: naoFeita('error'), finalClose: naoFeito('error') })), 'a falha do fechamento é desfecho conhecido')
  for (const [fc, extra] of [[{ status: 'error', op: 'close', seq: 14, error: { origin: 'playwright', name: 'Error', message: 'x' } }, {}], [{ status: 'life-limit', op: 'close', seq: 14, limitMs: 30000, mark: 'm' }, { limiteMs: 30000 }]]) {
    const r = base({ closeBeforeReopen: fc, reopen: { status: 'not-done', reason: 'r', cause: fc.status }, L3: naoFeita(fc.status), finalClose: naoFeito(fc.status) })
    const e = um(r, 'excecao-de-leitura')
    assert.deepEqual([e.origem, e.operacao], ['reabertura', 'close'])
    for (const [k, v] of Object.entries(extra)) assert.equal(e[k], v)
    const re = um(r, 'resultado-da-reabertura')
    assert.deepEqual([re.concluida, re.excecao, re.causa], [false, true, 'falha-no-fechamento-antes-de-L3'])
  }
})

test('R27 B1 (Dec-121, Dec-162): a falha da reabertura é exceção de leitura da reabertura; a MESMA falha no início é falha ao iniciar', () => {
  const falhas = [
    { status: 'error', op: 'launch', seq: 15, error: { origin: 'playwright', name: 'TimeoutError', message: 'l' } },
    { status: 'life-limit', op: 'goto', seq: 19, limitMs: 40000, mark: 'm' },
    { status: 'pages-check-failed', op: 'pages', seq: 18, count: 1, reason: 'sem a página' },
  ]
  for (const f of falhas) {
    const reab = base({ reopen: { ok: false, failed: f, steps: [] }, L3: naoFeita('reopen-failed'), finalClose: naoFeito('reopen-failed') })
    const e = um(reab, 'excecao-de-leitura')
    assert.deepEqual([e.origem, e.operacao], ['reabertura', f.op])
    nenhum(reab, 'falha-ao-iniciar-motor')
    assert.equal(um(reab, 'resultado-da-reabertura').causa, f.status)
    const ini = base({ start: { ok: false, failed: f, steps: [] }, write: naoFeito('error'), L1: naoFeita('error'), reload: naoFeito('error'), L2: naoFeita('error'), closeBeforeReopen: naoFeito('error'), reopen: { status: 'not-done', reason: 'r', cause: 'error' }, L3: naoFeita('error'), finalClose: naoFeito('error') })
    nenhum(ini, 'excecao-de-leitura')
    assert.equal(um(ini, 'falha-ao-iniciar-motor').causas.length, 1)
    nenhum(ini, 'gravacao')
  }
})

// ================================================================ início e handshake (Dec-121, Dec-158, Dec-160, Dec-167, Dec-170, Dec-188)
test('R27 B1 (Dec-121, Dec-160, Dec-170, Dec-188): cada falha do início é falha ao iniciar com a operação e a causa; tempo esgotado marca a operação abandonada', () => {
  const casos = [
    [{ status: 'error', op: 'launch', seq: 1, error: { origin: 'playwright', name: 'Error', message: 'm' } }, 'excecao-do-playwright'],
    [{ status: 'life-limit', op: 'route', seq: 3, limitMs: 30000, mark: 'm' }, 'limite-de-vida-do-worker'],
    [{ status: 'pages-check-failed', op: 'pages', seq: 4, count: 1, reason: 'r' }, 'pages-sem-a-pagina-criada'],
    [{ status: 'worker-exit', op: 'goto', seq: 5, code: 3, signal: null }, 'saida-do-worker-no-inicio'],
  ]
  for (const [f, causa] of casos) {
    const r = base({ start: { ok: false, failed: f, steps: [] }, write: naoFeito('c'), L1: naoFeita('c'), reload: naoFeito('c'), L2: naoFeita('c'), closeBeforeReopen: naoFeito('c'), reopen: { status: 'not-done', reason: 'r', cause: 'c' }, L3: naoFeita('c'), finalClose: naoFeito('c'), stoppedBy: f.status === 'pages-check-failed' ? null : f, unexpectedExit: f.status === 'worker-exit' })
    const e = um(r, 'falha-ao-iniciar-motor')
    assert.equal(e.causas[0].causa, causa)
    assert.equal(e.causas[0].operacao, f.op)
    nenhum(r, 'encerramento-inesperado') // a saída do worker no início é falha ao iniciar (fronteira 1), não encerramento inesperado
    assert.equal(computeEvents(r).observacoes.operacaoAbandonada !== null, f.status === 'life-limit')
  }
})

test('R27 B1 (Dec-167): o handshake expirado é falha ao iniciar SEM mensagem sintética (o registro só tem o limite e a marca)', () => {
  const hs = { status: 'life-limit', op: 'handshake', seq: 0, limitMs: 30000, mark: 'limite de vida do worker excedido' }
  const r = base({ handshake: hs, start: { ok: false, failed: hs, steps: [] }, write: naoFeito('c'), L1: naoFeita('c'), reload: naoFeito('c'), L2: naoFeita('c'), closeBeforeReopen: naoFeito('c'), reopen: { status: 'not-done', reason: 'r', cause: 'c' }, L3: naoFeita('c'), finalClose: naoFeito('c'), stoppedBy: hs })
  const e = um(r, 'falha-ao-iniciar-motor')
  assert.deepEqual(e.causas, [{ causa: 'handshake-expirado', operacao: 'handshake', limiteMs: 30000, marca: 'limite de vida do worker excedido' }])
  assert.equal('mensagem' in e.causas[0], false)
  assert.equal(computeEvents(r).observacoes.operacaoAbandonada?.operacao, 'handshake')
})

test('R27 B1 (orientação do Israel): as três situações do worker não se misturam', () => {
  // (1) depois que o início terminou: encerramento inesperado (item (7) do mecanismo; Dec-101)
  const wx = { status: 'worker-exit', op: 'key', seq: 8, code: 3, signal: null }
  const depois = base({ L1: interrompida('worker-exit', { call: 'key', code: 3, signal: null }), reload: naoFeito('worker-exit'), L2: naoFeita('worker-exit'), closeBeforeReopen: naoFeito('worker-exit'), reopen: { status: 'not-done', reason: 'r', cause: 'worker-exit' }, L3: naoFeita('worker-exit'), finalClose: naoFeito('worker-exit'), stoppedBy: wx, unexpectedExit: true })
  const e1 = um(depois, 'encerramento-inesperado')
  assert.deepEqual([e1.evidencias[0].fonte, e1.evidencias[0].contexto, e1.evidencias[0].codigo], ['saida-do-worker', 'leitura', 3])
  nenhum(depois, 'falha-ao-iniciar-motor'); nenhum(depois, 'saida-do-worker-no-handshake'); nenhum(depois, 'erro-do-proprio-teste')
  // (2) no handshake, antes do hello: evento DISTINTO, sem classe e sem outro evento
  const hs = { status: 'worker-exit', op: 'handshake', seq: 0, code: 3, signal: null }
  const durante = base({ handshake: hs, start: { ok: false, failed: hs, steps: [] }, write: naoFeito('worker-exit'), L1: naoFeita('worker-exit'), reload: naoFeito('worker-exit'), L2: naoFeita('worker-exit'), closeBeforeReopen: naoFeito('worker-exit'), reopen: { status: 'not-done', reason: 'r', cause: 'worker-exit' }, L3: naoFeita('worker-exit'), finalClose: naoFeito('worker-exit'), stoppedBy: hs, unexpectedExit: true })
  assert.deepEqual(eventosDe(durante).filter((e) => e.tipo === 'saida-do-worker-no-handshake'), [{ tipo: 'saida-do-worker-no-handshake', codigo: 3, sinal: null }])
  nenhum(durante, 'falha-ao-iniciar-motor'); nenhum(durante, 'encerramento-inesperado'); nenhum(durante, 'erro-do-proprio-teste')
  // (3) a falha ao criar o processo: o test-error que o controlador já registra
  const spawn = { status: 'test-error', op: 'handshake', seq: 0, error: { origin: 'test', name: 'Error', message: 'spawn x ENOENT' } }
  const nasce = base({ handshake: spawn, start: { ok: false, failed: spawn, steps: [] }, stoppedBy: spawn })
  const r3 = computeEvents(nasce)
  assert.equal(r3.modo, 'erro-do-proprio-teste')
  assert.deepEqual(r3.eventos.map((e) => e.tipo), ['erro-do-proprio-teste'])
  assert.equal(r3.eventos[0].mensagem, 'spawn x ENOENT')
})

test('R27 B1 (item (7) do mecanismo): a saída do worker sem comando pendente também é encerramento inesperado', () => {
  const r = base({ unexpectedExit: true })
  const e = um(r, 'encerramento-inesperado')
  assert.equal(e.evidencias[0].status, 'saida-sem-comando-pendente')
  nenhum(base(), 'encerramento-inesperado')
})

// ================================================================ sinais do motor, simultaneidade (Dec-101, Dec-185, Dec-106, Dec-111)
test('R27 B1 (Dec-101, Dec-185): o sinal do motor antes do veredito, depois do início, é encerramento inesperado; depois do veredito não conta', () => {
  const sinal = { signal: 'disconnected', during: { op: 'length', seq: 7 }, afterOp: 'setItem', beforeVerdict: true }
  const e = um(base({ engineEnds: [sinal] }), 'encerramento-inesperado')
  assert.deepEqual([e.evidencias[0].fonte, e.evidencias[0].sinal, e.evidencias[0].fase], ['sinal-do-motor', 'disconnected', 'apos-inicio'])
  const tarde = base({ engineEnds: [{ ...sinal, beforeVerdict: false }] })
  nenhum(tarde, 'encerramento-inesperado')
  assert.equal(computeEvents(tarde).observacoes.sinaisNaoContados.length, 1)
})

test('R27 B1 (fronteira 1, Dec-188): o sinal do motor antes de o início terminar é causa de falha ao iniciar, não encerramento inesperado', () => {
  const sinal = { signal: 'crash', during: { op: 'goto', seq: 5 }, afterOp: 'route', beforeVerdict: true }
  const f = { status: 'error', op: 'goto', seq: 5, error: { origin: 'playwright', name: 'Error', message: 'm' } }
  const r = base({ start: { ok: false, failed: f, steps: [] }, engineEnds: [sinal], write: naoFeito('error'), L1: naoFeita('error'), reload: naoFeito('error'), L2: naoFeita('error'), closeBeforeReopen: naoFeito('error'), reopen: { status: 'not-done', reason: 'r', cause: 'error' }, L3: naoFeita('error'), finalClose: naoFeito('error') })
  const e = um(r, 'falha-ao-iniciar-motor')
  assert.deepEqual(e.causas.map((c) => c.causa), ['excecao-do-playwright', 'sinal-do-motor-no-inicio'])
  nenhum(r, 'encerramento-inesperado')
  // com o início terminado, o sinal numa operação do início (sequência dos passos) também é do início? não: só enquanto o início não terminou
  const dentro = base({ engineEnds: [{ signal: 'crash', during: { op: 'goto', seq: 5 }, afterOp: 'route', beforeVerdict: true }] })
  assert.equal(um(dentro, 'falha-ao-iniciar-motor').causas[0].causa, 'sinal-do-motor-no-inicio')
})

test('R27 B1 (Dec-106, Dec-111): eventos simultâneos são todos preservados (cota, sinal do motor, nome divergente, exceção de leitura)', () => {
  const r = base({
    write: { status: 'threw', name: COTA, message: 'q' },
    L1: leitura({ names: [obs(NOME + 'X')], value: nulo, exception: { ...excLeitura, call: 'key', index: 0 } }),
    engineEnds: [{ signal: 'crash', during: { op: 'key', seq: 7 }, afterOp: 'setItem', beforeVerdict: true }],
  })
  const t = tipos(r)
  for (const esperado of ['gravacao', 'nome-divergente', 'excecao-de-leitura', 'encerramento-inesperado']) assert.ok(t.includes(esperado), `falta ${esperado}: ${t}`)
  assert.equal(um(r, 'gravacao').excecao.classe, 'cota')
})

// ================================================================ erro do próprio teste (Dec-123, Dec-187, Dec-192, Dec-193 (1))
test('R27 B1 (Dec-123): o erro do próprio teste é o único evento, em qualquer ponto, e as observações brutas continuam no registro', () => {
  const e = { status: 'test-error', op: 'getItem', seq: 8, error: { origin: 'test', name: 'TypeError', message: 'defeito' } }
  const r = base({ L1: interrompida('test-error', { call: 'getItem', error: e.error }), reload: naoFeito('test-error'), L2: naoFeita('test-error'), closeBeforeReopen: naoFeito('test-error'), reopen: { status: 'not-done', reason: 'r', cause: 'test-error' }, L3: naoFeita('test-error'), finalClose: naoFeito('test-error'), stoppedBy: e, write: { status: 'threw', name: COTA, message: 'q' }, engineEnds: [{ signal: 'crash', during: null, afterOp: 'goto', beforeVerdict: true }], unexpectedExit: true })
  assert.doesNotThrow(() => computeEvents(r), 'o erro do teste, em qualquer ponto, nunca lança')
  const res = computeEvents(r)
  assert.equal(res.modo, 'erro-do-proprio-teste')
  assert.deepEqual(res.eventos, [{ tipo: 'erro-do-proprio-teste', operacao: 'getItem', sequencia: 8, origem: 'test', nome: 'TypeError', mensagem: 'defeito' }])
  assert.equal(r.write.name, COTA) // o registro de entrada segue intacto
  // o test-error em setItem e na verificação do perfil também
  assert.doesNotThrow(() => computeEvents(base({ write: { status: 'test-error', outcome: { status: 'test-error', op: 'setItem', seq: 6, error: { origin: 'test', name: 'Error', message: 'm' } } }, L1: naoFeita('test-error') })), 'o erro do teste na gravação não lança')
  assert.deepEqual(tipos(base({ write: { status: 'test-error', outcome: { status: 'test-error', op: 'setItem', seq: 6, error: { origin: 'test', name: 'Error', message: 'm' } } }, L1: naoFeita('test-error') })), ['erro-do-proprio-teste'])
  const perfil = { status: 'test-error', op: 'profile-check', seq: 0, error: { origin: 'test', name: 'Error', message: 'perfil não vazio' } }
  assert.deepEqual(tipos(base({ handshake: { status: 'not-done', reason: 'r', cause: 'test-error' }, start: { ok: false, failed: perfil, steps: [] }, stoppedBy: perfil })), ['erro-do-proprio-teste'])
})

test('R27 B1 (Dec-192): um registro fora do contrato lança R27ContractError, sem corrigir nada em silêncio', () => {
  const ruins = [null, [], 'x', {}, (() => { const r = base(); delete r.L2; return r })(), (() => { const r = base(); r.engineEnds = null; return r })(), (() => { const r = base(); r.write = { status: 'surpresa' }; return r })(), (() => { const r = base(); r.reload = { status: 'estranho' }; return r })(), (() => { const r = base(); r.L1.status = 'meio'; return r })(), (() => { const r = base(); r.name = 5; return r })(), (() => { const r = base(); r.handshake = { status: 'ok-ish' }; return r })(), (() => { const r = base(); r.L1.names = null; return r })()]
  for (const r of ruins) assert.throws(() => computeEvents(r), (e) => e instanceof R27ContractError && e.name === 'R27ContractError')
  // desfecho do início desconhecido
  const r = base({ start: { ok: false, failed: { status: 'inventado', op: 'launch', seq: 1 }, steps: [] } })
  assert.throws(() => computeEvents(r), R27ContractError)
  assert.throws(() => computeEvents(base({ reopen: { ok: false, failed: null, steps: [] } })), R27ContractError)
  assert.throws(() => computeEvents(base({ limpeza: { veredito: { situacao: 'talvez', motivos: [] } } })), R27ContractError)
})

// ================================================================ carga ambígua (Dec-193 (3))
test('R27 B1 (Dec-193 (3)): a falha de carga do Playwright é evento próprio, com o registro da carga intacto', () => {
  const error = { origin: 'load', fase: 'playwright', classe: 'ambigua', origem: 'playwright', code: 'ERR_MODULE_NOT_FOUND', name: 'PlaywrightLoadError', url: null, message: 'falha ao resolver ou importar o Playwright', causaNome: 'Error', causaMensagem: 'x' }
  const hs = { status: 'ambiguous-load', op: 'handshake', seq: 0, error }
  const r = base({ handshake: hs, start: { ok: false, failed: hs, steps: [] }, write: naoFeito('c'), L1: naoFeita('c'), reload: naoFeito('c'), L2: naoFeita('c'), closeBeforeReopen: naoFeito('c'), reopen: { status: 'not-done', reason: 'r', cause: 'c' }, L3: naoFeita('c'), finalClose: naoFeito('c'), stoppedBy: hs })
  const e = um(r, 'caso-ambiguo-de-carga')
  assert.deepEqual(e.carga, error)
  assert.notEqual(e.carga, error) // cópia
  nenhum(r, 'falha-ao-iniciar-motor'); nenhum(r, 'erro-do-proprio-teste')
})

// ================================================================ limpeza: três estados (orientação do Israel, Dec-154, Dec-179)
test('R27 B1 (orientação do Israel): limpeza confirmada, não confirmada e informação ausente são três estados distintos', () => {
  const lim = (situacao, motivos) => ({ veredito: { situacao, motivos } })
  assert.deepEqual(computeEvents(base()).observacoes.limpeza, { estado: 'informacao-ausente', motivos: [] })
  assert.deepEqual(computeEvents(base({ limpeza: lim('confirmada', []) })).observacoes.limpeza, { estado: 'confirmada', motivos: [] })
  assert.deepEqual(computeEvents(base({ limpeza: lim('nao-confirmada', ['taskkill-timeout', 'remanescentes']) })).observacoes.limpeza, { estado: 'nao-confirmada', motivos: ['taskkill-timeout', 'remanescentes'] })
  // a ausência não cria motivo nem evento
  assert.equal(tipos(base()).length, tipos(base({ limpeza: lim('confirmada', []) })).length)
  assert.equal(JSON.stringify(computeEvents(base()).observacoes.limpeza).includes('confirmada'), false)
})

// ================================================================ pureza (Dec-191)
function congelar(o) { if (o && typeof o === 'object') { Object.freeze(o); for (const v of Object.values(o)) congelar(v) } return o }
test('R27 B1 (Dec-191): função pura — entrada intacta (inclusive congelada), saída serializável, determinística e sem referência à entrada', () => {
  const entradas = [base(), base({ write: { status: 'threw', name: COTA, message: 'q' }, L1: leitura({ names: [obs(NOME + 'X')], exception: excLeitura, anomalias: [{ causa: 'a', indice: 0, valor: obs('v'), length: null }], enumeracaoAnomala: true }), engineEnds: [{ signal: 'crash', during: { op: 'k', seq: 7 }, afterOp: 'goto', beforeVerdict: true }], limpeza: { veredito: { situacao: 'nao-confirmada', motivos: ['remanescentes'] } } })]
  for (const e of entradas) {
    const copia = structuredClone(e)
    const r1 = computeEvents(congelar(e))
    assert.deepEqual(e, copia)
    assert.deepEqual(r1, computeEvents(copia))
    assert.deepEqual(JSON.parse(JSON.stringify(r1)), r1)
    assert.deepEqual(structuredClone(r1), r1)
  }
  // alterar a saída não altera a entrada
  const e = base({ L1: leitura({ names: [obs(NOME + 'X')], value: nulo }), engineEnds: [{ signal: 's', during: { op: 'k', seq: 7 }, afterOp: 'goto', beforeVerdict: true }] })
  const antes = structuredClone(e)
  const r = computeEvents(e)
  // a ausência de um evento esperado é falha de asserção, e não um TypeError ao alterar a saída
  const div = r.eventos.find((x) => x.tipo === 'nome-divergente')
  const enc = r.eventos.find((x) => x.tipo === 'encerramento-inesperado')
  const l1 = r.eventos.find((x) => x.tipo === 'leitura' && x.leitura === 'L1')
  assert.ok(div?.nomesAlterados?.length > 0, 'o nome divergente é um evento da saída')
  assert.ok(enc?.evidencias?.[0]?.durante, 'o encerramento inesperado traz a evidência')
  assert.ok(l1?.comprimento, 'a leitura L1 traz o comprimento')
  div.nomesAlterados[0].nome = 'mudou'
  enc.evidencias[0].durante.op = 'mudou'
  l1.comprimento.valor = 99
  assert.deepEqual(e, antes)
})

// ================================================================ contrato real (B0): runExecution com o driver falso
async function real(fake, limits = {}) {
  const exec = new Execution({
    run: 'ev', engine: 'fake', driverPath: DRIVER, limits: { ...LIFE_LIMITS, ...limits }, env: { R27_FAKE: JSON.stringify(fake) },
    terminate: async (t) => { if (t.pid === process.pid) throw new Error('PID do controlador'); process.kill(t.pid, 'SIGKILL') },
  })
  criadas.push(exec)
  return runExecution(exec, { profileDir: join(tmp, `p${criadas.length}`), text: TEXTO, exitLimitMs: 3000 })
}

test('R27 B1 (contrato real, B0): execução igual, cota e nome divergente produzem os eventos esperados a partir do registro de runExecution', async () => {
  const igual = await real([])
  assert.deepEqual(tipos(igual), ['gravacao', 'leitura', 'leitura', 'resultado-da-reabertura', 'leitura'])
  assert.equal(computeEvents(igual).observacoes.limpeza.estado, 'informacao-ausente')
  const cota = await real([{ op: 'setItem', action: 'storage-throw', errName: 'QuotaExceededError' }])
  assert.equal(um(cota, 'gravacao').excecao.classe, 'cota')
  assert.equal(um(cota, 'gravacao').excecao.mensagem, 'exceção simulada do armazenamento')
  nenhum(cota, 'ausencia-silenciosa')
  const diverge = await real([{ op: 'key', nth: 1, action: 'raw', obs: { tipo: 'string', valor: NOME + 'X' } }])
  assert.deepEqual(um(diverge, 'nome-divergente').motivos, ['nome-alterado', 'valor-sem-nome-exato'])
})

test('R27 B1 (contrato real, B0): as saídas do worker no handshake, no início e depois do início saem como eventos distintos', async () => {
  const hs = await real([{ op: 'hello', action: 'exit' }])
  assert.deepEqual(tipos(hs), ['saida-do-worker-no-handshake'])
  const ini = await real([{ op: 'launch', nth: 1, action: 'exit' }])
  assert.deepEqual(tipos(ini), ['falha-ao-iniciar-motor'])
  const dep = await real([{ op: 'key', nth: 1, action: 'exit' }])
  assert.ok(tipos(dep).includes('encerramento-inesperado'))
  nenhum(dep, 'falha-ao-iniciar-motor')
})

test('R27 B1 (contrato real, B0): tempo esgotado e falha do Playwright por contexto (início, recarga, reabertura, gravação, leitura)', async () => {
  const setItem = await real([{ op: 'setItem', action: 'hang' }], { setItem: 300 })
  assert.equal(um(setItem, 'gravacao').excecao.tempoEsgotado, true)
  const ini = await real([{ op: 'goto', nth: 1, action: 'hang' }], { goto: 300 })
  assert.equal(um(ini, 'falha-ao-iniciar-motor').causas[0].operacao, 'goto')
  const reab = await real([{ op: 'launch', nth: 2, action: 'pw-error', errName: 'TimeoutError' }])
  assert.deepEqual([um(reab, 'excecao-de-leitura').origem, um(reab, 'excecao-de-leitura').operacao], ['reabertura', 'launch'])
  const rel = await real([{ op: 'reload', action: 'pw-error', errName: 'TimeoutError' }])
  assert.equal(um(rel, 'excecao-de-leitura').origem, 'recarga')
  const lei = await real([{ op: 'length', nth: 1, action: 'hang' }], { length: 300 })
  assert.equal(um(lei, 'excecao-de-leitura').origem, 'tempo-esgotado')
  const pw = await real([{ op: 'key', nth: 1, action: 'pw-error', errName: 'Error' }])
  assert.equal(um(pw, 'falha-operacional-do-playwright').contexto, 'leitura')
  const ex = await real([{ op: 'length', nth: 1, action: 'storage-throw', errName: 'SecurityError' }])
  assert.equal(um(ex, 'excecao-de-leitura').origem, 'armazenamento')
  const an = await real([{ op: 'length', nth: 1, action: 'raw', obs: { tipo: 'number', especial: 'NaN' } }])
  assert.equal(um(an, 'enumeracao-anomala').leitura, 'L1')
})

test('R27 B1 (contrato real, B0): sinal do motor, erro do teste e carga ambígua', async () => {
  const eng = await real([{ op: 'setItem', action: 'engine-end', signal: 'disconnected' }])
  assert.equal(um(eng, 'encerramento-inesperado').evidencias[0].sinal, 'disconnected')
  const te = await real([{ op: 'getItem', nth: 1, action: 'test-error' }])
  assert.deepEqual(tipos(te), ['erro-do-proprio-teste'])
  const am = await real([{ op: 'loadEngine', action: 'load-error', code: 'ERR_MODULE_NOT_FOUND' }])
  assert.equal(um(am, 'caso-ambiguo-de-carga').carga.code, 'ERR_MODULE_NOT_FOUND')
})
