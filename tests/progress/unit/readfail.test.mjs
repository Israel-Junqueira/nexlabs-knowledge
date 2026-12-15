// Terceira rodada de correções da 5.1a.
// Item 2 (decisão de 2026-12-14): avisos depois de uma exceção de leitura na carga e na carga refeita.
// Item 3: caminhos sem teste (Dec-48, memória na TR34, carga refeita, recuperação na W1, cópia de outra aba)
// e textos de remocoes-retidas-mapas e reducoes-retidas conferidos com a P23.
// Item 4: TR11/TR13, aviso da v2 em memória com a v2 apagada e validação das entradas da API.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { load, setStatus, dismiss } from '../../../src/progress/session.ts'
import { visibleNotices } from '../../../src/progress/notices.ts'
import { canonical, contentId } from '../../../src/progress/json.ts'
import { LIMIT } from '../../../src/progress/classify.ts'
import { memStorage, err, legacyModule, notice, T0, T1, T2, X1, v2, types, SPEC_TEXTS } from './helpers.mjs'

const V1 = 'nexlabs.progress.v1'
const V2 = 'nexlabs.progress.v2'
const MODS = [X1]
const B = 'demo:beta@x1'
const BAD = '{"version":2,"entries":{'
const corruptKey = (raw) => `nexlabs.progress.v2.corrupt.${contentId(raw)}`
const backupKey = (raw) => `nexlabs.progress.v2.backup-v1.${contentId(raw)}`
const isBackup = (k) => k.startsWith('nexlabs.progress.v2.backup-v1.')
const isCorrupt = (k) => k.startsWith('nexlabs.progress.v2.corrupt.')

/** Depois de uma tentativa de gravação numa chave que satisfaz `match`, a leitura dela lança exceção. */
function failReadBack(st, match, writeError = null) {
  let armed = false
  st.fail.set = (k) => {
    if (!match(k)) return null
    armed = true
    return writeError
  }
  st.fail.get = (k) => (armed && match(k) ? err('SecurityError') : null)
}

/** A n-ésima leitura de uma chave que satisfaz `match` lança exceção. */
function failNthRead(st, match, n) {
  let reads = 0
  st.fail.get = (k) => (match(k) && ++reads === n ? err('SecurityError') : null)
}

const memV2Id = (raw) => canonical({ contentId: contentId(raw), source: 'v2', type: 'dados-ilegiveis' })

// ------------------------------------------------------------------ item 2: carga

test('Item 2/carga: exceção na leitura de volta da cópia corrupt → v2 ilegível comprovada, aviso em memória; a carga seguinte confirma', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: BAD })
  failReadBack(st, isCorrupt)
  const s = load(st, MODS, T0)
  assert.deepEqual(types(s), ['falha-leitura-storage', 'dados-ilegiveis'])
  assert.deepEqual(notice(visibleNotices(s), 'dados-ilegiveis').ids, [memV2Id(BAD)])
  assert.deepEqual(st.sets(), [corruptKey(BAD)]) // nada depois da exceção (TR34, Dec-86)
  assert.equal(st.data.get(V2), BAD)
  assert.equal(s.env.entries['demo:alpha@x1'], 'learning') // migração da v1 em memória
  // recuperação: a próxima carga sem falha encontra a cópia, refaz a v2 e grava o aviso como item
  st.fail.get = () => null
  st.fail.set = () => null
  const s2 = load(st, MODS, T1)
  assert.deepEqual(types(s2), ['dados-ilegiveis'])
  assert.equal(v2(st).notices.filter((n) => n.type === 'dados-ilegiveis' && n.source === 'v2').length, 1)
})

test('Item 2/carga: exceção na W1 depois da cópia corrupt conferida → aviso da v2 e recuperação na visão', () => {
  const id = '{"seq":7,"type":"remocoes-retidas"}'
  const bad = '{"version":2,"dismissedNotices":[' + JSON.stringify(id) + '],"sync":{"seq":41},"x":1}'
  const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: bad })
  failNthRead(st, (k) => k === V2, 2) // L lê a v2; a W1 relê e lança
  const s = load(st, MODS, T0)
  assert.deepEqual(types(s), ['falha-leitura-storage', 'dados-ilegiveis'])
  assert.deepEqual(st.sets(), [corruptKey(bad), backupKey('{"alpha":"learning"}')]) // G1, G3; nada depois da W1
  assert.equal(s.env.sync.seq, 42) // recuperação de sync.seq (P11)
  assert.deepEqual(s.env.dismissedNotices, [id])
  assert.equal(s.env.notices.find((n) => n.type === 'dados-ilegiveis')?.contentId, contentId(bad))
})

