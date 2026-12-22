// 5.1b, etapa 8b, bloco B3: a camada de RESULTADOS (tests/progress/r27/resultados.mjs): classe final da unidade, BLQ-1 a BLQ-7, resultado
// consolidado do motor e indícios da Dec-193. Os registros são montados no formato de `runExecution` e passam por `computeEvents` (B1) e
// `classifyExecution` (B2): a integração dos blocos é exercitada em todos os testes. A relação MUTANTE → TESTE está em `mutants.mjs`
// (6º campo): cada mutante "R27 etapa 8b, resultados: …" aponta o teste que o derruba.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PRIORIDADE_DA_CLASSE_FINAL, TEXTOS, classifyUnit, computeBlocks, computeIndicios, computeResults, consolidateMotor, sequenciaDoTextoLongo } from '../r27/resultados.mjs'
import { R27ContractError, computeEvents } from '../r27/eventos.mjs'
import { LONG_SIZES, heldName } from '../r27/textos.mjs'

// ---------------------------------------------------------------- registros no formato de runExecution
const NOME = heldName('T-unico')
const obs = (valor) => ({ tipo: 'string', valor })
const passo = (op, seq) => ({ status: 'ok', op, seq, result: {} })
const inicio = (s0) => ({ ok: true, failed: null, steps: ['launch', 'newPage', 'route', 'pages', 'goto'].map((op, i) => passo(op, s0 + i)) })
const leitura = (over = {}) => ({ status: 'done', length: { tipo: 'number', valor: 1 }, names: [obs(NOME)], value: obs('x'), exception: null, interruption: null, anomalias: [], enumeracaoAnomala: false, ...over })
const vazia = { names: [], length: { tipo: 'number', valor: 0 }, value: { tipo: null } }
const naoFeita = (c) => ({ status: 'not-done', reason: 'r', cause: c })
const resto = (c) => ({ write: naoFeita(c), L1: naoFeita(c), reload: naoFeita(c), L2: naoFeita(c), closeBeforeReopen: naoFeita(c), reopen: naoFeita(c), L3: naoFeita(c), finalClose: naoFeita(c) })
const LIMPA = { veredito: { situacao: 'confirmada', motivos: [] } }
function reg(over = {}) {
  return structuredClone({
    run: 'r', engine: 'fake', name: NOME, handshake: { status: 'ok', op: 'handshake', seq: 0, result: {} }, start: inicio(1), write: { status: 'ok' },
    L1: leitura(), reload: passo('reload', 10), L2: leitura(), closeBeforeReopen: passo('close', 14), reopen: inicio(15), L3: leitura(), finalClose: passo('close', 23),
    stoppedBy: null, cleanup: { terminateCalled: true, exited: true, waitedMs: 1 }, discarded: { total: 0, byReason: {} }, engineEnds: [], unexpectedExit: false, limpeza: LIMPA, ...over,
  })
}
const falhaInicio = { status: 'error', op: 'launch', seq: 1, error: { origin: 'playwright', name: 'Error', message: 'm' } }
const hsExpirado = { status: 'life-limit', op: 'handshake', seq: 0, limitMs: 30000, mark: 'limite de vida do worker excedido' }
const hsSaida = { status: 'worker-exit', op: 'handshake', seq: 0, code: 3, signal: null }
const R = {
  igual: () => reg(),
  cota: () => reg({ write: { status: 'threw', name: 'QuotaExceededError', message: 'q' }, L1: leitura(vazia), L2: leitura(vazia), L3: leitura(vazia) }),
  rejeicao: () => reg({ write: { status: 'threw', name: 'SecurityError', message: 's' }, L1: leitura(vazia), L2: leitura(vazia), L3: leitura(vazia) }),
  tempoSetItem: () => reg({ write: { status: 'life-limit', outcome: { status: 'life-limit', op: 'setItem', seq: 6, limitMs: 30000, mark: 'm' } }, ...Object.fromEntries(Object.entries(resto('life-limit')).filter(([k]) => k !== 'write')) }),
  divergencia: () => reg({ L1: leitura({ names: [obs(NOME + 'X')], value: { tipo: null } }) }),
  ausencia: () => reg({ L2: leitura({ value: { tipo: null } }) }),
  excecaoLeitura: (msg = 'm') => reg({ L1: leitura({ value: null, exception: { call: 'getItem', index: null, origin: 'storage', name: 'E', message: msg } }) }),
  anomala: () => reg({ L1: leitura({ length: { tipo: 'number', especial: 'NaN' }, names: [], anomalias: [{ causa: 'a', indice: null, valor: null, length: null }], enumeracaoAnomala: true }) }),
  inicio: () => reg({ start: { ok: false, failed: falhaInicio, steps: [] }, ...resto('error') }),
  encerramento: () => reg({ engineEnds: [{ signal: 'crash', during: { op: 'key', seq: 7 }, afterOp: 'setItem', beforeVerdict: true }] }),
  operacional: (op = 'key', msg = 'caiu') => reg({ L1: { ...naoFeita('x'), status: 'interrupted', length: null, names: [], value: null, exception: null, interruption: { status: 'operational-failure', op, seq: 8, call: op, index: 0, error: { origin: 'playwright', name: 'Error', message: msg } }, anomalias: [], enumeracaoAnomala: false }, reload: naoFeita('x'), L2: naoFeita('x'), closeBeforeReopen: naoFeita('x'), reopen: naoFeita('x'), L3: naoFeita('x'), finalClose: naoFeita('x') }),
  opSetItem: () => reg({ write: { status: 'operational-failure', outcome: { status: 'operational-failure', op: 'setItem', seq: 6, error: { origin: 'playwright', name: 'Error', message: 'caiu' } } }, ...Object.fromEntries(Object.entries(resto('operational-failure')).filter(([k]) => k !== 'write')) }),
  teste: () => { const e = { status: 'test-error', op: 'getItem', seq: 8, error: { origin: 'test', name: 'TypeError', message: 'defeito' } }; return reg({ L1: { ...naoFeita('x'), status: 'interrupted', length: null, names: [], value: null, exception: null, interruption: { ...e, call: 'getItem', index: 0 }, anomalias: [], enumeracaoAnomala: false }, reload: naoFeita('x'), L2: naoFeita('x'), closeBeforeReopen: naoFeita('x'), reopen: naoFeita('x'), L3: naoFeita('x'), finalClose: naoFeita('x'), stoppedBy: e }) },
  handshake: () => reg({ handshake: hsSaida, start: { ok: false, failed: hsSaida, steps: [] }, ...resto('worker-exit'), stoppedBy: hsSaida, unexpectedExit: true }),
  hsExpirado: () => reg({ handshake: hsExpirado, start: { ok: false, failed: hsExpirado, steps: [] }, ...resto('life-limit'), stoppedBy: hsExpirado }),
  carga: () => { const h = { status: 'ambiguous-load', op: 'handshake', seq: 0, error: { origin: 'load', fase: 'playwright', classe: 'ambigua', origem: 'playwright', code: 'ERR_MODULE_NOT_FOUND', name: 'PlaywrightLoadError', url: null, message: 'x' } }; return reg({ handshake: h, start: { ok: false, failed: h, steps: [] }, ...resto('ambiguous-load'), stoppedBy: h }) },
}
const ex = (numero, r) => ({ numero, eventos: computeEvents(r) })
const un = (texto, tamanho, ...regs) => ({ texto, tamanho, execucoes: regs.map((r, i) => ex(i + 1, r)) })
const t01 = (...regs) => un('T01', null, ...regs)
const cl = (...regs) => classifyUnit(t01(...regs))
const cf = (...regs) => cl(...regs).classeFinal.classe
const com = (over) => reg(over)
const sem = (r) => { const x = structuredClone(r); x.limpeza = undefined; return x }
const naoConf = (motivos = ['remanescentes']) => ({ veredito: { situacao: 'nao-confirmada', motivos } })

