// 5.1b, etapa 8b, bloco B2: a CLASSE de uma execução (tests/progress/r27/classes.mjs) e se ela é "concluída". Só classe e conclusão: nada de
// classe final do texto, bloqueio, repetição ou consolidação (B3 em diante). As entradas são resultados de `computeEvents` (B1), montados
// diretamente (a forma dos eventos é a do B1) e, ao fim, produzidos por `computeEvents` a partir de registros no formato de `runExecution`.
// A relação MUTANTE → TESTE está em `mutants.mjs` (6º campo): cada mutante "R27 etapa 8b, classes: …" aponta o teste que o derruba.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CLASSES_QUE_PODEM_CONCLUIR, CLASSES_VERSAO, NOME_DA_CLASSE, classifyExecution } from '../r27/classes.mjs'
import { EVENTOS_VERSAO, R27ContractError, computeEvents } from '../r27/eventos.mjs'
import { heldName } from '../r27/textos.mjs'

// ---------------------------------------------------------------- eventos no formato do B1
const grav = (classe = null, extra = {}) =>
  classe === null
    ? { tipo: 'gravacao', resultado: 'sem-excecao', excecao: null }
    : { tipo: 'gravacao', resultado: 'excecao', excecao: { classe, nome: classe === 'cota' ? 'QuotaExceededError' : 'SecurityError', mensagem: 'm', tempoEsgotado: false, conclusaoNaoConfirmada: false, ...extra } }
const lei = (k, over = {}) => ({ tipo: 'leitura', leitura: k, completa: true, comprimento: { tipo: 'number', valor: 1 }, nomeExatoPresente: true, nomesAlterados: [], naoTextuais: 0, valor: { estado: 'nao-nulo', tipo: 'string' }, excecao: null, interrompidaPor: null, ...over })
const reab = (over = {}) => ({ tipo: 'resultado-da-reabertura', concluida: true, excecao: false, encerramentoInesperado: false, naoFeita: false, causa: null, ...over })
const igual = () => [grav(), lei('L1'), lei('L2'), reab(), lei('L3')]
const E = {
  inicio: { tipo: 'falha-ao-iniciar-motor', causas: [{ causa: 'excecao-do-playwright', operacao: 'launch' }] },
  encerramento: { tipo: 'encerramento-inesperado', evidencias: [{ fonte: 'saida-do-worker' }] },
  operacional: { tipo: 'falha-operacional-do-playwright', operacao: 'key', contexto: 'leitura' },
  teste: { tipo: 'erro-do-proprio-teste', operacao: 'getItem', sequencia: 8, origem: 'test', nome: 'Error', mensagem: 'm' },
  divergente: { tipo: 'nome-divergente', leitura: 'L1', motivos: ['nome-alterado'], nomesAlterados: [] },
  ausencia: { tipo: 'ausencia-silenciosa', leitura: 'L2', gravacaoSemExcecao: true, nomeExatoPresente: true },
  leitura: { tipo: 'excecao-de-leitura', leitura: 'L1', origem: 'armazenamento', chamada: 'length' },
  anomala: { tipo: 'enumeracao-anomala', leitura: 'L1', anomalias: [] },
  handshake: { tipo: 'saida-do-worker-no-handshake', codigo: 3, sinal: null },
  carga: { tipo: 'caso-ambiguo-de-carga', operacao: 'handshake', carga: { origin: 'load', code: 'ERR_MODULE_NOT_FOUND' } },
}
const entrada = (eventos, modo = 'completo') => ({ versao: EVENTOS_VERSAO, modo, eventos, observacoes: {} })
const cl = (eventos, modo) => classifyExecution(entrada(eventos, modo))
const classe = (eventos) => cl(eventos).classe

