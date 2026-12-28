// Missão 133 — ensaio integrado, só com catálogo FICTÍCIO (cópia da fixture em pasta temporária, com Git próprio).
// O fluxo é conduzido pela linha de comando do kit, como as Skills o fariam. Os papéis do Curator e do Researcher
// são instruções (texto); o que se demonstra aqui é que os comandos que eles usam não gravam no catálogo, que só
// proposal-approve e proposal-apply gravam, e que a aprovação humana simulada usa a frase literal do kit.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import Ajv2020 from 'ajv/dist/2020.js'
import { loadTree } from '../src/load.mjs'
import { adaptModule } from '../../../src/knowledge/adapter.ts'
import { approvalStatement } from '../src/ingest/apply.mjs'
import { baseProposal, makeCatalog, snapshot, TODAY, writeProposal } from './ingest-helpers.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const CLI = join(here, '../src/ingest/cli.mjs')
const REPO = join(here, '../../..')
const FIX = join(here, 'fixtures/ensaio')
const pack = JSON.parse(readFileSync(join(FIX, 'research-pack.json'), 'utf8'))

const kit = (ctx, ...args) => {
  const r = spawnSync(process.execPath, [CLI, ...args, '--catalog', ctx.catalog, '--repo', REPO, '--date', TODAY], { encoding: 'utf8' })
  return { status: r.status, out: r.stdout, err: r.stderr, json: () => JSON.parse(r.stdout) }
}
const git = (ctx, ...a) => execFileSync('git', ['-C', ctx.root, '-c', 'user.name=ensaio', '-c', 'user.email=ensaio@example.invalid', ...a], { stdio: 'ignore' })

/** Catálogo fictício versionado (o apply exige `knowledge/` limpo no Git) + proposta feita a partir do pacote. */
function setup(mutate) {
  const ctx = makeCatalog()
  git(ctx, 'init'); git(ctx, 'add', 'catalog'); git(ctx, 'commit', '-m', 'base fictícia')
  const p = baseProposal(ctx.catalog)
  p.changes.sources = pack.sources // o Researcher entrega, o Curator incorpora
  p.changes.claims = pack.claims
  p.duplication = [{ candidate: 'demo:forno', against: 'demo:forno', class: 'exact-name', resolution: 'reuse', reason: 'O Forno do material é o forno já catalogado (teste).' }]
  mutate?.(p, ctx)
  ctx.p = p
  return ctx
}
async function finalize(ctx) {
  const { deriveIds, sortIds } = await import('../src/ingest/candidate.mjs')
  ctx.p.idsToIssue = sortIds(deriveIds(ctx.p.changes))
  ctx.path = writeProposal(ctx.root, ctx.p)
  return ctx
}
const nothingChanged = (ctx, before) => {
  assert.deepEqual(snapshot(ctx.catalog), before, 'o catálogo não pode mudar antes da aplicação aprovada')
  assert.equal(existsSync(join(ctx.root, '.kb')), false)
}