/** Os 31 textos, todos bem medidos; o longo no tamanho dado (por padrão 1 Mi, sem cota). */
function todos(motor, { longo = [[LONG_SIZES[0], [R.igual()]]], trocar = {}, remover = [], extra = {}, ...resto2 } = {}) {
  const curtos = TEXTOS.slice(0, 30).filter((t) => !remover.includes(t)).map((t) => un(t, null, ...(trocar[t] ?? [R.igual()])))
  const longos = longo.map(([tam, regs]) => un('T31', tam, ...regs))
  return { motor, unidades: [...curtos, ...longos], ...extra, ...resto2 }
}
const consolida = (m) => consolidateMotor(m)
const blq = (medicao, id) => computeBlocks(medicao).bloqueios.find((b) => b.id === id)
const med = (...motores) => ({ motores })

// ================================================================ (1) classe final da unidade
test('R27 B3 (protocolo, classe final): a prioridade é 6, 7, 3, 4, 5, 8, independente da ordem das execuções', () => {
  assert.deepEqual([...PRIORIDADE_DA_CLASSE_FINAL], [6, 7, 3, 4, 5, 8])
  const f = { 3: R.divergencia, 4: R.ausencia, 5: R.excecaoLeitura, 6: R.rejeicao, 7: R.cota, 8: R.igual }
  const pares = [[6, 7, 6], [7, 3, 7], [3, 4, 3], [4, 5, 4], [5, 8, 5], [6, 8, 6], [7, 8, 7], [3, 8, 3], [4, 8, 4], [6, 3, 6], [7, 5, 7]]
  for (const [a, b, esperado] of pares) {
    assert.equal(cf(f[a](), f[b]()), esperado, `${a} e ${b}`)
    assert.equal(cf(f[b](), f[a]()), esperado, `${b} e ${a} (ordem invertida)`)
  }
  assert.equal(cf(f[8]()), 8)
  assert.equal(cf(f[8](), f[8](), f[8]()), 8)
  assert.equal(cl(R.igual()).classeFinal.nome, 'igual')
})

test('R27 B3 (Dec-108): as classes 1 e 2 ficam fora da classe final quando há execução classificável; sem ela, a 1 vem antes da 2', () => {
  assert.equal(cf(R.inicio(), R.igual()), 8)
  assert.equal(cf(R.encerramento(), R.divergencia()), 3)
  assert.equal(cf(R.inicio(), R.encerramento(), R.excecaoLeitura()), 5)
  assert.equal(cf(R.encerramento(), R.inicio()), 1)
  assert.equal(cf(R.inicio(), R.encerramento()), 1)
  assert.equal(cf(R.encerramento(), R.encerramento()), 2)
  assert.equal(cf(R.teste()), 2)
})

test('R27 B3 (protocolo): sem execução, a unidade é "não medido" com o motivo; sem motivo informado, o motivo é declarado como não informado', () => {
  const a = classifyUnit({ texto: 'T05', tamanho: null, execucoes: [], motivoNaoMedido: 'motor-interrompido-antes' })
  assert.deepEqual(a.classeFinal, { situacao: 'nao-medido', classe: null, nome: null, motivo: 'motor-interrompido-antes' })
  assert.equal(classifyUnit({ texto: 'T05', tamanho: null, execucoes: [] }).classeFinal.motivo, 'motivo-nao-informado')
  assert.deepEqual([a.medicaoConcluida, a.falhaPersistente], [false, false])
})

