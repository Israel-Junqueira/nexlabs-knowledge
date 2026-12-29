// 5.1b, etapa 8c, bloco (c): política de repetição, avanço e interrupção (Dec-112, Dec-115, Dec-119, Dec-155, Dec-161, Dec-196 (1) e (2)).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_EXECUCOES, decideAfterExecution, firstUnit, isIndeterminate, nextUnit, persistentCauses, interruptionForReport } from '../r27/politica.mjs'

/** Fatos de uma execução, com padrão "concluída, limpeza confirmada". */
const F = (o = {}) => ({ classe: 8, situacao: 'classificada', concluida: true, erroDoTeste: false, casoAmbiguo: false, excecaoDeLeitura: false, quota: false, limpeza: 'confirmada', ...o })
const NAO = F({ classe: 5, concluida: false, excecaoDeLeitura: true })
const IND = F({ classe: null, situacao: 'sem-classificacao-definida', concluida: null })
const U = (texto = 'T01', tamanho = null) => ({ texto, tamanho })
const dec = (execs, o = {}) => decideAfterExecution({ unit: o.unit ?? U(), execs, ultimoMotor: o.ultimoMotor ?? false })

test('sequência dos textos e dos tamanhos do texto longo (Dec-96, Dec-98)', () => {
  assert.deepEqual(firstUnit(), { texto: 'T01', tamanho: null })
  assert.deepEqual(nextUnit(U('T01'), [F()]), { texto: 'T02', tamanho: null })
  assert.deepEqual(nextUnit(U('T29'), [F()]), { texto: 'T30', tamanho: null })
  assert.deepEqual(nextUnit(U('T30'), [F()]), { texto: 'T31', tamanho: 1048576 })
  assert.deepEqual(nextUnit(U('T31', 1048576), [F({ quota: true })]), { texto: 'T31', tamanho: 524288 })
  assert.deepEqual(nextUnit(U('T31', 524288), [F({ quota: true })]), { texto: 'T31', tamanho: 262144 })
  assert.equal(nextUnit(U('T31', 262144), [F({ quota: true })]), null, 'em 256 Ki a sequência sempre termina')
  assert.equal(nextUnit(U('T31', 1048576), [F()]), null, 'sem cota o texto longo termina no tamanho atual')
  assert.deepEqual(nextUnit(U('T31', 1048576), [F(), F({ quota: true })]), { texto: 'T31', tamanho: 524288 }, 'ALGUMA execução com cota avança')
  assert.deepEqual(nextUnit(U('T31', 1048576), [F({ quota: true }), F()]), { texto: 'T31', tamanho: 524288 }, 'também a cota de uma execução que não é a última')
  assert.throws(() => nextUnit(U('T99'), [F()]), /desconhecido/)
  assert.throws(() => nextUnit(U('T31', 7), [F()]), /tamanho/)
})

test('execução concluída encerra as repetições da unidade e avança; a última unidade do motor encerra o motor', () => {
  const r = dec([F()])
  assert.deepEqual([r.acao, r.proxima], ['proxima-unidade', { texto: 'T02', tamanho: null }])
  assert.equal(dec([NAO, F()]).acao, 'proxima-unidade', 'concluída na repetição')
  assert.equal(dec([F()], { unit: U('T31', 262144) }).acao, 'fim-do-motor')
})

test('repetição: até três execuções, com a contagem sem recomeço por mudança de causa (Dec-112)', () => {
  assert.equal(MAX_EXECUCOES, 3)
  assert.equal(dec([NAO]).acao, 'repetir')
  assert.equal(dec([NAO, F({ classe: 1, concluida: false })]).acao, 'repetir')
  const t = dec([NAO, F({ classe: 1, concluida: false }), F({ classe: 2, concluida: false })])
  assert.equal(t.acao, 'interromper-motor')
  assert.deepEqual(t.causas, ['excecao-de-leitura-nao-resolvida', 'falha-de-infraestrutura-persistente', 'encerramento-persistente'])
})

test('D1: a execução indeterminada é repetida, até o limite de três', () => {
  assert.equal(isIndeterminate(IND), true)
  assert.equal(isIndeterminate(F({ concluida: null })), true)
  assert.equal(isIndeterminate(F({ situacao: 'sem-classificacao-definida', concluida: false })), true)
  assert.equal(isIndeterminate(NAO), false)
  assert.equal(dec([IND]).acao, 'repetir')
  assert.equal(dec([IND, IND]).acao, 'repetir')
  assert.equal(dec([IND, F({ classe: 5, concluida: false })]).acao, 'repetir')
})

test('D2: três execuções, nenhuma concluída e ao menos uma indeterminada, interrompem o motor; os outros motores continuam', () => {
  const r = dec([IND, IND, IND])
  assert.equal(r.acao, 'interromper-motor')
  assert.deepEqual(r.causas, ['execucao-indeterminada-persistente'])
  assert.deepEqual(r.apresentarAoIsrael, ['execucao-indeterminada-persistente'])
  const misto = dec([IND, NAO, F({ classe: 2, concluida: false })])
  assert.deepEqual(misto.causas, ['excecao-de-leitura-nao-resolvida', 'encerramento-persistente', 'execucao-indeterminada-persistente'])
  assert.deepEqual(persistentCauses([F({ classe: 2, concluida: false })]), ['encerramento-persistente'])
  assert.deepEqual(persistentCauses([F({ classe: 6, concluida: false })]), ['falha-persistente'])
  assert.deepEqual(interruptionForReport('interromper-motor', ['x']), { causa: 'x' })
  assert.equal(interruptionForReport('repetir', []), null)
  // uma execução concluída entre as três encerra a unidade: não é falha persistente
  assert.equal(dec([IND, IND, F()]).acao, 'proxima-unidade')
})