test('ensaio integrado: material → pacote → busca → ids → proposta → validação → aprovação → aplicação → validação', async () => {
  const ctx = await finalize(setup())
  const before = snapshot(ctx.catalog)
  const ledgerBefore = readFileSync(join(ctx.catalog, 'ids-ledger.json'))

  // 1. material fictício
  assert.match(readFileSync(join(FIX, 'material.md'), 'utf8'), /^# FIXTURE/)
  // 2. Researcher: pacote fictício, no formato do catálogo, sem URL real, com lacuna explícita
  const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, allowUnionTypes: true })
  const sdir = join(REPO, 'knowledge/schema')
  for (const f of ['common', 'sources', 'claims']) ajv.addSchema(JSON.parse(readFileSync(join(sdir, `${f}.schema.json`), 'utf8')))
  assert.ok(ajv.validate('https://nexlabs.knowledge/schema/sources.schema.json', { sources: pack.sources }), JSON.stringify(ajv.errors))
  assert.ok(ajv.validate('https://nexlabs.knowledge/schema/claims.schema.json', { claims: pack.claims }), JSON.stringify(ajv.errors))
  for (const s of pack.sources) assert.ok(s.reference === 'fixture de teste' && !('url' in s) && /^FIXTURE/.test(s.title))
  assert.ok(pack.gaps.length > 0 && pack.gaps.every((g) => /^FIXTURE/.test(g.note)))
  nothingChanged(ctx, before)

  // 3–4. Curator consulta o catálogo e identifica correspondências
  const s = kit(ctx, 'catalog-search', 'Forno', 'Bolo', 'Cobertura', '--json')
  assert.equal(s.status, 0)
  const q = Object.fromEntries(s.json().queries.map((x) => [x.term, x.matches]))
  assert.equal(q.Forno.find((m) => m.id === 'demo:forno').class, 'exact-name')
  assert.deepEqual(q.Bolo, [])
  assert.deepEqual(q.Cobertura, [])
  // 5. Curator planeja ids
  const plan = kit(ctx, 'id-plan', '--entity', 'demo:bolo', '--entity', 'demo:cobertura', '--entity', 'demo:forno', '--next-module-key', '--json').json().plan
  assert.deepEqual(plan.map((x) => x.available), [true, true, false, true])
  assert.equal(plan[2].suggestion, 'demo:forno-2')
  nothingChanged(ctx, before)

  // 6–8. proposta; o kit valida; o agente teria os hashes e a frase para apresentar
  const v = kit(ctx, 'proposal-validate', ctx.path, '--json')
  assert.equal(v.status, 0, v.out + v.err)
  const rep = v.json()
  assert.match(rep.proposalHash, /^[0-9a-f]{64}$/)
  assert.match(rep.catalogHash, /^[0-9a-f]{64}$/)
  assert.equal(rep.statementToApprove, approvalStatement(ctx.p.id, rep.proposalHash, rep.catalogHash))
  assert.ok(rep.wouldCreate.length > 0 && rep.wouldModify.includes('ids-ledger.json'))
  nothingChanged(ctx, before) // Curator e Researcher não gravaram; validar também não

  // 9–10. aprovação humana SIMULADA (frase literal); antes dela, nenhuma aprovação existe
  const apPath = join(ctx.root, 'proposals', ctx.p.id, 'approval.json')
  assert.equal(existsSync(apPath), false)
  const wrong = kit(ctx, 'proposal-approve', ctx.path, '--hash', rep.proposalHash, '--statement', 'ok', '--by', 'Pessoa (simulada)')
  assert.equal(wrong.status, 4)
  assert.equal(existsSync(apPath), false)
  const ap = kit(ctx, 'proposal-approve', ctx.path, '--hash', rep.proposalHash, '--statement', rep.statementToApprove, '--by', 'Pessoa (simulada)')
  assert.equal(ap.status, 0, ap.out + ap.err)
  assert.equal(existsSync(apPath), true)
  nothingChanged(ctx, before) // aprovar não toca o catálogo nem o ledger (só o approval.json fora dele)
  assert.ok(Buffer.compare(readFileSync(join(ctx.catalog, 'ids-ledger.json')), ledgerBefore) === 0)

  // 11. aplicação (confirmação simulada)
  const ap2 = kit(ctx, 'proposal-apply', ctx.path, '--json')
  assert.equal(ap2.status, 0, ap2.out + ap2.err)
  const res = ap2.json()
  // 12. catálogo resultante validado pelo validador existente (saída 0) e invariantes do kit
  const val = spawnSync(process.execPath, [join(here, '../src/cli.mjs'), ctx.catalog, '--repo', REPO], { encoding: 'utf8' })
  assert.equal(val.status, 0, val.stdout)
  const base = loadTree(join(makeCatalog().catalog)) // fixture limpa
  const after = loadTree(ctx.catalog)
  for (const [p, v0] of Object.entries(base)) if (p.startsWith('modules/d01-') || p.startsWith('entities/')) assert.deepEqual(after[p], v0, p)
  const added = after['ids-ledger.json'].issued.slice(base['ids-ledger.json'].issued.length).map((i) => i.id).sort()
  assert.deepEqual(added, ctx.p.idsToIssue.map((i) => i.id).sort())
  assert.equal(res.ledgerAdded, added.length)
  // o módulo aplicado precisa abrir no adaptador da interface, não só passar no validador
  const opened = adaptModule(after, ctx.p.target.moduleKey)
  assert.equal(opened.nodes.length, 6)
  assert.equal(opened.relations.length, 1)
  assert.notDeepEqual(snapshot(ctx.catalog)['ids-ledger.json'], before['ids-ledger.json'], 'o ledger só muda na aplicação aprovada')
  assert.equal(kit(ctx, 'catalog-search', 'Bolo', '--json').json().queries[0].matches[0].id, 'demo:bolo')
})