test('Item 2/carga: cópia da v1 falha (G3) e a W1 lança → falha-copia-v1 comprovado aparece', () => {
  const raw = '{"alpha":"learning"}'
  const st = memStorage({ [V1]: raw })
  st.fail.set = (k) => (isBackup(k) ? err('QuotaExceededError') : null)
  failNthRead(st, (k) => k === V2, 2)
  const s = load(st, MODS, T0)
  assert.deepEqual(types(s), ['falha-leitura-storage', 'falha-copia-v1'])
  assert.equal(notice(visibleNotices(s), 'falha-copia-v1').text, SPEC_TEXTS['falha-copia-v1'])
  assert.equal(s.env.backup.status, 'failed')
  assert.equal(s.env.backup.reason, 'QuotaExceededError')
  assert.deepEqual(st.sets(), [backupKey(raw)])
})

test('Item 2/carga: gravação da cópia da v1 com exceção e leitura de volta com exceção → falha comprovada (TR11)', () => {
  const raw = '{"alpha":"learning"}'
  const st = memStorage({ [V1]: raw })
  failReadBack(st, isBackup, err('QuotaExceededError'))
  const s = load(st, MODS, T0)
  assert.deepEqual(types(s), ['falha-leitura-storage', 'falha-copia-v1'])
  assert.equal(s.env.backup.reason, 'QuotaExceededError')
  assert.deepEqual(st.sets(), [backupKey(raw)])
})

test('Item 2/carga: gravação da cópia sem exceção e leitura de volta com exceção → nada comprovado, sem falha-copia-v1', () => {
  const raw = '{"alpha":"learning"}'
  const st = memStorage({ [V1]: raw })
  failReadBack(st, isBackup)
  const s = load(st, MODS, T0)
  assert.deepEqual(types(s), ['falha-leitura-storage'])
  assert.notEqual(s.env.backup.status, 'failed')
  assert.deepEqual(st.sets(), [backupKey(raw)])
})

// ------------------------------------------------------------------ item 2: carga refeita (sessão)

/** Sessão com `falha-gravacao-v2` e `falha-copia-v1` visíveis e a carga na fila. */
function withCopyNotice() {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  st.fail.set = (k) => (isBackup(k) || k === V2 ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T0)
  assert.deepEqual(types(s), ['falha-gravacao-v2', 'falha-copia-v1'])
  assert.equal(s.queue[0]?.kind, 'load')
  st.fail.set = () => null
  st.log.length = 0
  return { st, s }
}

test('Item 2/TR34: falha-copia-v1 visível continua quando a cópia da carga refeita dá certo e a leitura de volta da W4 lança', () => {
  const { st, s } = withCopyNotice()
  failReadBack(st, (k) => k === V2)
  setStatus(s, B, 'learning', T1)
  assert.deepEqual(types(s), ['falha-leitura-storage', 'falha-copia-v1'])
  assert.equal(s.env.backup.status, 'failed') // a visão continua a da aba
  assert.equal(s.env.entries[B], 'learning')
  assert.deepEqual(st.sets(), [backupKey('{"alpha":"learning"}'), V2]) // sem W5 depois da exceção
})

test('Item 2/TR34: exceção na leitura de volta da W4 → a visão é a da aba com a operação, não a v2 relida', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  const s = load(st, MODS, T0)
  const other = v2(st)
  other.entries['demo:gamma@x1'] = 'mastered' // outra aba gravou
  st.data.set(V2, canonical(other))
  failReadBack(st, (k) => k === V2)
  setStatus(s, B, 'learning', T1)
  assert.deepEqual(types(s), ['falha-leitura-storage'])
  assert.equal(s.env.entries[B], 'learning')
  assert.equal(s.env.entries['demo:gamma@x1'], undefined)
  assert.equal(s.mode, 'read-fail')
})

