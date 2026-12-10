// A3.4 — Carregador da aplicação (src/knowledge/catalog-core.ts + catalog.ts): critério C2 do plano
// (docs/a3/a3-4-plano.md). Prova, pelo mesmo caminho que a aplicação usa em tempo de execução, que o M01
// carregado do catálogo é igual à fotografia de referência e ao código antigo, que as chaves batem com as
// do validador e que os arquivos deixados fora do pacote não são necessários.
// Comparação como na A3.3 (P3): deepStrictEqual sobre o transporte em JSON. A fotografia só é lida.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { loadTree } from '../src/load.mjs'
import { REPO } from './helpers.mjs'

const tsFlag = () => {
  const [major, minor] = process.versions.node.split('.').map(Number)
  return major < 23 || (major === 23 && minor < 6) ? ['--experimental-strip-types', '--no-warnings'] : []
}
const node = (script, input) => {
  const out = spawnSync(process.execPath, [...tsFlag(), join(REPO, script)], { input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (out.status !== 0) throw new Error(`${script}: ${out.stderr}`)
  return JSON.parse(out.stdout)
}
const load = (files, prefix, key) => node('tools/knowledge/test/catalog-cli.mjs', JSON.stringify({ files, prefix, key }))
const adapt = (catalog, key) => node('tools/knowledge/test/adapt-cli.mjs', JSON.stringify({ catalog, key }))

// Mesmo prefixo que src/knowledge/catalog.ts passa a toCatalog (as chaves do import.meta.glob são relativas a src/knowledge/).
const PREFIX = '../../knowledge/'
// Lista permitida, escrita aqui de forma independente do código: se o código mudar, o teste acusa.
const RUNTIME = (rel) => rel.startsWith('modules/') || rel.startsWith('entities/') || rel === 'relations/catalog.json'

const golden = JSON.parse(readFileSync(join(REPO, 'tools/knowledge/test/golden/m01-knowledge-module.json'), 'utf8').replace(/\r\n/g, '\n'))
const K = loadTree(join(REPO, 'knowledge'))
const runtimeRel = Object.keys(K).filter(RUNTIME)
// Arquivos como o glob da aplicação os entrega, em ordem invertida (a ordem do glob não pode importar).
const viteFiles = Object.fromEntries(runtimeRel.slice().reverse().map((rel) => [PREFIX + rel, K[rel]]))
const loaded = load(viteFiles, PREFIX, 'm01')
const legacyRaw = node('tools/knowledge/migration/read-legacy.mjs', '')
const legacy = {
  id: legacyRaw.module.id, area: legacyRaw.module.area, title: legacyRaw.module.title, tagline: legacyRaw.module.tagline,
  rootId: legacyRaw.module.rootId, groups: legacyRaw.groups, nodes: legacyRaw.nodes, relations: legacyRaw.relations, content: legacyRaw.content,
}

test('C2: chaves do carregador = chaves do validador (loadTree) restritas à lista permitida', () => {
  assert.equal(loaded.ok, true, loaded.error)
  assert.deepStrictEqual(loaded.keys, runtimeRel.slice().sort())
  assert.ok(loaded.keys.includes('modules/m01-infra-global/module.json'))
  assert.ok(loaded.keys.includes('relations/catalog.json'))
})

test('C2: arquivos fora do pacote são só de validação, governança ou pesquisa', () => {
  const excluded = Object.keys(K).filter((rel) => !RUNTIME(rel))
  const allowed = (rel) => ['ids-ledger.json', 'sources.json', 'universes.json'].includes(rel) || /^(vocab|decisions|claims)\//.test(rel)
  assert.deepStrictEqual(excluded.filter((rel) => !allowed(rel)), [])
  for (const rel of ['ids-ledger.json', 'sources.json', 'universes.json', 'decisions/homonyms.json']) assert.ok(excluded.includes(rel), rel)
})

test('C2: caminho do runtime devolve exatamente a fotografia de referência', () => {
  assert.deepStrictEqual(loaded.module, golden)
})

test('C2: caminho do runtime é igual ao M01 lido agora do código antigo', () => {
  assert.deepStrictEqual(loaded.module, legacy)
})

test('C2: a lista permitida basta: resultado igual ao do catálogo inteiro', () => {
  const full = adapt(K, 'm01')
  assert.equal(full.ok, true, full.error)
  assert.deepStrictEqual(loaded.module, full.module)
})

test('C2: a ordem em que o glob entrega os arquivos não muda o resultado', () => {
  const natural = load(Object.fromEntries(runtimeRel.map((rel) => [PREFIX + rel, K[rel]])), PREFIX, 'm01')
  assert.deepStrictEqual(natural, loaded)
})

test('A3.4 (D3): o carregador falha alto em vez de esconder divergências', () => {
  const bad = [
    [{ ...viteFiles, '../outra/x.json': {} }, 'arquivo fora do catálogo'],
    [{ ...viteFiles, [PREFIX + 'ids-ledger.json']: K['ids-ledger.json'] }, 'fora da lista permitida'],
    [{}, 'catálogo vazio'],
  ]
  for (const [files, msg] of bad) {
    const r = load(files, PREFIX)
    assert.equal(r.ok, false, msg)
    assert.equal(r.loadError, true, msg)
    assert.match(r.error, new RegExp(msg))
  }
  const noModule = load(Object.fromEntries(Object.entries(viteFiles).filter(([p]) => !p.endsWith('m01-infra-global/module.json'))), PREFIX, 'm01')
  assert.equal(noModule.ok, false)
  assert.equal(noModule.adapterError, true)
})

test('A3.4 (D1): glob da aplicação = lista permitida; carregador sem nada específico de domínio ou módulo', () => {
  const core = readFileSync(join(REPO, 'src/knowledge/catalog-core.ts'), 'utf8')
  const vite = readFileSync(join(REPO, 'src/knowledge/catalog.ts'), 'utf8')
  const globs = [...vite.matchAll(/'(\.\.\/\.\.\/knowledge\/[^']+)'/g)].map((m) => m[1])
  assert.deepStrictEqual(globs, [`${PREFIX}modules/**/*.json`, `${PREFIX}entities/**/*.json`, `${PREFIX}relations/catalog.json`])
  assert.match(vite, /eager: true/)
  assert.match(vite, new RegExp(`toCatalog\\(files, '${PREFIX.replace(/\./g, '\\.')}'\\)`))
  for (const src of [core, vite]) {
    for (const word of ['m01', 'aws', 'infra-global', 'route53']) assert.ok(!src.toLowerCase().includes(word), word)
  }
  assert.deepStrictEqual([...core.matchAll(/^import .*$/gm)], [])
  assert.deepStrictEqual([...vite.matchAll(/^import .*$/gm)].map((m) => m[0]), ["import { toCatalog } from './catalog-core'"])
})

test('A3.4 (D2): o registro usa o catálogo e não importa mais o conteúdo antigo', () => {
  const reg = readFileSync(join(REPO, 'src/content/registry.ts'), 'utf8')
  assert.match(reg, /adaptModule\(catalog, 'm01'\)/)
  assert.ok(!reg.includes('aws-global-infra'))
})
