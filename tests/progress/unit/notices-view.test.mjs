// R25 (lógica pura dos avisos), R15, R16, R17 e R21.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { load, setStatus, dismiss } from '../../../src/progress/session.ts'
import { NOTICE_ORDER, TEXTS, visibleNotices } from '../../../src/progress/notices.ts'
import { counter, globalSummary, moduleView, entryKeyOf } from '../../../src/progress/view.ts'
import { canonical } from '../../../src/progress/json.ts'
import { memStorage, err, legacyModule, T0, T1, T2, T3, X1, v2 } from './helpers.mjs'

const V1 = 'nexlabs.progress.v1'
const V2 = 'nexlabs.progress.v2'
const MODS = [X1]
const types = (s) => visibleNotices(s).map((n) => n.type)

test('R25: armazenamento limpo não mostra aviso; ordem dos dez tipos', () => {
  const s = load(memStorage(), MODS, T0)
  assert.deepEqual(visibleNotices(s), [])
  assert.deepEqual(NOTICE_ORDER, ['falha-leitura-storage', 'falha-gravacao-v2', 'versao-futura', 'limite-sequencia', 'dados-ilegiveis', 'remocoes-retidas', 'remocoes-retidas-mapas', 'reducoes-retidas', 'falha-copia-v1', 'falha-preservacao-v1'])
})

test('R25: nenhum texto contém "perd"', () => {
  for (const t of Object.values(TEXTS)) assert.ok(!/perd/i.test(t), t)
})

test('R25/Dec-16: fechar dados-ilegiveis registra as identidades da v1 e da v2; persiste e um evento novo volta', () => {
  const st = memStorage({ [V1]: '{x', [V2]: '{"version":2,"a":' })
  let s = load(st, MODS, T0)
  const n = visibleNotices(s)
  assert.deepEqual(n.map((x) => x.type), ['dados-ilegiveis'])
  assert.equal(n[0]?.ids.length, 2)
  dismiss(s, 'dados-ilegiveis', n[0]?.ids, T1)
  assert.deepEqual([...v2(st).dismissedNotices].sort(), [...n[0]?.ids].sort())
  s = load(st, MODS, T2)
  assert.deepEqual(types(s), [])
  st.data.set(V1, '{y')
  s = load(st, MODS, T3)
  assert.deepEqual(types(s), ['dados-ilegiveis'])
})

test('R25/Dec-15, TR20: falha-gravacao-v2 só depois de falha real; fechado volta numa falha nova depois de gravação certa', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  let s = load(st, MODS, T0)
  st.fail.set = (k) => (k === V2 ? err('QuotaExceededError') : null)
  st.log.length = 0
  s = load(st, MODS, T1) // carga sem nada a gravar: sem gravação de teste (Dec-15)
  assert.deepEqual(types(s), [])
  assert.deepEqual(st.sets(), [])
  setStatus(s, 'demo:beta@x1', 'learning', T1)
  assert.deepEqual(types(s), ['falha-gravacao-v2'])
  dismiss(s, 'falha-gravacao-v2', (visibleNotices(s)[0] ?? { ids: [] }).ids, T1)
  assert.deepEqual(types(s), [])
  st.fail.set = () => null
  setStatus(s, 'demo:gamma@x1', 'learning', T2)
  assert.deepEqual(types(s), [])
  st.fail.set = (k) => (k === V2 ? err('QuotaExceededError') : null)
  setStatus(s, 'demo:alpha@x1', 'mastered', T3)
  assert.deepEqual(types(s), ['falha-gravacao-v2'])
})

test('R25/Dec-42: remocoes-retidas usa o texto neutro com causa indeterminada e o da Dec-9 com causa v1', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st, MODS, T0)
  st.data.set(V1, '{}')
  let s = load(st, MODS, T1)
  assert.equal((visibleNotices(s)[0] ?? { ids: [] }).text, TEXTS['remocoes-retidas'])
  const st2 = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st2, MODS, T0)
  st2.data.delete(V1)
  load(st2, MODS, T1)
  st2.data.set(V1, '{}')
  s = load(st2, MODS, T2)
  assert.equal((visibleNotices(s)[0] ?? { ids: [] }).text, TEXTS['remocoes-retidas-neutro'])
})

test('R25/Dec-25, Dec-45: falha-copia-v1 ausente com a v1 vazia, ausente ou não lida', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  st.fail.set = (k) => (k.includes('backup-v1') ? err('QuotaExceededError') : null)
  let s = load(st, MODS, T0)
  assert.deepEqual(types(s), ['falha-copia-v1'])
  st.data.set(V1, '{}')
  s = load(st, MODS, T1)
  assert.ok(!types(s).includes('falha-copia-v1'))
  st.data.set(V1, '{"alpha":"learning"}')
  st.fail.get = (k) => (k.includes('backup-v1') ? err('SecurityError') : null)
  s = load(st, MODS, T2)
  assert.ok(types(s).includes('falha-leitura-storage'))
  assert.ok(!types(s).includes('falha-copia-v1'))
})