test('R27 B3 (orientação do Israel): execução sem classificação torna a classe final indeterminada, sem criar prioridade', () => {
  for (const regs of [[R.handshake()], [R.handshake(), R.igual()], [R.carga(), R.divergencia(), R.inicio()]]) {
    const u = cl(...regs)
    assert.deepEqual([u.classeFinal.situacao, u.classeFinal.classe, u.classeFinal.motivo], ['indeterminada', null, 'execucao-sem-classificacao-definida'], JSON.stringify(regs.length))
    assert.ok(u.semClassificacao.length > 0)
  }
  // `concluida: null` é preservado: a medição concluída e a falha persistente ficam indeterminadas
  const u = cl(R.handshake())
  assert.deepEqual([u.medicaoConcluida, u.falhaPersistente], [null, null])
})

test('R27 B3 (Dec-100, Dec-112): a medição concluída exige uma execução concluída; a falha persistente são três execuções sem nenhuma', () => {
  assert.equal(cl(R.igual()).medicaoConcluida, true)
  assert.equal(cl(R.excecaoLeitura(), R.igual()).medicaoConcluida, true)
  assert.equal(cl(R.excecaoLeitura(), R.excecaoLeitura()).falhaPersistente, false) // duas execuções ainda não são persistência
  const tres = cl(R.excecaoLeitura(), R.encerramento(), R.inicio())
  assert.deepEqual([tres.medicaoConcluida, tres.falhaPersistente], [false, true])
  assert.equal(cl(R.excecaoLeitura(), R.excecaoLeitura(), R.igual()).falhaPersistente, false) // a terceira concluiu
  assert.equal(cl(R.excecaoLeitura(), R.encerramento(), R.encerramento(), R.inicio()).falhaPersistente, true)
  // exceção de leitura mantém a execução inconclusiva em qualquer classe (Dec-100, Dec-102)
  const r6 = reg({ write: { status: 'threw', name: 'SecurityError', message: 's' }, L1: leitura({ ...vazia, exception: { call: 'length', index: null, origin: 'storage', name: 'E', message: 'm' } }), L2: leitura(vazia), L3: leitura(vazia) })
  assert.equal(cl(r6).medicaoConcluida, false)
  assert.equal(cl(R.rejeicao()).medicaoConcluida, true) // a rejeição isolada é concluída
})

test('R27 B3 (Dec-98, Dec-106, Dec-118, Dec-151): fatos da cota e da gravação da unidade', () => {
  const c = cl(R.cota())
  assert.deepEqual([c.cotaObservada, c.tamanhoEfetivamenteMedido, c.gravacaoNaoConfirmada], [true, true, false])
  const outra = cl(R.rejeicao(), R.cota()) // uma rejeição não apaga a cota de outra execução do tamanho
  assert.deepEqual([outra.cotaObservada, outra.classeFinal.classe], [true, 6])
  const t = cl(R.tempoSetItem())
  assert.deepEqual([t.cotaObservada, t.tamanhoEfetivamenteMedido, t.gravacaoNaoConfirmada, t.classeFinal.classe], [false, true, true, 6])
  // sem evento de gravação (falha operacional em setItem, início falho): o tamanho não foi efetivamente medido
  assert.equal(cl(R.inicio()).tamanhoEfetivamenteMedido, false)
  assert.equal(cl(R.opSetItem()).tamanhoEfetivamenteMedido, false)
  assert.equal(cl(R.igual()).cotaObservada, false)
})

// ================================================================ sequência do texto longo (Dec-96, Dec-98, Dec-117, Dec-118)
const longo = (...porTamanho) => porTamanho.map(([t, ...regs]) => classifyUnit(un('T31', t, ...regs)))
test('R27 B3 (Dec-98): a sequência exige o tamanho seguinte só quando o atual teve medição concluída e cota', () => {
  const [A, B, C] = LONG_SIZES
  assert.deepEqual(sequenciaDoTextoLongo(longo([A, R.igual()])), { exigidos: [A], situacao: 'terminada', naoExigidosPresentes: [], limitacaoDeCapacidade: false })
  const s2 = sequenciaDoTextoLongo(longo([A, R.cota()], [B, R.igual()]))
  assert.deepEqual([s2.exigidos, s2.situacao, s2.limitacaoDeCapacidade], [[A, B], 'terminada', false])
  const s3 = sequenciaDoTextoLongo(longo([A, R.cota()], [B, R.cota()], [C, R.cota()]))
  assert.deepEqual([s3.exigidos, s3.situacao, s3.limitacaoDeCapacidade], [[A, B, C], 'terminada', true]) // em 256 Ki sempre termina
  assert.equal(sequenciaDoTextoLongo(longo([A, R.cota()])).situacao, 'tamanho-ausente')
  assert.equal(sequenciaDoTextoLongo(longo([A, R.excecaoLeitura(), R.excecaoLeitura(), R.excecaoLeitura()])).situacao, 'tamanho-sem-medicao-concluida')
  assert.equal(sequenciaDoTextoLongo(longo([A, R.handshake()])).situacao, 'tamanho-indeterminado')
  // 512 Ki medido sem o 1 Mi ter cota: o tamanho não é exigido pela sequência
  assert.deepEqual(sequenciaDoTextoLongo(longo([A, R.igual()], [B, R.igual()])).naoExigidosPresentes, [B])
})