// ================================================================ cada classe (protocolo, tabela de classes)
test('R27 B2 (Dec-100, tabela de classes): cada classe, com o nome e a execução concluída esperados', () => {
  const casos = [
    [[E.inicio], 1, false],
    [[grav(), E.encerramento], 2, false],
    [[E.teste], 2, false],
    [[grav(), lei('L1'), E.operacional], 2, false],
    [[grav(), E.divergente], 3, true],
    [[grav(), E.ausencia], 4, true],
    [[grav(), E.leitura], 5, false],
    [[grav('rejeicao')], 6, true],
    [[grav('cota')], 7, true],
    [igual(), 8, true],
  ]
  for (const [eventos, c, concluida] of casos) {
    const r = cl(eventos, eventos.length === 1 && eventos[0].tipo === 'erro-do-proprio-teste' ? 'erro-do-proprio-teste' : 'completo')
    assert.deepEqual([r.situacao, r.classe, r.nome, r.concluida], ['classificada', c, NOME_DA_CLASSE[c], concluida], `classe ${c}`)
    assert.equal(r.versao, CLASSES_VERSAO)
  }
  assert.deepEqual(NOME_DA_CLASSE, { 1: 'falha-de-infraestrutura', 2: 'falha-de-execucao', 3: 'divergencia-real', 4: 'ausencia-silenciosa', 5: 'falha-de-leitura', 6: 'rejeicao', 7: 'cota', 8: 'igual' })
  assert.deepEqual([...CLASSES_QUE_PODEM_CONCLUIR], [3, 4, 6, 7, 8])
})

// ================================================================ ordem de prioridade (Dec-100, Dec-101, Dec-102, Dec-111)
test('R27 B2 (protocolo, regra 1 antes da 2): a falha ao iniciar prevalece sobre qualquer outro evento', () => {
  assert.equal(classe([E.inicio, E.encerramento]), 1)
  assert.equal(classe([E.inicio, E.operacional, grav('cota'), E.divergente]), 1)
})

test('R27 B2 (Dec-111, protocolo regra 2): a classe 2 prevalece sobre a exceção na gravação, que continua entre os eventos', () => {
  for (const g of [grav('cota'), grav('rejeicao')]) {
    const r = cl([g, E.encerramento])
    assert.equal(r.classe, 2)
    assert.equal(r.eventos.gravacao, 1)
    assert.equal(r.concluida, false)
  }
  assert.equal(classe([grav(), E.divergente, E.ausencia, E.operacional]), 2)
})

test('R27 B2 (Dec-101, Dec-102): a exceção na gravação define a classe 6 ou 7 qualquer que seja o resultado das leituras', () => {
  for (const [g, c] of [[grav('cota'), 7], [grav('rejeicao'), 6]]) {
    assert.equal(classe([g]), c)
    assert.equal(classe([g, E.divergente]), c)
    assert.equal(classe([g, E.ausencia]), c)
    assert.equal(classe([g, E.leitura]), c)
    assert.equal(classe([g, E.divergente, E.ausencia, E.leitura]), c)
  }
})

test('R27 B2 (protocolo regra 4): divergência antes de ausência, antes de exceção de leitura, antes de igual', () => {
  assert.equal(classe([grav(), E.divergente, E.ausencia, E.leitura]), 3)
  assert.equal(classe([grav(), E.ausencia, E.leitura]), 4)
  assert.equal(classe([grav(), E.leitura]), 5)
  assert.equal(classe([grav(), E.divergente, E.leitura]), 3)
  assert.equal(classe([grav(), E.ausencia, E.anomala]), 4)
})

test('R27 B2 (Dec-151): o tempo esgotado em setItem é classe 6, nunca 7, e a execução é concluída (as leituras ficam não feitas)', () => {
  const r = cl([grav('rejeicao', { nome: null, mensagem: null, tempoEsgotado: true, conclusaoNaoConfirmada: true })])
  assert.deepEqual([r.classe, r.concluida], [6, true])
})

