// Árvore candidata: base + proposta, TUDO EM MEMÓRIA (a validação nunca escreve; contrato: design.md, D3, D5, D7).
// Só acrescenta (v1): arquivos novos e itens acrescentados a arquivos compartilhados.
import { entityFileName } from '../normalize.mjs'
import { deepEqual } from './canonical.mjs'

export class ProposalError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

/** Arquivos compartilhados em que a v1 pode acrescentar itens, e o campo que guarda a coleção. */
const SHARED = {
  'universes.json': 'universes',
  'relations/catalog.json': 'relations',
  'sources.json': 'sources',
  'decisions/homonyms.json': 'decisions',
  'ids-ledger.json': 'issued',
  'vocab/entity-kinds.json': 'kinds',
  'vocab/relation-verbs.json': 'verbs',
  'vocab/namespaces.json': 'namespaces',
  'vocab/source-kinds.json': 'kinds',
}
const VOCAB_FIELD = { 'entity-kinds': 'kinds', 'relation-verbs': 'verbs', namespaces: 'namespaces', 'source-kinds': 'kinds' }

export const M01_PREFIX = 'modules/m01-infra-global/'

const universeSlug = (id) => id.split('/')[1]
export const entityPath = (e) => {
  const dir = e.presence === 'sketch' && !e.primaryUniverse ? '_sketches' : e.primaryUniverse ? universeSlug(e.primaryUniverse) : null
  if (!dir) throw new ProposalError('ENTITY_NO_LOCATION', `a entidade "${e.id}" precisa de primaryUniverse (ou ser sketch sem universo)`)
  return `entities/${dir}/${entityFileName(e.id)}`
}
export const contentFileName = (subject) => `${subject.replace(/[:/]/g, '-')}.json`

/** Chave de uso de um pedido de vocabulário (também registrada na aprovação). */
export function vocabKey(req) {
  const k = req.file.startsWith('attributes/') ? req.entry.name : req.entry.id
  return `${req.file}#${k}`
}

/** Ids que a proposta cria, derivados de `changes` (o campo idsToIssue é conferido contra esta lista). */
export function deriveIds(changes) {
  const out = []
  for (const u of changes.universes) out.push({ id: u.id, type: 'universe' })
  for (const s of changes.sources) out.push({ id: s.id, type: 'source' })
  for (const e of changes.entities) out.push({ id: e.id, type: 'entity' })
  const m = changes.module.module
  out.push({ id: m.id, type: 'module' }, { id: m.key, type: 'module-key' })
  for (const s of m.structure) out.push({ id: s.id, type: 'local' })
  for (const t of changes.module.topics) out.push({ id: t.id, type: 'local' })
  for (const c of changes.claims) out.push({ id: c.id, type: 'claim' })
  return out
}
export const sortIds = (l) => [...l].sort((a, b) => (a.type + a.id < b.type + b.id ? -1 : a.type + a.id > b.type + b.id ? 1 : 0))

/**
 * @returns {{ tree: Record<string, any>, created: string[], modified: string[] }}
 * @throws {ProposalError} colisão de caminho ou pedido de vocabulário inaplicável
 */