test('R27 B3 (Dec-117, Dec-118): a limitação de capacidade exige os três tamanhos efetivamente medidos, cada um com cota; a rejeição não é cota', () => {
  const [A, B, C] = LONG_SIZES
  assert.equal(sequenciaDoTextoLongo(longo([A, R.cota()], [B, R.cota()], [C, R.rejeicao()])).limitacaoDeCapacidade, false)
  assert.equal(sequenciaDoTextoLongo(longo([A, R.cota()], [B, R.cota()], [C, R.tempoSetItem()])).limitacaoDeCapacidade, false) // o tempo esgotado não é cota (Dec-151)
  assert.equal(sequenciaDoTextoLongo(longo([A, R.cota()], [B, R.cota()], [C, R.rejeicao(), R.cota()])).limitacaoDeCapacidade, true) // a cota de outra execução vale
  // cota com exceção de leitura posterior continua sendo cota (Dec-118)
  const cotaELeitura = reg({ write: { status: 'threw', name: 'QuotaExceededError', message: 'q' }, L1: leitura({ ...vazia, exception: { call: 'length', index: null, origin: 'storage', name: 'E', message: 'm' } }), L2: leitura(vazia), L3: leitura(vazia) })
  assert.equal(sequenciaDoTextoLongo(longo([A, R.cota()], [B, cotaELeitura, R.cota()], [C, R.cota()])).limitacaoDeCapacidade, true)
})

// ================================================================ (2) bloqueios
const motorCom = (texto, tamanho, ...regs) => ({ motor: 'm1', unidades: [un(texto, tamanho, ...regs)] })
const acionou = (medicao, id) => blq(medicao, id).acionado

test('R27 B3 (Dec-103 (1), Dec-111): BLQ-1 é incondicional: nome divergente em qualquer leitura, execução e tamanho, também com gravação com exceção', () => {
  assert.equal(acionou(med(motorCom('T01', null, R.igual())), 'BLQ-1'), false)
  assert.equal(acionou(med(motorCom('T01', null, R.divergencia())), 'BLQ-1'), true)
  assert.equal(acionou(med(motorCom('T31', LONG_SIZES[0], R.divergencia())), 'BLQ-1'), true)
  const comCota = reg({ write: { status: 'threw', name: 'QuotaExceededError', message: 'q' }, L1: leitura({ names: [obs(NOME + 'X')], value: { tipo: null } }), L2: leitura(vazia), L3: leitura(vazia) })
  assert.equal(acionou(med(motorCom('T01', null, comCota)), 'BLQ-1'), true)
  const comExcecao = reg({ L2: leitura({ names: [obs(NOME + 'X')], value: null, exception: { call: 'getItem', index: null, origin: 'storage', name: 'E', message: 'm' } }) })
  const b = blq(med(motorCom('T01', null, comExcecao)), 'BLQ-1')
  assert.deepEqual([b.acionado, b.ocorrencias.length, b.ocorrencias[0]?.leitura], [true, 1, 'L2'])
  assert.equal(acionou(med(motorCom('T01', null, comExcecao)), 'BLQ-3'), true) // os dois critérios (Dec-111)
})

test('R27 B3 (Dec-103 (2)): BLQ-2 é a ausência silenciosa em qualquer execução', () => {
  assert.equal(acionou(med(motorCom('T01', null, R.igual())), 'BLQ-2'), false)
  assert.equal(acionou(med(motorCom('T01', null, R.ausencia())), 'BLQ-2'), true)
  assert.equal(acionou(med(motorCom('T31', LONG_SIZES[1], R.ausencia())), 'BLQ-2'), true)
})

test('R27 B3 (Dec-103 (3), Dec-183): BLQ-3 é a exceção de leitura ou a enumeração anômala, resolvida ou não pela repetição', () => {
  assert.equal(acionou(med(motorCom('T01', null, R.igual())), 'BLQ-3'), false)
  assert.equal(acionou(med(motorCom('T01', null, R.excecaoLeitura())), 'BLQ-3'), true)
  assert.equal(acionou(med(motorCom('T01', null, R.anomala())), 'BLQ-3'), true)
  // resolvida pela repetição (Dec-107): a execução seguinte, igual, não apaga o bloqueio
  const resolvida = blq(med(motorCom('T01', null, R.excecaoLeitura(), R.igual())), 'BLQ-3')
  assert.deepEqual([resolvida.acionado, resolvida.ocorrencias.map((o) => o.numero)], [true, [1]])
  // recarga e reabertura também (Dec-116, Dec-152, Dec-162)
  const recarga = reg({ reload: { status: 'error', op: 'reload', seq: 10, error: { origin: 'playwright', name: 'TimeoutError', message: 'l' } } })
  assert.equal(acionou(med(motorCom('T01', null, recarga)), 'BLQ-3'), true)
})

test('R27 B3 (Dec-103 (4), Dec-151): BLQ-4 é qualquer exceção na gravação dos 30 textos curtos (cota, rejeição e tempo esgotado), não do texto longo', () => {
  for (const r of [R.cota, R.rejeicao, R.tempoSetItem]) {
    assert.equal(acionou(med(motorCom('T01', null, r())), 'BLQ-4'), true)
    assert.equal(acionou(med(motorCom('T30', null, r())), 'BLQ-4'), true)
    assert.equal(acionou(med(motorCom('T31', LONG_SIZES[0], r())), 'BLQ-4'), false)
  }
  assert.equal(acionou(med(motorCom('T01', null, R.igual())), 'BLQ-4'), false)
  // inclusive de classe 2 (Dec-111): cota e encerramento inesperado na mesma execução
  const c2 = reg({ write: { status: 'threw', name: 'QuotaExceededError', message: 'q' }, L1: leitura(vazia), L2: leitura(vazia), L3: leitura(vazia), engineEnds: [{ signal: 'crash', during: { op: 'key', seq: 7 }, afterOp: 'setItem', beforeVerdict: true }] })
  assert.equal(acionou(med(motorCom('T01', null, c2)), 'BLQ-4'), true)
  assert.equal(acionou(med(motorCom('T01', null, c2)), 'BLQ-5'), true)
  // salvo na execução interrompida por erro do próprio teste: nenhum evento de gravação é calculado (Dec-123)
  const m = med(motorCom('T01', null, R.teste()))
  for (const id of ['BLQ-1', 'BLQ-2', 'BLQ-3', 'BLQ-4', 'BLQ-7']) assert.equal(acionou(m, id), false, id)
  assert.equal(acionou(m, 'BLQ-5'), true)
})

