// 5.1b, etapa 8b, bloco B3: o MODELO do relatório (tests/progress/r27/relatorio.mjs). Só o que se calcula dos registros: execução, texto, motor,
// bloqueios e consolidação; o estado geral da medição, as autorizações, as invalidações, o commit e a persistência são da etapa 8c (Dec-194) e
// o modelo declara isso. Os registros passam por `computeEvents` (B1) e `classifyExecution` (B2). A relação MUTANTE → TESTE está em
// `mutants.mjs` (6º campo): cada mutante "R27 etapa 8b, relatório: …" aponta o teste que o derruba.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RELATORIO_VERSAO, buildReport } from '../r27/relatorio.mjs'
import { TEXTOS } from '../r27/resultados.mjs'
import { R27ContractError, computeEvents } from '../r27/eventos.mjs'
import { LONG_SIZES, heldName } from '../r27/textos.mjs'

const NOME = heldName('T-unico')
const obs = (valor) => ({ tipo: 'string', valor })
const passo = (op, seq) => ({ status: 'ok', op, seq, result: {} })
const inicio = (s0) => ({ ok: true, failed: null, steps: ['launch', 'newPage', 'route', 'pages', 'goto'].map((op, i) => passo(op, s0 + i)) })
const leitura = (over = {}) => ({ status: 'done', length: { tipo: 'number', valor: 1 }, names: [obs(NOME)], value: obs('x'), exception: null, interruption: null, anomalias: [], enumeracaoAnomala: false, ...over })
const vazia = { names: [], length: { tipo: 'number', valor: 0 }, value: { tipo: null } }
const naoFeita = (c) => ({ status: 'not-done', reason: 'r', cause: c })
const resto = (c) => ({ L1: naoFeita(c), reload: naoFeita(c), L2: naoFeita(c), closeBeforeReopen: naoFeita(c), reopen: naoFeita(c), L3: naoFeita(c), finalClose: naoFeita(c) })
function reg(over = {}) {
  return structuredClone({
    run: 'r', engine: 'fake', name: NOME, handshake: { status: 'ok', op: 'handshake', seq: 0, result: {} }, start: inicio(1), write: { status: 'ok' },
    L1: leitura(), reload: passo('reload', 10), L2: leitura(), closeBeforeReopen: passo('close', 14), reopen: inicio(15), L3: leitura(), finalClose: passo('close', 23),
    stoppedBy: null, cleanup: { terminateCalled: true, exited: true, waitedMs: 1 }, discarded: { total: 0, byReason: {} }, engineEnds: [], unexpectedExit: false,
    limpeza: { veredito: { situacao: 'confirmada', motivos: [] } }, ...over,
  })
}
const tempoSetItem = (extra = {}) => reg({ write: { status: 'life-limit', outcome: { status: 'life-limit', op: 'setItem', seq: 6, limitMs: 30000, mark: 'tempo esgotado' } }, ...resto('life-limit'), discarded: { total: 2, byReason: { 'resultado-tardio': 2 } }, ...extra })
const hsSaida = { status: 'worker-exit', op: 'handshake', seq: 0, code: 3, signal: null }
const handshake = () => reg({ handshake: hsSaida, start: { ok: false, failed: hsSaida, steps: [] }, write: naoFeita('worker-exit'), ...resto('worker-exit'), stoppedBy: hsSaida, unexpectedExit: true })
const un = (texto, tamanho, ...regs) => ({ texto, tamanho, execucoes: regs.map((r, i) => ({ numero: i + 1, eventos: computeEvents(r) })) })
const todos = (motor, { trocar = {}, longo = [[LONG_SIZES[0], [reg()]]], ...extra } = {}) => ({
  motor, unidades: [...TEXTOS.slice(0, 30).map((t) => un(t, null, ...(trocar[t] ?? [reg()]))), ...longo.map(([t, regs]) => un('T31', t, ...regs))], ...extra,
})
const cotaReg = () => reg({ write: { status: 'threw', name: 'QuotaExceededError', message: 'q' }, L1: leitura(vazia), L2: leitura(vazia), L3: leitura(vazia) })
const divergencia = () => reg({ L1: leitura({ names: [obs(NOME + 'X')], value: obs('x') }) })
const exc = () => reg({ L1: leitura({ value: null, exception: { call: 'getItem', index: null, origin: 'storage', name: 'E', message: 'm' } }) })
const medicao = () => ({ motores: [todos('chromium', { trocar: { T02: [divergencia()], T03: [exc(), reg()] } }), { motor: 'firefox', unidades: [un('T01', null, handshake()), un('T05', null, exc(), exc(), exc())] }] })
const linha = (rel, motor, texto, tamanho = null, n = 1) => rel.motores.find((m) => m.motor === motor).textos.find((t) => t.texto === texto && t.tamanho === tamanho).execucoes.find((x) => x.numero === n)
const texto = (rel, motor, t, tamanho = null) => rel.motores.find((m) => m.motor === motor).textos.find((x) => x.texto === t && x.tamanho === tamanho)

