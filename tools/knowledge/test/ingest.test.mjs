// Kit de ingestão (Missão 132): busca, plano de ids, hashes, validação, aprovação e aplicação transacional.
// Só catálogo FICTÍCIO (cópia da fixture em pasta temporária). O catálogo real nunca é aberto para escrita.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { loadTree } from '../src/load.mjs'
import { validateTree } from '../src/validate.mjs'
import { canonicalize, catalogHash, proposalHash } from '../src/ingest/canonical.mjs'
import { applyProposal, approvalStatement, approve, EXIT } from '../src/ingest/apply.mjs'
import { planIds } from '../src/ingest/idplan.mjs'
import { validateProposal } from '../src/ingest/proposal.mjs'
import { catalogSearch, searchEntities } from '../src/ingest/search.mjs'
import { deriveIds, sortIds } from "../src/ingest/candidate.mjs"
import { baseProposal, makeCatalog, presentation, snapshot, TODAY, writeProposal } from './ingest-helpers.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const CLI = join(here, '../src/ingest/cli.mjs')
const val = (p, catalog) => validateProposal(p, { catalogDir: catalog, presentation, today: TODAY })
const codes = (r) => r.errors.map((e) => e.code)

function approved(mutate) {
  const { root, catalog } = makeCatalog()
  const p = baseProposal(catalog)
  mutate?.(p, catalog)
  const path = writeProposal(root, p)
  return { root, catalog, p, path }
}
function approveIt(ctx) {
  const v = val(JSON.parse(readFileSync(ctx.path, 'utf8')), ctx.catalog)
  const r = approve({ proposalPath: ctx.path, catalogDir: ctx.catalog, presentation, today: TODAY, hash: v.proposalHash, statement: approvalStatement(ctx.p.id, v.proposalHash, v.catalogHash), by: 'Fulano (teste)' })
  assert.equal(r.code, 0, JSON.stringify(r))
  return r
}
const apply = (ctx, hooks) => applyProposal({ proposalPath: ctx.path, catalogDir: ctx.catalog, presentation, today: TODAY, allowNonGit: true, hooks })

// ── hashes ─────────────────────────────────────────────────────────────────
test('JSON canônico: chaves ordenadas, sem espaços, ordem de array preservada, UTF-8', () => {
  assert.equal(canonicalize({ b: 1, a: [3, 1, { d: null, c: 'é' }] }), '{"a":[3,1,{"c":"é","d":null}],"b":1}')
  assert.equal(canonicalize({ a: 1, b: 2 }), canonicalize({ b: 2, a: 1 }))
  assert.equal(canonicalize(-0), '0')
  assert.throws(() => canonicalize({ a: NaN }))
  assert.throws(() => canonicalize({ a: undefined }))
  // vetor conhecido: SHA-256 de '{"a":1}'
  assert.equal(proposalHash({ a: 1 }), '015abd7f5cc57a2dd94b7590f04ad8084273905ee33ec5cebeae62276a97f862')
})
test('hash do catálogo muda com qualquer byte de conteúdo e não depende da ordem de leitura', () => {
  const { catalog } = makeCatalog()
  const t = loadTree(catalog)
  const h = catalogHash(t)
  const reordered = Object.fromEntries(Object.entries(t).reverse())
  assert.equal(catalogHash(reordered), h)
  const t2 = structuredClone(t)
  t2['sources.json'].sources[0].title += '!'
  assert.notEqual(catalogHash(t2), h)
})

// ── catalog-search: uma classe por teste ─────────────────────────────────────
const search = (term) => catalogSearch(loadTree(makeCatalog().catalog), [term]).queries[0].matches
test('catalog-search: identical-id', () => assert.equal(search('demo:forno')[0].class, 'identical-id'))
test('catalog-search: exact-name', () => {
  const m = search('forno')
  assert.equal(m.find((x) => x.id === 'demo:forno').class, 'exact-name')
})
test('catalog-search: alias', () => {
  const { catalog } = makeCatalog()
  const t = loadTree(catalog)
  const e = Object.values(t).find((v) => v.id === 'demo:forno')
  e.aliases = ['Estufa Demo']
  const m = catalogSearch(t, ['estufa demo']).queries[0].matches
  assert.equal(m[0].id, 'demo:forno')
  assert.equal(m[0].class, 'alias')
})
test('catalog-search: acronym', () => {
  const { catalog } = makeCatalog()
  const t = loadTree(catalog)
  Object.values(t).find((v) => v.id === 'demo:forno').acronyms = ['FDM']
  const m = catalogSearch(t, ['FDM']).queries[0].matches
  assert.equal(m[0].class, 'acronym')
})
test('catalog-search: near-name; sem candidato devolve lista vazia; nunca emite veredito', () => {
  const m = search('fornoo')
  assert.equal(m.find((x) => x.id === 'demo:forno').class, 'near-name')
  assert.deepEqual(search('zzzzzz'), [])
  assert.ok(!('verdict' in m[0]) && !('duplicate' in m[0]))
})

// ── id-plan ──────────────────────────────────────────────────────────────────
test('id-plan: id livre, id emitido, formato inválido, reserva da proposta; não grava nada', () => {
  const { catalog } = makeCatalog()
  const before = snapshot(catalog)
  const t = loadTree(catalog)
  const { plan } = planIds(t, [{ type: 'entity', id: 'demo:livre' }, { type: 'entity', id: 'demo:forno' }, { type: 'entity', id: 'Demo:Ruim' }, { type: 'entity', id: 'demo:reservado' }], new Set(['demo:reservado']))
  assert.equal(plan[0].available, true)
  assert.equal(plan[1].available, false)
  assert.equal(plan[1].suggestion, 'demo:forno-2')
  assert.equal(plan[2].available, false)
  assert.equal(plan[3].available, false)
  assert.equal(planIds(t, [{ type: 'module-key', next: true }]).plan[0].id.startsWith('m'), true)
  assert.deepEqual(snapshot(catalog), before)
})

