#!/usr/bin/env node
// A3.3 — Gera a fotografia de referência do KnowledgeModule do M01 a partir do código antigo
// (src/content/aws-global-infra, somente leitura) e grava o SHA-256 dela.
// Só roda quando chamado de propósito (npm run snapshot:m01 -- --force); os testes nunca regeneram.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const GOLDEN = join(here, '../test/golden/m01-knowledge-module.json')

function tsFlag() {
  const [major, minor] = process.versions.node.split('.').map(Number)
  return major < 23 || (major === 23 && minor < 6) ? ['--experimental-strip-types', '--no-warnings'] : []
}

if (existsSync(GOLDEN) && !process.argv.includes('--force')) {
  console.error('A fotografia já existe e é fixa. Para substituir de propósito: npm run snapshot:m01 -- --force')
  process.exit(1)
}
const out = spawnSync(process.execPath, [...tsFlag(), join(here, 'read-legacy.mjs')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
if (out.status !== 0) throw new Error(`falha ao ler o M01: ${out.stderr}`)
const legacy = JSON.parse(out.stdout)
// Mesmo formato e mesma ordem de campos do KnowledgeModule em src/content/aws-global-infra/index.ts.
const snapshot = {
  id: legacy.module.id,
  area: legacy.module.area,
  title: legacy.module.title,
  tagline: legacy.module.tagline,
  rootId: legacy.module.rootId,
  groups: legacy.groups,
  nodes: legacy.nodes,
  relations: legacy.relations,
  content: legacy.content,
}
const text = `${JSON.stringify(snapshot, null, 2)}\n`
writeFileSync(GOLDEN, text)
const sha = createHash('sha256').update(text).digest('hex')
writeFileSync(`${GOLDEN}.sha256`, `${sha}  m01-knowledge-module.json\n`)
console.log(`Fotografia gravada: ${GOLDEN}\nSHA-256: ${sha}`)
