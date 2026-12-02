// Validador do catálogo de conhecimento do NEXLABS (A3.1).
// Entrada: árvore { 'caminho/relativo.json': valor } (ver load.mjs).
// Saída: { errors, pending, ok } — erros bloqueiam; pendências pedem uma decisão registrada.
import Ajv2020 from 'ajv/dist/2020.js'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { entityFileName, isNearName, normalizeAcronym, normalizeName } from './normalize.mjs'

const here = dirname(fileURLToPath(import.meta.url))
export const DEFAULT_SCHEMA_DIR = join(here, '../../../knowledge/schema')

// ---------------------------------------------------------------- esquemas

let compiled = null
function schemas(schemaDir = DEFAULT_SCHEMA_DIR) {
  if (compiled && compiled.dir === schemaDir) return compiled
  const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, allowUnionTypes: true })
  for (const f of readdirSync(schemaDir).filter((f) => f.endsWith('.schema.json'))) {
    ajv.addSchema(JSON.parse(readFileSync(join(schemaDir, f), 'utf8')))
  }
  const get = (name, def) => ajv.getSchema(`https://nexlabs.knowledge/schema/${name}${def ? `#/$defs/${def}` : ''}`)
  compiled = {
    dir: schemaDir,
    universes: get('universes.schema.json'),
    entity: get('entity.schema.json'),
    relations: get('relations.schema.json'),
    moduleRelations: get('module-relations.schema.json'),
    claims: get('claims.schema.json'),
    sources: get('sources.schema.json'),
    module: get('module.schema.json'),
    appearances: get('appearances.schema.json'),
    topics: get('topics.schema.json'),
    content: get('content.schema.json'),
    legacy: get('legacy-ids.schema.json'),
    homonyms: get('homonyms.schema.json'),
    ledger: get('ids-ledger.schema.json'),
    namespaces: get('vocab.schema.json', 'namespaces'),
    entityKinds: get('vocab.schema.json', 'entityKinds'),
    sourceKinds: get('vocab.schema.json', 'sourceKinds'),
    relationVerbs: get('vocab.schema.json', 'relationVerbs'),
    evidenceQuality: get('vocab.schema.json', 'evidenceQuality'),
    attributes: get('vocab.schema.json', 'attributes'),
  }
  return compiled
}

// Qual contrato vale para cada caminho. Arquivos fora desta lista são recusados.
function classify(path) {
  const fixed = {
    'universes.json': 'universes',
    'sources.json': 'sources',
    'ids-ledger.json': 'ledger',
    'relations/catalog.json': 'relations',
    'decisions/homonyms.json': 'homonyms',
    'vocab/namespaces.json': 'namespaces',
    'vocab/entity-kinds.json': 'entityKinds',
    'vocab/source-kinds.json': 'sourceKinds',
    'vocab/relation-verbs.json': 'relationVerbs',
    'vocab/evidence-quality.json': 'evidenceQuality',
  }
  if (fixed[path]) return fixed[path]
  if (/^vocab\/attributes\/[a-z][a-z0-9]*\.json$/.test(path)) return 'attributes'
  if (/^claims\/[^/]+\.json$/.test(path)) return 'claims'
  if (/^entities\/[^/]+\/[^/]+\.json$/.test(path)) return 'entity'
  const m = /^modules\/[^/]+\/(module|appearances|topics|relations|legacy-ids)\.json$/.exec(path)
  if (m) return { module: 'module', appearances: 'appearances', topics: 'topics', relations: 'moduleRelations', 'legacy-ids': 'legacy' }[m[1]]
  if (/^modules\/[^/]+\/content\/[^/]+\.json$/.test(path)) return 'content'
  return null
}

// ---------------------------------------------------------------- validação

/**
 * @param {Record<string, any>} tree
 * @param {{ presentation?: { icons: Set<string>, diagrams: Set<string> }, schemaDir?: string }} [opts]
 */