test('Item 2/TR34: aviso novo comprovado na carga refeita (cópia da v1 falhou) aparece com falha-leitura-storage', () => {
  const st = memStorage({ [V1]: '{}' })
  st.fail.set = (k) => (k === V2 ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T0) // v1 vazia: cópia não necessária; v2 nunca gravada; a carga fica na fila
  assert.deepEqual(types(s), ['falha-gravacao-v2'])
  assert.equal(s.env.backup.status, 'not-needed')
  const raw2 = '{"alpha":"mastered"}'
  st.data.set(V1, raw2) // o build antigo mudou a v1
  let armed = false
  st.fail.set = (k) => (isBackup(k) ? err('QuotaExceededError') : (k === V2 && (armed = true) && null))
  st.fail.get = (k) => (armed && k === V2 ? err('SecurityError') : null)
  setStatus(s, B, 'learning', T1)
  assert.deepEqual(types(s), ['falha-leitura-storage', 'falha-copia-v1'])
  assert.equal(s.env.backup.status, 'failed')
  assert.equal(s.env.entries[B], 'learning')
  assert.equal(notice(visibleNotices(s), 'falha-copia-v1').ids.length, 1)
})

test('Item 2/TR9: com a cópia já feita na visão da aba, a falha de outra cópia na carga refeita não muda a visão', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  st.fail.set = (k) => (k === V2 ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T0)
  assert.equal(s.env.backup.status, 'done')
  st.data.set(V1, '{"alpha":"mastered"}')
  let armed = false
  st.fail.set = (k) => (isBackup(k) ? err('QuotaExceededError') : (k === V2 && (armed = true) && null))
  st.fail.get = (k) => (armed && k === V2 ? err('SecurityError') : null)
  setStatus(s, B, 'learning', T1)
  assert.deepEqual(types(s), ['falha-leitura-storage'])
  assert.equal(s.env.backup.status, 'done')
})

test('Item 2/TR34: v2 ilegível na W1 e exceção na leitura de volta da cópia corrupt → dados-ilegiveis em memória', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  const s = load(st, MODS, T0)
  st.data.set(V2, BAD)
  failReadBack(st, isCorrupt)
  st.log.length = 0
  setStatus(s, B, 'learning', T1)
  assert.deepEqual(types(s), ['falha-leitura-storage', 'dados-ilegiveis'])
  assert.deepEqual(notice(visibleNotices(s), 'dados-ilegiveis').ids, [memV2Id(BAD)])
  assert.deepEqual(st.sets(), [corruptKey(BAD)])
  assert.equal(st.data.get(V2), BAD)
})

test('Item 2/TR34: exceção na própria releitura da v2 (W1) → nenhum aviso de corrupção inventado', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  const s = load(st, MODS, T0)
  st.data.set(V2, BAD)
  st.fail.get = (k) => (k === V2 ? err('SecurityError') : null)
  st.log.length = 0
  setStatus(s, B, 'learning', T1)
  assert.deepEqual(types(s), ['falha-leitura-storage'])
  assert.deepEqual(st.sets(), [])
})

// ------------------------------------------------------------------ item 3: caminhos sem teste

test('Item 3/I-2, decisão de 2026-12-14: a W1 que acha uma v2 válida desmente o dados-ilegiveis da v2 em memória, mesmo com exceção depois', () => {
  const st0 = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st0, MODS, T0)
  const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: BAD })
  st.fail.set = (k) => (isCorrupt(k) ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T0)
  assert.deepEqual(types(s), ['falha-gravacao-v2', 'dados-ilegiveis'])
  st.data.set(V2, st0.data.get(V2)) // outra aba gravou uma v2 válida
  failReadBack(st, (k) => k === V2)
  setStatus(s, B, 'learning', T1)
  assert.deepEqual(types(s), ['falha-leitura-storage'])
})

/** v2 válida no limite, com `v1Raw` igual ao texto inicial, e a v1 trocada por `v1`. */
function atLimit(v1) {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st, MODS, T0)
  const env = v2(st)
  env.sync.seq = LIMIT
  st.data.set(V2, canonical(env))
  st.data.set(V1, v1)
  st.log.length = 0
  return st
}