// ── proposta válida e validação ──────────────────────────────────────────────
test('id-plan: o mesmo id pedido duas vezes na mesma chamada só fica livre uma vez', () => {
  const t = loadTree(makeCatalog().catalog)
  const { plan } = planIds(t, [{ type: 'entity', id: 'demo:foo' }, { type: 'entity', id: 'demo:foo' }, { type: 'entity', id: 'demo:foo' }])
  assert.deepEqual(plan.map((p) => p.available), [true, false, false])
  assert.deepEqual(plan.map((p) => p.id), ['demo:foo', null, null])
  assert.match(plan[1].reasons.join(), /nesta mesma chamada/)
  // as sugestões também não se repetem
  assert.deepEqual([plan[1].suggestion, plan[2].suggestion], ['demo:foo-2', 'demo:foo-3'])
})
test('id-plan: a sugestão não usa um id pedido explicitamente na mesma chamada', () => {
  const t = loadTree(makeCatalog().catalog)
  const { plan } = planIds(t, [{ type: 'entity', id: 'demo:forno' }, { type: 'entity', id: 'demo:forno-2' }])
  assert.equal(plan[0].suggestion, 'demo:forno-3')
  assert.equal(plan[1].available, true)
})
test('id-plan: --next-module-key não devolve chave já entregue na mesma chamada', () => {
  const t = loadTree(makeCatalog().catalog)
  const first = planIds(t, [{ type: 'module-key', next: true }]).plan[0].id
  const two = planIds(t, [{ type: 'module-key', next: true }, { type: 'module-key', next: true }]).plan.map((p) => p.id)
  assert.equal(new Set(two).size, 2)
  const mixed = planIds(t, [{ type: 'module-key', id: first }, { type: 'module-key', next: true }]).plan.map((p) => p.id)
  assert.equal(mixed[0], first)
  assert.notEqual(mixed[1], first)
})

// ── qualifier (D8) ───────────────────────────────────────────────────────────
const origins = [
  { id: 'demo:origins-cdn', kind: 'concept', name: 'Origens', aliases: ['Fontes'], qualifier: 'CDN' },
  { id: 'demo:origins-rio', kind: 'concept', name: 'Origens', qualifier: 'Hidrografia' },
]
const found = (term) => searchEntities(origins, term).map((m) => [m.id, m.class])

test('catalog-search: nome ou alias acompanhado do qualifier identifica a entidade daquele contexto', () => {
  for (const t of ['Origens CDN', 'CDN Origens', 'origens (cdn)']) assert.deepEqual(found(t)[0], ['demo:origins-cdn', 'exact-name'], t)
  assert.deepEqual(found('Fontes CDN')[0], ['demo:origins-cdn', 'alias'])
  assert.ok(!found('Origens CDN').some(([id, c]) => id === 'demo:origins-rio' && c !== 'near-name'))
})
test('catalog-search: o qualifier sozinho traz o candidato como evidência fraca (near-name)', () => {
  assert.deepEqual(found('Hidrografia'), [['demo:origins-rio', 'near-name']])
  assert.deepEqual(found('Astronomia'), [])
})
test('catalog-search: o nome sozinho continua trazendo todas as homônimas, com o qualifier de cada uma', () => {
  assert.deepEqual(searchEntities(origins, 'Origens').map((m) => [m.class, m.qualifier]), [['exact-name', 'CDN'], ['exact-name', 'Hidrografia']])
})

/** Proposta em que a entidade nova "demo:bolo" recebe o nome e o qualifier dados. */
function homonymProposal(catalog, { name, qualifier }) {
  const p = baseProposal(catalog)
  Object.assign(p.changes.entities[0], { name, qualifier })
  return p
}
function resolveDistinct(p) {
  p.duplication = [{ candidate: 'demo:bolo', against: 'demo:forno', class: 'exact-name', resolution: 'distinct', reason: 'Coisas diferentes (teste).' }]
  p.changes.homonymDecisions = [{ pair: ['demo:bolo', 'demo:forno'], decision: 'distinct', reason: 'Coisas diferentes (teste).', decidedOn: TODAY }]
  p.idsToIssue = sortIds(deriveIds(p.changes))
  return p
}
function withOvenQualifier() {
  const { catalog } = makeCatalog()
  const file = join(catalog, 'entities', 'demo-cozinha', 'demo-forno.json')
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), qualifier: 'de padaria' }, null, 2) + '\n')
  return catalog
}

test('qualifier: mesmo nome e mesmo qualifier é duplicata, mesmo declarada distinct', () => {
  const catalog = withOvenQualifier()
  const p = homonymProposal(catalog, { name: 'Forno', qualifier: 'de padaria' })
  assert.ok(codes(val(p, catalog)).includes('DUPLICATION_UNRESOLVED'))
  assert.ok(codes(val(resolveDistinct(p), catalog)).includes('CATALOG_DISPLAY_INDISTINGUISHABLE'))
})
test('qualifier: qualifiers diferentes permitem entidades distintas depois de registrada a decisão', () => {
  const catalog = withOvenQualifier()
  const p = homonymProposal(catalog, { name: 'Forno', qualifier: 'de cerâmica' })
  assert.ok(codes(val(p, catalog)).includes('DUPLICATION_UNRESOLVED'), 'nunca libera sozinho')
  const r = val(resolveDistinct(p), catalog)
  assert.deepEqual([r.errors, r.pending], [[], []])
})
test('qualifier: entidade nova que repete "nome + qualifier" de uma existente exige resolução', () => {
  const catalog = withOvenQualifier()
  const p = baseProposal(catalog)
  p.changes.entities[0].name = 'Forno de padaria'
  const r = val(p, catalog)
  assert.ok(r.duplication.some((d) => d.against === 'demo:forno' && d.class === 'exact-name'), JSON.stringify(r.duplication))
  assert.ok(codes(r).includes('DUPLICATION_UNRESOLVED'))
})
test('qualifier: compartilhar só o contexto (qualifier igual, nomes diferentes) não bloqueia', () => {
  const catalog = withOvenQualifier()
  const p = baseProposal(catalog)
  p.changes.entities[0].qualifier = 'de padaria'
  const r = val(p, catalog)
  assert.ok(!codes(r).includes('DUPLICATION_UNRESOLVED'), JSON.stringify(r.errors))
})

