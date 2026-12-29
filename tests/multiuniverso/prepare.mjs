// Prepara o catálogo do build de teste: copia a fixture FICTÍCIA para uma pasta temporária, gera a proposta-modelo
// e passa pelo fluxo do kit (validar → aprovar → aplicar) nessa cópia. Nada é gravado em knowledge/.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { baseProposal, makeCatalog, snapshot, TODAY, writeProposal } from '../../tools/knowledge/test/ingest-helpers.mjs'

const repo = join(dirname(fileURLToPath(import.meta.url)), '../..')
const before = snapshot(join(repo, 'knowledge'))
const ctx = makeCatalog()
try {
  assert.ok(ctx.catalog.startsWith(tmpdir()), 'o catálogo de trabalho precisa estar na pasta temporária')
  const proposal = writeProposal(ctx.root, baseProposal(ctx.catalog))
  const kit = (...args) => {
    const r = spawnSync(process.execPath, [join(repo, 'tools/knowledge/src/ingest/cli.mjs'), ...args, '--catalog', ctx.catalog, '--repo', repo, '--date', TODAY, '--json'], { encoding: 'utf8' })
    if (r.status !== 0) throw new Error(`${args[0]} saiu com ${r.status}\n${r.stdout}${r.stderr}`)
    console.log(`${args[0]}: ok (fixture)`)
    return JSON.parse(r.stdout)
  }
  const report = kit('proposal-validate', proposal)
  kit('proposal-approve', proposal, '--hash', report.proposalHash, '--statement', report.statementToApprove, '--by', 'teste automatizado')
  kit('proposal-apply', proposal, '--allow-non-git')
  const out = join(repo, 'tests/output/applied-catalog')
  rmSync(out, { recursive: true, force: true })
  cpSync(ctx.catalog, out, { recursive: true })
} finally {
  rmSync(ctx.root, { recursive: true, force: true })
}
assert.deepStrictEqual(snapshot(join(repo, 'knowledge')), before, 'knowledge/ real mudou')
console.log(`knowledge/ real inalterado byte a byte (${Object.keys(before).length} entradas); fixture temporária removida`)