test('Item 3/Dec-48: fechar o dados-ilegiveis da v1 que só existe em memória no limite vale só para a sessão', () => {
  const st = atLimit('{x')
  const s = load(st, MODS, T1)
  const n = notice(visibleNotices(s), 'dados-ilegiveis')
  assert.equal(n.ids.length, 1)
  assert.match(n.ids[0], /"source":"v1"/)
  const before = st.data.get(V2)
  st.log.length = 0
  assert.equal(dismiss(s, 'dados-ilegiveis', n.ids, T1), true)
  assert.ok(!types(s).includes('dados-ilegiveis'))
  assert.deepEqual(st.sets(), []) // nada gravado
  assert.equal(st.data.get(V2), before)
  const s2 = load(st, MODS, T2) // volta na próxima carga
  assert.ok(types(s2).includes('dados-ilegiveis'))
})

test('Item 3/TR16: a carga refeita descarta o dados-ilegiveis da v1 em memória de uma v1 que deixou de ser ilegível', () => {
  const st = atLimit('{x')
  st.fail.set = (k) => (k === V2 ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T1)
  assert.ok(types(s).includes('dados-ilegiveis'))
  assert.equal(s.queue[0]?.kind, 'load')
  st.fail.set = () => null
  st.data.set(V1, '{"alpha":"learning"}') // igual a v1Raw: nada a sincronizar
  setStatus(s, B, 'learning', T2)
  assert.ok(!types(s).includes('dados-ilegiveis'))
  assert.equal(v2(st).entries[B], 'learning')
})

test('Item 3/I-1: v2 que fica ilegível antes da W1 da carga → a recuperação dela vale (seq e identidades fechadas)', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  load(st, MODS, T0)
  st.data.set(V1, '{"alpha":"mastered"}')
  const id = '{"seq":7,"type":"remocoes-retidas"}'
  const bad = '{"version":2,"dismissedNotices":[' + JSON.stringify(id) + '],"sync":{"seq":41},"x":1}'
  const real = st.getItem.bind(st)
  let reads = 0
  st.getItem = (k) => {
    if (k === V2 && ++reads === 2) st.data.set(V2, bad) // depois de L, antes da W1
    return real(k)
  }
  load(st, MODS, T1)
  assert.equal(st.data.get(corruptKey(bad)), bad)
  assert.equal(v2(st).sync.seq, 42)
  assert.deepEqual(v2(st).dismissedNotices, [id])
})

// ------------------------------------------------------------------ item 3: textos ainda não vistos pela sessão

test('Item 3/R25: remocoes-retidas-mapas e reducoes-retidas na sessão, com os textos da P23', () => {
  const st = memStorage({ [V1]: '{"alpha":"mastered","beta":"learning"}' })
  load(st, MODS, T0)
  const y1 = legacyModule('y1', [['alpha', 'demo:outro']])
  let s = load(st, [X1, y1], T1) // alpha passa a ser ambígua (TR33)
  assert.deepEqual(types(s), ['remocoes-retidas-mapas'])
  assert.equal(visibleNotices(s)[0]?.text, SPEC_TEXTS['remocoes-retidas-mapas'])

  const st2 = memStorage({ [V1]: '{"alpha":"mastered"}' })
  load(st2, MODS, T0)
  st2.data.delete(V1)
  load(st2, MODS, T1)
  st2.data.set(V1, '{"alpha":"learning"}') // redução numa descontinuidade (Dec-34)
  s = load(st2, MODS, T2)
  assert.deepEqual(types(s), ['reducoes-retidas'])
  assert.equal(visibleNotices(s)[0]?.text, SPEC_TEXTS['reducoes-retidas'])
})

// ------------------------------------------------------------------ item 4