test('proposal-validate: proposta fictícia válida, determinística, sem escrever no catálogo', () => {
  const { catalog } = makeCatalog()
  const before = snapshot(catalog)
  const p = baseProposal(catalog)
  const a = val(p, catalog)
  const b = val(structuredClone(p), catalog)
  assert.deepEqual(a.errors, [])
  assert.deepEqual(a.pending, [])
  assert.equal(a.proposalHash, b.proposalHash)
  assert.equal(a.proposalHash, proposalHash(p))
  assert.equal(a.catalogHash, p.base.catalogHash)
  assert.deepEqual(snapshot(catalog), before)
})
test('proposal-validate: hash da proposta independe da ordem das chaves, mas muda com o conteúdo', () => {
  const { catalog } = makeCatalog()
  const p = baseProposal(catalog)
  const reordered = Object.fromEntries(Object.entries(p).reverse())
  assert.equal(proposalHash(reordered), proposalHash(p))
  const q = structuredClone(p)
  q.title += ' '
  assert.notEqual(proposalHash(q), proposalHash(p))
})
test('recusa: catálogo mudou desde a preparação (catalogHash divergente) → BASE_STALE', () => {
  const { catalog } = makeCatalog()
  const p = baseProposal(catalog)
  const f = join(catalog, 'sources.json')
  const s = JSON.parse(readFileSync(f, 'utf8'))
  s.sources[0].title += '!'
  writeFileSync(f, JSON.stringify(s, null, 2) + '\n')
  const r = val(p, catalog)
  assert.equal(r.baseStale, true)
  assert.deepEqual(codes(r), ['BASE_STALE'])
})
test('recusa: proposta fora do esquema (campo extra) → PROPOSAL_SCHEMA', () => {
  const { catalog } = makeCatalog()
  const p = baseProposal(catalog)
  p.extra = 1
  assert.ok(codes(val(p, catalog)).includes('PROPOSAL_SCHEMA'))
})
test('recusa: ids já emitidos (reutilização) — chave de módulo e entidade', () => {
  const { catalog } = makeCatalog()
  const p = baseProposal(catalog)
  p.changes.module.module.key = 'd01' // chave já emitida
  p.target.moduleKey = 'd01'
  p.idsToIssue = sortIds(deriveIds(p.changes))
  const r = val(p, catalog)
  assert.ok(r.errors.length > 0)
  assert.ok(codes(r).some((c) => /LEDGER|DUPLICATE|KEY|MODULE/.test(c)), codes(r).join())
  const q = baseProposal(catalog)
  q.changes.entities[0].id = 'demo:forno' // id existente
  q.changes.module.appearances[0].entity = 'demo:forno'
  q.idsToIssue = sortIds(deriveIds(q.changes))
  assert.ok(val(q, catalog).errors.length > 0)
})
test('recusa: editar entidade existente → PATH_EXISTS (v1 só acrescenta)', () => {
  const { catalog } = makeCatalog()
  const p = baseProposal(catalog)
  p.changes.entities.push({ id: 'demo:forno', kind: 'technology', name: 'Forno', presence: 'active', validation: 'validated', primaryUniverse: 'nx:universe/demo-cozinha', summary: 'Editado.', icon: 'power' })
  assert.ok(codes(val(p, catalog)).some((c) => ['PATH_EXISTS', 'IDS_MISMATCH', 'DUPLICATION_UNRESOLVED'].includes(c)))
})
test('recusa: proposta que remove ou edita itens existentes (invariante append-only)', async () => {
  const { checkAppendOnly } = await import('../src/ingest/candidate.mjs')
  const { catalog } = makeCatalog()
  const base = loadTree(catalog)
  const edited = structuredClone(base)
  edited['sources.json'].sources[0].title = 'outro'
  assert.deepEqual(checkAppendOnly(base, edited).map((e) => e.code), ['APPEND_ONLY_EDITED'])
  const removed = structuredClone(base)
  delete removed['entities/demo-cozinha/demo-forno.json']
  assert.deepEqual(checkAppendOnly(base, removed).map((e) => e.code), ['APPEND_ONLY_REMOVED'])
  const rel = structuredClone(base)
  rel['relations/catalog.json'].relations.pop()
  assert.deepEqual(checkAppendOnly(base, rel).map((e) => e.code), ['APPEND_ONLY_EDITED'])
  const m = structuredClone(base)
  m['modules/d01-cozinha-teste/module.json'].title = 'x'
  assert.deepEqual(checkAppendOnly(base, m).map((e) => e.code), ['APPEND_ONLY_EDITED'])
  const led = structuredClone(base)
  led['ids-ledger.json'].issued.reverse()
  assert.deepEqual(checkAppendOnly(base, led).map((e) => e.code), ['APPEND_ONLY_EDITED'])
  const m01 = structuredClone(base)
  m01['modules/m01-infra-global/module.json'] = { x: 1 }
  const m01b = structuredClone(m01)
  m01b['modules/m01-infra-global/module.json'] = { x: 2 }
  assert.deepEqual(checkAppendOnly(m01, m01b).map((e) => e.code), ['M01_TOUCHED'])
})
test('recusa: idsToIssue divergente do derivado → IDS_MISMATCH', () => {
  const { catalog } = makeCatalog()
  const p = baseProposal(catalog)
  p.idsToIssue.pop()
  assert.ok(codes(val(p, catalog)).includes('IDS_MISMATCH'))
})
test('recusa: vocabulário não aprovado — kind novo sem vocabularyRequests é reprovado pelo validador', () => {
  const { catalog } = makeCatalog()
  const p = baseProposal(catalog)
  p.changes.entities[0].kind = 'novo-tipo'
  assert.ok(codes(val(p, catalog)).includes('CATALOG_KIND_UNKNOWN'))
})
test('vocabulário pedido: valor entra só com pedido usado, e a aprovação o lista', () => {
  const ctx = approved((p) => {
    p.changes.entities[0].kind = 'novo-tipo'
    p.vocabularyRequests = [{ file: 'entity-kinds', entry: { id: 'novo-tipo', description: 'Tipo de teste.' }, justification: 'Ensaio.', usedBy: ['demo:bolo'] }]
  })
  const kindsSchema = loadTree(ctx.catalog)['vocab/entity-kinds.json'].kinds[0]
  assert.ok(kindsSchema)
  const v = val(ctx.p, ctx.catalog)
  assert.deepEqual(v.errors, [], JSON.stringify(v.errors))
  const r = approveIt(ctx)
  assert.deepEqual(r.approval.vocabularyApproved, ['entity-kinds#novo-tipo'])
  assert.equal(apply(ctx).code, 0)
  assert.ok(loadTree(ctx.catalog)['vocab/entity-kinds.json'].kinds.some((k) => k.id === 'novo-tipo'))
})
test('recusa: pedido de vocabulário não usado ou com usedBy falso', () => {
  const { catalog } = makeCatalog()
  const p = baseProposal(catalog)
  p.vocabularyRequests = [{ file: 'entity-kinds', entry: { id: 'novo-tipo', description: 'y' }, justification: 'z', usedBy: ['demo:bolo'] }]
  const c = codes(val(p, catalog))
  assert.ok(c.includes('VOCAB_REQUEST_UNUSED') && c.includes('VOCAB_USEDBY_INVALID'))
})
test('recusa: candidato forte sem resolução de duplicação; resolução distinct libera', () => {
  const { catalog } = makeCatalog()
  const p = baseProposal(catalog)
  p.changes.entities[0].name = 'Forno' // mesmo nome de demo:forno
  const r = val(p, catalog)
  assert.ok(codes(r).includes('DUPLICATION_UNRESOLVED'))
  p.duplication = [{ candidate: 'demo:bolo', against: 'demo:forno', class: 'exact-name', resolution: 'distinct', reason: 'Coisas diferentes (teste).' }]
  const r2 = val(p, catalog)
  assert.ok(!codes(r2).includes('DUPLICATION_UNRESOLVED'), JSON.stringify(r2.errors))
})
test('recusa: reuse declarado mas a entidade continua sendo criada', () => {
  const { catalog } = makeCatalog()
  const p = baseProposal(catalog)
  p.duplication = [{ candidate: 'demo:bolo', against: 'demo:forno', class: 'near-name', resolution: 'reuse', reason: 'x' }]
  assert.ok(codes(val(p, catalog)).includes('DUPLICATION_REUSE_BUT_CREATED'))
})
test('recusa: afirmação com evidência de fonte inexistente (condição de aprovação do validador)', () => {
  const { catalog } = makeCatalog()
  const p = baseProposal(catalog)
  p.changes.claims[0].evidence[0].source = 'src:nao-existe'
  assert.ok(val(p, catalog).errors.length > 0)
})
test('recusa: afirmação validated sem evidência forte', () => {
  const { catalog } = makeCatalog()
  const p = baseProposal(catalog)
  p.changes.claims[0].validation = 'validated'
  assert.ok(codes(val(p, catalog)).includes('CATALOG_VALIDATED_WITHOUT_STRONG_EVIDENCE'))
})
test('recusa: relação com verbo fora do vocabulário', () => {
  const { catalog } = makeCatalog()
  const p = baseProposal(catalog)
  p.changes.relations[0].verb = 'inventado'
  p.changes.relations[0].id = 'demo:bolo>inventado>demo:forno'
  p.changes.module.relations[0] = { ref: 'demo:bolo>inventado>demo:forno' }
  assert.ok(codes(val(p, catalog)).includes('CATALOG_VERB_UNKNOWN'))
})
test('recusa: ícone inexistente no app', () => {
  const { catalog } = makeCatalog()
  const p = baseProposal(catalog)
  p.changes.entities[0].icon = 'icone-que-nao-existe'
  assert.ok(codes(val(p, catalog)).includes('CATALOG_ICON_UNKNOWN'))
})
test('recusa: módulo/chave não corresponde ao alvo (TARGET_MISMATCH)', () => {
  const { catalog } = makeCatalog()
  const p = baseProposal(catalog)
  p.target.moduleKey = 'd09'
  assert.ok(codes(val(p, catalog)).includes('TARGET_MISMATCH'))
})

