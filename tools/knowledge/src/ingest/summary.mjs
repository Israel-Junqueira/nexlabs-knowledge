// Resumo da proposta para quem aprova (contrato: design.md, D6). Imprime TODOS os campos da proposta, não uma seleção:
// o que não aparece aqui não pode ser aprovado conscientemente. Função pura sobre o mesmo objeto que foi hasheado.
import { vocabKey } from './candidate.mjs'

// Texto da proposta vem de material de terceiros: controles, separadores de linha e marcas de direção são escapados
// para não apagarem a tela nem forjarem linhas do resumo.
const UNSAFE = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g
const safe = (v) => String(v).replace(UNSAFE, (c) => (c === '\n' ? '\\n' : `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`))

const isScalar = (v) => v === null || typeof v !== 'object'
const quoted = (v) => `"${safe(v)}"`

/** Linhas `campo: valor` de um objeto ou lista, em qualquer profundidade. */
function fields(value, depth) {
  const pad = '  '.repeat(depth)
  if (Array.isArray(value)) return value.flatMap((v) => (isScalar(v) ? [`${pad}- ${safe(v)}`] : item(v, depth)))
  return Object.entries(value).flatMap(([k, v]) => {
    if (isScalar(v)) return [`${pad}${safe(k)}: ${safe(v)}`]
    if (!Object.keys(v).length) return [`${pad}${safe(k)}: (vazio)`]
    if (Array.isArray(v) && v.every(isScalar)) return [`${pad}${safe(k)}: ${v.map(quoted).join(', ')}`]
    return [`${pad}${safe(k)}:`, ...fields(v, depth + 1)]
  })
}
function item(value, depth) {
  const [first, ...rest] = fields(value, depth + 1)
  return [`${'  '.repeat(depth)}- ${(first ?? '(vazio)').trimStart()}`, ...rest]
}

const section = (title, lines) => ['', `-- ${title} --`, ...(lines.length ? lines : ['  (nenhum)'])]
const list = (title, values) => section(`${title} (${values.length})`, fields(values, 1))

/** Valores de vocabulário que a proposta usa, marcando os que ela mesma pede para criar. */
function vocabularyUsed(proposal) {
  const c = proposal.changes
  const requested = new Set(proposal.vocabularyRequests.map(vocabKey))
  const line = (label, file, values) => {
    const unique = [...new Set(values)].sort()
    return `  ${label}: ${unique.length ? unique.map((v) => `${safe(v)}${requested.has(`${file}#${v}`) ? ' (NOVO)' : ''}`).join(', ') : '(nenhum)'}`
  }
  return [
    line('tipos de entidade', 'entity-kinds', c.entities.map((e) => e.kind)),
    line('verbos de relação', 'relation-verbs', [...c.relations, ...c.module.relations].map((r) => r.verb).filter(Boolean)),
    line('namespaces', 'namespaces', c.entities.map((e) => e.id.split(':')[0])),
    line('tipos de fonte', 'source-kinds', c.sources.map((s) => s.kind)),
    ...[...new Set(c.entities.flatMap((e) => Object.keys(e.attributes ?? {})))].sort().map((a) => `  atributo: ${safe(a)}`),
  ]
}

/**
 * @param {any} proposal conteúdo de proposal.json já validado pelo esquema
 * @param {ReturnType<import('./proposal.mjs').validateProposal>} v resultado da validação do MESMO objeto
 * @returns {string}
 */
export function renderSummary(proposal, v) {
  const { changes: c, duplication, vocabularyRequests, idsToIssue, ...header } = proposal
  const m = c.module
  const found = (v.duplication ?? []).map((d) => `  - ${d.candidate} × ${d.against} (${d.class}): ${d.resolved ?? (d.class === 'near-name' ? 'sem registro (evidência fraca)' : 'SEM RESOLUÇÃO')}`)
  return [
    `=== Resumo da proposta ${safe(proposal.id)} ===`,
    `proposalHash: ${v.proposalHash}`,
    `catalogHash:  ${v.catalogHash}`,
    ...fields(header, 0),
    '',
    `Contagens: ${c.universes.length} universo(s), ${c.entities.length} entidade(s), ${c.relations.length} relação(ões), ${c.sources.length} fonte(s), ${c.claims.length} afirmação(ões), ${m.appearances.length} aparição(ões), ${m.topics.length} tópico(s), ${m.content.length} conteúdo(s)`,
    ...section(`Vocabulário NOVO pedido (${vocabularyRequests.length})`, fields(vocabularyRequests, 1)),
    ...section('Vocabulário usado', vocabularyUsed(proposal)),
    ...list('Universos novos', c.universes),
    ...list('Entidades novas', c.entities),
    // sem `reused`, a validação parou antes de consultar a base: não afirmar que não há reutilização nem candidatos
    ...(v.reused ? [] : ['', 'ATENÇÃO: reutilização, candidatos a duplicação e arquivos NÃO foram calculados (veja os erros da validação).']),
    ...section(`Entidades existentes reutilizadas (${v.reused?.length ?? 'não calculado'})`, (v.reused ?? []).map((e) => `  - ${safe(e.id)} — ${safe(e.name)}${e.qualifier ? ` (${safe(e.qualifier)})` : ''}`)),
    ...section('Duplicação: candidatos encontrados pelo kit', found),
    ...list('Duplicação: resoluções registradas', duplication),
    ...list('Decisões sobre homônimos', c.homonymDecisions),
    ...list('Relações novas do catálogo', c.relations),
    ...list('Fontes', c.sources),
    ...list('Afirmações e evidências', c.claims),
    ...section('Módulo', fields(m.module, 1)),
    ...list('Aparições', m.appearances),
    ...list('Tópicos', m.topics),
    ...list('Relações do módulo', m.relations),
    ...list('Conteúdos', m.content),
    ...section(`Ids que serão emitidos (${idsToIssue.length})`, idsToIssue.map((i) => `  - ${i.type}: ${safe(i.id)}`)),
    ...section('Arquivos novos', (v.candidate?.created ?? []).map((p) => `  - ${safe(p)}`)),
    ...section('Arquivos que recebem acréscimos', (v.candidate?.modified ?? []).map((p) => `  - ${safe(p)}`)),
    '=== Fim do resumo ===',
  ].join('\n')
}