test('R27 B3 (relatório): a estrutura declara o escopo, os motores, os bloqueios, os indícios, as lacunas e o que NÃO foi calculado', () => {
  const r = buildReport(medicao())
  assert.deepEqual([r.versao, r.escopo], [RELATORIO_VERSAO, 'etapa-8b'])
  assert.deepEqual(r.motores.map((m) => m.motor), ['chromium', 'firefox'])
  assert.deepEqual(r.bloqueios.map((b) => b.id), ['BLQ-1', 'BLQ-2', 'BLQ-3', 'BLQ-4', 'BLQ-5', 'BLQ-6', 'BLQ-7'])
  assert.deepEqual(r.naoCalculadoNaEtapa8b, ['estado-geral-da-medicao', 'autorizacoes', 'invalidacoes', 'commit-e-versoes-do-ambiente', 'classificacao-e-estado-de-avaliacao-dos-bloqueios', 'persistencia'])
  // o modelo não inventa o que é da 8c
  const chaves = JSON.stringify(Object.keys(r)) + JSON.stringify(Object.keys(r.motores[0]))
  for (const proibida of ['autorizacao', 'commit', 'invalid', 'estadoGeral', 'avaliacao']) assert.equal(chaves.includes(proibida), false, proibida)
  assert.ok(Array.isArray(r.indiciosDec193.indicios) && Array.isArray(r.lacunas))
})

test('R27 B3 (relatório, execução): cada item da execução fica separado, com a classe, a conclusão e as leituras não feitas', () => {
  const r = buildReport(medicao())
  const x = linha(r, 'chromium', 'T01')
  assert.deepEqual([x.classe?.classe, x.classe?.nome, x.concluida, x.modo], [8, 'igual', true, 'completo'])
  assert.deepEqual([x.gravacao.resultado, x.gravacao.gravacaoNaoConfirmada], ['sem-excecao', false])
  assert.deepEqual(['L1', 'L2', 'L3'].map((k) => x.leituras[k].observada), [true, true, true])
  assert.deepEqual(x.limpeza, { estado: 'confirmada', motivos: [] })
  const d = linha(r, 'chromium', 'T02')
  assert.equal(d.nomesDivergentes.length, 1)
  const e = linha(r, 'chromium', 'T03', null, 1)
  assert.deepEqual([e.classe?.classe, e.concluida, e.excecoesDeLeitura.length], [5, false, 1])
  assert.equal(e.leituras.L1.excecao.chamada, 'getItem')
  const hs = linha(r, 'firefox', 'T01')
  assert.deepEqual([hs.classe?.situacao, hs.classe?.classe, hs.concluida], ['sem-classificacao-definida', null, null])
  assert.equal(hs.saidaDoWorkerNoHandshake?.codigo, 3)
  assert.deepEqual(hs.leituras.L1, { observada: false, naoFeita: { passo: 'L1', causa: 'worker-exit', motivo: 'r' } })
})

test('R27 B3 (protocolo): a gravação expirada indica que a gravação não foi confirmada e que a execução concluída não confirma armazenamento', () => {
  const r = buildReport({ motores: [{ motor: 'chromium', unidades: [un('T01', null, tempoSetItem()), un('T02', null, reg())] }] })
  const x = linha(r, 'chromium', 'T01')
  assert.deepEqual([x.gravacao.gravacaoNaoConfirmada, x.gravacao.execucaoConcluidaNaoConfirmaArmazenamento, x.concluida, x.classe?.classe], [true, true, true, 6])
  assert.equal(x.operacaoAbandonada?.operacao, 'setItem')
  assert.equal(x.operacaoAbandonada?.marca, 'tempo esgotado')
  assert.deepEqual(x.resultadosTardiosDescartados, { total: 2, porMotivo: { 'resultado-tardio': 2 } })
  assert.equal(x.leituras.L1.observada, false)
  // a rejeição comum não é tempo esgotado: nenhuma indicação de gravação não confirmada
  const rej = buildReport({ motores: [{ motor: 'chromium', unidades: [un('T01', null, reg({ write: { status: 'threw', name: 'SecurityError', message: 's' }, L1: leitura(vazia), L2: leitura(vazia), L3: leitura(vazia) }))] }] })
  assert.deepEqual([linha(rej, 'chromium', 'T01').gravacao.gravacaoNaoConfirmada, linha(rej, 'chromium', 'T01').gravacao.execucaoConcluidaNaoConfirmaArmazenamento], [false, false])
  const normal = linha(r, 'chromium', 'T02')
  assert.deepEqual([normal.gravacao.gravacaoNaoConfirmada, normal.gravacao.execucaoConcluidaNaoConfirmaArmazenamento], [false, false])
})