test('R25: avisos só em memória fecham só na sessão', () => {
  const st = memStorage({ [V2]: '{"version":3}' })
  let s = load(st, MODS, T0)
  dismiss(s, 'versao-futura', (visibleNotices(s)[0] ?? { ids: [] }).ids, T0)
  assert.deepEqual(types(s), [])
  s = load(st, MODS, T1)
  assert.deepEqual(types(s), ['versao-futura'])
  assert.deepEqual(st.sets(), [])
})

test('R25: identidade dos avisos só em memória é {"type":"<tipo>"}', () => {
  const s = load(memStorage({ [V2]: '{"version":3}' }), MODS, T0)
  assert.deepEqual((visibleNotices(s)[0] ?? { ids: [] }).ids, [canonical({ type: 'versao-futura' })])
})

test('R15: a mesma entidade em dois módulos tem estados independentes; tópico local só no seu módulo', () => {
  const y1 = legacyModule('y1', [['alpha-y', 'demo:alpha']])
  const st = memStorage({ [V1]: '{"alpha":"mastered"}' })
  const s = load(st, [X1, y1], T0)
  setStatus(s, entryKeyOf(y1, 'alpha-y'), 'learning', T1)
  setStatus(s, entryKeyOf(X1, 'topo'), 'learning', T1)
  assert.deepEqual({ ...moduleView(s.env.entries, X1) }, { alpha: 'mastered', topo: 'learning' })
  assert.deepEqual({ ...moduleView(s.env.entries, y1) }, { 'alpha-y': 'learning' })
  assert.equal(counter(s.env.entries, X1), 2)
})

test('R16: resumo global só de entidades, módulos da aplicação e new sem registro', () => {
  const y1 = legacyModule('y1', [['alpha-y', 'demo:alpha']])
  const z1 = { key: 'z1', legacy: null, items: [{ displayId: 'demo:alpha', subject: 'demo:alpha', kind: 'entity' }] }
  const entries = { 'demo:alpha@x1': 'mastered', 'demo:alpha@y1': 'learning', 'x1/topo@x1': 'learning', 'demo:alpha@catalogo': 'mastered' }
  assert.deepEqual(globalSummary(entries, [X1, y1, z1], 'demo:alpha'), { new: ['z1'], learning: ['y1'], mastered: ['x1'] })
  assert.deepEqual(globalSummary(entries, [X1, y1], 'x1/topo'), { new: [], learning: [], mastered: [] })
  const sk = { key: 's1', legacy: null, items: [{ displayId: 'demo:alpha', subject: 'demo:alpha', kind: 'sketch' }] }
  assert.deepEqual(globalSummary({ 'demo:alpha@s1': 'mastered' }, [sk], 'demo:alpha'), { new: [], learning: [], mastered: [] })
})

test('P4: módulo sem legacyId usa o id exibido como sujeito; contador ignora registros desconhecidos', () => {
  const z1 = { key: 'z1', legacy: null, items: [{ displayId: 'demo:a', subject: 'demo:a', kind: 'entity' }] }
  const entries = { 'demo:a@z1': 'learning', 'demo:fundida@z1': 'mastered' }
  assert.deepEqual({ ...moduleView(entries, z1) }, { 'demo:a': 'learning' })
  assert.equal(counter(entries, z1), 1)
})

const SRC = fileURLToPath(new URL('../../../src/progress/', import.meta.url))
const files = readdirSync(SRC).filter((f) => f.endsWith('.ts'))
/** Código sem comentários (os comentários citam as decisões). */
const code = (f) => readFileSync(SRC + f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')

test('R17: src/progress/ sem aws, m01 nem namespace específico; não chama Date (R4)', () => {
  for (const f of files) {
    const t = code(f)
    assert.ok(!/aws/i.test(readFileSync(SRC + f, 'utf8')), `${f}: aws`)
    assert.ok(!/m01/i.test(readFileSync(SRC + f, 'utf8')), `${f}: m01`)
    assert.ok(!/\bDate\b/.test(t), `${f}: Date`)
    assert.ok(!/localStorage\.|window\./.test(t), `${f}: localStorage`)
  }
})

test('R21/Dec-95: nenhuma construção proibida; importações só de tipos com import type', () => {
  for (const f of files) {
    const t = code(f)
    assert.ok(!/\benum\s|\bnamespace\s|^\s*@\w+/m.test(t), `${f}: sintaxe`)
    assert.ok(!/constructor\s*\(\s*(public|private|protected|readonly)\s/.test(t), `${f}: propriedade de parâmetro`)
  }
  // a carga de cada módulo nas duas versões do Node acusa importação de tipo sem `type` (erro de ligação)
})
