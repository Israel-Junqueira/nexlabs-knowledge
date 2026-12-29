// catalog-search: candidatos a duplicação (contrato: design.md, D8). Reutiliza normalize.mjs, sem reimplementar.
// A busca classifica a EVIDÊNCIA de semelhança; nunca decide que há duplicação confirmada.
import { isNearName, normalizeAcronym, normalizeName } from '../normalize.mjs'

export const CLASS_ORDER = ['identical-id', 'exact-name', 'alias', 'acronym', 'near-name']
export const STRONG = new Set(['identical-id', 'exact-name', 'alias', 'acronym'])

/** Entidades de uma árvore de catálogo (`entities/<pasta>/<arquivo>.json`). */
export function entitiesOf(tree) {
  const out = []
  for (const [p, v] of Object.entries(tree)) if (/^entities\/[^/]+\/[^/]+\.json$/.test(p) && v && v.id) out.push(v)
  return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/** Chaves dos módulos em que cada entidade aparece (`modules/<slug>/appearances.json`). */
export function modulesByEntity(tree) {
  const map = new Map()
  for (const [p, v] of Object.entries(tree)) {
    if (!/^modules\/[^/]+\/appearances\.json$/.test(p) || !v || !Array.isArray(v.appearances)) continue
    for (const a of v.appearances) {
      if (!map.has(a.entity)) map.set(a.entity, new Set())
      map.get(a.entity).add(v.module)
    }
  }
  return map
}

function classesFor(term, entity) {
  const found = new Set()
  if (term === entity.id) found.add('identical-id')
  const tn = normalizeName(term)
  const ta = normalizeAcronym(term)
  const name = normalizeName(entity.name)
  const aliases = (entity.aliases ?? []).map(normalizeName).filter(Boolean)
  const acronyms = (entity.acronyms ?? []).map(normalizeAcronym).filter(Boolean)
  // D8: nome ou alias acompanhado do qualifier (nas duas ordens) identifica a entidade tanto quanto o próprio nome ou
  // alias. O qualifier sozinho é contexto compartilhado por várias entidades: só evidência fraca.
  const qualifier = normalizeName(entity.qualifier ?? '')
  const qualified = (n) => (n && qualifier ? [`${n} ${qualifier}`, `${qualifier} ${n}`] : [])
  if (tn && name && (tn === name || qualified(name).includes(tn))) found.add('exact-name')
  if (tn && tn !== name && aliases.some((a) => a === tn || qualified(a).includes(tn))) found.add('alias')
  if (ta && acronyms.includes(ta)) found.add('acronym')
  if (tn && ![...found].some((c) => c === 'exact-name' || c === 'alias')) {
    if (tn === qualifier || [name, ...aliases].some((n) => n && isNearName(tn, n))) found.add('near-name')
  }
  return CLASS_ORDER.filter((c) => found.has(c))
}

/**
 * @param {any[]} entities lista de entidades (do catálogo ou da proposta)
 * @param {string} term nome, alias, sigla ou id
 * @param {{ kind?: string, universe?: string, modules?: Map<string, Set<string>> }} [opts]
 */
export function searchEntities(entities, term, opts = {}) {
  const matches = []
  for (const e of entities) {
    if (opts.kind && e.kind !== opts.kind) continue
    if (opts.universe && e.primaryUniverse !== opts.universe && !(e.secondaryUniverses ?? []).includes(opts.universe)) continue
    const classes = classesFor(term, e)
    if (!classes.length) continue
    matches.push({
      id: e.id,
      name: e.name,
      ...(e.qualifier ? { qualifier: e.qualifier } : {}),
      kind: e.kind,
      universe: e.primaryUniverse ?? null,
      modules: [...(opts.modules?.get(e.id) ?? [])].sort(),
      class: classes[0],
      classes,
    })
  }
  matches.sort((a, b) => CLASS_ORDER.indexOf(a.class) - CLASS_ORDER.indexOf(b.class) || (a.id < b.id ? -1 : 1))
  return matches
}

/** Consulta em lote: cada item é uma string ou `{ term, kind?, universe? }`. */
export function catalogSearch(tree, queries) {
  const entities = entitiesOf(tree)
  const modules = modulesByEntity(tree)
  return {
    queries: queries.map((q) => {
      const item = typeof q === 'string' ? { term: q } : q
      return { term: item.term, matches: searchEntities(entities, item.term, { kind: item.kind, universe: item.universe, modules }) }
    }),
  }
}