test('erro do próprio teste, em qualquer execução, interrompe toda a medição na hora, sem repetir (Dec-119)', () => {
  const E = F({ classe: 2, concluida: false, erroDoTeste: true })
  assert.equal(dec([E]).acao, 'interromper-medicao')
  assert.deepEqual(dec([E]).causas, ['erro-do-proprio-teste'])
  assert.equal(dec([NAO, NAO, E]).acao, 'interromper-medicao')
  assert.equal(dec([E, NAO]).acao, 'interromper-medicao', 'também se o erro foi numa execução anterior')
  const A = dec([F({ casoAmbiguo: true, concluida: false, classe: 1 })])
  assert.deepEqual([A.acao, A.causas, A.apresentarAoIsrael], ['interromper-medicao', ['caso-ambiguo-de-carga'], ['caso-ambiguo-de-carga']])
})

test('P1: limpeza não confirmada não autoriza repetição nem avanço; interrompe a medição (Dec-155)', () => {
  const nc = (o) => F({ limpeza: 'nao-confirmada', ...o })
  for (const exec of [nc(), nc({ classe: 5, concluida: false }), nc({ classe: null, situacao: 'sem-classificacao-definida', concluida: null })]) {
    const r = dec([exec])
    assert.equal(r.acao, 'interromper-medicao')
    assert.deepEqual(r.causas, ['limpeza-nao-confirmada'])
    assert.equal(r.marca, null)
    assert.deepEqual(r.apresentarAoIsrael, ['perfil-preservado'])
  }
  assert.equal(dec([NAO, NAO, nc({ classe: 5, concluida: false })]).acao, 'interromper-medicao', 'nem na terceira execução (a causa da limpeza vem primeiro)')
  assert.equal(dec([NAO, NAO, nc({ classe: 5, concluida: false })]).causas[0], 'limpeza-nao-confirmada')
})

test('P1/C8: limpeza sem informação recebe a marca "indeterminada", interrompe, preserva o perfil e vai ao Israel; nunca é erro do teste', () => {
  const ia = (o) => F({ limpeza: 'informacao-ausente', ...o })
  const r = dec([ia()])
  assert.deepEqual([r.acao, r.marca], ['interromper-medicao', 'indeterminada'])
  assert.deepEqual(r.causas, ['limpeza-sem-informacao'])
  assert.deepEqual(r.apresentarAoIsrael, ['limpeza-sem-informacao', 'perfil-preservado'])
  assert.equal(dec([ia({ classe: 5, concluida: false })]).acao, 'interromper-medicao', 'sem repetição')
  assert.equal(r.causas.includes('erro-do-proprio-teste'), false)
})

test('Dec-161 e Dec-172: depois da última execução do último motor, a medição segue até o fim, com a limpeza pendente', () => {
  const nc = F({ limpeza: 'nao-confirmada' })
  const ultima = dec([nc], { unit: U('T31', 262144), ultimoMotor: true })
  assert.deepEqual([ultima.acao, ultima.ultimaDoUltimoMotor, ultima.causas], ['fim-da-medicao-com-limpeza-pendente', true, ['limpeza-nao-confirmada']])
  const naoUltima = dec([nc], { unit: U('T31', 262144), ultimoMotor: false })
  assert.equal(naoUltima.acao, 'interromper-medicao', 'só o último motor tem a exceção')
  assert.equal(dec([nc], { unit: U('T01'), ultimoMotor: true }).acao, 'interromper-medicao', 'ainda há trabalho: não é a última execução')
  // Dec-181: a interrupção do motor por falha persistente é anterior à conclusão normal; limpeza não confirmada → Dec-155 (interrompe a medição)
  const interr = dec([NAO, NAO, F({ classe: 5, concluida: false, excecaoDeLeitura: true, limpeza: 'nao-confirmada' })], { ultimoMotor: true })
  assert.equal(interr.acao, 'interromper-medicao')
  assert.deepEqual(interr.causas, ['limpeza-nao-confirmada', 'excecao-de-leitura-nao-resolvida'])
  const ia = dec([F({ limpeza: 'informacao-ausente' })], { unit: U('T31', 262144), ultimoMotor: true })
  assert.deepEqual([ia.acao, ia.marca], ['fim-da-medicao-com-limpeza-pendente', 'indeterminada'])
})

test('entrada inválida e nenhuma mutação da entrada', () => {
  assert.throws(() => decideAfterExecution({ unit: U(), execs: [], ultimoMotor: false }), /sem execuções/)
  const execs = [NAO, IND]
  const copia = structuredClone(execs)
  dec(execs)
  assert.deepEqual(execs, copia)
})
