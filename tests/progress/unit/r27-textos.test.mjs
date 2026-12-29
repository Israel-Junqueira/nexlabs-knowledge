// 5.1b, etapa 6: R27, os 31 textos e a comparação por unidade de código (sem navegador, sem motor).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { LONG_SIZES, PREFIX, generateTexts, heldName, longJson } from '../r27/textos.mjs'
import { firstDifference, observeNames, observeValue, showUnits, unitsEqual } from '../r27/comparar.mjs'

const T = generateTexts()
const by = (id) => T.find((t) => t.id === id).text
const units = (s) => Array.from({ length: s.length }, (_, i) => s.charCodeAt(i))

test('R27: são 31 textos T01 a T31, na ordem e nos grupos da tabela (6, 10, 3, 4, 7, 1)', () => {
  assert.equal(T.length, 31)
  assert.deepEqual(T.map((t) => t.id), Array.from({ length: 31 }, (_, i) => `T${String(i + 1).padStart(2, '0')}`))
  const groups = []
  for (const t of T) {
    if (groups.at(-1)?.[0] !== t.group) groups.push([t.group, 0])
    groups.at(-1)[1]++
  }
  assert.deepEqual(groups, [['Básico', 6], ['Unicode do plano básico', 10], ['Fora do plano básico', 3], ['Surrogates isolados', 4], ['Controle', 7], ['Texto longo', 1]])
})

test('R27: o prefixo e o nome da chave são os da F14', () => {
  assert.equal(PREFIX, 'nexlabs.progress.v2.held-v1.')
  assert.equal(heldName('x'), 'nexlabs.progress.v2.held-v1.x')
})

test('R27: os 31 textos e os 31 nomes são todos distintos', () => {
  assert.equal(new Set(T.map((t) => t.text)).size, 31)
  assert.equal(new Set(T.map((t) => heldName(t.text))).size, 31)
})

test('R27: determinismo: duas gerações dão exatamente as mesmas unidades de código, e o código não usa aleatoriedade nem relógio', () => {
  const h = (list) => createHash('sha256').update(JSON.stringify(list.map((t) => [t.id, units(t.text)]))).digest('hex')
  assert.equal(h(generateTexts()), h(generateTexts()))
  for (const f of ['textos.mjs', 'comparar.mjs']) {
    const src = readFileSync(new URL(`../r27/${f}`, import.meta.url), 'utf8').replace(/\/\/.*$/gm, '')
    assert.doesNotMatch(src, /Math\.random|Date\b|performance\.now|randomUUID|getRandomValues|process\.env/, f)
  }
})

test('R27: Básico: o conteúdo de cada texto', () => {
  assert.deepEqual(JSON.parse(by('T01')), { route53: 'mastered', cloudfront: 'learning', vpc: 'mastered' })
  assert.match(by('T02'), /^ +\S.* {2,}\S.* +$/)
  assert.ok(by('T02').startsWith(' ') && by('T02').endsWith(' ') && /  /.test(by('T02')))
  assert.ok(by('T03').includes('"'))
  assert.ok(by('T04').includes('/') && by('T04').includes('\\'))
  assert.ok(by('T05').includes('.'))
  assert.equal(by('T06').split(PREFIX).length - 1, 2)
})

test('R27: Unicode do plano básico: as unidades de código exatas', () => {
  assert.deepEqual(units(by('T07')), [0x00e9])
  assert.deepEqual(units(by('T08')), [0x65, 0x0301])
  assert.notEqual(by('T07'), by('T08'))
  assert.equal(by('T07').normalize('NFD'), by('T08')) // o par é o mesmo texto em duas formas: a comparação não pode igualá-las
  assert.ok(/[぀-ヿ一-鿿]/.test(by('T09')))
  assert.ok(/[؀-ۿ]/.test(by('T10')))
  assert.ok(/[֐-׿]/.test(by('T11')))
  for (const [id, u] of [['T12', 0x200d], ['T13', 0xfeff], ['T14', 0xfffd], ['T15', 0xffff]]) assert.deepEqual(units(by(id)), [0x61, u, 0x62], id)
  assert.deepEqual(units(by('T16')), [0x61, 0x2028, 0x62, 0x2029, 0x63])
})

