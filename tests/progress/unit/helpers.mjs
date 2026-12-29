// Auxiliares dos testes de unidade do progresso (A3.5, 5.1a).
// Armazenamento simulado com espião, falhas programadas e "parada" depois de uma gravação (seção 13).
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { visibleNotices } from '../../../src/progress/notices.ts'

export const T0 = '2026-12-20T10:00:00.000Z'
export const T1 = '2026-12-21T09:00:00.000Z'
export const T2 = '2026-12-22T09:00:00.000Z'
export const T3 = '2026-12-23T09:00:00.000Z'


/** R3: tentativas de gravação na v1 em todo o processo. Qualquer uma faz o arquivo de teste falhar. */
export const v1WriteAttempts = []
process.on('exit', () => {
  if (v1WriteAttempts.length > 0) {
    console.error(`R3: ${v1WriteAttempts.length} tentativa(s) de gravação na v1\n${v1WriteAttempts[0]}`)
    process.exitCode = 1
  }
})

/**
 * Armazenamento em memória com espião. `fail.set(key, value)` → erro a lançar (ou null); `fail.get(key)` idem;
 * `fail.names()` para `length`/`key(i)`. Parada simulada (aba fechada): com `snapAt = n`, `snap` guarda o
 * armazenamento como estava logo depois da n-ésima gravação.
 */
export function memStorage(init = {}) {
  const data = new Map(Object.entries(init))
  const log = []
  const s = {
    data,
    log,
    fail: { set: () => null, get: () => null, names: () => null },
    snapAt: 0,
    snap: null,
    writes: 0,
    /** Para simular outra aba escrevendo entre a gravação e a leitura de volta. */
    afterSet: null,
    /** Para simular um texto divergente na leitura de volta. */
    mangle: null,
    /** Para simular um nome devolvido por `key(i)` diferente do gravado (F14, passos 3 e 5). */
    keyName: null,
    getItem(k) {
      const e = s.fail.get(k)
      log.push(['get', k])
      if (e) throw e
      return data.has(k) ? data.get(k) : null
    },
    setItem(k, v) {
      log.push(['set', k])
      // R3: toda tentativa de gravação na v1 é registrada antes de qualquer exceção, e o processo de teste falha
      // no fim mesmo que o código engula a exceção (ver `v1WriteAttempts`).
      if (k === 'nexlabs.progress.v1') {
        v1WriteAttempts.push(new Error('gravação na v1').stack)
        throw new Error('gravação na v1')
      }
      const e = s.fail.set(k, v)
      if (e) throw e
      data.set(k, s.mangle ? s.mangle(k, v) : v)
      if (s.afterSet) s.afterSet(k, v)
      s.writes++
      if (s.writes === s.snapAt) s.snap = Object.fromEntries(data)
    },
    key(i) {
      const e = s.fail.names()
      log.push(['key', i])
      if (e) throw e
      const n = [...data.keys()][i] ?? null
      return n !== null && s.keyName ? s.keyName(n) : n
    },
    get length() {
      const e = s.fail.names()
      log.push(['length'])
      if (e) throw e
      return data.size
    },
    /** Houve leitura dos nomes (`length` ou `key`)? */
    namesRead() {
      return log.some((l) => l[0] === 'length' || l[0] === 'key')
    },
    sets() {
      return log.filter((l) => l[0] === 'set').map((l) => l[1])
    },
    snapshot() {
      return Object.fromEntries([...data.entries()].sort())
    },
    removeItem(k) {
      log.push(['remove', k])
      v1WriteAttempts.push(new Error('removeItem não pode ser usado').stack)
      throw new Error('removeItem não pode ser usado')
    },
    clear() {
      log.push(['clear'])
      v1WriteAttempts.push(new Error('clear não pode ser usado').stack)
      throw new Error('clear não pode ser usado')
    },
  }
  return s
}

export function err(name) {
  const e = new Error(name)
  e.name = name
  return e
}

/** Módulo fictício com `legacyId` (namespace `demo`). */
export function legacyModule(key, pairs, extraItems = []) {
  return {
    key,
    legacy: pairs.map(([legacyKey, target]) => ({ legacyKey, target })),
    items: [
      ...pairs.map(([legacyKey, target]) => ({ displayId: legacyKey, subject: target, kind: target.includes(':') ? 'entity' : 'topic' })),
      ...extraItems,
    ],
  }
}