test('R27 B3 (Dec-103 (5), Dec-193): BLQ-5 reúne a falha ao iniciar, o encerramento inesperado, o erro do teste, a falha operacional e a carga ambígua', () => {
  assert.equal(acionou(med(todos('m1')), 'BLQ-5'), false)
  for (const [nome, r, causa] of [['inicio', R.inicio, 'falha-ao-iniciar-motor'], ['encerramento', R.encerramento, 'encerramento-inesperado'], ['teste', R.teste, 'erro-do-proprio-teste'], ['operacional', R.operacional, 'falha-operacional-do-playwright'], ['carga', R.carga, 'dependencia-playwright-nao-resolvida'], ['hs-expirado', R.hsExpirado, 'falha-ao-iniciar-motor']]) {
    const b = blq(med(motorCom('T01', null, r(), R.igual())), 'BLQ-5') // resolvida pela repetição: continua acionando (Dec-107)
    assert.ok(b.ocorrencias.some((o) => o.causa === causa && o.numero === 1), nome)
  }
})

test('R27 B3 (Dec-155, Dec-157, Dec-180): a limpeza não confirmada aciona o BLQ-5 da causa; a informação ausente não aciona nada nem vira motivo', () => {
  const nc = blq(med(motorCom('T01', null, com({ limpeza: naoConf(['taskkill-timeout', 'remanescentes']) }))), 'BLQ-5')
  const o = nc.ocorrencias.find((x) => x.causa === 'limpeza-nao-confirmada')
  assert.deepEqual(o?.motivos, ['taskkill-timeout', 'remanescentes'])
  const ausente = med(motorCom('T01', null, sem(R.igual())))
  assert.equal(acionou(ausente, 'BLQ-5'), false)
  assert.ok(computeBlocks(ausente).lacunas.some((l) => l.tipo === 'limpeza-sem-informacao'))
  assert.equal(JSON.stringify(computeBlocks(ausente).bloqueios).includes('limpeza'), false)
  assert.equal(acionou(med(motorCom('T01', null, R.igual())), 'BLQ-5'), false) // confirmada
})

test('R27 B3 (Dec-103 (5), Dec-122): o motor incompleto ou não medido com sucesso aciona o BLQ-5; o indeterminado não aciona', () => {
  const incompleto = med({ motor: 'm1', unidades: [un('T01', null, R.excecaoLeitura(), R.excecaoLeitura(), R.excecaoLeitura())] })
  assert.ok(blq(incompleto, 'BLQ-5').ocorrencias.some((o) => o.causa === 'motor-incompleto' && o.motor === 'm1'))
  const naoMedido = med({ motor: 'm2', unidades: [] })
  assert.ok(blq(naoMedido, 'BLQ-5').ocorrencias.some((o) => o.causa === 'motor-nao-medido-com-sucesso'))
  const indeterminado = med(todos('m3', { trocar: { T01: [sem(R.igual())] } }))
  assert.equal(consolida(indeterminado.motores[0]).resultado, 'indeterminado')
  assert.equal(acionou(indeterminado, 'BLQ-5'), false)
})

test('R27 B3 (Dec-105, Dec-151): BLQ-7 é a rejeição na gravação do texto longo, inclusive o tempo esgotado; a cota do longo não é BLQ-7', () => {
  assert.equal(acionou(med(motorCom('T31', LONG_SIZES[0], R.rejeicao())), 'BLQ-7'), true)
  assert.equal(acionou(med(motorCom('T31', LONG_SIZES[0], R.tempoSetItem())), 'BLQ-7'), true)
  assert.equal(acionou(med(motorCom('T31', LONG_SIZES[0], R.cota())), 'BLQ-7'), false)
  assert.equal(acionou(med(motorCom('T31', LONG_SIZES[0], R.cota())), 'BLQ-4'), false)
  assert.equal(acionou(med(motorCom('T01', null, R.rejeicao())), 'BLQ-7'), false)
  assert.equal(acionou(med(motorCom('T31', LONG_SIZES[0], R.rejeicao())), 'BLQ-4'), false)
})

test('R27 B3 (Dec-117, Dec-118): BLQ-6 é por motor: a cota nos três tamanhos num só motor; outro motor com dois não o aciona', () => {
  const [A, B, C] = LONG_SIZES
  const tres = (motor) => ({ motor, unidades: [un('T31', A, R.cota()), un('T31', B, R.cota()), un('T31', C, R.cota())] })
  const dois = { motor: 'm2', unidades: [un('T31', A, R.cota()), un('T31', B, R.cota())] }
  const b = blq(med(tres('m1'), dois), 'BLQ-6')
  assert.equal(b.acionado, true)
  assert.deepEqual(b.porMotor.map((p) => [p.motor, p.acionado]), [['m1', true], ['m2', false]])
  assert.equal(blq(med(dois), 'BLQ-6').acionado, false)
  assert.equal(blq(med(motorCom('T31', A, R.igual())), 'BLQ-6').acionado, false)
  // os tamanhos de motores diferentes não se somam
  const metade = [{ motor: 'm1', unidades: [un('T31', A, R.cota()), un('T31', B, R.cota())] }, { motor: 'm2', unidades: [un('T31', C, R.cota())] }]
  assert.equal(blq(med(...metade), 'BLQ-6').acionado, false)
})

