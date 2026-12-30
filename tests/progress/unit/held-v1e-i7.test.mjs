// A3.5.1b, I7 (Rodada 1 da Onda 2): casos que só os mutantes direcionados da família `held-v1e.` (tests/progress/mutants.mjs,
// prefixo `held-v1e:`) tornam necessários. Arquivo novo: não altera os testes de I3, I4 e I5 (`held.test.mjs`, `special-values.test.mjs`).
//
// Lacuna que o mutante "chave da família antiga conta como a cópia" revelou: nenhum teste cobria, ao mesmo tempo, (a) a chave
// nova com valor legível por `getItem`, (b) o nome exato NÃO enumerado e (c) a chave da família antiga `held-v1.<texto>` enumerada.
// Nessa combinação a F14 (passos 1 a 3) manda reler os nomes (segunda enumeração) e dar a divergência; uma implementação que
// tome a chave antiga como a cópia pularia a releitura.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { load } from '../../../src/progress/session.ts'
import { canonical } from '../../../src/progress/json.ts'
import { LIMIT } from '../../../src/progress/classify.ts'
import { memStorage, T0, T1, X1, v2, types } from './helpers.mjs'

const MODS = [X1]
const V1 = 'nexlabs.progress.v1'
const V2 = 'nexlabs.progress.v2'
const HELD = 'nexlabs.progress.v2.held-v1e.'
const HELD_OLD = 'nexlabs.progress.v2.held-v1.'
const BASE = '{"alpha":"learning"}'
const EFFECT = '{"alpha":"mastered"}'
/** Nome esperado, escrito sem o codificador de produção (as aspas e as letras desse texto são literais). */
const nameFor = (text) => HELD + text
const lengthReads = (st) => st.log.filter((l) => l[0] === 'length').length

function atLimit(v1) {
  const st = memStorage({ [V1]: BASE })
  load(st, MODS, T0)
  const env = v2(st)
  env.sync.seq = LIMIT
  st.data.set(V2, canonical(env))
  st.data.set(V1, v1)
  st.log.length = 0
  return st
}

test('I7: chave antiga enumerada não é a cópia: com a chave nova legível e fora da enumeração, os nomes são relidos e nada é gravado', () => {
  const st = atLimit(EFFECT)
  const oldKey = HELD_OLD + EFFECT
  st.data.set(oldKey, 'valor de outro programa')
  st.data.set(nameFor(EFFECT), '') // a chave nova existe e `getItem` a devolve...
  st.keyName = (n) => (n === nameFor(EFFECT) ? n + '\u0000' : n) // ...mas a enumeração não traz o nome exato
  const s = load(st, MODS, T1)
  assert.equal(lengthReads(st), 2, 'passo 1 e releitura do passo 3: duas enumerações (a chave antiga não encerra a conferência)')
  assert.deepEqual(st.sets().filter((k) => k.startsWith(HELD)), [], 'nenhuma gravação na família nova')
  assert.equal(st.data.get(oldKey), 'valor de outro programa', 'a chave antiga continua intacta')
  assert.deepEqual(types(s), ['limite-sequencia'], 'divergência de nome: sem falha-preservacao-v1 (Dec-67, Dec-69)')
})

test('I7, controle: sem a chave antiga a mesma combinação também relê os nomes (o caso acima prova a regra, não o acaso)', () => {
  const st = atLimit(EFFECT)
  st.data.set(nameFor(EFFECT), '')
  st.keyName = (n) => (n === nameFor(EFFECT) ? n + '\u0000' : n)
  const s = load(st, MODS, T1)
  assert.equal(lengthReads(st), 2)
  assert.deepEqual(st.sets().filter((k) => k.startsWith(HELD)), [])
  assert.deepEqual(types(s), ['limite-sequencia'])
})
