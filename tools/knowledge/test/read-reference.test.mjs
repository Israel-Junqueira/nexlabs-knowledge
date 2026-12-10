// A3.4 (4.1b.1) — Leitor da fotografia de referência do M01: formato igual ao de read-legacy.mjs,
// reconstrução exata da fotografia, leitura restrita à fotografia e fotografia intacta.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { REFERENCE, readReference } from '../migration/read-reference.mjs'
import { REPO } from './helpers.mjs'

const SCRIPT = join(REPO, 'tools/knowledge/migration/read-reference.mjs')
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')
const recorded = readFileSync(`${REFERENCE}.sha256`, 'utf8').trim().split(/\s+/)[0]
const goldenText = readFileSync(REFERENCE, 'utf8').replace(/\r\n/g, '\n')

// Node 23.5+ tem --permission; no Node 22 o modelo de permissões é --experimental-permission.
function permissionFlag() {
  const [major, minor] = process.versions.node.split('.').map(Number)
  return major > 23 || (major === 23 && minor >= 5) ? '--permission' : '--experimental-permission'
}

test('formato igual ao de read-legacy.mjs: { nodes, groups, relations, content, module }', () => {
  const r = readReference()
  assert.deepEqual(Object.keys(r), ['nodes', 'groups', 'relations', 'content', 'module'])
  assert.deepEqual(Object.keys(r.module), ['id', 'title', 'tagline', 'rootId', 'area'])
  assert.deepEqual(Object.keys(r.module.area), ['id', 'label', 'icon'])
  assert.equal(r.module.id, 'aws-global-infra')
  assert.equal(r.nodes.length, 95)
  assert.equal(r.groups.length, 5)
  assert.equal(r.relations.length, 36)
  assert.equal(Object.keys(r.content).length, 95)
})

test('a saída reconstrói a fotografia byte a byte', () => {
  const r = readReference()
  const m = r.module
  const rebuilt = { id: m.id, area: m.area, title: m.title, tagline: m.tagline, rootId: m.rootId, groups: r.groups, nodes: r.nodes, relations: r.relations, content: r.content }
  assert.equal(`${JSON.stringify(rebuilt, null, 2)}\n`, goldenText)
})

test('como script, imprime o mesmo JSON da função', () => {
  const out = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  assert.equal(out.status, 0, out.stderr)
  assert.equal(out.stdout, JSON.stringify(readReference()))
})

test('lê só a fotografia: com permissão de leitura restrita a ela, o script funciona', () => {
  const allow = [SCRIPT, REFERENCE].map((p) => `--allow-fs-read=${p}`)
  const out = spawnSync(process.execPath, [permissionFlag(), ...allow, '--no-warnings', SCRIPT], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  assert.equal(out.status, 0, out.stderr)
  assert.equal(out.stdout, JSON.stringify(readReference()))
  const src = readFileSync(SCRIPT, 'utf8')
  assert.ok(!/src\/content|aws-global-infra|\.ts['"]/.test(src.replace(/^\/\/.*$/gm, '')), 'o leitor não referencia o código antigo')
})

test('fotografia incompleta falha com erro claro', () => {
  const dir = mkdtempSync(join(tmpdir(), 'read-reference-'))
  try {
    const { nodes: _n, ...rest } = JSON.parse(goldenText)
    const p = join(dir, 'ref.json')
    writeFileSync(p, JSON.stringify(rest))
    assert.throws(() => readReference(p), /falta nodes/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a fotografia continua com o SHA-256 registrado depois das leituras', () => {
  readReference()
  spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  assert.equal(sha(REFERENCE), recorded)
  assert.equal(recorded, 'cb7960789a9ea21c679ec795eeb8c4ed56283b751899ab97456cbb913a7b694e')
})
