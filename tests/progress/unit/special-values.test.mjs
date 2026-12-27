// I5 (14.67; Missão 126, opção B): preservação literal de valores especiais nas cópias `backup-v1` e `corrupt`.
// Armazenamento simulado; nenhuma chave `held`; nenhum navegador real (a preservação nos motores é da I8).
//
// Origem dos valores: `scripts/m39-valores.mjs` da evidência da Missão 39 (`A3.5.1b-valores-m39`), cujo
// SHA-256 conferido na execução da I5 é 3b1e2cd1f69ccaaf13f02bdc2d2c3b050ef74bcc95509c815072aa0d79f63625.
// Os valores abaixo são cópia literal (sem importar o módulo original nem alterar a evidência).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { load } from '../../../src/progress/session.ts'
import { memStorage, T0, X1 } from './helpers.mjs'

const MODS = [X1]
const V1 = 'nexlabs.progress.v1'
const V2 = 'nexlabs.progress.v2'
const BACKUP = 'nexlabs.progress.v2.backup-v1.'
const CORRUPT = 'nexlabs.progress.v2.corrupt.'

const JSON_REP = '{"route53":"mastered","cloudfront":"learning","x\ud800y":"learning","z\uffff":"mastered","v":"\udc00"}'
const CASOS = [
  ['V01', 'U+FFFF no meio', 'a\uffffb'],
  ['V02', 'U+D800 isolado', '\ud800'],
  ['V03', 'U+DC00 isolado', '\udc00'],
  ['V04', 'U+DC00 seguido de U+D800', '\udc00\ud800'],
  ['V05', 'ASCII + substituto isolado', 'abc\ud800def'],
  ['V06', 'U+FFFD (controle)', 'a\ufffdb'],
  ['V07', 'U+0000 no meio (controle)', 'a\u0000b'],
  ['V08', 'pares substitutos válidos', 'a\ud83d\ude00b\ud800\udc00c\udbff\udfff'],
  ['V09', 'JSON representativo com U+FFFF e substitutos isolados literais', JSON_REP],
  ['V10', 'JSON representativo escapado (JSON.stringify, controle)', JSON.stringify({ route53: 'mastered', 'x\ud800y': 'learning', 'z\uffff': 'mastered', v: '\udc00' })],
  ['V11', 'valor longo (100000 unidades ASCII + substituto isolado no fim)', 'x'.repeat(100000) + '\ud800'],
  ['C01', 'controle ASCII curto', 'abc'],
  ['C02', 'controle ASCII JSON', '{"route53":"mastered","cloudfront":"learning"}'],
  ['C03', 'controle ASCII vazio', ''],
]

// Montagem por concatenação, nunca `JSON.stringify` (que reescreveria unidades isoladas).
const VERBATIM = new Set(['V09', 'V10', 'C02']) // já são textos JSON completos
const asV1 = (id, value) => (VERBATIM.has(id) ? value : '{"alpha":"learning","zz":"' + value + '"}')
const asBadV2 = (value) => '{"version":2,"x":"' + value // truncada: sempre ilegível
const BACKUP_CASES = CASOS.filter(([id]) => id !== 'V07') // o NUL literal tornaria o JSON da v1 ilegível

/** FNV-1a de referência sobre os bytes UTF-8, independente do produto (como em base.test.mjs). */
function fnvRef(text) {
  let h = 2166136261n
  for (const b of Buffer.from(text, 'utf8')) {
    h ^= BigInt(b)
    h = (h * 16777619n) % 4294967296n
  }
  return h.toString(16).padStart(8, '0')
}

const reopen = (st) => memStorage(Object.fromEntries(st.data))
const keysOf = (st, prefix) => [...st.data.keys()].filter((k) => k.startsWith(prefix))
const sameUnits = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a.charCodeAt(i) !== b.charCodeAt(i)) return false
  return true
}
/** Verificação de preservação usada nos casos e no controle negativo: uma única chave com o prefixo, valor igual ao original. */
const preserved = (st, prefix, raw) => {
  const ks = keysOf(st, prefix)
  return ks.length === 1 && st.data.get(ks[0]) === raw && sameUnits(st.data.get(ks[0]), raw)
}

for (const [id, label, value] of BACKUP_CASES) {
  test(`I5 backup-v1 ${id} (${label}): a cópia guarda o texto original da v1, igual unidade a unidade`, () => {
    const raw = asV1(id, value)
    const st = memStorage({ [V1]: raw })
    load(st, MODS, T0)
    assert.ok(preserved(st, BACKUP, raw), 'uma chave backup-v1 com o texto original')
    const [key] = keysOf(st, BACKUP)
    assert.equal(key, BACKUP + fnvRef(raw), 'identificador sobre os bytes UTF-8, calculado de forma independente')
    assert.equal(st.data.get(V1), raw, 'v1 intacta')
    const reopened = reopen(st)
    assert.equal(reopened.getItem(key), raw, 'mesmo texto depois de reabrir')
    assert.equal(reopened.getItem(V1), raw)
  })
}