test('R27: fora do plano básico: pares de surrogates bem formados', () => {
  assert.deepEqual(units(by('T17')), [0xd83d, 0xde00])
  assert.deepEqual([...by('T18')].map((c) => c.codePointAt(0)), [0x1f468, 0x200d, 0x1f469, 0x200d, 0x1f467, 0x200d, 0x1f466])
  assert.deepEqual(units(by('T19')), [0xdbff, 0xdfff])
  for (const id of ['T17', 'T18', 'T19']) assert.equal(by(id).isWellFormed(), true, id)
})

test('R27: surrogates isolados continuam isolados (mal formados) e com as unidades exatas', () => {
  assert.deepEqual(units(by('T20')), [0xd800])
  assert.deepEqual(units(by('T21')), [0xdc00])
  assert.deepEqual(units(by('T22')), [0xdc00, 0xd800])
  assert.deepEqual(units(by('T23')), [0x61, 0xd800])
  for (const id of ['T20', 'T21', 'T22', 'T23']) assert.equal(by(id).isWellFormed(), false, id)
})

test('R27: controle: as unidades exatas', () => {
  assert.deepEqual(units(by('T24')), [0x61, 0, 0x62])
  assert.deepEqual(units(by('T25')), [0x61, 0])
  assert.deepEqual(units(by('T26')), [0x61, 1, 0x62])
  assert.deepEqual(units(by('T27')), [0x61, 9, 0x62])
  assert.deepEqual(units(by('T28')), [0x61, 10, 0x62, 13, 0x63, 13, 10, 0x64])
  assert.deepEqual(units(by('T29')), [0x61, 0x7f, 0x62])
  assert.deepEqual(units(by('T30')), [0x61, 0x85, 0x62])
})

test('R27: o texto longo é um objeto JSON com exatamente 1 Mi, 512 Ki e 256 Ki unidades de código', () => {
  assert.deepEqual([...LONG_SIZES], [1048576, 524288, 262144])
  for (const n of LONG_SIZES) {
    const g = generateTexts(n).find((t) => t.id === 'T31').text
    assert.equal(g.length, n)
    assert.equal(g, longJson(n))
    const o = JSON.parse(g)
    assert.equal(typeof o, 'object')
    assert.ok(Object.keys(o).length > 1000)
    assert.ok(/^[\x20-\x7e]+$/.test(g), 'todas ASCII: cada unidade é um caractere')
  }
  assert.equal(by('T31').length, 1048576, 'o padrão é 1 Mi')
  assert.equal(heldName(by('T31')).length, PREFIX.length + 1048576)
})

test('R27: o gerador do texto longo fecha o tamanho em qualquer valor, e recusa tamanhos inválidos', () => {
  for (const n of [64, 65, 100, 1000, 1001, 4097]) assert.equal(JSON.parse(longJson(n)) !== null && longJson(n).length, n)
  assert.throws(() => longJson(10), RangeError)
  assert.throws(() => longJson(1.5), RangeError)
})

// ---- comparação por unidade de código
test('R27 comparação: iguais e diferentes, com a primeira diferença', () => {
  assert.equal(firstDifference('abc', 'abc'), null)
  assert.deepEqual(firstDifference('abc', 'abd'), { index: 2, expectedUnit: 0x63, actualUnit: 0x64, expectedLength: 3, actualLength: 3 })
  assert.deepEqual(firstDifference('abc', 'ab'), { index: 2, expectedUnit: 0x63, actualUnit: null, expectedLength: 3, actualLength: 2 })
  assert.deepEqual(firstDifference('ab', 'abc'), { index: 2, expectedUnit: null, actualUnit: 0x63, expectedLength: 2, actualLength: 3 })
  assert.equal(unitsEqual('', ''), true)
  assert.equal(unitsEqual('', 'a'), false)
})