test('R27 B3 (Dec-106, Dec-107): cada ocorrência identifica a execução (motor, texto, tamanho, número); nada é apagado pela repetição', () => {
  const b = blq(med({ motor: 'mA', unidades: [un('T03', null, R.divergencia(), R.divergencia(), R.igual())] }), 'BLQ-1')
  assert.deepEqual(b.ocorrencias.map((o) => [o.motor, o.texto, o.tamanho, o.numero]), [['mA', 'T03', null, 1], ['mA', 'T03', null, 2]])
  assert.deepEqual(computeBlocks(med({ motor: 'mA', unidades: [] })).bloqueios.map((x) => x.id), ['BLQ-1', 'BLQ-2', 'BLQ-3', 'BLQ-4', 'BLQ-5', 'BLQ-6', 'BLQ-7'])
})

test('R27 B3 (lacuna): a saída do worker no handshake não aciona critério nenhum e consta nas lacunas, sem classe', () => {
  const m = med(motorCom('T01', null, R.handshake()))
  for (const id of ['BLQ-1', 'BLQ-2', 'BLQ-3', 'BLQ-4', 'BLQ-6', 'BLQ-7']) assert.equal(acionou(m, id), false, id)
  const l = computeBlocks(m).lacunas
  assert.ok(l.some((x) => x.tipo === 'saida-do-worker-no-handshake' && x.motivo === 'sem-criterio-de-bloqueio-definido'))
  assert.ok(l.some((x) => x.tipo === 'execucao-sem-classificacao'))
  assert.equal(blq(m, 'BLQ-5').ocorrencias.some((o) => o.causa === 'saida-do-worker-no-handshake'), false)
})

// ================================================================ (3) consolidação do motor
test('R27 B3 (protocolo): o motor com os 31 textos medidos e a limpeza confirmada em todas as execuções é medido com sucesso', () => {
  const c = consolida(todos('m1'))
  assert.deepEqual([c.resultado, c.unidades, c.execucoes], ['medido-com-sucesso', 31, 31])
  assert.deepEqual(c.textosNaoMedidos, [])
  // com repetição bem-sucedida e bloqueios acionados, continua medido com sucesso (Dec-107)
  const rep = todos('m1', { trocar: { T02: [R.excecaoLeitura(), R.igual()], T03: [R.inicio(), R.igual()] } })
  assert.equal(consolida(rep).resultado, 'medido-com-sucesso')
  assert.equal(acionou(med(rep), 'BLQ-3'), true)
  // com a sequência do texto longo até o último tamanho
  const [A, B, C] = LONG_SIZES
  assert.equal(consolida(todos('m1', { longo: [[A, [R.cota()]], [B, [R.cota()]], [C, [R.cota()]]] })).resultado, 'medido-com-sucesso')
})

test('R27 B3 (Dec-112, Dec-115, Dec-119): falha persistente, erro do teste ou interrupção informada deixam o motor incompleto, com as condições', () => {
  const persistente = consolida(todos('m1', { trocar: { T05: [R.excecaoLeitura(), R.encerramento(), R.inicio()] } }))
  assert.deepEqual([persistente.resultado, persistente.condicoesDeInterrupcao], ['incompleto', [{ causa: 'falha-persistente', texto: 'T05', tamanho: null }]])
  const teste = consolida(todos('m1', { trocar: { T07: [R.teste()] } }))
  assert.deepEqual([teste.resultado, teste.condicoesDeInterrupcao[0]?.causa], ['incompleto', 'erro-do-proprio-teste'])
  const informada = consolida(todos('m1', { remover: ['T10'], interrompido: { causa: 'decisao-da-orquestracao' } }))
  assert.deepEqual([informada.resultado, informada.textosNaoMedidos], ['incompleto', [{ texto: 'T10', tamanho: null, motivo: 'texto-ausente' }]])
  // o motor incompleto nunca é medido com sucesso e as unidades sem medição aparecem
  assert.ok(persistente.textosNaoMedidos.some((t) => t.texto === 'T05' && t.motivo === 'sem-medicao-concluida'))
})

test('R27 B3 (Dec-155, Dec-161, Dec-179): a limpeza não confirmada deixa o motor "não medido com sucesso", mesmo com os 31 textos medidos e com interrupção', () => {
  const nc = consolida(todos('m1', { trocar: { T31: [com({ limpeza: naoConf() })] }, longo: [[LONG_SIZES[0], [com({ limpeza: naoConf() })]]] }))
  assert.deepEqual([nc.resultado, nc.motivos], ['nao-medido-com-sucesso', ['limpeza-nao-confirmada']])
  assert.equal(nc.execucoesComLimpezaNaoConfirmada.length, 1)
  const ambos = consolida(todos('m1', { trocar: { T01: [com({ limpeza: naoConf() })], T05: [R.excecaoLeitura(), R.encerramento(), R.inicio()] } }))
  assert.deepEqual([ambos.resultado, ambos.motivos], ['nao-medido-com-sucesso', ['limpeza-nao-confirmada', 'tambem-ha-condicao-de-interrupcao']])
  assert.notEqual(ambos.resultado, 'incompleto') // Dec-179: nunca "incompleto" por causa da limpeza
})

