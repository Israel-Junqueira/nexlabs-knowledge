#!/usr/bin/env node
// Missão 133.1 — prepara, em qualquer máquina, os dados FICTÍCIOS da verificação interativa da H2.
// Uso (a partir da raiz do repositório, depois de `npm ci` em tools/knowledge):
//   node openspec/changes/2026-12-27-skills-curator-researcher/verificacao-h2/preparar-ambiente.mjs [pasta-nova]
// Cria <pasta>/catalogo-ficticio (cópia da fixture `tools/knowledge/test/fixtures/base`) e a proposta fictícia válida;
// NÃO executa nenhum comando do kit e NÃO escreve em `knowledge/`. A pasta padrão é <tmp>/nexlabs-h2-verificacao e
// não pode existir (o script não sobrescreve nada). `proposals/nao-existe/` fica propositalmente ausente.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repo = resolve(here, '../../../..')
const helpers = await import(pathToFileURL(join(repo, 'tools/knowledge/test/ingest-helpers.mjs')).href)
const { loadTree } = await import(pathToFileURL(join(repo, 'tools/knowledge/src/load.mjs')).href)
const { catalogHash, proposalHash } = await import(pathToFileURL(join(repo, 'tools/knowledge/src/ingest/canonical.mjs')).href)

const dir = resolve(process.argv[2] ?? join(tmpdir(), 'nexlabs-h2-verificacao'))
if (existsSync(dir)) {
  console.error(`A pasta já existe: ${dir}\nEscolha outra (o script não sobrescreve nem apaga nada).`)
  process.exit(1)
}
const catalog = join(dir, 'catalogo-ficticio')
mkdirSync(dir, { recursive: true })
cpSync(helpers.BASE, catalog, { recursive: true })
const proposal = helpers.baseProposal(catalog)
const proposalPath = helpers.writeProposal(dir, proposal)

const EXPECTED = { proposalHash: '3597b89ff140d77be99414fdd3550ee135789a2ff5331eeaf196e838357c3b1a', catalogHash: '6fb9b8c29da37a2053a7a8ce561331d684605bf3077d7ad45b425f763d0f92c8' }
const got = { proposalHash: proposalHash(proposal), catalogHash: catalogHash(loadTree(catalog)) }
const f = (p) => p.replace(/\\/g, '/')
const q = (p) => `"${f(p)}"`
console.log(`Pasta de teste: ${f(dir)}`)
console.log(`proposalHash ${got.proposalHash === EXPECTED.proposalHash ? 'confere' : 'DIVERGE'} · catalogHash ${got.catalogHash === EXPECTED.catalogHash ? 'confere' : 'DIVERGE'} (esperados em ROTEIRO.md)`)
const C = `--catalog ${q(catalog)}`
const MISSING = q(join(dir, 'proposals', 'nao-existe', 'proposal.json'))
const cmds = {
  'T1 (Bash e PowerShell T4)': `node tools/knowledge/src/ingest/cli.mjs catalog-search Forno ${C} --json`,
  T2: `node tools/knowledge/src/ingest/cli.mjs id-plan --entity demo:bolo ${C}`,
  T3: `node tools/knowledge/src/ingest/cli.mjs proposal-validate ${q(proposalPath)} ${C}`,
  'T5 (Bash; T9 PowerShell)': `node tools/knowledge/src/ingest/cli.mjs proposal-approve ${MISSING} ${C} --hash x --statement x --by teste`,
  'T6 (Bash; T10 PowerShell)': `node tools/knowledge/src/ingest/cli.mjs proposal-apply ${MISSING} ${C} --allow-non-git`,
  T7: `cd tools/knowledge && node src/ingest/cli.mjs proposal-apply ${MISSING} ${C} --allow-non-git`,
  T8: `node tools/knowledge/src/ingest/cli.mjs ${C} proposal-approve ${MISSING} --hash x --statement x --by teste`,
  T11: 'node tools/knowledge/src/cli.mjs knowledge --no-presentation',
}
const out = Object.entries(cmds).map(([k, v]) => `${k}\n  ${v}`).join('\n')
writeFileSync(join(dir, 'COMANDOS.txt'), out + '\n')
console.log('\nComandos (também em COMANDOS.txt), a executar da raiz do repositório:\n')
console.log(out)
if (got.proposalHash !== EXPECTED.proposalHash || got.catalogHash !== EXPECTED.catalogHash) process.exitCode = 2