test('R27 comparação: não normaliza, não codifica e não usa ordem de localidade', () => {
  assert.equal(unitsEqual('é', 'é'), false, 'NFC ≠ NFD')
  assert.equal(unitsEqual('\ud800', '�'), false, 'surrogate isolado ≠ U+FFFD (TextEncoder igualaria)')
  assert.equal(unitsEqual('\udc00\ud800', '��'), false)
  assert.equal(unitsEqual('a\u0000', 'a'), false, 'U+0000 no fim não some')
  assert.equal(unitsEqual('a\r\nb', 'a\nb'), false, 'CRLF não vira LF')
  assert.equal(unitsEqual('﻿', ''), false, 'U+FEFF não é removido')
  assert.equal(unitsEqual('a‍b', 'ab'), false)
  assert.equal(unitsEqual('A', 'a'), false)
  assert.equal(unitsEqual('😀', '\ude00\ud83d'), false, 'par invertido')
  assert.equal(firstDifference('x\ud800', 'x�').index, 1)
})

test('R27 comparação: a diferença no fim de um texto longo é encontrada', () => {
  const a = longJson(1048576)
  assert.equal(unitsEqual(a, a.slice()), true)
  assert.equal(firstDifference(a, a.slice(0, -1) + 'y').index, 1048575)
  assert.equal(firstDifference(a, a.slice(0, -1))?.index, 1048575)
})

test('R27 comparação: exige cadeias', () => {
  assert.throws(() => firstDifference(null, 'a'), TypeError)
  assert.throws(() => firstDifference('a', undefined), TypeError)
})

test('R27 enumeração: nome exato presente, ausente e alterado (com e sem o prefixo)', () => {
  const name = heldName('abc')
  assert.deepEqual({ ...observeNames([name], name), altered: [] }, { exactPresent: true, exactCount: 1, altered: [] })
  assert.equal(observeNames([name], name).altered.length, 0)
  const empty = observeNames([], name)
  assert.deepEqual(empty, { exactPresent: false, exactCount: 0, altered: [] })
  // alterado dentro do próprio prefixo (a definição corrigida na rodada 22), fora do prefixo, normalizado e com surrogate trocado
  for (const other of ['nexlabs.progress.v2.held-v2.abc', 'abc', heldName('abd'), heldName('ab'), heldName('abcd'), heldName('é').normalize('NFD')]) {
    const r = observeNames([other], heldName('é'))
    assert.equal(r.exactPresent, false, other)
    assert.equal(r.altered.length, 1, other)
    assert.equal(r.altered[0].name, other)
  }
  const r = observeNames([heldName('\ud800')], heldName('\ud800'))
  assert.equal(r.exactPresent, true)
  assert.equal(observeNames([heldName('�')], heldName('\ud800')).altered.length, 1)
})

test('R27 enumeração: exato e alterado juntos, e a ordem da lista é preservada', () => {
  const name = heldName('abc')
  const r = observeNames(['x', name, heldName('abd'), name], name)
  assert.equal(r.exactPresent, true)
  assert.equal(r.exactCount, 2)
  assert.deepEqual(r.altered.map((a) => a.name), ['x', heldName('abd')])
  // um nome que começa pelo esperado, mas é mais longo, é alterado e não é o exato
  const p = observeNames([heldName('abcd')], name)
  assert.equal(p.exactPresent, false)
  assert.equal(p.altered.length, 1)
  assert.equal(r.altered[1].firstDifference.index, PREFIX.length + 2)
})

test('R27 enumeração: nome que não é cadeia é erro do próprio teste', () => {
  assert.throws(() => observeNames([null], 'a'), TypeError)
  assert.throws(() => observeNames([1], 'a'), TypeError)
  assert.throws(() => observeNames('a', 'a'), TypeError)
})

test('R27 valor: nulo ou não nulo; o valor "" é não nulo e independe da existência do nome', () => {
  assert.equal(observeValue(null), 'null')
  assert.equal(observeValue(undefined), 'null')
  assert.equal(observeValue(''), 'not-null')
  assert.equal(observeValue('x'), 'not-null')
  assert.equal(observeNames([], heldName('a')).exactPresent, false) // sem nome na enumeração, o valor continua sendo outra observação
})

test('R27 relatório: showUnits mostra cada unidade fora de ASCII imprimível', () => {
  assert.equal(showUnits('a\ud800\u0000é"'), 'a\\uD800\\u0000\\u00E9"')
  assert.equal(showUnits(''), '')
})