// ── aprovação ────────────────────────────────────────────────────────────────
test('approve: recusa hash errado, frase errada e proposta inválida; só então grava approval.json', () => {
  const ctx = approved()
  const v = val(ctx.p, ctx.catalog)
  const ok = approvalStatement(ctx.p.id, v.proposalHash, v.catalogHash)
  const call = (over) => approve({ proposalPath: ctx.path, catalogDir: ctx.catalog, presentation, today: TODAY, hash: v.proposalHash, statement: ok, by: 'Fulano', ...over })
  assert.equal(call({ hash: 'a'.repeat(64) }).code, EXIT.APPROVAL)
  assert.equal(call({ statement: 'sim' }).code, EXIT.APPROVAL)
  assert.equal(call({ statement: ok + ' ' }).code, EXIT.APPROVAL)
  assert.equal(call({ by: undefined }).code, EXIT.USAGE)
  assert.equal(existsSync(join(ctx.root, 'proposals', ctx.p.id, 'approval.json')), false)
  assert.equal(call().code, 0)
  assert.equal(existsSync(join(ctx.root, 'proposals', ctx.p.id, 'approval.json')), true)
})
test('approve: proposta reprovada não é aprovável', () => {
  const ctx = approved((p) => { p.changes.entities[0].icon = 'nao-existe' })
  const r = approve({ proposalPath: ctx.path, catalogDir: ctx.catalog, presentation, today: TODAY, hash: proposalHash(ctx.p), statement: 'x', by: 'F' })
  assert.equal(r.code, EXIT.CONTENT)
})
test('apply: aprovação ausente → 4, nada gravado', () => {
  const ctx = approved()
  const before = snapshot(ctx.catalog)
  assert.equal(apply(ctx).code, EXIT.APPROVAL)
  assert.deepEqual(snapshot(ctx.catalog), before)
})
test('apply: aprovação adulterada (campo alterado sem refazer o digest) → 4', () => {
  const ctx = approved()
  approveIt(ctx)
  const f = join(ctx.root, 'proposals', ctx.p.id, 'approval.json')
  const a = JSON.parse(readFileSync(f, 'utf8'))
  a.approvedBy = 'Outra Pessoa'
  writeFileSync(f, JSON.stringify(a, null, 2))
  const before = snapshot(ctx.catalog)
  const r = apply(ctx)
  assert.equal(r.code, EXIT.APPROVAL)
  assert.equal(r.errors[0].code, 'APPROVAL_TAMPERED')
  assert.deepEqual(snapshot(ctx.catalog), before)
})
test('apply: aprovação com frase ou hash trocados e digest recalculado → 4 (a frase literal é conferida de novo)', async () => {
  const ctx = approved()
  approveIt(ctx)
  const f = join(ctx.root, 'proposals', ctx.p.id, 'approval.json')
  const a = JSON.parse(readFileSync(f, 'utf8'))
  const { sha256Hex } = await import('../src/ingest/canonical.mjs')
  a.statement = 'ok'
  const { approvalDigest: _o, ...rest } = a
  a.approvalDigest = sha256Hex(canonicalize(rest))
  writeFileSync(f, JSON.stringify(a, null, 2))
  assert.equal(apply(ctx).errors[0].code, 'APPROVAL_STATEMENT')
})
test('apply: proposta modificada depois da aprovação → 4 (proposalHash diferente), nada gravado', () => {
  const ctx = approved()
  approveIt(ctx)
  const p2 = JSON.parse(readFileSync(ctx.path, 'utf8'))
  p2.title = 'Título alterado depois'
  writeFileSync(ctx.path, JSON.stringify(p2, null, 2))
  const before = snapshot(ctx.catalog)
  const r = apply(ctx)
  assert.equal(r.code, EXIT.APPROVAL)
  assert.equal(r.errors[0].code, 'APPROVAL_HASH')
  assert.deepEqual(snapshot(ctx.catalog), before)
})
test('apply: representação diferente com o mesmo conteúdo (chaves reordenadas) é aceita; conteúdo diferente não', () => {
  const ctx = approved()
  approveIt(ctx)
  const p2 = JSON.parse(readFileSync(ctx.path, 'utf8'))
  writeFileSync(ctx.path, JSON.stringify(Object.fromEntries(Object.entries(p2).reverse())))
  assert.equal(apply(ctx).code, 0)
})
test('apply: catálogo mudou depois da aprovação (hash de catálogo divergente) → 3, nada gravado', () => {
  const ctx = approved()
  approveIt(ctx)
  const f = join(ctx.catalog, 'sources.json')
  const s = JSON.parse(readFileSync(f, 'utf8'))
  s.sources[0].title += '!'
  writeFileSync(f, JSON.stringify(s, null, 2) + '\n')
  const before = snapshot(ctx.catalog)
  assert.equal(apply(ctx).code, EXIT.BASE)
  assert.deepEqual(snapshot(ctx.catalog), before)
})
test('apply: catálogo sujo no Git → 3; sem Git e sem --allow-non-git → 3', () => {
  const ctx = approved()
  approveIt(ctx)
  assert.equal(applyProposal({ proposalPath: ctx.path, catalogDir: ctx.catalog, presentation, today: TODAY }).errors[0].code, 'NOT_GIT')
  const git = (...a) => execFileSync('git', ['-C', ctx.root, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { stdio: 'ignore' })
  git('init'); git('add', 'catalog'); git('commit', '-m', 'base')
  writeFileSync(join(ctx.catalog, 'sources.json'), readFileSync(join(ctx.catalog, 'sources.json'), 'utf8') + '\n')
  const r = applyProposal({ proposalPath: ctx.path, catalogDir: ctx.catalog, presentation, today: TODAY })
  assert.equal(r.errors[0].code, 'CATALOG_DIRTY')
  assert.equal(r.code, EXIT.BASE)
})
test('apply: catálogo limpo e versionado no Git é aceito', () => {
  const ctx = approved()
  approveIt(ctx)
  const git = (...a) => execFileSync('git', ['-C', ctx.root, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { stdio: 'ignore' })
  git('init'); git('add', 'catalog'); git('commit', '-m', 'base')
  const r = applyProposal({ proposalPath: ctx.path, catalogDir: ctx.catalog, presentation, today: TODAY })
  assert.equal(r.code, 0, JSON.stringify(r))
})
test('apply: trava existente (outra aplicação ou interrompida) → 3', () => {
  const ctx = approved()
  approveIt(ctx)
  const kb = join(ctx.root, '.kb')
  execFileSync(process.execPath, ['-e', `require('fs').mkdirSync(${JSON.stringify(kb)},{recursive:true});require('fs').writeFileSync(${JSON.stringify(join(kb, 'apply.lock'))},'x')`])
  const before = snapshot(ctx.catalog)
  assert.equal(apply(ctx).errors[0].code, 'LOCKED')
  assert.deepEqual(snapshot(ctx.catalog), before)
})
test('concorrência: alteração entre a verificação e a primeira gravação → 3, nada gravado', () => {
  const ctx = approved()
  approveIt(ctx)
  const before = snapshot(ctx.catalog)
  const r = apply(ctx, {
    beforeFirstWrite: () => {
      const f = join(ctx.catalog, 'sources.json')
      const s = JSON.parse(readFileSync(f, 'utf8'))
      s.sources[0].title += ' (editado por fora)'
      writeFileSync(f, JSON.stringify(s, null, 2) + '\n')
    },
  })
  assert.equal(r.errors[0].code, 'BASE_CHANGED_BEFORE_WRITE')
  assert.equal(r.code, EXIT.BASE)
  const after = snapshot(ctx.catalog)
  assert.deepEqual(Object.keys(after).filter((k) => !(k in before)), [])
  assert.equal(existsSync(join(ctx.root, '.kb', 'apply.lock')), false)
})
test('concorrência: arquivo compartilhado alterado por fora DURANTE a gravação → falha 5 sem sobrescrever a edição externa', () => {
  const ctx = approved()
  approveIt(ctx)
  const external = join(ctx.catalog, 'sources.json')
  const r = apply(ctx, {
    afterWrite: (i, path) => {
      if (path === 'relations/catalog.json') writeFileSync(external, readFileSync(external, 'utf8').replace('Manual do Forno', 'Manual editado por fora'))
    },
  })
  assert.equal(r.code, EXIT.FAILED)
  assert.equal(r.restored, false)
  assert.match(r.errors[0].message, /mudou durante a aplicação/)
  assert.equal(r.manifestState, 'rollback-incomplete')
  assert.ok(readFileSync(external, 'utf8').includes('Manual editado por fora'), 'a edição externa foi preservada, não sobrescrita')
  assert.equal(existsSync(join(ctx.catalog, 'modules', 'd02-confeitaria-teste')), false, 'o que a aplicação gravou foi desfeito')
})

// ── transação ────────────────────────────────────────────────────────────────
test('apply válido: grava, a árvore resultante passa no validador (saída 0), ledger só ganha os ids da proposta', () => {
  const ctx = approved()
  approveIt(ctx)
  const baseTree = loadTree(ctx.catalog)
  const r = apply(ctx)
  assert.equal(r.code, 0, JSON.stringify(r))
  const after = loadTree(ctx.catalog)
  const v = validateTree(after, { presentation })
  assert.deepEqual([v.errors, v.pending], [[], []])
  assert.equal(catalogHash(after), r.catalogHash)
  assert.equal(r.ledgerAdded, ctx.p.idsToIssue.length)
  const added = after['ids-ledger.json'].issued.slice(baseTree['ids-ledger.json'].issued.length)
  assert.deepEqual(added.map((i) => i.id).sort(), ctx.p.idsToIssue.map((i) => i.id).sort())
  assert.deepEqual(after['ids-ledger.json'].issued.slice(0, baseTree['ids-ledger.json'].issued.length), baseTree['ids-ledger.json'].issued)
  for (const [path, value] of Object.entries(baseTree)) {
    if (path.startsWith('modules/d01-') || path.startsWith('entities/')) assert.deepEqual(after[path], value, path)
  }
  assert.equal(existsSync(join(ctx.root, '.kb', 'apply.lock')), false)
  // o validador na linha de comando também fecha com 0
  const cli = spawnSync(process.execPath, [join(here, '../src/cli.mjs'), ctx.catalog, '--repo', join(here, '../../..'), '--json'], { encoding: 'utf8' })
  assert.equal(cli.status, 0, cli.stdout + cli.stderr)
})
test('apply: reaplicar a mesma proposta é recusado (ids já emitidos)', () => {
  const ctx = approved()
  approveIt(ctx)
  assert.equal(apply(ctx).code, 0)
  const r = apply(ctx)
  assert.notEqual(r.code, 0)
})
// Falha simulada DEPOIS de algumas gravações: restauração integral (bytes e pastas) de todos os arquivos e do ledger.
for (const failAt of [1, 4, 8, 11]) {
  test(`transação: falha simulada após ${failAt} gravação(ões) restaura todos os arquivos e o ledger byte a byte`, () => {
    const ctx = approved()
    approveIt(ctx)
    const before = snapshot(ctx.catalog)
    const ledgerBefore = readFileSync(join(ctx.catalog, 'ids-ledger.json'))
    const r = apply(ctx, { afterWrite: (i) => { if (i + 1 === failAt) throw new Error('falha simulada') } })
    assert.equal(r.code, EXIT.FAILED)
    assert.equal(r.restored, true)
    assert.equal(r.filesWritten.length, failAt, 'houve gravações antes da falha')
    assert.deepEqual(snapshot(ctx.catalog), before)
    assert.ok(Buffer.compare(readFileSync(join(ctx.catalog, 'ids-ledger.json')), ledgerBefore) === 0)
    assert.equal(existsSync(join(ctx.root, '.kb', 'apply.lock')), false)
    assert.equal(existsSync(join(ctx.catalog, 'modules', 'd02-confeitaria-teste')), false)
  })
}
test('transação: falha na gravação do próprio ledger (último passo) também restaura tudo', () => {
  const ctx = approved()
  approveIt(ctx)
  const before = snapshot(ctx.catalog)
  const r = apply(ctx, { beforeWrite: (i, p) => { if (p === 'ids-ledger.json') throw new Error('ledger indisponível') } })
  assert.equal(r.code, EXIT.FAILED)
  assert.equal(r.restored, true)
  assert.ok(r.filesWritten.length >= 9)
  assert.deepEqual(snapshot(ctx.catalog), before)
})
// Falha na gravação FINAL do manifesto: faz parte da transação.
const manifestPath = (ctx) => join(ctx.root, '.kb', 'backup', ctx.p.id, 'manifest.json')
const manifestState = (ctx) => JSON.parse(readFileSync(manifestPath(ctx), 'utf8')).state
function gitCatalog() {
  const ctx = approved()
  approveIt(ctx)
  const git = (...a) => execFileSync('git', ['-C', ctx.root, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.autocrlf=false', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  git('init'); git('add', 'catalog'); git('commit', '-m', 'base')
  const run = (hooks) => applyProposal({ proposalPath: ctx.path, catalogDir: ctx.catalog, presentation, today: TODAY, hooks })
  return { ...ctx, git, run }
}
/** Invariantes depois de uma falha totalmente restaurada. */
function assertRestored(ctx, r, before) {
  assert.equal(r.code, EXIT.FAILED)
  assert.equal(r.restored, true)
  assert.deepEqual(snapshot(ctx.catalog), before)
  assert.equal(ctx.git('status', '--porcelain', '--', 'catalog'), '')
  assert.equal(existsSync(join(ctx.root, '.kb', 'apply.lock')), false)
}

test('transação: falha na finalização do manifesto restaura o catálogo, marca rolled-back e permite repetir', () => {
  const ctx = gitCatalog()
  const before = snapshot(ctx.catalog)
  const r = ctx.run({ beforeFinalize: () => { throw new Error('falha simulada ao finalizar') } })
  assertRestored(ctx, r, before)
  assert.equal(r.manifestState, 'rolled-back')
  assert.equal(manifestState(ctx), 'rolled-back')
  const again = ctx.run()
  assert.equal(again.code, 0, JSON.stringify(again))
  assert.equal(manifestState(ctx), 'applied')
})
test('transação: erro real de E/S ao gravar o manifesto restaura o catálogo; o manifesto não afirma aplicação', () => {
  const ctx = gitCatalog()
  const before = snapshot(ctx.catalog)
  // uma pasta no lugar do arquivo temporário faz toda gravação seguinte do manifesto falhar de verdade
  const blocker = () => `${manifestPath(ctx)}.tmp-${process.pid}`
  const r = ctx.run({ afterWrite: (i, path) => { if (path === 'ids-ledger.json') mkdirSync(blocker()) } })
  assertRestored(ctx, r, before)
  assert.equal(r.manifestState, 'in-progress', 'não foi possível regravar: o resultado diz o estado real')
  assert.equal(manifestState(ctx), 'in-progress')
  rmSync(blocker(), { recursive: true, force: true })
  const again = ctx.run()
  assert.equal(again.code, 0, JSON.stringify(again))
  assert.equal(manifestState(ctx), 'applied')
})
test('transação: se restaurar um arquivo falhar, os demais são restaurados e o estado é rollback-incomplete', () => {
  const ctx = gitCatalog()
  const blocker = join(ctx.catalog, `sources.json.tmp-${process.pid}`)
  const r = ctx.run({ beforeFinalize: () => { mkdirSync(blocker); throw new Error('falha simulada') } })
  assert.equal(r.code, EXIT.FAILED)
  assert.equal(r.restored, false)
  assert.deepEqual(r.unrestored, ['sources.json'])
  assert.equal(manifestState(ctx), 'rollback-incomplete')
  rmSync(blocker, { recursive: true, force: true })
  assert.equal(ctx.git('status', '--porcelain', '--', 'catalog').trim(), 'M catalog/sources.json')
  assert.equal(ctx.run().errors[0].code, 'CATALOG_DIRTY', 'não reaplica sobre restauração incompleta')
})

test('o ledger é o último arquivo gravado', () => {
  const ctx = approved()
  approveIt(ctx)
  const order = []
  apply(ctx, { afterWrite: (i, p) => order.push(p) })
  assert.equal(order.at(-1), 'ids-ledger.json')
  assert.equal(order.filter((p) => p === 'ids-ledger.json').length, 1)
})

// ── CLI ──────────────────────────────────────────────────────────────────────
const run = (...args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' })
test('CLI: --json determinístico e códigos de saída (0, 1, 3, 4, 64)', () => {
  const ctx = approved()
  const a = run('proposal-validate', ctx.path, '--catalog', ctx.catalog, '--repo', join(here, '../../..'), '--json', '--date', TODAY)
  const b = run('proposal-validate', ctx.path, '--catalog', ctx.catalog, '--repo', join(here, '../../..'), '--json', '--date', TODAY)
  assert.equal(a.status, 0, a.stdout + a.stderr)
  assert.equal(a.stdout, b.stdout)
  const out = JSON.parse(a.stdout)
  assert.equal(out.proposalHash, proposalHash(ctx.p))
  assert.equal(out.statementToApprove, approvalStatement(ctx.p.id, out.proposalHash, out.catalogHash))
  assert.equal(run('proposal-apply', ctx.path, '--catalog', ctx.catalog, '--allow-non-git', '--date', TODAY).status, EXIT.APPROVAL)
  assert.equal(run('proposal-approve', ctx.path, '--catalog', ctx.catalog, '--hash', 'x', '--statement', 'x', '--by', 'F', '--date', TODAY).status, EXIT.APPROVAL)
  assert.equal(run('proposal-approve', ctx.path, '--catalog', ctx.catalog, '--date', TODAY).status, EXIT.USAGE)
  assert.equal(run('comando-inexistente').status, EXIT.USAGE)
  const bad = baseProposal(ctx.catalog)
  bad.changes.entities[0].icon = 'nao-existe'
  const badPath = writeProposal(ctx.root, { ...bad, id: '2026-12-28-ruim' })
  assert.equal(run('proposal-validate', badPath, '--catalog', ctx.catalog, '--date', TODAY).status, EXIT.CONTENT)
  const stale = baseProposal(ctx.catalog)
  stale.base.catalogHash = '0'.repeat(64)
  assert.equal(run('proposal-validate', writeProposal(ctx.root, { ...stale, id: '2026-12-28-velha' }), '--catalog', ctx.catalog, '--date', TODAY).status, EXIT.BASE)
})
test('CLI: fluxo completo validate → approve → apply com saída 0 e catálogo resultante válido', () => {
  const ctx = approved()
  const common = ['--catalog', ctx.catalog, '--repo', join(here, '../../..'), '--date', TODAY]
  const v = JSON.parse(run('proposal-validate', ctx.path, ...common, '--json').stdout)
  const ap = run('proposal-approve', ctx.path, ...common, '--hash', v.proposalHash, '--statement', v.statementToApprove, '--by', 'Fulano (teste)')
  assert.equal(ap.status, 0, ap.stdout + ap.stderr)
  const ar = run('proposal-apply', ctx.path, ...common, '--allow-non-git', '--json')
  assert.equal(ar.status, 0, ar.stdout + ar.stderr)
  const val2 = spawnSync(process.execPath, [join(here, '../src/cli.mjs'), ctx.catalog, '--repo', join(here, '../../..')], { encoding: 'utf8' })
  assert.equal(val2.status, 0, val2.stdout)
  const s = run('catalog-search', 'Bolo', ...common, '--json')
  assert.equal(JSON.parse(s.stdout).queries[0].matches[0].id, 'demo:bolo')
})
test('arquivos do kit não escrevem fora de catalog/ e .kb/ (o diretório da proposta só ganha approval.json)', () => {
  const ctx = approved()
  approveIt(ctx)
  apply(ctx)
  const top = Object.keys(snapshot(ctx.root)).filter((k) => !k.includes('/', k.endsWith('/') ? 0 : 0) || true).filter((k) => !k.startsWith('catalog') && !k.startsWith('.kb'))
  assert.deepEqual(top.sort(), ['proposals/', `proposals/${ctx.p.id}/`, `proposals/${ctx.p.id}/approval.json`, `proposals/${ctx.p.id}/proposal.json`].sort())
  rmSync(ctx.root, { recursive: true, force: true })
})

// ── CLI: id-plan sem descarte silencioso ─────────────────────────────────────
const idPlan = (...args) => {
  const { catalog } = makeCatalog()
  const before = snapshot(catalog)
  const r = run('id-plan', ...args, '--catalog', catalog)
  assert.deepEqual(snapshot(catalog), before)
  return r
}
const planned = (r) => JSON.parse(r.stdout).plan.map((p) => [p.type, p.requested, p.available])

test('CLI id-plan: um universo', () => {
  const r = idPlan('--universe', 'nx:universe/um', '--json')
  assert.equal(r.status, 0, r.stderr)
  assert.deepEqual(planned(r), [['universe', 'nx:universe/um', true]])
})
test('CLI id-plan: vários universos, todos avaliados e na ordem informada', () => {
  const r = idPlan('--universe', 'nx:universe/um', '--universe', 'nx:universe/dois', '--universe', 'nx:universe/um', '--json')
  assert.equal(r.status, 0, r.stderr)
  assert.deepEqual(planned(r), [['universe', 'nx:universe/um', true], ['universe', 'nx:universe/dois', true], ['universe', 'nx:universe/um', false]])
})
test('CLI id-plan: valores inválidos ou ocupados aparecem no resultado; valor ausente é uso incorreto', () => {
  const r = idPlan('--universe', 'demo-sem-prefixo', '--universe', 'nx:universe/demo-cozinha', '--json')
  assert.equal(r.status, 0, r.stderr)
  assert.deepEqual(planned(r).map((p) => p[2]), [false, false])
  assert.equal(idPlan('--universe').status, EXIT.USAGE)
})
test('CLI: nada informado é descartado em silêncio → uso incorreto', () => {
  for (const args of [['--universe-id', 'nx:universe/x'], ['--id-universe', 'nx:universe/x'], ['--entity', 'demo:a', 'demo:b'], ['--entity', 'demo:a', '--universes', 'nx:universe/x']]) {
    const r = idPlan(...args)
    assert.equal(r.status, EXIT.USAGE, `${args.join(' ')}: ${r.stdout}`)
  }
  const s = run('catalog-search', 'Forno', '--universe', 'nx:universe/a', '--universe', 'nx:universe/b', '--catalog', makeCatalog().catalog)
  assert.equal(s.status, EXIT.USAGE, s.stdout)
})
test('CLI catalog-search: um --universe continua filtrando', () => {
  const { catalog } = makeCatalog()
  const hit = (u) => JSON.parse(run('catalog-search', 'Forno', '--universe', u, '--catalog', catalog, '--json').stdout).queries[0].matches.length
  assert.equal(hit('nx:universe/demo-cozinha'), 1)
  assert.equal(hit('nx:universe/outro'), 0)
})

// ── resumo para aprovação (D6) ───────────────────────────────────────────────
/** Proposta com todo tipo de conteúdo: homônimo, vocabulário novo, alias, qualifier, evidência. */
function richContext() {
  return approved((p) => {
    Object.assign(p.changes.entities[0], { name: 'Forno', qualifier: 'receita', aliases: ['Bolo simples', 'Bolo, o clássico'], kind: 'novo-tipo' })
    p.vocabularyRequests = [{ file: 'entity-kinds', entry: { id: 'novo-tipo', description: 'Tipo de teste.' }, justification: 'Ensaio do resumo.', usedBy: ['demo:bolo'] }]
    p.duplication = [{ candidate: 'demo:bolo', against: 'demo:forno', class: 'exact-name', resolution: 'distinct', reason: 'Um é receita, outro é aparelho.' }]
    p.changes.homonymDecisions = [{ pair: ['demo:bolo', 'demo:forno'], decision: 'distinct', reason: 'Receita e aparelho.', decidedOn: TODAY }]
    p.idsToIssue = sortIds(deriveIds(p.changes))
  })
}
const leaves = (v) => (v !== null && typeof v === 'object' ? Object.values(v).flatMap(leaves) : [String(v)])
const cli = (ctx, command, ...args) => run(command, ctx.path, ...args, '--catalog', ctx.catalog, '--repo', join(here, '../../..'), '--date', TODAY)
const summaryOf = (text) => text.slice(text.indexOf('=== Resumo da proposta'), text.indexOf('=== Fim do resumo ===') + '=== Fim do resumo ==='.length)

test('proposal-validate mostra o resumo completo: cada valor da proposta aparece, além de hashes, arquivos e frase', () => {
  const ctx = richContext()
  const r = cli(ctx, 'proposal-validate')
  assert.equal(r.status, 0, r.stdout + r.stderr)
  const text = summaryOf(r.stdout)
  const missing = leaves(ctx.p).filter((v) => !text.includes(v))
  assert.deepEqual(missing, [])
  const json = JSON.parse(cli(ctx, 'proposal-validate', '--json').stdout)
  assert.equal(json.summary, text)
  for (const t of [json.proposalHash, json.catalogHash, ...json.wouldCreate, ...json.wouldModify]) assert.ok(text.includes(t), t)
  assert.match(text, /Vocabulário NOVO pedido \(1\)/)
  assert.match(text, /tipos de entidade: .*novo-tipo \(NOVO\)/)
  assert.match(text, /Entidades existentes reutilizadas \(1\)[\s\S]*demo:forno — Forno/)
  assert.match(text, /Ids que serão emitidos \(\d+\)/)
  assert.ok(r.stdout.includes(json.statementToApprove), 'a frase literal também aparece na saída humana')
})
test('proposal-approve mostra o mesmo resumo que proposal-validate e grava a aprovação do mesmo conteúdo', () => {
  const ctx = richContext()
  const v = JSON.parse(cli(ctx, 'proposal-validate', '--json').stdout)
  const r = cli(ctx, 'proposal-approve', '--hash', v.proposalHash, '--statement', v.statementToApprove, '--by', 'Fulano (teste)')
  assert.equal(r.status, 0, r.stdout + r.stderr)
  assert.equal(summaryOf(r.stdout), v.summary)
  const approval = JSON.parse(readFileSync(join(dirname(ctx.path), 'approval.json'), 'utf8'))
  assert.equal(approval.proposalHash, v.proposalHash)
  assert.equal(approval.statement, v.statementToApprove)
})
test('resumo: proposta alterada muda o resumo e o hash; o hash antigo continua recusado e nada é gravado', () => {
  const ctx = richContext()
  const v = JSON.parse(cli(ctx, 'proposal-validate', '--json').stdout)
  ctx.p.changes.entities[1].summary = 'Texto trocado depois da leitura.'
  writeProposal(ctx.root, ctx.p)
  const r = cli(ctx, 'proposal-approve', '--hash', v.proposalHash, '--statement', v.statementToApprove, '--by', 'F')
  assert.equal(r.status, EXIT.APPROVAL, r.stdout)
  assert.equal(existsSync(join(dirname(ctx.path), 'approval.json')), false)
  const again = JSON.parse(cli(ctx, 'proposal-validate', '--json').stdout)
  assert.notEqual(again.proposalHash, v.proposalHash)
  assert.ok(again.summary.includes('Texto trocado depois da leitura.'))
})
test('resumo: texto da proposta não falsifica linhas nem envia códigos de controle ao terminal', () => {
  const ctx = approved((p) => {
    p.changes.entities[0].summary = 'Linha um.\nVÁLIDA\u001b[2Jfim\u202e'
  })
  const r = cli(ctx, 'proposal-validate')
  assert.equal(r.status, 0, r.stdout + r.stderr)
  const text = summaryOf(r.stdout)
  assert.ok(text.includes('Linha um.\\nVÁLIDA\\u001b[2Jfim\\u202e'), text)
  assert.ok(!/[\u001b\u202e]/.test(r.stdout))
})
test('resumo: também aparece quando a proposta tem erros, sem oferecer frase de aprovação', () => {
  const ctx = approved((p) => { p.changes.entities[0].name = 'Forno' })
  const r = JSON.parse(cli(ctx, 'proposal-validate', '--json').stdout)
  assert.equal(r.statementToApprove, null)
  assert.match(r.summary, /demo:bolo × demo:forno \(exact-name\): SEM RESOLUÇÃO/)
})
test('resumo: com a base desatualizada, não afirma que nada é reutilizado', () => {
  const ctx = approved((p) => { p.base.catalogHash = '0'.repeat(64) })
  const r = JSON.parse(cli(ctx, 'proposal-validate', '--json').stdout)
  assert.match(r.summary, /NÃO foram calculados/)
  assert.match(r.summary, /reutilizadas \(não calculado\)/)
})