// ================================================================ execução concluída (Dec-100, Dec-102, Dec-169, Dec-183)
test('R27 B2 (Dec-100, Dec-102): com exceção de leitura a execução é inconclusiva em qualquer classe; as classes 1, 2 e 5 nunca concluem', () => {
  for (const [eventos, c] of [[[grav('cota'), E.leitura], 7], [[grav('rejeicao'), E.leitura], 6], [[grav(), E.divergente, E.leitura], 3], [[grav(), E.ausencia, E.leitura], 4]]) {
    const r = cl(eventos)
    assert.deepEqual([r.classe, r.concluida], [c, false])
  }
  for (const eventos of [[E.inicio], [grav(), E.encerramento], [grav(), E.leitura]]) assert.equal(cl(eventos).concluida, false)
  for (const eventos of [[grav('cota')], [grav('rejeicao')], [grav(), E.divergente], [grav(), E.ausencia], igual()]) assert.equal(cl(eventos).concluida, true)
})

test('R27 B2 (Dec-183): a enumeração anômala equivale à exceção de leitura: classe 5 e execução inconclusiva', () => {
  const r = cl([grav(), E.anomala])
  assert.deepEqual([r.classe, r.concluida], [5, false])
  assert.deepEqual([classe([grav('cota'), E.anomala]), cl([grav('cota'), E.anomala]).concluida], [7, false])
  assert.deepEqual([classe([grav(), E.divergente, E.anomala]), cl([grav(), E.divergente, E.anomala]).concluida], [3, false])
})

// ================================================================ classe 8: todas as condições (protocolo)
test('R27 B2 (protocolo, classe 8): só com as três leituras completas, nome exato, nenhum nome alterado e valor não nulo', () => {
  assert.equal(classe(igual()), 8)
  const sem = (k, over) => [grav(), ...['L1', 'L2'].map((x) => lei(x, x === k ? over : {})), reab(), lei('L3', k === 'L3' ? over : {})]
  const quebras = [
    { completa: false },
    { nomeExatoPresente: false },
    { nomesAlterados: [{ nome: 'x', primeiraDiferenca: null }] },
    { naoTextuais: 1 },
    { valor: { estado: 'nulo', tipo: null } },
    { valor: { estado: 'ilegivel', tipo: 'ilegivel' } },
  ]
  for (const k of ['L1', 'L2', 'L3']) for (const over of quebras) assert.notEqual(classe(sem(k, over)), 8, `${k} ${JSON.stringify(over)}`)
  // faltando uma leitura, ou a reabertura sem concluir
  assert.notEqual(classe([grav(), lei('L1'), lei('L2'), reab()]), 8)
  assert.notEqual(classe([grav(), lei('L1'), lei('L2'), lei('L3')]), 8)
  assert.notEqual(classe([grav(), lei('L1'), reab(), lei('L3')]), 8)
  assert.notEqual(classe([grav(), lei('L1'), lei('L2'), reab({ concluida: false }), lei('L3')]), 8)
  assert.notEqual(classe([grav(), lei('L1'), lei('L2'), reab({ excecao: true }), lei('L3')]), 8)
})

// ================================================================ erro do próprio teste e início × depois do início (Dec-121, Dec-123, Dec-160, Dec-184)
test('R27 B2 (Dec-123): o erro do próprio teste é classe 2, sem ser confundido com falha do motor, e só ele é considerado', () => {
  const r = cl([E.teste], 'erro-do-proprio-teste')
  assert.deepEqual([r.classe, r.regra, r.eventos], [2, 'R2-falha-de-execucao', { 'erro-do-proprio-teste': 1 }])
  // o erro do teste durante o início continua sendo erro do teste (classe 2), não falha ao iniciar (classe 1)
  const base = { ...E.teste, operacao: 'launch' }
  assert.equal(cl([base], 'erro-do-proprio-teste').classe, 2)
})

test('R27 B2 (Dec-121, Dec-184): a falha ao iniciar é classe 1; a falha operacional depois do início é classe 2; não se confundem', () => {
  assert.equal(classe([E.inicio]), 1)
  assert.equal(classe([grav(), lei('L1'), E.operacional]), 2)
  assert.equal(classe([E.operacional]), 2) // a falha operacional na gravação também é classe 2
  assert.equal(classe([E.encerramento]), 2) // a saída do worker depois do início
  assert.equal(classe([{ ...E.inicio, causas: [{ causa: 'limite-de-vida-do-worker', operacao: 'goto' }] }]), 1)
  assert.equal(classe([{ ...E.inicio, causas: [{ causa: 'handshake-expirado', operacao: 'handshake' }] }]), 1) // Dec-167
})