test('R27 B3 (Dec-122): o motor sem execuções é não medido com sucesso, com o motivo externo preservado quando informado', () => {
  const a = consolida({ motor: 'm9', unidades: [] })
  assert.deepEqual([a.resultado, a.motivos], ['nao-medido-com-sucesso', ['sem-execucoes']])
  assert.deepEqual(consolida({ motor: 'm9', unidades: [], motivoExterno: 'instalacao-falhou' }).motivos, ['sem-execucoes', 'instalacao-falhou'])
})

test('R27 B3 (orientação do Israel): limpeza sem informação, execução sem classificação ou unidades faltantes deixam o motor INDETERMINADO, com o motivo', () => {
  const ausente = consolida(todos('m1', { trocar: { T04: [sem(R.igual())] } }))
  assert.deepEqual([ausente.resultado, ausente.motivos], ['indeterminado', ['limpeza-sem-informacao']])
  assert.equal(ausente.execucoesSemInformacaoDeLimpeza.length, 1)
  const semClasse = consolida(todos('m1', { trocar: { T04: [R.handshake()] } }))
  assert.equal(semClasse.resultado, 'indeterminado')
  assert.ok(semClasse.motivos.some((m) => m.includes('T04')))
  const faltam = consolida(todos('m1', { remover: ['T09'] }))
  assert.deepEqual([faltam.resultado, faltam.motivos], ['indeterminado', ['faltam-textos-ou-tamanhos-sem-interrupcao-informada']])
  const semLongo = consolida({ motor: 'm1', unidades: TEXTOS.slice(0, 30).map((t) => un(t, null, R.igual())) })
  assert.equal(semLongo.resultado, 'indeterminado')
  const [A, B] = LONG_SIZES
  assert.equal(consolida(todos('m1', { longo: [[A, [R.cota()]]] })).resultado, 'indeterminado') // o 512 Ki exigido não foi medido
  assert.equal(consolida(todos('m1', { longo: [[A, [R.igual()]], [B, [R.igual()]]] })).resultado, 'indeterminado') // 512 Ki não exigido
  // a ausência de informação não vira "não confirmada" nem aciona o BLQ-5 pelo motor
  assert.equal(acionou(med(todos('m1', { trocar: { T04: [sem(R.igual())] } })), 'BLQ-5'), false)
})

test('R27 B3 (protocolo): os três resultados são exclusivos e o incompleto não é medido com sucesso', () => {
  const casos = [todos('m1'), todos('m1', { trocar: { T05: [R.teste()] } }), todos('m1', { trocar: { T05: [com({ limpeza: naoConf() })] } }), { motor: 'm1', unidades: [] }]
  const resultados = casos.map((m) => consolida(m).resultado)
  assert.deepEqual(resultados, ['medido-com-sucesso', 'incompleto', 'nao-medido-com-sucesso', 'nao-medido-com-sucesso'])
})

// ================================================================ (4) Dec-193: indícios
test('R27 B3 (Dec-193, I-a): mesma falha, operação e mensagem nas três execuções; mensagem diferente ou menos de três execuções não indicam', () => {
  const mk = (...regs) => ({ motores: [{ motor: 'm1', unidades: [un('T01', null, ...regs)] }] })
  const ia = (m) => computeIndicios(m).indicios.filter((i) => i.indicio === 'I-a')
  const tres = ia(mk(R.operacional('key', 'caiu'), R.operacional('key', 'caiu'), R.operacional('key', 'caiu')))
  assert.deepEqual(tres.map((i) => [i.falha, i.operacao, i.situacao]), [['falha-operacional', 'key', 'presente']])
  assert.equal(ia(mk(R.operacional('key', 'caiu'), R.operacional('key', 'caiu'), R.operacional('key', 'outra')))[0].situacao, 'ausente')
  assert.deepEqual(ia(mk(R.operacional('key', 'caiu'), R.operacional('key', 'caiu'), R.operacional('length', 'caiu'))), [])
  assert.deepEqual(ia(mk(R.operacional(), R.operacional())), []) // só duas execuções
  assert.deepEqual(ia(mk(R.operacional(), R.operacional(), R.igual())), [])
})

test('R27 B3 (Dec-193, I-a, orientação do Israel): o handshake expirado nas três execuções NÃO comprova I-a: não verificável, sem mensagem sintética', () => {
  const m = { motores: [{ motor: 'm1', unidades: [un('T01', null, R.hsExpirado(), R.hsExpirado(), R.hsExpirado())] }] }
  const i = computeIndicios(m).indicios.filter((x) => x.indicio === 'I-a')
  assert.deepEqual(i.map((x) => [x.falha, x.operacao, x.situacao, x.motivo]), [['handshake-expirado', 'handshake', 'nao-verificavel', 'sem-mensagem-no-registro']])
  assert.equal(JSON.stringify(i).includes('presente'), false)
  assert.equal(computeIndicios(m).classificacaoAutomatica, false)
})

test('R27 B3 (Dec-193, I-b): a mesma falha na mesma operação em dois motores é indício; um motor só ou operações diferentes, não', () => {
  const mk = (a, b) => ({ motores: [{ motor: 'chromium', unidades: [un('T01', null, a)] }, { motor: 'firefox', unidades: [un('T02', null, b)] }] })
  const ib = (m) => computeIndicios(m).indicios.filter((i) => i.indicio === 'I-b')
  assert.deepEqual(ib(mk(R.operacional('key', 'x'), R.operacional('key', 'y'))).map((i) => [i.falha, i.operacao, i.motores, i.situacao]), [['falha-operacional', 'key', ['chromium', 'firefox'], 'presente']]) // sem exigir a mesma mensagem
  assert.deepEqual(ib(mk(R.operacional('key'), R.operacional('length'))), [])
  assert.deepEqual(ib(mk(R.operacional('key'), R.igual())), [])
  assert.equal(ib(mk(R.hsExpirado(), R.hsExpirado())).length, 1) // o handshake expirado: I-b não precisa de mensagem
  const mesmoMotor = { motores: [{ motor: 'chromium', unidades: [un('T01', null, R.operacional('key')), un('T02', null, R.operacional('key'))] }] }
  assert.deepEqual(ib(mesmoMotor), [])
})

