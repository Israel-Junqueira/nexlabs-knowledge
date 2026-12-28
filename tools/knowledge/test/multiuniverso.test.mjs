// Missão 134.1 — registry orientado a dados e isolamento dos módulos não disponibilizados (catálogo fictício).
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildRegistry } from '../../../src/content/modules-core.ts'
import { PUBLISHED_MODULES } from '../../../src/content/published.ts'
import { isRuntimeFile } from '../../../src/knowledge/catalog-core.ts'
import { loadTree } from '../src/load.mjs'
import { validateTree } from '../src/validate.mjs'
import { BASE, baseProposal, makeCatalog, presentation, snapshot, TODAY, writeProposal } from './ingest-helpers.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const REPO = join(here, '../../..')
const runtime = (tree) => Object.fromEntries(Object.entries(tree).filter(([p]) => isRuntimeFile(p)))

test('contrato do adaptador: cada ausência é recusada no arquivo e no campo certos', () => {
  const base = loadTree(BASE)
  const pres = typeof presentation === 'function' ? presentation() : presentation
  assert.equal(validateTree(base, { presentation: pres }).ok, true)
  const dir = Object.keys(base).find((p) => p.endsWith('/module.json')).replace('module.json', '')
  const cases = [
    ['module.json', (v) => delete v.area, "'area'"],
    ['appearances.json', (v) => delete v.appearances[0].display.nodeKind, "'nodeKind'"],
    ['appearances.json', (v) => delete v.appearances[0].display, "'display'"],
    ['topics.json', (v) => delete v.topics[0].nodeKind, "'nodeKind'"],
  ]
  for (const [file, mutate, field] of cases) {
    const tree = structuredClone(base)
    mutate(tree[dir + file])
    const r = validateTree(tree, { presentation: pres })
    assert.equal(r.ok, false)
    assert.ok(r.errors.every((e) => e.code === 'SCHEMA' && e.file === dir + file), JSON.stringify(r.errors))
    assert.ok(r.errors.some((e) => e.message.includes(`must have required property ${field}`)), JSON.stringify(r.errors))
  }
})

test('build publicado disponibiliza só o M01 (um segundo módulo exige a A3.5 concluída e aprovada)', () => {
  assert.deepEqual([...PUBLISHED_MODULES], ['m01'])
})

test('catálogo real: seis universos, um módulo aberto, no universo certo', () => {
  const r = buildRegistry(runtime(loadTree(join(REPO, 'knowledge'))), PUBLISHED_MODULES)
  assert.equal(r.universes.length, 6)
  assert.deepEqual(r.modules.map((m) => [m.key, m.universeId]), [['m01', 'nx:universe/infra-global-aws']])
})

test('proposal-apply não disponibiliza módulo: o aplicado só abre se a chave for acrescentada no código', (t) => {
  const ctx = makeCatalog()
  t.after(() => rmSync(ctx.root, { recursive: true, force: true }))
  const code = snapshot(join(REPO, 'src/content'))
  const path = writeProposal(ctx.root, baseProposal(ctx.catalog))
  const kit = (...args) => {
    const r = spawnSync(process.execPath, [join(here, '../src/ingest/cli.mjs'), ...args, '--catalog', ctx.catalog, '--repo', REPO, '--date', TODAY, '--json'], { encoding: 'utf8' })
    assert.equal(r.status, 0, r.stdout + r.stderr)
    return JSON.parse(r.stdout)
  }
  const v = kit('proposal-validate', path)
  kit('proposal-approve', path, '--hash', v.proposalHash, '--statement', v.statementToApprove, '--by', 'teste')
  kit('proposal-apply', path, '--allow-non-git')
  assert.deepEqual(snapshot(join(REPO, 'src/content')), code, 'o apply não toca o código que decide o que abre')
  const tree = runtime(loadTree(ctx.catalog))
  // 'd01' faz o papel do módulo já publicado na fixture
  assert.deepEqual(buildRegistry(tree, ['d01']).modules.map((m) => m.key), ['d01'])
  // o mesmo catálogo, com a chave acrescentada, abre o módulo que o kit gerou
  const both = buildRegistry(tree, ['d01', 'd02'])
  assert.equal(both.modules[1].module.nodes.length, 6)
  assert.equal(both.modules[1].progress.items.length, 6)
})

test('todo verbo do vocabulário tem apresentação na interface', () => {
  const styles = readFileSync(join(REPO, 'src/graph/edges.tsx'), 'utf8')
  const table = styles.slice(styles.indexOf('VERB_STYLE'), styles.indexOf('export interface TreeEdgeData'))
  for (const { id } of loadTree(join(REPO, 'knowledge'))['vocab/relation-verbs.json'].verbs) {
    assert.match(table, new RegExp(`(^|\\s)'?${id}'?: \\{`, 'm'), id)
  }
})