// ================================================================ casos sem classificação definida
test('R27 B2 (orientação do Israel no B1): a saída do worker no handshake NÃO é classificada como classe 1 nem 2', () => {
  const r = cl([E.handshake])
  assert.deepEqual([r.situacao, r.classe, r.nome, r.concluida], ['sem-classificacao-definida', null, null, null])
  assert.deepEqual(r.pendencias, ['saida-do-worker-no-handshake-sem-decisao'])
  assert.equal(r.eventos['saida-do-worker-no-handshake'], 1)
})

test('R27 B2 (Dec-193): o caso ambíguo de carga fica sem classificação, sem resolver a Dec-193', () => {
  const r = cl([E.carga])
  assert.deepEqual([r.situacao, r.classe, r.concluida, r.pendencias], ['sem-classificacao-definida', null, null, ['caso-ambiguo-de-carga-dec-193']])
})

test('R27 B2: uma gravação sem exceção que nenhuma regra cobre fica sem classificação, com o motivo, e nunca vira classe 8', () => {
  const ilegivel = cl([grav(), lei('L1', { valor: { estado: 'ilegivel', tipo: 'ilegivel' } }), lei('L2'), reab(), lei('L3')])
  assert.deepEqual([ilegivel.situacao, ilegivel.classe, ilegivel.concluida, ilegivel.motivo], ['sem-classificacao-definida', null, null, 'gravacao-sem-excecao-sem-regra-aplicavel'])
  const semGravacao = cl([lei('L1')])
  assert.deepEqual([semGravacao.situacao, semGravacao.classe, semGravacao.motivo], ['sem-classificacao-definida', null, 'sem-evento-de-gravacao-e-sem-falha'])
  const vazio = cl([])
  assert.equal(vazio.situacao, 'sem-classificacao-definida')
})

test('R27 B2: um caso sem classificação convive com outro evento sem escolher classe e sem apagar o evento', () => {
  const r = cl([E.handshake, E.inicio])
  assert.equal(r.classe, null)
  assert.deepEqual(r.eventos, { 'saida-do-worker-no-handshake': 1, 'falha-ao-iniciar-motor': 1 })
  assert.deepEqual(cl([E.carga, E.handshake]).pendencias, ['saida-do-worker-no-handshake-sem-decisao', 'caso-ambiguo-de-carga-dec-193'])
})

// ================================================================ eventos simultâneos preservados
test('R27 B2 (Dec-106, Dec-111): a classe não apaga eventos: a contagem de todos os tipos vai junto', () => {
  const r = cl([grav('cota'), lei('L1'), E.divergente, E.leitura, E.anomala, E.encerramento])
  assert.deepEqual(r.eventos, { gravacao: 1, leitura: 1, 'nome-divergente': 1, 'excecao-de-leitura': 1, 'enumeracao-anomala': 1, 'encerramento-inesperado': 1 })
  assert.equal(r.classe, 2)
  // eventos do mesmo tipo são contados, não colapsados
  assert.deepEqual(cl(igual()).eventos, { gravacao: 1, leitura: 3, 'resultado-da-reabertura': 1 })
})

// ================================================================ a limpeza não entra na classe (Dec-155; orientação do Israel)
test('R27 B2 (Dec-155): a limpeza (confirmada, não confirmada ou ausente) não altera a classe nem a conclusão', () => {
  for (const limpeza of [{ estado: 'confirmada', motivos: [] }, { estado: 'nao-confirmada', motivos: ['remanescentes'] }, { estado: 'informacao-ausente', motivos: [] }]) {
    const e = { ...entrada(igual()), observacoes: { limpeza } }
    const r = classifyExecution(e)
    assert.deepEqual([r.classe, r.concluida], [8, true])
    assert.equal(JSON.stringify(r).includes('limpeza'), false)
  }
})

