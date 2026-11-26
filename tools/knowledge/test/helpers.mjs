// Utilidades dos testes: carrega a fixture base e aplica mutações descritas em JSON.
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadTree } from '../src/load.mjs'
import { loadPresentation } from '../src/presentation.mjs'
import { validateTree } from '../src/validate.mjs'

const here = dirname(fileURLToPath(import.meta.url))
export const REPO = join(here, '../../..')
export const BASE = join(here, 'fixtures/base')
export const presentation = loadPresentation(REPO)

const clone = (v) => structuredClone(v)

function at(obj, path) {
  let cur = obj
  for (const k of path) {
    if (cur === undefined) throw new Error(`caminho inexistente: ${JSON.stringify(path)}`)
    cur = typeof k === 'object' ? cur.find((x) => Object.entries(k).every(([kk, vv]) => x[kk] === vv)) : cur[k]
  }
  if (cur === undefined) throw new Error(`caminho inexistente: ${JSON.stringify(path)}`)
  return cur
}

/**
 * Operações:
 *  { op: 'set', file, path, value }   path: chaves, índices ou seletores {campo: valor} em listas
 *  { op: 'delete', file, path }
 *  { op: 'push', file, path, value }
 *  { op: 'addFile', file, value } / { op: 'removeFile', file }
 */
export function mutate(tree, ops) {
  const t = clone(tree)
  for (const o of ops) {
    if (o.op === 'addFile') { t[o.file] = clone(o.value); continue }
    if (o.op === 'removeFile') { if (!(o.file in t)) throw new Error(`arquivo inexistente: ${o.file}`); delete t[o.file]; continue }
    if (!(o.file in t)) throw new Error(`arquivo inexistente: ${o.file}`)
    const parent = at(t[o.file], o.path.slice(0, -1))
    let last = o.path.at(-1)
    if (typeof last === 'object') last = parent.indexOf(at(parent, [last]))
    if (o.op === 'set') parent[last] = clone(o.value)
    else if (o.op === 'delete') Array.isArray(parent) ? parent.splice(last, 1) : delete parent[last]
    else if (o.op === 'push') parent[last].push(clone(o.value))
    else throw new Error(`operação desconhecida: ${o.op}`)
  }
  return t
}

export const baseTree = () => loadTree(BASE)
export const run = (tree) => validateTree(tree, { presentation })