test('R27 B3 (relatório, texto): classe final, ou "não medido" com o motivo, e os bloqueios acionados com as execuções', () => {
  const r = buildReport({ motores: [{ motor: 'chromium', unidades: [un('T01', null, exc(), reg(), divergencia()), { texto: 'T02', tamanho: null, execucoes: [], motivoNaoMedido: 'motor-interrompido' }] }] })
  const t = texto(r, 'chromium', 'T01')
  assert.deepEqual([t.classeFinal.classe, t.classeFinal.nome, t.medicaoConcluida, t.falhaPersistente], [3, 'divergencia-real', true, false])
  assert.deepEqual(t.bloqueiosAcionados.map((b) => [b.id, b.execucoes]), [['BLQ-1', [3]], ['BLQ-3', [1]]])
  assert.deepEqual(texto(r, 'chromium', 'T02').classeFinal, { situacao: 'nao-medido', classe: null, nome: null, motivo: 'motor-interrompido' })
  assert.deepEqual(texto(r, 'chromium', 'T02').bloqueiosAcionados, [])
})

test('R27 B3 (relatório, motor): o resultado consolidado, a interrupção, o que não foi medido e a sequência do texto longo', () => {
  const [A, B, C] = LONG_SIZES
  const r = buildReport({ motores: [todos('chromium'), todos('firefox', { trocar: { T05: [exc(), exc(), exc()] } }), { motor: 'webkit', unidades: [] }, todos('m4', { longo: [[A, [cotaReg()]]] })] })
  const m = (n) => r.motores.find((x) => x.motor === n)
  assert.equal(m('chromium').consolidacao.resultado, 'medido-com-sucesso')
  const f = m('firefox').consolidacao
  assert.deepEqual([f.resultado, f.interrupcao, f.textosETamanhosNaoMedidos], ['incompleto', [{ causa: 'falha-persistente', texto: 'T05', tamanho: null }], [{ texto: 'T05', tamanho: null, motivo: 'sem-medicao-concluida' }]])
  assert.deepEqual(m('webkit').consolidacao.motivos, ['sem-execucoes'])
  // tamanhos menores que a sequência exigiria: "não medido", sem contar como falha de cota (Dec-118)
  assert.deepEqual(m('firefox').sequenciaTextoLongo.tamanhosNaoMedidos.map((t) => [t.tamanho, t.motivo, t.contaComoFalhaDeCota]), [[B, 'interrupcao-da-medicao-do-motor', false], [C, 'interrupcao-da-medicao-do-motor', false]])
  assert.deepEqual(m('m4').sequenciaTextoLongo.tamanhosNaoMedidos.map((t) => [t.tamanho, t.motivo]), [[B, 'sem-execucao-informada'], [C, 'sem-execucao-informada']])
  assert.deepEqual([m('chromium').sequenciaTextoLongo.exigidos, m('m4').sequenciaTextoLongo.exigidos], [[A], [A, B]])
  assert.equal(m('m4').sequenciaTextoLongo.situacao, 'tamanho-ausente')
})

