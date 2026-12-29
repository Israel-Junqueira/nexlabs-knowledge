#!/usr/bin/env node
// Kit de ingestão (contrato: openspec/changes/2026-12-27-skills-curator-researcher/design.md, D7).
// Uso: node src/ingest/cli.mjs <comando> [opções]
//   catalog-search <termo>... | --batch <arquivo.json>   [--kind k] [--universe u]
//   id-plan [--entity id]... [--source id]... [--claim id]... [--universe id]... [--module id]... [--local id]... [--module-key key]... [--next-module-key] [--proposal <proposal.json>]
//   proposal-validate <proposal.json>
//   proposal-approve  <proposal.json> --hash <proposalHash> --statement "<frase literal>" --by <nome>
//   proposal-apply    <proposal.json>
// Opções comuns: --catalog <pasta> (padrão ../../knowledge) · --repo <raiz> (ícones/diagramas do app) · --no-presentation · --json · --date AAAA-MM-DD · --allow-non-git (só fixtures)
// Códigos de saída: 0 ok · 1 conteúdo · 2 pendências · 3 base incompatível/knowledge sujo/trava · 4 aprovação · 5 falha com restauração · 64 uso
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadTree } from '../load.mjs'
import { loadPresentation } from '../presentation.mjs'
import { approvalStatement, applyProposal, approve, EXIT } from './apply.mjs'
import { catalogHash, proposalHash } from './canonical.mjs'
import { deriveIds } from './candidate.mjs'
import { planIds } from './idplan.mjs'
import { validateProposal } from './proposal.mjs'
import { catalogSearch } from './search.mjs'
import { renderSummary } from './summary.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const MULTI = new Set(['--entity', '--source', '--claim', '--universe', '--module', '--local', '--module-key'])
const VALUE = new Set(['--catalog', '--repo', '--date', '--batch', '--kind', '--hash', '--statement', '--by', '--proposal', ...MULTI])
/** Opções que o id-plan entende; qualquer outra coisa é recusada, para nenhum valor ser ignorado em silêncio. */
const ID_PLAN = new Set(['_', 'multi', '--next-module-key', '--proposal', '--catalog', '--repo', '--date', '--json', '--no-presentation'])

function parse(argv) {
  const opts = { _: [], multi: {} }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (!a.startsWith('--')) opts._.push(a)
    else if (VALUE.has(a)) {
      const v = argv[++i]
      if (v === undefined) throw new Error(`${a} exige um valor`)
      if (MULTI.has(a)) (opts.multi[a] ??= []).push(v)
      else opts[a] = v
    } else opts[a] = true
  }
  return opts
}

const usage = (msg) => {
  console.error(msg)
  process.exit(EXIT.USAGE)
}

let o
try {
  o = parse(process.argv.slice(2))
} catch (e) {
  usage(e.message)
}
const [command, ...rest] = o._
const catalogDir = resolve(o['--catalog'] ?? join(here, '../../../../knowledge'))
const repo = resolve(o['--repo'] ?? join(here, '../../../..'))
const presentation = o['--no-presentation'] ? undefined : loadPresentation(repo)
const today = o['--date'] ?? new Date().toISOString().slice(0, 10)
if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) usage('--date deve ser AAAA-MM-DD')
const out = (obj, human) => {
  if (o['--json']) console.log(JSON.stringify(obj, null, 2))
  else console.log(human(obj))
}