export function buildCandidate(base, proposal, issuedOn) {
  const tree = structuredClone(base)
  const created = []
  const modified = []
  const put = (path, value) => {
    if (path in base || path in tree) throw new ProposalError('PATH_EXISTS', `"${path}" já existe: a v1 só acrescenta, não substitui`)
    tree[path] = value
    created.push(path)
  }
  const append = (path, field, items) => {
    if (!items.length) return
    if (!(path in tree)) throw new ProposalError('SHARED_FILE_MISSING', `"${path}" não existe na base`)
    if (!modified.includes(path)) modified.push(path)
    tree[path][field] = [...tree[path][field], ...items]
  }
  const c = proposal.changes
  append('universes.json', 'universes', c.universes)
  for (const e of c.entities) put(entityPath(e), e)
  append('relations/catalog.json', 'relations', c.relations)
  append('sources.json', 'sources', c.sources)
  if (c.claims.length) put(`claims/${proposal.id}.json`, { claims: c.claims })
  append('decisions/homonyms.json', 'decisions', c.homonymDecisions)

  const m = c.module
  const key = m.module.key
  const slug = m.module.id.split('/')[1]
  const dir = `modules/${slug}`
  put(`${dir}/module.json`, m.module)
  put(`${dir}/appearances.json`, { module: key, appearances: m.appearances })
  put(`${dir}/topics.json`, { module: key, topics: m.topics })
  put(`${dir}/relations.json`, { module: key, relations: m.relations })
  for (const item of m.content) put(`${dir}/content/${contentFileName(item.subject)}`, item)

  for (const req of proposal.vocabularyRequests) {
    if (req.file.startsWith('attributes/')) {
      const path = `vocab/${req.file}.json`
      const { name, ...def } = req.entry
      if (!name) throw new ProposalError('VOCAB_REQUEST_SHAPE', `${req.file}: o pedido precisa de entry.name`)
      if (path in tree) {
        if (name in tree[path].attributes) throw new ProposalError('VOCAB_EXISTS', `${req.file}: "${name}" já existe`)
        tree[path].attributes = { ...tree[path].attributes, [name]: def }
        if (!modified.includes(path)) modified.push(path)
      } else {
        put(path, { namespace: req.file.split('/')[1], attributes: { [name]: def } })
      }
    } else {
      const path = `vocab/${req.file}.json`
      const field = VOCAB_FIELD[req.file]
      if (!req.entry.id) throw new ProposalError('VOCAB_REQUEST_SHAPE', `${req.file}: o pedido precisa de entry.id`)
      if (tree[path][field].some((x) => x.id === req.entry.id)) throw new ProposalError('VOCAB_EXISTS', `${req.file}: "${req.entry.id}" já existe`)
      append(path, field, [req.entry])
    }
  }

  append('ids-ledger.json', 'issued', sortIds(deriveIds(c)).map((i) => ({ id: i.id, type: i.type, issuedOn })))
  return { tree, created: created.sort(), modified: modified.sort() }
}

/**
 * Invariantes de D5.1 e D5.2 sobre base × candidata. Devolve lista de erros `{ code, message }`.
 * Arquivo existente só pode mudar pelo acréscimo de itens à coleção dos compartilhados.
 */
export function checkAppendOnly(base, candidate) {
  const errors = []
  for (const [path, before] of Object.entries(base)) {
    if (!(path in candidate)) {
      errors.push({ code: 'APPEND_ONLY_REMOVED', message: `"${path}" foi removido` })
      continue
    }
    const after = candidate[path]
    if (deepEqual(before, after)) continue
    if (path.startsWith(M01_PREFIX)) {
      errors.push({ code: 'M01_TOUCHED', message: `"${path}" pertence ao M01 e não pode mudar` })
      continue
    }
    const isAttributes = /^vocab\/attributes\/[a-z][a-z0-9]*\.json$/.test(path)
    const field = SHARED[path]
    if (!field && !isAttributes) {
      errors.push({ code: 'APPEND_ONLY_EDITED', message: `"${path}" já existe e não é arquivo compartilhado: a v1 não edita` })
      continue
    }
    const { [field ?? 'attributes']: bv, ...bRest } = before
    const { [field ?? 'attributes']: av, ...aRest } = after
    if (!deepEqual(bRest, aRest)) {
      errors.push({ code: 'APPEND_ONLY_EDITED', message: `"${path}": só a coleção "${field ?? 'attributes'}" pode crescer` })
    } else if (isAttributes) {
      if (!Object.entries(bv).every(([k, v]) => k in av && deepEqual(v, av[k]))) errors.push({ code: 'APPEND_ONLY_EDITED', message: `"${path}": atributo existente alterado ou removido` })
    } else if (!Array.isArray(bv) || av.length < bv.length || !bv.every((v, i) => deepEqual(v, av[i]))) {
      errors.push({ code: 'APPEND_ONLY_EDITED', message: `"${path}": item existente alterado, reordenado ou removido` })
    }
  }
  return errors
}