for (const [id, label, value] of CASOS) {
  test(`I5 corrupt ${id} (${label}): a cópia guarda o texto original da v2 ilegível, igual unidade a unidade`, () => {
    const raw = asBadV2(value)
    const st = memStorage({ [V2]: raw })
    load(st, MODS, T0)
    assert.ok(preserved(st, CORRUPT, raw), 'uma chave corrupt com o texto original')
    const [key] = keysOf(st, CORRUPT)
    assert.equal(key, CORRUPT + fnvRef(raw))
    const reopened = reopen(st)
    assert.equal(reopened.getItem(key), raw, 'mesmo texto depois de reabrir')
  })
}

test('I5 controle negativo: unidade isolada trocada por U+FFFD na gravação é detectada pela verificação', () => {
  const swap = (v) => v.replace(/[\ud800-\udfff]/g, '\ufffd') // por unidade, sem /u
  for (const id of ['V02', 'V03', 'V04', 'V05']) {
    const value = CASOS.find((c) => c[0] === id)[2]
    // backup-v1
    const raw = asV1(id, value)
    const st = memStorage({ [V1]: raw })
    st.mangle = (k, v) => (k.startsWith(BACKUP) ? swap(v) : v)
    load(st, MODS, T0)
    assert.equal(preserved(st, BACKUP, raw), false, `${id} backup-v1: alteração não detectada`)
    // corrupt
    const bad = asBadV2(value)
    const st2 = memStorage({ [V2]: bad })
    st2.mangle = (k, v) => (k.startsWith(CORRUPT) ? swap(v) : v)
    load(st2, MODS, T0)
    assert.equal(preserved(st2, CORRUPT, bad), false, `${id} corrupt: alteração não detectada`)
  }
  // controle positivo da própria verificação: sem alteração, a verificação aceita
  const raw = asV1('V02', '\ud800')
  const ok = memStorage({ [V1]: raw })
  load(ok, MODS, T0)
  assert.equal(preserved(ok, BACKUP, raw), true)
})

// ------------------------------------------------------------------ colisão de contentId (caracterização, exploratório)
// O contentId usa os bytes UTF-8 (N13); o TextEncoder troca unidade isolada por U+FFFD. A Dec-32, a Dec-51 e o R13 (c)
// determinam, para textos diferentes com o mesmo identificador, nunca sobrescrever e usar outra chave. Este caso NÃO exige
// um sufixo específico: registra as chaves observadas e confere só as invariantes aprovadas.
const wrap = (v) => asV1('x', v)
const PARES = [
  ['V02 × V06 como definidos (esperado: identificadores diferentes)', '\ud800', 'a\ufffdb'],
  ['V02 × U+FFFD sozinho', '\ud800', '\ufffd'],
  ['V06 × equivalente com unidade isolada', 'a\ud800b', 'a\ufffdb'],
  ['V05 × equivalente com U+FFFD', 'abc\ud800def', 'abc\ufffddef'],
]

for (const [label, va, vb] of PARES) {
  for (const [path, mk, prefix, seed] of [
    ['backup-v1', (v) => ({ [V1]: wrap(v) }), BACKUP, (v) => wrap(v)],
    ['corrupt', (v) => ({ [V2]: asBadV2(v) }), CORRUPT, (v) => asBadV2(v)],
  ]) {
    test(`I5 colisão (${path}): ${label}`, () => {
      const a = seed(va)
      const b = seed(vb)
      assert.notEqual(a, b)
      const idA = fnvRef(a)
      const idB = fnvRef(b)
      if (idA !== idB) {
        console.log(`[colisão ${path}] ${label}: premissa NÃO aplicável (identificadores ${idA} e ${idB} diferem)`)
        return
      }
      // a cópia do texto A já existe na chave do identificador; o texto B tem o mesmo identificador
      const occupied = prefix + idA
      const st = memStorage({ ...mk(vb), [occupied]: a })
      load(st, MODS, T0)
      const vals = keysOf(st, prefix).map((k) => [k, st.data.get(k)])
      console.log(`[colisão ${path}] ${label}: identificador ${idA}; chaves observadas: ${JSON.stringify(vals.map(([k]) => k.slice(prefix.length)))}`)
      assert.equal(st.data.get(occupied), a, 'chave ocupada não sobrescrita')
      assert.ok(vals.some(([, v]) => v === b && sameUnits(v, b)), 'o texto B ficou recuperável, igual ao original')
      assert.ok(vals.some(([, v]) => v === a && sameUnits(v, a)), 'o texto A continua recuperável')
      const keysB = vals.filter(([, v]) => v === b).map(([k]) => k)
      assert.ok(keysB.every((k) => k !== occupied), 'B não ocupou a chave de A')
    })
  }
}