test('ensaio: proposta inválida é recusada (saída 1), não é aprovável e nada é gravado', async () => {
  const ctx = await finalize(setup((p) => { p.changes.entities[0].icon = 'icone-inexistente' }))
  const before = snapshot(ctx.catalog)
  const v = kit(ctx, 'proposal-validate', ctx.path, '--json')
  assert.equal(v.status, 1)
  assert.ok(v.json().errors.some((e) => e.code === 'CATALOG_ICON_UNKNOWN'))
  assert.equal(v.json().statementToApprove, null)
  assert.equal(kit(ctx, 'proposal-approve', ctx.path, '--hash', v.json().proposalHash, '--statement', 'x', '--by', 'P').status, 1)
  nothingChanged(ctx, before)
})

test('ensaio: proposta alterada depois da aprovação é recusada na aplicação (saída 4)', async () => {
  const ctx = await finalize(setup())
  const before = snapshot(ctx.catalog)
  const rep = kit(ctx, 'proposal-validate', ctx.path, '--json').json()
  assert.equal(kit(ctx, 'proposal-approve', ctx.path, '--hash', rep.proposalHash, '--statement', rep.statementToApprove, '--by', 'P').status, 0)
  const p2 = JSON.parse(readFileSync(ctx.path, 'utf8'))
  p2.changes.entities[0].summary += ' (alterado depois)'
  writeFileSync(ctx.path, JSON.stringify(p2, null, 2))
  const a = kit(ctx, 'proposal-apply', ctx.path, '--json')
  assert.equal(a.status, 4)
  assert.equal(a.json().errors[0].code, 'APPROVAL_HASH')
  nothingChanged(ctx, before)
})

test('ensaio: base alterada depois da aprovação invalida a aprovação (saída 3)', async () => {
  const ctx = await finalize(setup())
  const rep = kit(ctx, 'proposal-validate', ctx.path, '--json').json()
  assert.equal(kit(ctx, 'proposal-approve', ctx.path, '--hash', rep.proposalHash, '--statement', rep.statementToApprove, '--by', 'P').status, 0)
  // alguém altera e CONFIRMA uma mudança no catálogo fictício (árvore limpa, mas outra base)
  const f = join(ctx.catalog, 'sources.json')
  const s = JSON.parse(readFileSync(f, 'utf8'))
  s.sources.push({ id: 'src:demo-outra', title: 'Outra fonte fictícia', kind: 'other', reference: 'fixture de teste' })
  writeFileSync(f, JSON.stringify(s, null, 2) + '\n')
  const li = JSON.parse(readFileSync(join(ctx.catalog, 'ids-ledger.json'), 'utf8'))
  li.issued.push({ id: 'src:demo-outra', type: 'source', issuedOn: TODAY })
  writeFileSync(join(ctx.catalog, 'ids-ledger.json'), JSON.stringify(li, null, 2) + '\n')
  git(ctx, 'add', 'catalog'); git(ctx, 'commit', '-m', 'mudança na base')
  const before = snapshot(ctx.catalog)
  const a = kit(ctx, 'proposal-apply', ctx.path, '--json')
  assert.equal(a.status, 3)
  assert.equal(a.json().errors[0].code, 'BASE_STALE')
  assert.deepEqual(snapshot(ctx.catalog), before)
  assert.equal(existsSync(join(ctx.root, '.kb', 'apply.lock')), false)
})
