#!/usr/bin/env node
// A3.4 (4.1b.1) — Lê a fotografia de referência do M01 (somente leitura) e devolve os dados no
// mesmo formato de saída de read-legacy.mjs: { nodes, groups, relations, content, module }.
// Não lê src/content/ e nunca grava a fotografia.
// Uso: importar readReference() ou rodar como script (imprime o JSON na saída padrão).
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
export const REFERENCE = join(here, '../test/golden/m01-knowledge-module.json')

const REQUIRED = ['id', 'area', 'title', 'tagline', 'rootId', 'groups', 'nodes', 'relations', 'content']

export function readReference(path = REFERENCE) {
  // checkout do Windows pode trazer CRLF
  const ref = JSON.parse(readFileSync(path, 'utf8').replace(/\r\n/g, '\n'))
  const missing = REQUIRED.filter((k) => ref[k] === undefined)
  if (missing.length) throw new Error(`fotografia de referência incompleta (${path}): falta ${missing.join(', ')}`)
  return {
    nodes: ref.nodes,
    groups: ref.groups,
    relations: ref.relations,
    content: ref.content,
    module: { id: ref.id, title: ref.title, tagline: ref.tagline, rootId: ref.rootId, area: ref.area },
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.stdout.write(JSON.stringify(readReference()))
}
