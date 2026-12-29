// Validação de proposta (proposal-validate): esquema + invariantes de D5 + validador do catálogo sobre a árvore
// candidata em memória. NÃO escreve nada (contrato: design.md, D6.2).
import Ajv2020 from 'ajv/dist/2020.js'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadTree } from '../load.mjs'
import { DEFAULT_SCHEMA_DIR, validateTree } from '../validate.mjs'
import { catalogHash, proposalHash } from './canonical.mjs'
import { buildCandidate, checkAppendOnly, deriveIds, ProposalError, sortIds, vocabKey } from './candidate.mjs'
import { CLASS_ORDER, entitiesOf, searchEntities, STRONG } from './search.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const PROPOSAL_SCHEMA = join(here, '../../schema/proposal.schema.json')

let compiled = null
function proposalSchema() {
  if (compiled) return compiled
  const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, allowUnionTypes: true })
  for (const f of readdirSync(DEFAULT_SCHEMA_DIR).filter((f) => f.endsWith('.schema.json'))) ajv.addSchema(JSON.parse(readFileSync(join(DEFAULT_SCHEMA_DIR, f), 'utf8')))
  compiled = ajv.compile(JSON.parse(readFileSync(PROPOSAL_SCHEMA, 'utf8')))
  return compiled
}

/** Uso real de cada valor de vocabulário pedido (`usedBy` precisa existir e usar o valor). */
function checkVocabularyUse(proposal) {
  const errors = []
  const c = proposal.changes
  for (const req of proposal.vocabularyRequests) {
    const v = req.entry
    const users = []
    if (req.file === 'entity-kinds') users.push(...c.entities.filter((e) => e.kind === v.id).map((e) => e.id))
    else if (req.file === 'relation-verbs') users.push(...[...c.relations, ...c.module.relations].filter((r) => r.verb === v.id).map((r) => r.id ?? r.ref))
    else if (req.file === 'namespaces') users.push(...c.entities.filter((e) => e.id.split(':')[0] === v.id).map((e) => e.id))
    else if (req.file === 'source-kinds') users.push(...c.sources.filter((s) => s.kind === v.id).map((s) => s.id))
    else users.push(...c.entities.filter((e) => Object.keys(e.attributes ?? {}).includes(`${req.file.split('/')[1]}.${v.name}`)).map((e) => e.id))
    if (!users.length) errors.push({ code: 'VOCAB_REQUEST_UNUSED', message: `${vocabKey(req)}: nenhuma entidade, relação ou fonte desta proposta usa o valor pedido` })
    for (const u of req.usedBy) if (!users.includes(u)) errors.push({ code: 'VOCAB_USEDBY_INVALID', message: `${vocabKey(req)}: "${u}" não usa o valor` })
  }
  return errors
}

/** Candidatos fortes de cada entidade nova precisam de resolução registrada (D8). */
function checkDuplication(proposal, baseTree) {
  const errors = []
  const info = []
  const existing = entitiesOf(baseTree)
  const created = proposal.changes.entities
  for (const e of created) {
    // O nome com o qualifier também é termo; o qualifier sozinho não (seria comparado como se fosse um nome).
    const names = [e.name, ...(e.aliases ?? [])]
    const terms = [e.id, ...names, ...(e.qualifier ? names.map((n) => `${n} ${e.qualifier}`) : []), ...(e.acronyms ?? [])]
    const found = new Map()
    const others = [...existing, ...created.filter((x) => x.id !== e.id)]
    for (const t of terms) for (const m of searchEntities(others, t)) if (!found.has(m.id) || CLASS_ORDER.indexOf(m.class) < CLASS_ORDER.indexOf(found.get(m.id).class)) found.set(m.id, m)
    for (const m of [...found.values()].sort((a, b) => (a.id < b.id ? -1 : 1))) {
      const rec = proposal.duplication.find((d) => d.candidate === e.id && d.against === m.id)
      info.push({ candidate: e.id, against: m.id, class: m.class, resolved: rec?.resolution ?? null })
      if (STRONG.has(m.class) && !rec) errors.push({ code: 'DUPLICATION_UNRESOLVED', message: `"${e.id}" × "${m.id}" (${m.class}): registre reuse, distinct ou not-applicable em duplication` })
    }
  }
  for (const d of proposal.duplication) {
    const against = existing.some((x) => x.id === d.against) || created.some((x) => x.id === d.against)
    if (!created.some((x) => x.id === d.candidate)) {
      if (d.resolution !== 'reuse') errors.push({ code: 'DUPLICATION_UNKNOWN', message: `duplication: "${d.candidate}" não é entidade desta proposta` })
    }
    if (!against) errors.push({ code: 'DUPLICATION_UNKNOWN', message: `duplication: "${d.against}" não existe` })
    if (d.resolution === 'reuse' && created.some((x) => x.id === d.candidate)) errors.push({ code: 'DUPLICATION_REUSE_BUT_CREATED', message: `"${d.candidate}" foi resolvida como reuse e continua sendo criada` })
  }
  return { errors, info }
}