/** Módulos fictícios padrão: `x1` (com legacyId) e `x2` (sem legacyId). */
export const X1 = legacyModule('x1', [
  ['alpha', 'demo:alpha'],
  ['beta', 'demo:beta'],
  ['gamma', 'demo:gamma'],
  ['topo', 'x1/topo'],
])

/** O M01 real, lido do catálogo, só nos testes (P6). */
export function m01() {
  const dir = fileURLToPath(new URL('../../../knowledge/modules/m01-infra-global/', import.meta.url))
  const legacy = JSON.parse(readFileSync(dir + 'legacy-ids.json', 'utf8'))
  return {
    module: {
      key: legacy.module,
      legacy: legacy.entries.map((e) => ({ legacyKey: e.legacyKey, target: e.target })),
      items: legacy.entries.map((e) => ({ displayId: e.legacyKey, subject: e.target, kind: e.class })),
    },
    entries: legacy.entries,
  }
}

/**
 * O catálogo no formato do adaptador ({ caminho relativo a knowledge/: JSON }), só com o que o app lê em tempo de
 * execução (modules/, entities/ e relations/catalog.json). Só nos testes (P6).
 */
export function loadCatalog() {
  const root = fileURLToPath(new URL('../../../knowledge/', import.meta.url))
  const out = {}
  const walk = (rel) => {
    for (const d of readdirSync(root + rel, { withFileTypes: true })) {
      const p = rel + d.name
      if (d.isDirectory()) walk(p + '/')
      else if (p.endsWith('.json')) out[p] = JSON.parse(readFileSync(root + p, 'utf8'))
    }
  }
  walk('modules/')
  walk('entities/')
  out['relations/catalog.json'] = JSON.parse(readFileSync(root + 'relations/catalog.json', 'utf8'))
  return out
}

export const v2 = (s) => JSON.parse(s.data.get('nexlabs.progress.v2'))

/**
 * Aviso visível de um tipo, ou um aviso vazio quando falta, para que a ausência apareça como falha de asserção
 * (e nunca como erro de execução no próprio teste).
 */
export function notice(visible, type) {
  return visible.find((n) => n.type === type) ?? { type: null, text: undefined, ids: [] }
}

/**
 * R25: os textos aprovados lidos da tabela da P23 da especificação (docs/a3/a3-5-plano.md), por tipo, e não das
 * constantes do código. Cada linha da tabela começa pelo tipo; o primeiro texto entre aspas depois de um rótulo em
 * negrito é o do tipo; o segundo é a variante: `falha-copia-v1` sem chave livre (Dec-36) e `remocoes-retidas` com
 * causa indeterminada (Dec-42).
 */
export const SPEC_TEXTS = (() => {
  const plan = readFileSync(fileURLToPath(new URL('../../../docs/a3/a3-5-plano.md', import.meta.url)), 'utf8').split('\n')
  const head = plan.findIndex((l) => l.startsWith('| Tipo | Quando | Texto |'))
  const out = {}
  for (let i = head + 2; plan[i]?.startsWith('| `'); i++) {
    const cells = plan[i].split(' | ')
    const type = /^\| `([a-z0-9-]+)`/.exec(plan[i])[1]
    const found = [...cells[2].matchAll(/\*\*([^*]+)\*\*[^"]*?"([^"]{40,})"/g)]
    out[type] = found[0][2]
    if (type === 'falha-copia-v1') {
      assert.match(found[1][1], /Dec-36/)
      out['falha-copia-v1-sem-chave'] = found[1][2]
    }
    if (type === 'remocoes-retidas') {
      assert.match(found[1][1], /Dec-42/)
      out['remocoes-retidas-neutro'] = found[1][2]
    }
  }
  return out
})()

const VARIANTS = {
  'falha-copia-v1': ['falha-copia-v1', 'falha-copia-v1-sem-chave'],
  'remocoes-retidas': ['remocoes-retidas', 'remocoes-retidas-neutro'],
}

/**
 * Tipos dos avisos visíveis. R25: em toda chamada, o texto de cada aviso visível é conferido com o texto do seu
 * tipo na especificação (a variante certa é conferida nos testes de cada uma).
 */
export function types(s) {
  const visible = visibleNotices(s)
  for (const n of visible) {
    const allowed = (VARIANTS[n.type] ?? [n.type]).map((k) => SPEC_TEXTS[k])
    assert.ok(allowed.includes(n.text), `R25: texto de ${n.type} diferente do aprovado na P23`)
  }
  return visible.map((n) => n.type)
}