// ================================================================ entradas inválidas
test('R27 B2 (Dec-192): entrada fora do contrato lança R27ContractError, sem corrigir em silêncio', () => {
  const ok = entrada(igual())
  const ruins = [
    null, [], 'x', {},
    { ...ok, versao: 99 }, { ...ok, versao: undefined },
    { ...ok, modo: 'outro' }, { ...ok, eventos: null }, { ...ok, eventos: [null] }, { ...ok, eventos: [{}] }, { ...ok, eventos: [{ tipo: 'inventado' }] },
    entrada([grav(), grav('cota')]), entrada([grav(), lei('L1'), lei('L1')]), entrada([grav(), lei('L4')]),
    entrada([grav(), reab(), reab()]), entrada([E.inicio, E.inicio]),
    entrada([{ tipo: 'gravacao', resultado: 'talvez' }]), entrada([{ tipo: 'gravacao', resultado: 'excecao', excecao: null }]), entrada([{ tipo: 'gravacao', resultado: 'excecao', excecao: { classe: 'outra' } }]),
    entrada([E.teste]), // erro do teste fora do modo próprio
    entrada([E.teste, E.encerramento], 'erro-do-proprio-teste'), entrada([E.encerramento], 'erro-do-proprio-teste'), entrada([], 'erro-do-proprio-teste'),
  ]
  for (const r of ruins) assert.throws(() => classifyExecution(r), (e) => e instanceof R27ContractError, JSON.stringify(r)?.slice(0, 80))
})

// ================================================================ pureza e determinismo (Dec-191)
function congelar(o) { if (o && typeof o === 'object') { Object.freeze(o); for (const v of Object.values(o)) congelar(v) } return o }
test('R27 B2 (Dec-191): função pura — entrada intacta e congelada, saída serializável, determinística e sem referência à entrada', () => {
  const entradas = [entrada(igual()), entrada([grav('cota'), E.leitura, E.encerramento]), entrada([E.teste], 'erro-do-proprio-teste'), entrada([E.handshake])]
  for (const e of entradas) {
    const copia = structuredClone(e)
    const r1 = classifyExecution(congelar(e))
    assert.deepEqual(e, copia)
    assert.deepEqual(r1, classifyExecution(copia))
    assert.deepEqual(JSON.parse(JSON.stringify(r1)), r1)
    assert.deepEqual(structuredClone(r1), r1)
  }
  // a ordem dos eventos na entrada não muda a classe (a prioridade é das regras, não da posição)
  const eventos = [grav('cota'), E.divergente, E.leitura, E.anomala]
  const a = cl(eventos)
  const b = cl([...eventos].reverse())
  assert.deepEqual([a.classe, a.regra, a.concluida], [b.classe, b.regra, b.concluida])
  // a saída não compartilha estrutura com a entrada
  const e = entrada([grav(), E.divergente])
  const r = classifyExecution(e)
  r.eventos['nome-divergente'] = 99
  assert.equal(e.eventos.length, 2)
  assert.equal(classifyExecution(e).eventos['nome-divergente'], 1)
})