// ================================================================ composição, entradas inválidas e pureza (Dec-191, Dec-192)
test('R27 B3 (integração B1→B2→B3): computeResults reúne unidades, sequência, consolidação, bloqueios, indícios e lacunas', () => {
  const m = med(todos('chromium', { trocar: { T02: [R.divergencia()], T03: [R.excecaoLeitura(), R.igual()] } }), todos('firefox', { trocar: { T01: [sem(R.igual())] } }))
  const r = computeResults(m)
  assert.deepEqual(r.motores.map((x) => [x.motor, x.consolidacao.resultado]), [['chromium', 'medido-com-sucesso'], ['firefox', 'indeterminado']])
  assert.equal(r.motores[0].unidades.find((u) => u.texto === 'T02').classeFinal.classe, 3)
  assert.equal(r.motores[0].unidades.find((u) => u.texto === 'T03').classeFinal.classe, 5) // 5 antes de 8; a execução 2 foi concluída
  assert.deepEqual(r.bloqueios.filter((b) => b.acionado).map((b) => b.id), ['BLQ-1', 'BLQ-2', 'BLQ-3']) // a divergência montada tem valor nulo: também é ausência silenciosa (Dec-111: nenhum evento absorve outro)
  assert.ok(r.lacunas.some((l) => l.motor === 'firefox' && l.tipo === 'limpeza-sem-informacao'))
  assert.equal(r.motores[0].sequenciaTextoLongo.situacao, 'terminada')
})

test('R27 B3 (Dec-192): entrada fora do contrato lança R27ContractError', () => {
  const ok = () => med(motorCom('T01', null, R.igual()))
  const ruins = [
    null, {}, { motores: null }, { motores: [null] }, { motores: [{ motor: '', unidades: [] }] }, { motores: [{ motor: 'a' }] },
    { motores: [{ motor: 'a', unidades: [], interrompido: { causa: 5 } }] },
    { motores: [{ motor: 'a', unidades: [] }, { motor: 'a', unidades: [] }] },
    med({ motor: 'a', unidades: [{ texto: 'T99', tamanho: null, execucoes: [] }] }),
    med({ motor: 'a', unidades: [{ texto: 'T01', tamanho: 5, execucoes: [] }] }),
    med({ motor: 'a', unidades: [{ texto: 'T31', tamanho: null, execucoes: [] }] }),
    med({ motor: 'a', unidades: [{ texto: 'T31', tamanho: 100, execucoes: [] }] }),
    med({ motor: 'a', unidades: [{ texto: 'T01', tamanho: null }] }),
    med({ motor: 'a', unidades: [{ texto: 'T01', tamanho: null, execucoes: [] }, { texto: 'T01', tamanho: null, execucoes: [] }] }),
    med({ motor: 'a', unidades: [{ texto: 'T01', tamanho: null, execucoes: [{ numero: 0, eventos: computeEvents(R.igual()) }] }] }),
    med({ motor: 'a', unidades: [{ texto: 'T01', tamanho: null, execucoes: [{ numero: 1, eventos: computeEvents(R.igual()) }, { numero: 1, eventos: computeEvents(R.igual()) }] }] }),
    med({ motor: 'a', unidades: [{ texto: 'T01', tamanho: null, execucoes: [{ numero: 1, eventos: {} }] }] }),
  ]
  for (const r of ruins) for (const f of [computeResults, computeBlocks, computeIndicios]) assert.throws(() => f(r), (e) => e instanceof R27ContractError, JSON.stringify(r)?.slice(0, 60))
  assert.doesNotThrow(() => computeResults(ok()))
})

function congelar(o) { if (o && typeof o === 'object') { Object.freeze(o); for (const v of Object.values(o)) congelar(v) } return o }
test('R27 B3 (Dec-191): funções puras — entrada intacta e congelada, saída serializável, determinística e sem referência à entrada', () => {
  const entrada = () => med(todos('m1', { trocar: { T02: [R.divergencia(), R.cota()], T03: [sem(R.excecaoLeitura()), R.igual()] }, interrompido: null }), { motor: 'm2', unidades: [un('T31', LONG_SIZES[0], R.cota()), un('T31', LONG_SIZES[1], R.cota())] })
  const e = entrada()
  const copia = structuredClone(e)
  const r1 = computeResults(congelar(e))
  assert.deepEqual(e, copia)
  assert.deepEqual(r1, computeResults(copia))
  assert.deepEqual(JSON.parse(JSON.stringify(r1)), r1)
  assert.deepEqual(structuredClone(r1), r1)
  // alterar a saída não altera a entrada
  const e2 = entrada()
  const antes = structuredClone(e2)
  const r2 = computeResults(e2)
  r2.bloqueios[0].ocorrencias.push('x')
  r2.motores[0].unidades[0].execucoes.length = 0
  r2.lacunas.length = 0
  assert.deepEqual(e2, antes)
  // a ordem dos motores e das execuções não muda a classe final (a prioridade é das classes)
  const a = classifyUnit(un('T01', null, R.rejeicao(), R.igual(), R.divergencia()))
  const b = classifyUnit(un('T01', null, R.divergencia(), R.igual(), R.rejeicao()))
  assert.deepEqual(a.classeFinal, b.classeFinal)
})