test('Item 4/TR11, TR13: gravação da cópia com exceção e o texto encontrado na leitura de volta → failed; TR10 na carga seguinte', () => {
  const raw = '{"alpha":"learning"}'
  const k = backupKey(raw)
  const st = memStorage({ [V1]: raw, [`${k}-2`]: 'outro', [`${k}-3`]: 'outro' })
  st.fail.set = (key, v) => {
    if (key !== k) return null
    st.data.set(key, v) // outra aba gravou o mesmo texto
    return err('QuotaExceededError')
  }
  const s = load(st, MODS, T0)
  assert.equal(v2(st).backup.status, 'failed')
  assert.equal(v2(st).backup.reason, 'QuotaExceededError')
  assert.deepEqual(types(s), ['falha-copia-v1'])
  // uma das chaves tem o texto: não é o caso das três chaves sem o texto (Dec-36)
  assert.equal(notice(visibleNotices(s), 'falha-copia-v1').text, SPEC_TEXTS['falha-copia-v1'])
  st.fail.set = () => null
  const s2 = load(st, MODS, T1)
  assert.equal(v2(st).backup.status, 'done')
  assert.equal(v2(st).backup.key, k)
  assert.deepEqual(types(s2), [])
})

test('Item 4/TR15 → TR4: no modo só memória, a v2 ilegível apagada fora do app → o aviso em memória some', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}', [V2]: BAD })
  st.fail.set = (k) => (isCorrupt(k) ? err('QuotaExceededError') : null)
  const s = load(st, MODS, T0)
  assert.deepEqual(types(s), ['falha-gravacao-v2', 'dados-ilegiveis'])
  st.data.delete(V2)
  st.fail.set = () => null
  setStatus(s, B, 'learning', T1)
  assert.deepEqual(types(s), [])
  assert.equal(v2(st).entries[B], 'learning')
  assert.equal([...st.data.keys()].filter(isCorrupt).length, 0)
})

test('Item 4: chave, valor ou horário inválido é recusado sem mudar a sessão; operações válidas seguem gravando', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  const s = load(st, MODS, T0)
  st.log.length = 0
  const before = canonical(s.env)
  for (const [k, v, t] of [
    ['sem-arroba', 'mastered', T1],
    ['a@b@c', 'mastered', T1],
    ['@x1', 'mastered', T1],
    [B, 'feito', T1],
    [B, 'mastered', 'ontem'],
    [B, 'mastered', '2026-12-21T09:00:00Z'],
  ]) {
    assert.equal(setStatus(s, k, v, t), false, `${k} ${v} ${t}`)
  }
  assert.deepEqual(st.sets(), [])
  assert.deepEqual(s.queue, [])
  assert.equal(canonical(s.env), before)
  assert.deepEqual(types(s), [])
  assert.equal(setStatus(s, B, 'mastered', T1), true)
  assert.equal(v2(st).entries[B], 'mastered')
  assert.deepEqual(types(s), [])
})

test('Item 4: fechamento com tipo, horário ou identidade inválida é recusado; um válido segue', () => {
  const st = memStorage({ [V1]: '{x' })
  const s = load(st, MODS, T0)
  const n = notice(visibleNotices(s), 'dados-ilegiveis')
  st.log.length = 0
  assert.equal(dismiss(s, 'outro-tipo', n.ids, T1), false)
  assert.equal(dismiss(s, 'dados-ilegiveis', n.ids, 'agora'), false)
  assert.equal(dismiss(s, 'dados-ilegiveis', ['qualquer'], T1), false)
  assert.equal(dismiss(s, 'remocoes-retidas', n.ids, T1), false) // identidade de outro tipo
  assert.equal(dismiss(s, 'dados-ilegiveis', [n.ids[0] + ' '], T1), false) // não canônica
  assert.deepEqual(st.sets(), [])
  assert.deepEqual(s.queue, [])
  assert.deepEqual(types(s), ['dados-ilegiveis'])
  assert.equal(dismiss(s, 'dados-ilegiveis', n.ids, T1), true)
  assert.deepEqual(types(s), [])
  assert.deepEqual(v2(st).dismissedNotices, n.ids)
})

test('Item 4: horário inválido na carga → TypeError antes de qualquer leitura ou gravação', () => {
  const st = memStorage({ [V1]: '{"alpha":"learning"}' })
  assert.throws(() => load(st, MODS, 'hoje'), TypeError)
  assert.deepEqual(st.log, [])
})