// ================================================================ integração com o B1 (computeEvents sobre registros no formato de runExecution)
const NOME = heldName('T-unico')
const obs = (valor) => ({ tipo: 'string', valor })
const passo = (op, seq) => ({ status: 'ok', op, seq, result: {} })
const inicio = (s0) => ({ ok: true, failed: null, steps: ['launch', 'newPage', 'route', 'pages', 'goto'].map((op, i) => passo(op, s0 + i)) })
const leitura = (over = {}) => ({ status: 'done', length: { tipo: 'number', valor: 1 }, names: [obs(NOME)], value: obs('x'), exception: null, interruption: null, anomalias: [], enumeracaoAnomala: false, ...over })
const naoFeita = (cause) => ({ status: 'not-done', reason: 'r', cause })
function registro(over = {}) {
  return structuredClone({
    run: 'r', engine: 'fake', name: NOME, handshake: { status: 'ok', op: 'handshake', seq: 0, result: {} }, start: inicio(1), write: { status: 'ok' },
    L1: leitura(), reload: passo('reload', 10), L2: leitura(), closeBeforeReopen: passo('close', 14), reopen: inicio(15), L3: leitura(), finalClose: passo('close', 23),
    stoppedBy: null, cleanup: { terminateCalled: true, exited: true, waitedMs: 1 }, discarded: { total: 0, byReason: {} }, engineEnds: [], unexpectedExit: false, ...over,
  })
}
const deRegistro = (over) => classifyExecution(computeEvents(registro(over)))

test('R27 B2 (integração B1→B2): registros no formato de runExecution produzem as classes esperadas', () => {
  const nulo = { tipo: null }
  const sem0 = { names: [], length: { tipo: 'number', valor: 0 } }
  const resto = (c) => ({ write: { status: 'not-done', reason: 'r', cause: c }, L1: naoFeita(c), reload: naoFeita(c), L2: naoFeita(c), closeBeforeReopen: naoFeita(c), reopen: { status: 'not-done', reason: 'r', cause: c }, L3: naoFeita(c), finalClose: naoFeita(c) })
  const f = { status: 'error', op: 'launch', seq: 1, error: { origin: 'playwright', name: 'Error', message: 'm' } }
  const casos = [
    ['igual', {}, 8, true],
    ['cota', { write: { status: 'threw', name: 'QuotaExceededError', message: 'q' }, L1: leitura({ ...sem0, value: nulo }), L2: leitura({ ...sem0, value: nulo }), L3: leitura({ ...sem0, value: nulo }) }, 7, true],
    ['rejeição com exceção de leitura', { write: { status: 'threw', name: 'SecurityError', message: 'q' }, L1: leitura({ ...sem0, value: nulo, exception: { call: 'length', index: null, origin: 'storage', name: 'E', message: 'm' } }) }, 6, false],
    ['divergência', { L1: leitura({ names: [obs(NOME + 'X')], value: nulo }) }, 3, true],
    ['ausência', { L2: leitura({ value: { tipo: null } }) }, 4, true],
    ['falha de leitura', { L1: leitura({ exception: { call: 'getItem', index: null, origin: 'storage', name: 'E', message: 'm' }, value: null }) }, 5, false],
    ['enumeração anômala', { L1: leitura({ length: { tipo: 'number', especial: 'NaN' }, names: [], anomalias: [{ causa: 'a', indice: null, valor: null, length: null }], enumeracaoAnomala: true }) }, 5, false],
    ['falha ao iniciar', { start: { ok: false, failed: f, steps: [] }, ...resto('error') }, 1, false],
    ['encerramento inesperado', { engineEnds: [{ signal: 'crash', during: { op: 'key', seq: 7 }, afterOp: 'setItem', beforeVerdict: true }] }, 2, false],
  ]
  for (const [nome, over, c, concluida] of casos) {
    const r = deRegistro(over)
    assert.deepEqual([r.classe, r.concluida], [c, concluida], nome)
  }
  // casos sem decisão, vindos do B1
  const hs = { status: 'worker-exit', op: 'handshake', seq: 0, code: 3, signal: null }
  assert.equal(deRegistro({ handshake: hs, start: { ok: false, failed: hs, steps: [] }, ...resto('worker-exit'), stoppedBy: hs, unexpectedExit: true }).situacao, 'sem-classificacao-definida')
  const spawn = { status: 'test-error', op: 'handshake', seq: 0, error: { origin: 'test', name: 'Error', message: 'spawn x ENOENT' } }
  assert.equal(deRegistro({ handshake: spawn, start: { ok: false, failed: spawn, steps: [] }, stoppedBy: spawn }).classe, 2)
  assert.equal(EVENTOS_VERSAO, 1)
})