export function validateTree(tree, opts = {}) {
  const errors = []
  const pending = []
  const err = (code, file, message) => errors.push({ code, file, message })
  const S = schemas(opts.schemaDir)

  // 1. JSON legível, arquivo conhecido e contrato respeitado ---------------
  for (const [path, value] of Object.entries(tree)) {
    if (value && value.__parseError) {
      err('JSON_PARSE', path, value.__parseError)
      continue
    }
    const kind = classify(path)
    if (!kind) {
      err('UNKNOWN_FILE', path, 'arquivo fora da estrutura prevista de knowledge/')
      continue
    }
    const check = S[kind]
    if (!check(value)) {
      for (const e of check.errors) err('SCHEMA', path, `${e.instancePath || '/'} ${e.message}${e.params?.allowedValues ? ` (${e.params.allowedValues.join(', ')})` : ''}`)
    }
  }
  // As regras de conteúdo só fazem sentido sobre arquivos que respeitam o contrato.
  if (errors.length) return finish(errors, pending)

  const get = (p, fallback) => tree[p] ?? fallback
  const files = (re) => Object.keys(tree).filter((p) => re.test(p)).sort()

  // 2. Vocabulários --------------------------------------------------------
  const namespaces = new Map(get('vocab/namespaces.json', { namespaces: [] }).namespaces.map((n) => [n.id, n]))
  const entityKinds = new Set(get('vocab/entity-kinds.json', { kinds: [] }).kinds.map((k) => k.id))
  const sourceKinds = new Set(get('vocab/source-kinds.json', { kinds: [] }).kinds.map((k) => k.id))
  const verbs = new Set(get('vocab/relation-verbs.json', { verbs: [] }).verbs.map((v) => v.id))
  const attrVocab = new Map()
  for (const p of files(/^vocab\/attributes\//)) {
    const v = tree[p]
    if (`vocab/attributes/${v.namespace}.json` !== p) err('VOCAB_MISMATCH', p, `o arquivo deve se chamar ${v.namespace}.json`)
    attrVocab.set(v.namespace, v.attributes)
  }
  for (const [p, list] of [
    ['vocab/namespaces.json', get('vocab/namespaces.json', { namespaces: [] }).namespaces],
    ['vocab/entity-kinds.json', get('vocab/entity-kinds.json', { kinds: [] }).kinds],
    ['vocab/source-kinds.json', get('vocab/source-kinds.json', { kinds: [] }).kinds],
    ['vocab/relation-verbs.json', get('vocab/relation-verbs.json', { verbs: [] }).verbs],
    ['vocab/evidence-quality.json', get('vocab/evidence-quality.json', { levels: [] }).levels],
  ]) {
    const seen = new Set()
    for (const e of list) {
      if (seen.has(e.id)) err('VOCAB_DUPLICATE', p, `"${e.id}" aparece duas vezes`)
      seen.add(e.id)
    }
  }
  if (!tree['vocab/namespaces.json']) err('VOCAB_MISSING', 'vocab/namespaces.json', 'vocabulário obrigatório ausente')
  if (!tree['vocab/relation-verbs.json']) err('VOCAB_MISSING', 'vocab/relation-verbs.json', 'vocabulário obrigatório ausente')
  const nx = [...namespaces.values()].find((n) => n.purpose === 'nexlabs')
  const nxTypeOk = (id) => {
    const m = /^([a-z]+):([a-z]+)\//.exec(id)
    return m && nx && m[1] === nx.id && nx.types.includes(m[2])
  }

  // 3. Registro de todos os ids atuais -----------------------------------
  /** id -> { type, file } */
  const current = new Map()
  const register = (id, type, file) => {
    if (current.has(id)) {
      const prev = current.get(id)
      err('ID_DUPLICATE', file, `id "${id}" já usado em ${prev.file} (${prev.type})`)
      return
    }
    current.set(id, { type, file })
  }

  const universes = new Map()
  for (const u of get('universes.json', { universes: [] }).universes) {
    register(u.id, 'universe', 'universes.json')
    universes.set(u.id, u)
    if (!nxTypeOk(u.id)) err('NX_TYPE_UNKNOWN', 'universes.json', `"${u.id}": tipo nx não declarado em vocab/namespaces.json`)
    icon(u.icon, 'universes.json', u.id)
  }

  const sources = new Map()
  for (const s of get('sources.json', { sources: [] }).sources) {
    register(s.id, 'source', 'sources.json')
    sources.set(s.id, s)
    if (!sourceKinds.has(s.kind)) err('SOURCE_KIND_UNKNOWN', 'sources.json', `"${s.id}": tipo "${s.kind}" não existe em vocab/source-kinds.json`)
  }

  // Entidades
  const entities = new Map()
  for (const p of files(/^entities\//)) {
    const e = tree[p]
    register(e.id, 'entity', p)
    entities.set(e.id, { ...e, file: p })
  }
  for (const e of entities.values()) {
    const p = e.file
    const ns = e.id.split(':')[0]
    const nsDef = namespaces.get(ns)
    if (!nsDef) err('NAMESPACE_UNKNOWN', p, `namespace "${ns}" não existe em vocab/namespaces.json`)
    else if (nsDef.purpose !== 'entity') err('ENTITY_NAMESPACE_NOT_ALLOWED', p, `"${ns}" não é namespace de entidade (finalidade: ${nsDef.purpose})`)
    if (!entityKinds.has(e.kind)) err('KIND_UNKNOWN', p, `tipo "${e.kind}" não existe em vocab/entity-kinds.json`)
    const [, dir, base] = p.split('/')
    if (base !== entityFileName(e.id)) err('ENTITY_FILENAME', p, `o arquivo deve se chamar ${entityFileName(e.id)}`)
    const expectedDir = e.presence === 'sketch' && !e.primaryUniverse ? '_sketches' : e.primaryUniverse?.split('/')[1]
    if (dir !== expectedDir) err('ENTITY_LOCATION', p, `a entidade deve ficar em entities/${expectedDir}/`)
    for (const u of [e.primaryUniverse, ...(e.secondaryUniverses ?? [])].filter(Boolean)) {
      if (!universes.has(u)) err('REF_MISSING', p, `universo "${u}" não existe`)
    }
    if (e.icon) icon(e.icon, p, e.id)
    for (const [key, value] of Object.entries(e.attributes ?? {})) {
      const [ans, name] = key.split('.')
      const vocab = attrVocab.get(ans)
      if (!vocab) err('ATTRIBUTE_NAMESPACE_UNKNOWN', p, `atributo "${key}": não existe vocab/attributes/${ans}.json`)
      else if (!vocab[name]) err('ATTRIBUTE_UNKNOWN', p, `atributo "${key}" não está declarado em vocab/attributes/${ans}.json`)
      else {
        const def = vocab[name]
        if (typeof value !== def.type) err('ATTRIBUTE_TYPE', p, `atributo "${key}" deve ser ${def.type}`)
        else if (def.enum && !def.enum.includes(value)) err('ATTRIBUTE_TYPE', p, `atributo "${key}" aceita só: ${def.enum.join(', ')}`)
      }
    }
  }

  // Módulos e seus arquivos
  const modules = new Map() // key -> info
  const moduleDirs = new Map()
  for (const p of files(/^modules\/[^/]+\/module\.json$/)) {
    const m = tree[p]
    const dir = p.split('/')[1]
    if (modules.has(m.key)) {
      err('MODULE_KEY_DUPLICATE', p, `chave de módulo "${m.key}" já usada em ${modules.get(m.key).file}`)
      continue
    }
    register(m.id, 'module', p)
    register(m.key, 'module-key', p)
    if (!nxTypeOk(m.id)) err('NX_TYPE_UNKNOWN', p, `"${m.id}": tipo nx não declarado`)
    const slug = m.id.split('/')[1]
    if (dir !== slug) err('MODULE_LOCATION', p, `a pasta do módulo deve ser modules/${slug}/`)
    if (!slug.startsWith(`${m.key}-`)) err('MODULE_LOCATION', p, `o slug "${slug}" deve começar com a chave "${m.key}-"`)
    if (!universes.has(m.universe)) err('REF_MISSING', p, `universo "${m.universe}" não existe`)
    if (m.area) icon(m.area.icon, p, 'area')
    const info = { ...m, file: p, dir, locals: new Map(), appearances: new Map(), relations: new Map(), contents: new Map() }
    modules.set(m.key, info)
    moduleDirs.set(dir, info)
  }
  // Arquivos de módulo sem module.json
  for (const p of files(/^modules\/[^/]+\//)) {
    const dir = p.split('/')[1]
    if (!tree[`modules/${dir}/module.json`]) err('MODULE_MISSING', p, `modules/${dir}/ não tem module.json`)
  }

  const localOwner = (id) => id.split('/')[0]
  const isLocal = (id) => /^[a-z][a-z0-9]*\//.test(id) && !id.includes(':')

  for (const mod of modules.values()) {
    const base = `modules/${mod.dir}`
    const roots = mod.structure.filter((s) => s.kind === 'root')
    if (roots.length !== 1) err('HIERARCHY_ROOT', mod.file, `o módulo precisa de exatamente uma raiz (encontradas: ${roots.length})`)
    if (roots.length && roots[0].id !== mod.root) err('HIERARCHY_ROOT', mod.file, `"root" (${mod.root}) não é a estrutura de tipo root (${roots[0].id})`)
    for (const s of mod.structure) {
      register(s.id, 'local', mod.file)
      if (localOwner(s.id) !== mod.key) err('LOCAL_ID_PREFIX', mod.file, `"${s.id}" deve começar com "${mod.key}/"`)
      mod.locals.set(s.id, { ...s, class: 'structure' })
      icon(s.icon, mod.file, s.id)
    }
    const topicsFile = tree[`${base}/topics.json`]
    if (topicsFile) {
      if (topicsFile.module !== mod.key) err('MODULE_MISMATCH', `${base}/topics.json`, `"module" deve ser "${mod.key}"`)
      for (const t of topicsFile.topics) {
        register(t.id, 'local', `${base}/topics.json`)
        if (localOwner(t.id) !== mod.key) err('LOCAL_ID_PREFIX', `${base}/topics.json`, `"${t.id}" deve começar com "${mod.key}/"`)
        mod.locals.set(t.id, { ...t, class: 'topic' })
        icon(t.icon, `${base}/topics.json`, t.id)
        // E9b: só liga o tópico ao catálogo (não cria aresta nem progresso)
        for (const ref of t.relatedEntities ?? []) if (!entities.has(ref)) err('REF_MISSING', `${base}/topics.json`, `${t.id}: relatedEntities "${ref}" não existe no catálogo`)
        if (mod.legacyId && !t.nodeKind) err('LEGACY_NODEKIND_MISSING', `${base}/topics.json`, `${t.id}: módulo com legacyId exige nodeKind`)
      }
    }
    const appFile = tree[`${base}/appearances.json`]
    if (appFile) {
      if (appFile.module !== mod.key) err('MODULE_MISMATCH', `${base}/appearances.json`, `"module" deve ser "${mod.key}"`)
      for (const a of appFile.appearances) {
        if (!entities.has(a.entity)) err('REF_MISSING', `${base}/appearances.json`, `entidade "${a.entity}" não existe no catálogo`)
        if (mod.appearances.has(a.entity)) err('APPEARANCE_DUPLICATE', `${base}/appearances.json`, `"${a.entity}" aparece duas vezes no módulo`)
        mod.appearances.set(a.entity, a)
        if (a.display?.icon) icon(a.display.icon, `${base}/appearances.json`, a.entity)
        if (mod.legacyId && !a.display?.nodeKind) err('LEGACY_NODEKIND_MISSING', `${base}/appearances.json`, `${a.entity}: módulo com legacyId exige display.nodeKind`)
        // A3.3 (tarefa 3.8): sketch não tem ícone nem resumo próprios; quando aparece num módulo, a própria
        // aparição tem que trazê-los. Mesma precondição do adaptador (src/knowledge/adapter.ts), que recusa sem eles.
        if (entities.get(a.entity)?.presence === 'sketch') {
          const filled = (v) => typeof v === 'string' && v.trim() !== ''
          const missing = ['icon', 'summary'].filter((k) => !filled(a.display?.[k])).map((k) => `display.${k}`)
          if (missing.length) err('SKETCH_APPEARANCE_DISPLAY_MISSING', `${base}/appearances.json`, `"${a.entity}" é sketch e aparece no módulo: a aparição precisa de ${missing.join(' e ')} (ausente ou só com espaços)`)
        }
      }
    }
  }

  // Referência a um nó dentro do módulo: entidade presente no módulo ou id local do próprio módulo.
  const nodeInModule = (mod, ref, file, what, missingCode = 'PARENT_MISSING') => {
    if (isLocal(ref)) {
      if (localOwner(ref) !== mod.key) {
        err('LOCAL_REF_FOREIGN', file, `${what}: "${ref}" é id local de outro módulo`)
        return false
      }
      if (!mod.locals.has(ref)) {
        err(missingCode, file, `${what}: "${ref}" não existe no módulo ${mod.key}`)
        return false
      }
      return true
    }
    if (!mod.appearances.has(ref)) {
      err(missingCode, file, `${what}: "${ref}" não aparece no módulo ${mod.key}`)
      return false
    }
    return true
  }

  // Hierarquia, grupos e ordem
  for (const mod of modules.values()) {
    const base = `modules/${mod.dir}`
    const parentOf = new Map()
    const items = []
    for (const s of mod.structure) if (s.parent) items.push({ id: s.id, parent: s.parent, order: s.order, file: mod.file })
    for (const t of tree[`${base}/topics.json`]?.topics ?? []) items.push({ id: t.id, parent: t.parent, order: t.order, file: `${base}/topics.json` })
    for (const a of mod.appearances.values()) {
      items.push({ id: a.entity, parent: a.parent, order: a.order, file: `${base}/appearances.json` })
      if (a.group) {
        const g = mod.locals.get(a.group)
        if (!g || g.class !== 'structure' || g.kind !== 'group') err('GROUP_INVALID', `${base}/appearances.json`, `"${a.entity}": "${a.group}" não é um grupo deste módulo`)
      }
    }
    for (const it of items) if (nodeInModule(mod, it.parent, it.file, `pai de "${it.id}"`)) parentOf.set(it.id, it.parent)
    // ciclos e nós sem caminho até a raiz
    const all = [...mod.locals.keys(), ...mod.appearances.keys()]
    for (const id of all) {
      const seen = new Set([id])
      let cur = id
      while (parentOf.has(cur)) {
        cur = parentOf.get(cur)
        if (seen.has(cur)) {
          err('HIERARCHY_CYCLE', mod.file, `ciclo na hierarquia passando por "${id}"`)
          break
        }
        seen.add(cur)
      }
    }
    // irmãos com a mesma ordem deixariam o layout ambíguo
    const siblings = new Map()
    for (const it of items) {
      const k = `${it.parent}#${it.order}`
      if (siblings.has(k)) err('ORDER_DUPLICATE', it.file, `"${it.id}" e "${siblings.get(k)}" têm o mesmo pai e a mesma ordem (${it.order})`)
      else siblings.set(k, it.id)
    }
  }

  // Conteúdo de ensino
  for (const p of files(/^modules\/[^/]+\/content\//)) {
    const c = tree[p]
    const mod = moduleDirs.get(p.split('/')[1])
    if (!mod) continue
    if (c.module !== mod.key) err('MODULE_MISMATCH', p, `"module" deve ser "${mod.key}"`)
    if (!nodeInModule(mod, c.subject, p, 'assunto do conteúdo', 'CONTENT_SUBJECT_MISSING')) continue
    if (mod.contents.has(c.subject)) err('CONTENT_DUPLICATE', p, `"${c.subject}" já tem conteúdo em ${mod.contents.get(c.subject).file}`)
    else mod.contents.set(c.subject, { ...c, file: p })
    const ent = entities.get(c.subject)
    if (ent && ent.presence === 'sketch') err('SKETCH_HAS_CONTENT', p, `"${c.subject}" é sketch e não pode ter conteúdo de ensino`)
    if (c.diagram && opts.presentation && !opts.presentation.diagrams.has(c.diagram)) err('DIAGRAM_UNKNOWN', p, `diagrama "${c.diagram}" não existe em src/diagrams`)
    for (const v of [...(c.purpose ?? []), ...(c.useCases ?? []), ...(c.table ?? [])]) if (v.icon) icon(v.icon, p, c.subject)
  }

  // Relações (catálogo e locais)
  const catalogRelations = new Map()
  const checkRelation = (r, file, mod) => {
    if (r.id !== `${r.source}>${r.verb}>${r.target}`) err('RELATION_ID_MISMATCH', file, `id "${r.id}" deve ser "${r.source}>${r.verb}>${r.target}"`)
    if (!verbs.has(r.verb)) err('VERB_UNKNOWN', file, `verbo "${r.verb}" não existe em vocab/relation-verbs.json`)
    for (const end of [r.source, r.target]) {
      if (!mod) {
        if (isLocal(end)) err('RELATION_ENDPOINT_NOT_ENTITY', file, `"${r.id}": relação do catálogo só liga entidades ("${end}" é id local)`)
        else if (!entities.has(end)) err('REF_MISSING', file, `"${r.id}": entidade "${end}" não existe`)
      } else {
        nodeInModule(mod, end, file, `ponta de "${r.id}"`, 'RELATION_ENDPOINT_NOT_IN_MODULE')
      }
    }
  }
  for (const r of get('relations/catalog.json', { relations: [] }).relations) {
    if (catalogRelations.has(r.id)) err('ID_DUPLICATE', 'relations/catalog.json', `relação "${r.id}" repetida`)
    catalogRelations.set(r.id, r)
    checkRelation(r, 'relations/catalog.json', null)
  }
  for (const mod of modules.values()) {
    const p = `modules/${mod.dir}/relations.json`
    const f = tree[p]
    if (!f) continue
    if (f.module !== mod.key) err('MODULE_MISMATCH', p, `"module" deve ser "${mod.key}"`)
    mod.edges = []
    const shown = new Set()
    for (const r of f.relations) {
      if (r.ref) {
        // E9a: aresta que exibe diretamente uma relação do catálogo
        const cat = catalogRelations.get(r.ref)
        if (!cat) {
          err('REF_MISSING', p, `aresta ref "${r.ref}" não existe em relations/catalog.json`)
          continue
        }
        if (shown.has(r.ref)) err('ID_DUPLICATE', p, `aresta "${r.ref}" exibida duas vezes`)
        shown.add(r.ref)
        for (const end of [cat.source, cat.target]) nodeInModule(mod, end, p, `ponta de "${r.ref}"`, 'RELATION_ENDPOINT_NOT_IN_MODULE')
        mod.edges.push({ kind: 'ref', id: r.ref })
        continue
      }
      if (mod.relations.has(r.id) || catalogRelations.has(r.id) || shown.has(r.id)) err('ID_DUPLICATE', p, `relação "${r.id}" repetida`)
      shown.add(r.id)
      mod.relations.set(r.id, r)
      mod.edges.push({ kind: 'local', id: r.id })
      checkRelation(r, p, mod)
      // E9a: represents é só mapeamento para relações do catálogo
      for (const id of r.represents ?? []) if (!catalogRelations.has(id)) err('REF_MISSING', p, `"${r.id}": represents "${id}" não existe em relations/catalog.json`)
      if (r.presentationIssue && r.validation === 'validated') err('PRESENTATION_ISSUE_VALIDATED', p, `"${r.id}": aresta com pendência de correção visual não pode ser validated`)
    }
  }

  // Afirmações e evidências
  const claims = new Map()
  for (const p of files(/^claims\//)) for (const c of tree[p].claims) {
    register(c.id, 'claim', p)
    claims.set(c.id, { ...c, file: p })
  }
  const claimsBySubject = new Map() // chave do objeto -> [claims]
  const subjectKey = (kind, ref, module) => `${kind}|${module ?? ''}|${ref}`
  const strong = (ev) => ev.stance === 'supports' && (ev.quality === 'official' || ev.quality === 'primary')
  for (const c of claims.values()) {
    const p = c.file
    const s = c.subject
    let key = null
    if (s.kind === 'entity' || s.kind === 'attribute') {
      const ent = entities.get(s.ref)
      if (!ent) err('REF_MISSING', p, `${c.id}: entidade "${s.ref}" não existe`)
      else {
        if (s.kind === 'attribute' && !(s.field in (ent.attributes ?? {}))) err('CLAIM_ATTRIBUTE_MISSING', p, `${c.id}: "${s.ref}" não tem o atributo "${s.field}"`)
        key = subjectKey('entity', s.ref)
      }
      if (s.module) err('SCHEMA', p, `${c.id}: afirmação sobre entidade não leva "module"`)
    } else if (s.kind === 'relation') {
      const mod = s.module ? modules.get(s.module) : null
      if (s.module && !mod) err('REF_MISSING', p, `${c.id}: módulo "${s.module}" não existe`)
      else if (!(mod ? mod.relations : catalogRelations).has(s.ref)) err('REF_MISSING', p, `${c.id}: relação "${s.ref}" não existe${mod ? ` no módulo ${mod.key}` : ' no catálogo'}`)
      else key = subjectKey('relation', s.ref, s.module)
    } else if (s.kind === 'content') {
      const mod = modules.get(s.module)
      if (!mod) err('REF_MISSING', p, `${c.id}: módulo "${s.module}" não existe`)
      else if (!mod.contents.has(s.ref)) err('REF_MISSING', p, `${c.id}: não há conteúdo de "${s.ref}" no módulo ${mod.key}`)
      else key = subjectKey('content', s.ref, s.module)
    }
    if (key) {
      if (!claimsBySubject.has(key)) claimsBySubject.set(key, [])
      claimsBySubject.get(key).push(c)
    }
    for (const ev of c.evidence) {
      const src = sources.get(ev.source)
      if (!src) {
        err('REF_MISSING', p, `${c.id}: fonte "${ev.source}" não existe`)
        continue
      }
      // D8: laboratório comprova o comportamento nas condições testadas — as condições são obrigatórias.
      if (src.kind === 'lab-record' && !ev.conditions) err('LAB_EVIDENCE_WITHOUT_CONDITIONS', p, `${c.id}: evidência de laboratório (${ev.source}) sem as condições testadas`)
      if (ev.resolution && ev.stance !== 'contradicts') err('SCHEMA', p, `${c.id}: "resolution" só vale para evidência contrária`)
    }
    // D9
    if (c.validation === 'validated') {
      if (!c.evidence.some(strong)) err('VALIDATED_WITHOUT_STRONG_EVIDENCE', p, `${c.id}: validated exige evidência de apoio official ou primary`)
      const open = c.evidence.filter((ev) => ev.stance === 'contradicts' && !ev.resolution)
      if (open.length) err('VALIDATED_WITH_UNRESOLVED_CONTRADICTION', p, `${c.id}: há ${open.length} evidência(s) contrária(s) sem resolução registrada`)
    }
    if (c.lineage) {
      const rel = s.kind === 'relation' ? (s.module ? modules.get(s.module)?.relations : catalogRelations)?.get(s.ref) : null
      if (!rel || rel.verb !== 'evolved-from') err('LINEAGE_ON_NON_EVOLVED', p, `${c.id}: "lineage" só vale em afirmações sobre relações evolved-from`)
      else if (c.lineage.descendant !== rel.source || c.lineage.ancestor !== rel.target) err('LINEAGE_MISMATCH', p, `${c.id}: a linhagem declarada não corresponde a "${rel.id}" (descendant = origem, ancestor = destino)`)
    }
  }

  // Afirmações citadas pelo conteúdo precisam ser sobre aquele conteúdo
  for (const mod of modules.values()) for (const c of mod.contents.values()) for (const id of c.claims ?? []) {
    const cl = claims.get(id)
    if (!cl) err('REF_MISSING', c.file, `afirmação "${id}" não existe`)
    else if (!(cl.subject.kind === 'content' && cl.subject.ref === c.subject && cl.subject.module === mod.key)) err('CLAIM_SUBJECT_MISMATCH', c.file, `"${id}" não é uma afirmação sobre este conteúdo`)
  }

  // D9: objeto validated precisa de afirmações, todas validated
  const checkValidated = (validation, key, file, label) => {
    if (validation !== 'validated') return
    const list = claimsBySubject.get(key) ?? []
    if (!list.length) err('VALIDATED_WITHOUT_CLAIMS', file, `${label}: validated sem nenhuma afirmação associada`)
    for (const c of list) if (c.validation !== 'validated') err('VALIDATED_WITH_UNVALIDATED_CLAIM', file, `${label}: validated, mas "${c.id}" está ${c.validation}`)
  }
  for (const e of entities.values()) checkValidated(e.validation, subjectKey('entity', e.id), e.file, e.id)
  for (const r of catalogRelations.values()) checkValidated(r.validation, subjectKey('relation', r.id), 'relations/catalog.json', r.id)
  for (const mod of modules.values()) {
    for (const r of mod.relations.values()) checkValidated(r.validation, subjectKey('relation', r.id, mod.key), `modules/${mod.dir}/relations.json`, r.id)
    for (const c of mod.contents.values()) checkValidated(c.validation, subjectKey('content', c.subject, mod.key), c.file, `conteúdo de ${c.subject}`)
  }

  // D9: evolved-from só com linhagem direta explícita e evidência adequada
  const evolved = [
    ...[...catalogRelations.values()].map((r) => ({ r, key: subjectKey('relation', r.id), file: 'relations/catalog.json' })),
    ...[...modules.values()].flatMap((m) => [...m.relations.values()].map((r) => ({ r, key: subjectKey('relation', r.id, m.key), file: `modules/${m.dir}/relations.json` }))),
  ].filter((x) => x.r.verb === 'evolved-from')
  for (const { r, key, file } of evolved) {
    const lineageClaims = (claimsBySubject.get(key) ?? []).filter(
      (c) => c.lineage && c.lineage.descendant === r.source && c.lineage.ancestor === r.target && c.validation === 'validated',
    )
    if (!lineageClaims.length) {
      err('EVOLVED_FROM_WITHOUT_LINEAGE_CLAIM', file, `"${r.id}": falta afirmação validated que declare explicitamente a linhagem direta`)
      continue
    }
    const eligible = (ev) =>
      ev.stance === 'supports' &&
      (ev.quality === 'official' || (ev.quality === 'primary' && sources.get(ev.source)?.kind === 'historical-record'))
    if (!lineageClaims.some((c) => c.evidence.some(eligible))) {
      err('LINEAGE_EVIDENCE_INSUFFICIENT', file, `"${r.id}": a linhagem precisa de evidência official ou de fonte histórica (historical-record) primary`)
    }
  }

  // Menções de sketch e ids aposentados
  for (const e of entities.values()) {
    for (const m of e.mentionedIn ?? []) {
      if (m.module && !modules.has(m.module)) err('REF_MISSING', e.file, `mentionedIn: módulo "${m.module}" não existe`)
      if (m.source && !sources.has(m.source)) err('REF_MISSING', e.file, `mentionedIn: fonte "${m.source}" não existe`)
    }
  }

  // 4. Mapa de chaves antigas ---------------------------------------------
  for (const mod of modules.values()) {
    const p = `modules/${mod.dir}/legacy-ids.json`
    const f = tree[p]
    const withKey = [
      ...mod.structure.filter((s) => s.legacyKey).map((s) => ({ id: s.id, key: s.legacyKey, cls: 'structure' })),
      ...(tree[`modules/${mod.dir}/topics.json`]?.topics ?? []).filter((t) => t.legacyKey).map((t) => ({ id: t.id, key: t.legacyKey, cls: 'topic' })),
      ...[...mod.appearances.values()].filter((a) => a.legacyKey).map((a) => ({ id: a.entity, key: a.legacyKey, cls: 'entity' })),
    ]
    const entries = f?.entries ?? []
    if (f && f.module !== mod.key) err('MODULE_MISMATCH', p, `"module" deve ser "${mod.key}"`)
    const byKey = new Map()
    const byTarget = new Map()
    for (const en of entries) {
      if (byKey.has(en.legacyKey)) err('LEGACY_DUPLICATE', p, `chave antiga "${en.legacyKey}" repetida`)
      byKey.set(en.legacyKey, en)
      if (byTarget.has(en.target)) err('LEGACY_TARGET_DUPLICATE', p, `"${en.target}" recebe mais de uma chave antiga`)
      byTarget.set(en.target, en)
      const cls = en.class === 'entity' ? (mod.appearances.has(en.target) ? 'entity' : null) : mod.locals.get(en.target)?.class ?? null
      if (!cls) err('LEGACY_TARGET_MISSING', p, `"${en.legacyKey}" aponta para "${en.target}", que não está no módulo`)
      else if (cls !== en.class) err('LEGACY_CLASS_MISMATCH', p, `"${en.legacyKey}": classe declarada ${en.class}, mas "${en.target}" é ${cls}`)
    }
    for (const w of withKey) {
      const en = byKey.get(w.key)
      if (!en || en.target !== w.id) err('LEGACY_UNCOVERED', p, `"${w.id}" declara a chave antiga "${w.key}", mas o mapa não a aponta para ele`)
    }
    for (const en of entries) if (!withKey.some((w) => w.key === en.legacyKey && w.id === en.target)) err('LEGACY_UNCOVERED', p, `"${en.legacyKey}" está no mapa, mas "${en.target}" não declara essa chave antiga`)
    if (mod.legacyExpectedCount !== undefined && entries.length !== mod.legacyExpectedCount) err('LEGACY_COUNT', p, `o mapa tem ${entries.length} chaves; o módulo exige ${mod.legacyExpectedCount}`)
  }

  // 5. Registro de ids (D7: nada é reutilizado) ---------------------------
  const ledger = get('ids-ledger.json', null)
  if (!ledger) err('LEDGER_MISSING', 'ids-ledger.json', 'registro de ids ausente')
  else {
    const issued = new Map()
    for (const i of ledger.issued) {
      if (issued.has(i.id)) err('LEDGER_DUPLICATE', 'ids-ledger.json', `"${i.id}" emitido duas vezes`)
      issued.set(i.id, i)
    }
    const retired = new Map()
    for (const r of ledger.retired) {
      if (retired.has(r.id)) err('LEDGER_DUPLICATE', 'ids-ledger.json', `"${r.id}" aposentado duas vezes`)
      retired.set(r.id, r)
      if (!issued.has(r.id)) err('RETIRED_NOT_ISSUED', 'ids-ledger.json', `"${r.id}" foi aposentado sem nunca ter sido emitido`)
    }
    for (const [id, info] of current) {
      const i = issued.get(id)
      if (!i) err('ID_NOT_IN_LEDGER', info.file, `"${id}" (${info.type}) não está registrado em ids-ledger.json`)
      else if (i.type !== info.type) err('LEDGER_TYPE_MISMATCH', info.file, `"${id}" registrado como ${i.type}, usado como ${info.type}`)
      if (retired.has(id)) err('ID_RETIRED_REUSED', info.file, `"${id}" foi aposentado e não pode voltar a ser usado`)
    }
    for (const [id, i] of issued) {
      if (!current.has(id) && !retired.has(id)) err('ID_REMOVED_WITHOUT_RETIREMENT', 'ids-ledger.json', `"${id}" (${i.type}) foi emitido e não existe mais, mas não foi aposentado`)
    }
    for (const e of entities.values()) for (const old of e.deprecatedIds ?? []) {
      const r = retired.get(old)
      if (!r || r.replacedBy !== e.id) err('DEPRECATED_NOT_RETIRED', e.file, `"${old}" precisa estar aposentado em ids-ledger.json com replacedBy "${e.id}"`)
    }
  }

  // 6. Duplicação e homônimos ----------------------------------------------
  const decisions = new Map()
  const pairKey = (a, b) => [a, b].sort().join(' | ')
  const isKnownId = (id) => entities.has(id) || (ledger && ledger.retired.some((r) => r.id === id))
  for (const d of get('decisions/homonyms.json', { decisions: [] }).decisions) {
    const k = pairKey(...d.pair)
    if (decisions.has(k)) err('DECISION_DUPLICATE', 'decisions/homonyms.json', `par ${k} decidido duas vezes`)
    decisions.set(k, d)
    for (const id of d.pair) if (!isKnownId(id)) err('REF_MISSING', 'decisions/homonyms.json', `"${id}" não existe nem está aposentado`)
    if (d.decision === 'same' && d.pair.every((id) => entities.has(id))) {
      err('HOMONYM_DECIDED_SAME_NOT_MERGED', 'decisions/homonyms.json', `${k}: decidido "same", mas as duas entidades continuam existindo (funda uma na outra e aposente o id)`)
    }
  }
  const list = [...entities.values()].map((e) => ({
    e,
    ns: e.id.split(':')[0],
    name: normalizeName(e.name),
    qual: e.qualifier ? normalizeName(e.qualifier) : '',
    names: new Set([e.name, ...(e.aliases ?? [])].map(normalizeName)),
    acr: new Set((e.acronyms ?? []).map(normalizeAcronym)),
  }))
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i]
      const b = list[j]
      const k = pairKey(a.e.id, b.e.id)
      // Erro só quando a tela não consegue distinguir as duas: mesmo namespace, mesmo nome e mesmo qualificador.
      if (a.ns === b.ns && a.name === b.name && a.qual === b.qual) {
        err('DISPLAY_INDISTINGUISHABLE', b.e.file, `"${a.e.id}" e "${b.e.id}" aparecem iguais (mesmo nome e qualificador); acrescente um "qualifier"`)
      }
      const reasons = []
      if ([...a.names].some((n) => b.names.has(n))) reasons.push('nome ou alias igual')
      const sharedAcr = [...a.acr].filter((x) => b.acr.has(x))
      if (sharedAcr.length) reasons.push(`sigla compartilhada (${sharedAcr.join(', ')})`)
      if (!reasons.length && [...a.names].some((n) => [...b.names].some((m) => isNearName(n, m)))) reasons.push('nomes muito parecidos')
      if (reasons.length && !decisions.has(k)) {
        pending.push({ code: 'HOMONYM_PENDING', file: 'decisions/homonyms.json', message: `${k}: ${reasons.join('; ')} — registre "distinct" ou "same"` })
      }
    }
  }

  return finish(errors, pending)

  function icon(key, file, owner) {
    if (opts.presentation && !opts.presentation.icons.has(key)) err('ICON_UNKNOWN', file, `${owner}: ícone "${key}" não existe no app`)
  }
}

function finish(errors, pending) {
  return { errors, pending, ok: errors.length === 0 && pending.length === 0 }
}
