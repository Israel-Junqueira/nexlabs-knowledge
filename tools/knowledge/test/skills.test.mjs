// Missão 133 — Skills NexLabs Curator e Researcher e proteção interativa H2.
// As Skills são INSTRUÇÕES (texto): aqui se verifica que existem, que apontam para arquivos reais e que trazem as
// proibições. As regras H2 são conferidas contra o MODELO da sintaxe documentada do Claude Code (curinga `*` casa
// qualquer texto; regra `ask` vale mesmo havendo `allow`); a confirmação ao vivo NÃO é provada por estes testes.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const ROOT = join(here, '../../..')
const read = (p) => readFileSync(join(ROOT, p), 'utf8')
const curator = read('.claude/skills/nexlabs-curator/SKILL.md')
const researcher = read('.claude/skills/nexlabs-researcher/SKILL.md')

const frontmatter = (t) => Object.fromEntries([...t.match(/^---\n([\s\S]*?)\n---/)[1].matchAll(/^(\w+): (.*)$/gm)].map((m) => [m[1], m[2]]))

test('Skills: frontmatter com nome e descrição, e responsabilidades independentes', () => {
  const c = frontmatter(curator)
  const r = frontmatter(researcher)
  assert.equal(c.name, 'nexlabs-curator')
  assert.equal(r.name, 'nexlabs-researcher')
  assert.ok(c.description.length > 40 && r.description.length > 40)
  // independência: nenhuma exige a outra
  assert.match(curator, /Material sem pesquisa é aceito/)
  assert.match(researcher, /Funciona sozinho/)
})
test('Skills: caminhos citados existem no repositório', () => {
  for (const text of [curator, researcher, read('.claude/skills/nexlabs-curator/references/comandos-do-kit.md'), read('.claude/skills/nexlabs-researcher/references/pacote-de-pesquisa.md')]) {
    for (const m of text.matchAll(/`((?:openspec|tools|knowledge)\/[^`*<>\s]+?)(?:`|\s)/g)) {
      const p = m[1].replace(/[,.;:)]+$/, '')
      if (/[{}…]/.test(p) || p.endsWith('/')) continue
      assert.ok(existsSync(join(ROOT, p)), `caminho citado não existe: ${p}`)
    }
  }
  for (const f of ['.claude/skills/nexlabs-curator/references/comandos-do-kit.md', '.claude/skills/nexlabs-researcher/references/pacote-de-pesquisa.md']) assert.ok(existsSync(join(ROOT, f)))
})
test('Curator: proíbe approve/apply por iniciativa própria e escrita no catálogo; manda parar no hash', () => {
  assert.match(curator, /NUNCA faz/)
  assert.match(curator, /Executar `proposal-approve` ou `proposal-apply`, por iniciativa própria/)
  assert.match(curator, /Escrever ou editar `knowledge\/`, `ids-ledger\.json`/)
  assert.match(curator, /PARE/)
  for (const cmd of ['catalog-search', 'id-plan', 'proposal-validate']) assert.ok(curator.includes(cmd))
  assert.match(curator, /proposal\.schema\.json/)
})
test('Researcher: proíbe gravar no catálogo, aprovar e inventar; exige lacunas explícitas', () => {
  assert.match(researcher, /NUNCA faz/)
  assert.match(researcher, /Escrever em `knowledge\/`/)
  assert.match(researcher, /proposal-approve/)
  assert.match(researcher, /Inventar fonte, URL/)
  assert.match(researcher, /Transformar inferência em fato/)
  assert.match(researcher, /`gaps`/)
})
test('as Skills não duplicam as regras do kit (ficam curtas e apontam para os contratos)', () => {
  assert.ok(curator.split('\n').length < 80)
  assert.ok(researcher.split('\n').length < 60)
})

// ── H2 ──────────────────────────────────────────────────────────────────────
const settings = JSON.parse(read('.claude/settings.json'))
const globToRegex = (rule) => {
  // Regra sem `*` casa o comando exato; `*` casa qualquer texto (inclusive espaços). Modelo da documentação.
  const body = rule.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')
  return new RegExp(`^${body}$`, 's')
}
const rulesFor = (tool) => settings.permissions.ask.filter((r) => r.startsWith(`${tool}(`)).map((r) => globToRegex(r.slice(tool.length + 1, -1)))
const asks = (tool, cmd) => cmd.split(/&&|\|\||;|\||&|\n/).map((s) => s.trim()).some((sub) => rulesFor(tool).some((re) => re.test(sub)))

test('H2: só regras ask, restritas a proposal-approve e proposal-apply; sem allow/deny amplos', () => {
  assert.deepEqual(Object.keys(settings.permissions), ['ask'])
  assert.ok(settings.permissions.ask.length >= 2)
  for (const r of settings.permissions.ask) assert.match(r, /cli\.mjs\*proposal-(approve|apply)\*\)$/)
  assert.ok(!settings.permissions.ask.some((r) => /^(Bash|PowerShell)\((node|\*)\)$/.test(r)))
})
const CAT = '--catalog X'
for (const tool of ['Bash', 'PowerShell']) {
  test(`H2 (${tool}, modelo da sintaxe): pede confirmação para approve/apply, inclusive em variantes`, () => {
    for (const cmd of [
      `node tools/knowledge/src/ingest/cli.mjs proposal-approve p.json ${CAT} --hash h --statement s --by n`,
      `node tools/knowledge/src/ingest/cli.mjs proposal-apply p.json ${CAT}`,
      `cd tools/knowledge && node src/ingest/cli.mjs proposal-apply p.json`,
      `node ./src/ingest/cli.mjs ${CAT} --date 2026-12-28 proposal-approve p.json`,
      `/c/Users/x/node.exe C:/repo/tools/knowledge/src/ingest/cli.mjs proposal-apply p.json`,
      `node cli.mjs proposal-apply p.json`,
    ]) assert.equal(asks(tool, cmd), true, cmd)
  })
  test(`H2 (${tool}, modelo da sintaxe): consulta, validação e outros comandos Node seguem sem confirmação extra`, () => {
    for (const cmd of [
      `node tools/knowledge/src/ingest/cli.mjs catalog-search Forno ${CAT} --json`,
      `node tools/knowledge/src/ingest/cli.mjs id-plan --entity demo:x`,
      `node tools/knowledge/src/ingest/cli.mjs proposal-validate p.json ${CAT}`,
      `node tools/knowledge/src/cli.mjs knowledge --no-presentation`,
      `node --test test/ingest.test.mjs`,
      `npm test`,
    ]) assert.equal(asks(tool, cmd), false, cmd)
  })
}