test('R27 B3 (relatório, motor): a limitação de capacidade e a limpeza (não confirmada e sem informação) ficam à vista', () => {
  const [A, B, C] = LONG_SIZES
  const sem = (r) => { const x = structuredClone(r); x.limpeza = undefined; return x }
  const nc = reg({ limpeza: { veredito: { situacao: 'nao-confirmada', motivos: ['remanescentes'] } } })
  const r = buildReport({ motores: [todos('chromium', { longo: [[A, [cotaReg()]], [B, [cotaReg()]], [C, [cotaReg()]]] }), todos('firefox', { trocar: { T01: [nc] } }), todos('webkit', { trocar: { T04: [sem(reg())] } })] })
  assert.equal(r.motores[0].sequenciaTextoLongo.limitacaoDeCapacidade, true)
  assert.equal(r.bloqueios.find((b) => b.id === 'BLQ-6').acionado, true)
  assert.deepEqual([r.motores[1].consolidacao.resultado, r.motores[1].consolidacao.execucoesComLimpezaNaoConfirmada.length], ['nao-medido-com-sucesso', 1])
  assert.deepEqual([r.motores[2].consolidacao.resultado, r.motores[2].consolidacao.execucoesSemInformacaoDeLimpeza.length], ['indeterminado', 1])
  assert.deepEqual(linha(r, 'webkit', 'T04').limpeza, { estado: 'informacao-ausente', motivos: [] })
  assert.deepEqual(r.medicao, { motoresMedidosComSucesso: ['chromium'], motoresIncompletos: [], motoresNaoMedidosComSucesso: ['firefox'], motoresIndeterminados: ['webkit'] })
})

test('R27 B3 (relatório, medição): quais motores terminaram bem, ficaram incompletos ou indeterminados', () => {
  const r = buildReport(medicao())
  assert.deepEqual(r.medicao.motoresIncompletos, ['firefox'])
  assert.deepEqual(r.medicao.motoresMedidosComSucesso, ['chromium'])
  assert.deepEqual([r.medicao.motoresNaoMedidosComSucesso, r.medicao.motoresIndeterminados], [[], []])
  assert.deepEqual(r.bloqueios.filter((b) => b.acionado).map((b) => b.id), ['BLQ-1', 'BLQ-3', 'BLQ-5'])
})

test('R27 B3 (relatório, Dec-193): os indícios e as lacunas passam ao relatório; o handshake expirado não comprova I-a', () => {
  const hsExp = { status: 'life-limit', op: 'handshake', seq: 0, limitMs: 30000, mark: 'limite de vida do worker excedido' }
  const exp = () => reg({ handshake: hsExp, start: { ok: false, failed: hsExp, steps: [] }, write: naoFeita('life-limit'), ...resto('life-limit'), stoppedBy: hsExp })
  const r = buildReport({ motores: [{ motor: 'chromium', unidades: [un('T01', null, exp(), exp(), exp())] }] })
  assert.deepEqual(r.indiciosDec193.indicios.map((i) => [i.indicio, i.situacao]), [['I-a', 'nao-verificavel']])
  const h = buildReport({ motores: [{ motor: 'chromium', unidades: [un('T01', null, handshake())] }] })
  assert.ok(h.lacunas.some((l) => l.tipo === 'saida-do-worker-no-handshake'))
})

test('R27 B3 (Dec-192): entrada fora do contrato lança R27ContractError', () => {
  for (const m of [null, {}, { motores: [{ motor: 'a', unidades: [{ texto: 'T99', tamanho: null, execucoes: [] }] }] }]) assert.throws(() => buildReport(m), (e) => e instanceof R27ContractError)
})

function congelar(o) { if (o && typeof o === 'object') { Object.freeze(o); for (const v of Object.values(o)) congelar(v) } return o }
test('R27 B3 (Dec-191): função pura — entrada intacta e congelada, saída serializável, determinística e sem referência à entrada', () => {
  const e = medicao()
  const copia = structuredClone(e)
  const r1 = buildReport(congelar(e))
  assert.deepEqual(e, copia)
  assert.deepEqual(r1, buildReport(copia))
  assert.deepEqual(JSON.parse(JSON.stringify(r1)), r1)
  assert.deepEqual(structuredClone(r1), r1)
  const e2 = medicao()
  const antes = structuredClone(e2)
  const r2 = buildReport(e2)
  // a ausência do dado esperado é falha de asserção, e não um TypeError ao alterar a saída
  const t2 = linha(r2, 'chromium', 'T02')
  const t1 = linha(r2, 'chromium', 'T01')
  assert.ok(t2?.nomesDivergentes?.length > 0, 'o nome divergente consta da linha da execução')
  assert.ok(t1?.leituras?.L1?.valor && t1?.limpeza, 'a linha traz L1 e a limpeza')
  assert.ok(r2.bloqueios?.[0]?.ocorrencias, 'o primeiro bloqueio traz as ocorrências')
  t2.nomesDivergentes[0].leitura = 'mudou'
  t1.leituras.L1.valor.estado = 'mudou'
  t1.limpeza.estado = 'mudou'
  r2.bloqueios[0].ocorrencias.length = 0
  assert.deepEqual(e2, antes)
})
