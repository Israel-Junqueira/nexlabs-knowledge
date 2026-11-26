import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { loadTree } from '../src/load.mjs'
import { isNearName, normalizeAcronym, normalizeName } from '../src/normalize.mjs'
import { mutations, nonBlocking, pendingCases } from './cases.mjs'
import { BASE, REPO, baseTree, mutate, presentation, run } from './helpers.mjs'

const fmt = (r) => [...r.errors, ...r.pending].map((e) => `${e.code} ${e.file}: ${e.message}`).join('\n')

test('catálogo real (knowledge/) é válido', () => {
  const r = run(loadTree(join(REPO, 'knowledge')))
  assert.equal(r.errors.length + r.pending.length, 0, fmt(r))
})

test('A3.1 não contém dados do M01 no catálogo real', () => {
  const tree = loadTree(join(REPO, 'knowledge'))
  const dataFiles = Object.keys(tree).filter((p) => !p.startsWith('vocab/'))
  for (const p of dataFiles) {
    const v = tree[p]
    const items = v.universes ?? v.sources ?? v.relations ?? v.decisions ?? [...(v.issued ?? []), ...(v.retired ?? [])]
    assert.equal(items.length, 0, `${p} deveria estar vazio na A3.1`)
  }
  assert.deepEqual(dataFiles.sort(), ['decisions/homonyms.json', 'ids-ledger.json', 'relations/catalog.json', 'sources.json', 'universes.json'])
})

test('fixture base (domínio fictício fora da AWS) é válida', () => {
  const r = run(baseTree())
  assert.equal(r.errors.length + r.pending.length, 0, fmt(r))
})

test('vocabulário da fixture contém todo o vocabulário real', () => {
  const real = loadTree(join(REPO, 'knowledge'))
  const fx = loadTree(BASE)
  for (const p of Object.keys(real).filter((p) => p.startsWith('vocab/'))) {
    const listKey = Object.keys(real[p]).find((k) => Array.isArray(real[p][k]))
    if (listKey) for (const item of real[p][listKey]) assert.ok(fx[p][listKey].some((x) => JSON.stringify(x) === JSON.stringify(item)), `${p}: falta ${item.id} na fixture`)
    else assert.deepEqual(fx[p], real[p], p)
  }
})

for (const c of mutations) {
  test(`mutação recusada [${c.expect}]: ${c.name}`, () => {
    const r = run(mutate(baseTree(), c.ops))
    assert.ok(r.errors.some((e) => e.code === c.expect), `esperado ${c.expect}; obtido:\n${fmt(r) || '(nenhum erro)'}`)
    assert.equal(r.ok, false)
  })
}

for (const c of nonBlocking) {
  test(`não bloqueia: ${c.name}`, () => {
    const r = run(mutate(baseTree(), c.ops))
    assert.equal(r.errors.length + r.pending.length, 0, fmt(r))
  })
}

for (const c of pendingCases) {
  test(`pede decisão sem bloquear como erro: ${c.name}`, () => {
    const r = run(mutate(baseTree(), c.ops))
    assert.equal(r.errors.length, 0, fmt(r))
    assert.ok(r.pending.length > 0 && r.pending.every((p) => p.code === 'HOMONYM_PENDING'), fmt(r) || '(nenhuma pendência)')
  })
}

test('normalização de nomes e siglas', () => {
  assert.equal(normalizeName('Amazon Route 53'), 'route 53')
  assert.equal(normalizeName('AWS Global Accelerator'), 'global accelerator')
  assert.equal(normalizeName('Fermentação'), 'fermentacao')
  assert.equal(normalizeAcronym('g.a.'), 'GA')
  assert.ok(isNearName('local zone', 'local zones'))
  assert.ok(!isNearName('dns', 'dnz'), 'nomes curtos demais não são comparados')
  assert.ok(!isNearName('route 53', 'route 53'), 'iguais não contam como "parecidos"')
})

test('leitura dos ícones e diagramas do app cobre tudo o que o M01 usa hoje', () => {
  // Somente leitura do código atual do M01, para provar que a checagem de ícones e diagramas
  // não recusaria nada que a interface já desenha. Nenhum dado do M01 é migrado aqui.
  const nodes = readFileSync(join(REPO, 'src/content/aws-global-infra/nodes.ts'), 'utf8')
  const content = readFileSync(join(REPO, 'src/content/aws-global-infra/content.ts'), 'utf8')
  const used = new Set()
  for (const m of nodes.matchAll(/n\('[^']+',\s*'(?:[^'\\]|\\.)*',\s*'[a-z]+',\s*(?:'[^']*'|undefined),\s*'([^']+)'/g)) used.add(m[1])
  for (const m of nodes.matchAll(/icon:\s*'([^']+)'/g)) used.add(m[1])
  for (const m of content.matchAll(/icon:\s*'([^']+)'/g)) used.add(m[1])
  for (const m of content.matchAll(/\bi\('([^']+)'/g)) used.add(m[1])
  const diagrams = new Set([...content.matchAll(/diagram:\s*'([^']+)'/g)].map((m) => m[1]))
  assert.ok(used.size > 20, `poucos ícones encontrados (${used.size})`)
  assert.equal(diagrams.size, 20)
  const missingIcons = [...used].filter((i) => !presentation.icons.has(i))
  const missingDiagrams = [...diagrams].filter((d) => !presentation.diagrams.has(d))
  assert.deepEqual(missingIcons, [])
  assert.deepEqual(missingDiagrams, [])
})

test('linha de comando: código 0 válido, 1 com erro, 2 só com pendência', async () => {
  const { execFileSync } = await import('node:child_process')
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { dirname } = await import('node:path')
  const { mutations: muts, pendingCases: pend } = await import('./cases.mjs')
  const cli = join(REPO, 'tools/knowledge/src/cli.mjs')
  const write = (tree) => {
    const dir = mkdtempSync(join(tmpdir(), 'nx-knowledge-'))
    for (const [p, v] of Object.entries(tree)) {
      mkdirSync(dirname(join(dir, p)), { recursive: true })
      writeFileSync(join(dir, p), JSON.stringify(v, null, 2))
    }
    return dir
  }
  const code = (dir) => {
    try {
      execFileSync(process.execPath, [cli, dir, '--repo', REPO], { stdio: 'pipe' })
      return 0
    } catch (e) {
      return e.status
    }
  }
  const dirs = [BASE, write(mutate(baseTree(), muts.find((m) => m.expect === 'ID_RETIRED_REUSED').ops)), write(mutate(baseTree(), pend[0].ops))]
  try {
    assert.deepEqual(dirs.map(code), [0, 1, 2])
  } finally {
    for (const d of dirs.slice(1)) rmSync(d, { recursive: true, force: true })
  }
})