/** Entidades já existentes no catálogo que a proposta referencia (decisões de homônimo só comparam, não reutilizam). */
function reusedEntities(proposal, baseTree) {
  const existing = new Map(entitiesOf(baseTree).map((e) => [e.id, e]))
  const created = new Set(proposal.changes.entities.map((e) => e.id))
  const found = new Set(proposal.duplication.filter((d) => d.resolution === 'reuse').map((d) => d.against))
  const walk = (v) => {
    if (typeof v === 'string') found.add(v)
    else if (v && typeof v === 'object') Object.values(v).forEach(walk)
  }
  const { homonymDecisions: _compared, ...used } = proposal.changes
  walk(used)
  return [...found].filter((id) => existing.has(id) && !created.has(id)).sort().map((id) => {
    const { name, qualifier } = existing.get(id)
    return { id, name, ...(qualifier ? { qualifier } : {}) }
  })
}

/**
 * @param {any} proposal conteúdo de proposal.json (já lido)
 * @param {{ catalogDir: string, presentation?: any, today: string }} opts
 */
export function validateProposal(proposal, opts) {
  const result = { errors: [], pending: [], proposalHash: null, catalogHash: null, baseStale: false, duplication: [], candidate: null }
  const check = proposalSchema()
  if (!check(proposal)) {
    result.errors = check.errors.map((e) => ({ code: 'PROPOSAL_SCHEMA', message: `${e.instancePath || '/'} ${e.message}` }))
    return result
  }
  result.proposalHash = proposalHash(proposal)
  const base = loadTree(opts.catalogDir)
  result.catalogHash = catalogHash(base)
  if (proposal.base.catalogHash !== result.catalogHash) {
    result.baseStale = true
    result.errors.push({ code: 'BASE_STALE', message: 'o catálogo mudou desde a preparação da proposta (catalogHash diferente)' })
    return result
  }
  const baseCheck = validateTree(base, { presentation: opts.presentation })
  if (baseCheck.errors.length) {
    result.errors.push({ code: 'BASE_INVALID', message: `a base já tem ${baseCheck.errors.length} erro(s) do validador` })
    return result
  }
  const c = proposal.changes
  const m = c.module.module
  if (m.key !== proposal.target.moduleKey) result.errors.push({ code: 'TARGET_MISMATCH', message: 'target.moduleKey difere de changes.module.module.key' })
  if (m.universe !== proposal.target.universe) result.errors.push({ code: 'TARGET_MISMATCH', message: 'target.universe difere de changes.module.module.universe' })
  if (c.module.appearances.length === 0 && c.module.topics.length === 0) result.errors.push({ code: 'MODULE_EMPTY', message: 'o módulo novo precisa de aparições ou tópicos' })

  const declared = JSON.stringify(sortIds(proposal.idsToIssue))
  const derived = JSON.stringify(sortIds(deriveIds(c)))
  if (declared !== derived) result.errors.push({ code: 'IDS_MISMATCH', message: 'idsToIssue não corresponde aos ids criados por changes (recalculado pelo kit)' })

  result.errors.push(...checkVocabularyUse(proposal))
  const dup = checkDuplication(proposal, base)
  result.errors.push(...dup.errors)
  result.duplication = dup.info
  result.reused = reusedEntities(proposal, base)
  if (result.errors.length) return result

  let built
  try {
    built = buildCandidate(base, proposal, opts.today)
  } catch (e) {
    if (e instanceof ProposalError) {
      result.errors.push({ code: e.code, message: e.message })
      return result
    }
    throw e
  }
  result.errors.push(...checkAppendOnly(base, built.tree))
  if (result.errors.length) return result
  const v = validateTree(built.tree, { presentation: opts.presentation })
  result.errors.push(...v.errors.map((e) => ({ code: `CATALOG_${e.code}`, message: `${e.file}: ${e.message}` })))
  result.pending.push(...v.pending.map((p) => ({ code: p.code, message: `${p.file}: ${p.message}` })))
  result.candidate = { tree: built.tree, created: built.created, modified: built.modified, hash: catalogHash(built.tree) }
  return result
}