function main() {
  switch (command) {
    case 'catalog-search': {
      let queries = rest
      if (o['--batch']) queries = JSON.parse(readFileSync(resolve(o['--batch']), 'utf8'))
      if (!queries.length) usage('catalog-search exige termos ou --batch')
      const universes = o.multi['--universe'] ?? []
      if (universes.length > 1) usage('catalog-search aceita um único --universe (filtro)')
      queries = queries.map((q) => (typeof q === 'string' ? { term: q, kind: o['--kind'], universe: universes[0] } : q))
      const r = catalogSearch(loadTree(catalogDir), queries)
      out(r, (x) => x.queries.map((q) => `${q.term}: ${q.matches.length ? q.matches.map((m) => `${m.id} [${m.class}]`).join(', ') : 'nenhum candidato'}`).join('\n'))
      return EXIT.OK
    }
    case 'id-plan': {
      const unknown = [...rest, ...Object.keys(o).filter((k) => !ID_PLAN.has(k))]
      if (unknown.length) usage(`id-plan não reconhece: ${unknown.join(' ')}`)
      const m = o.multi
      const requests = [
        ...(m['--entity'] ?? []).map((id) => ({ type: 'entity', id })),
        ...(m['--source'] ?? []).map((id) => ({ type: 'source', id })),
        ...(m['--claim'] ?? []).map((id) => ({ type: 'claim', id })),
        ...(m['--module'] ?? []).map((id) => ({ type: 'module', id })),
        ...(m['--local'] ?? []).map((id) => ({ type: 'local', id })),
        ...(m['--module-key'] ?? []).map((id) => ({ type: 'module-key', id })),
        ...(o['--next-module-key'] ? [{ type: 'module-key', next: true }] : []),
      ]
      requests.push(...(m['--universe'] ?? []).map((id) => ({ type: 'universe', id })))
      if (!requests.length) usage('id-plan exige ao menos um pedido')
      let reserved = new Set()
      if (o['--proposal']) reserved = new Set(deriveIds(JSON.parse(readFileSync(resolve(o['--proposal']), 'utf8')).changes).map((i) => i.id))
      const r = planIds(loadTree(catalogDir), requests, reserved)
      out(r, (x) => x.plan.map((p) => `${p.type} ${p.requested ?? '(próxima)'}: ${p.available ? `livre → ${p.id}` : `indisponível (${p.reasons.join('; ')})${p.suggestion ? `; sugestão ${p.suggestion}` : ''}`}`).join('\n'))
      return EXIT.OK
    }
    case 'proposal-validate': {
      if (!rest[0]) usage('proposal-validate exige proposal.json')
      const proposal = JSON.parse(readFileSync(resolve(rest[0]), 'utf8'))
      const v = validateProposal(proposal, { catalogDir, presentation, today })
      const summary = v.proposalHash ? renderSummary(proposal, v) : null
      const report = {
        summary,
        proposalHash: v.proposalHash,
        catalogHash: v.catalogHash,
        baseStale: v.baseStale,
        errors: v.errors,
        pending: v.pending,
        duplication: v.duplication,
        wouldCreate: v.candidate?.created ?? [],
        wouldModify: v.candidate?.modified ?? [],
        statementToApprove: v.proposalHash && !v.errors.length && !v.pending.length ? approvalStatement(proposal.id, v.proposalHash, v.catalogHash) : null,
      }
      out(report, (x) => [...(x.summary ? [x.summary, ''] : []), `proposalHash: ${x.proposalHash}`, `catalogHash:  ${x.catalogHash}`, ...x.errors.map((e) => `ERRO      ${e.code}  ${e.message}`), ...x.pending.map((p) => `PENDENTE  ${p.code}  ${p.message}`), x.errors.length ? 'REPROVADA' : x.pending.length ? 'PENDENTE' : 'VÁLIDA', ...(x.statementToApprove ? [`Frase de aprovação: ${x.statementToApprove}`] : [])].join('\n'))
      return v.baseStale ? EXIT.BASE : v.errors.length ? EXIT.CONTENT : v.pending.length ? EXIT.PENDING : EXIT.OK
    }
    case 'proposal-approve': {
      if (!rest[0]) usage('proposal-approve exige proposal.json')
      const r = approve({ proposalPath: resolve(rest[0]), catalogDir, presentation, today, hash: o['--hash'], statement: o['--statement'], by: o['--by'] })
      out(r, (x) => (x.code === 0 ? `${x.summary}\n\nAprovação gravada para ${x.approval.proposalId} (hash ${x.proposalHash}).` : [...(x.errors ?? []).map((e) => `${e.code}: ${e.message}`), ...(x.pending ?? []).map((p) => `PENDENTE ${p.code}: ${p.message}`)].join('\n')))
      return r.code
    }
    case 'proposal-apply': {
      if (!rest[0]) usage('proposal-apply exige proposal.json')
      const r = applyProposal({ proposalPath: resolve(rest[0]), catalogDir, presentation, today, allowNonGit: Boolean(o['--allow-non-git']) })
      out(r, (x) => (x.code === 0 ? `Aplicada: ${x.created.length} arquivo(s) novo(s), ${x.modified.length} acrescentado(s); validador ok. Revise o git diff; nenhum commit foi feito.` : [...(x.errors ?? []).map((e) => `${e.code}: ${e.message}`), ...(x.pending ?? []).map((p) => `PENDENTE ${p.code}: ${p.message}`), x.restored === false ? 'ATENÇÃO: a restauração não ficou completa; veja .kb/backup e o Git.' : ''].filter(Boolean).join('\n')))
      return r.code
    }
    default:
      usage('comando desconhecido; use catalog-search, id-plan, proposal-validate, proposal-approve ou proposal-apply')
  }
}

process.exit(main())
