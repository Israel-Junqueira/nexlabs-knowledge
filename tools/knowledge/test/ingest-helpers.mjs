// Utilidades dos testes do kit de ingestão: catálogo fictício em pasta temporária e proposta fictícia válida.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'
import { loadTree } from '../src/load.mjs'
import { catalogHash, sha256Hex } from '../src/ingest/canonical.mjs'
import { deriveIds, sortIds } from '../src/ingest/candidate.mjs'
import { BASE, presentation, REPO } from './helpers.mjs'

export { BASE, presentation, REPO }
export const TODAY = '2026-12-28'

/** Cópia da fixture num diretório temporário: `<raiz>/catalog` (o `.kb/` e as propostas ficam em `<raiz>`). */
export function makeCatalog() {
  const root = mkdtempSync(join(tmpdir(), 'kb-ingest-'))
  const catalog = join(root, 'catalog')
  cpSync(BASE, catalog, { recursive: true })
  return { root, catalog }
}

/** SHA-256 de cada arquivo (bytes) sob uma pasta, mais as pastas: retrato exato para comparar antes e depois. */
export function snapshot(dir) {
  const out = {}
  const walk = (d) => {
    for (const n of readdirSync(d).sort()) {
      const full = join(d, n)
      const rel = relative(dir, full).split(sep).join('/')
      if (statSync(full).isDirectory()) {
        out[rel + '/'] = 'dir'
        walk(full)
      } else out[rel] = sha256Hex(readFileSync(full, 'latin1'))
    }
  }
  walk(dir)
  return out
}

/** Proposta fictícia válida: módulo novo d02 no universo demo-cozinha, com uma entidade existente reutilizada. */
export function baseProposal(catalog, over = {}) {
  const universe = 'nx:universe/demo-cozinha'
  const changes = {
    universes: [],
    entities: [
      { id: 'demo:bolo', kind: 'concept', name: 'Bolo', presence: 'active', validation: 'proposed', primaryUniverse: universe, summary: 'Massa doce assada.', icon: 'layers' },
      { id: 'demo:cobertura', kind: 'concept', name: 'Cobertura', presence: 'active', validation: 'proposed', primaryUniverse: universe, summary: 'Camada que cobre o bolo.', icon: 'info' },
    ],
    relations: [
      { id: 'demo:bolo>uses>demo:forno', source: 'demo:bolo', target: 'demo:forno', verb: 'uses', label: 'assa no', explain: 'O bolo é assado no forno (fictício).', validation: 'proposed' },
    ],
    sources: [{ id: 'src:demo-receita-bolo', title: 'Receita de bolo (fictícia)', kind: 'study-material', reference: 'fixture de teste' }],
    claims: [
      {
        id: 'claim:demo-bolo-assado',
        subject: { kind: 'entity', ref: 'demo:bolo' },
        text: 'O bolo é assado no forno.',
        validation: 'proposed',
        evidence: [{ source: 'src:demo-receita-bolo', locator: 'passo 3', quality: 'secondary', stance: 'supports', accessedOn: '2026-12-28' }],
      },
    ],
    homonymDecisions: [],
    module: {
      module: {
        id: 'nx:module/d02-confeitaria-teste',
        key: 'd02',
        universe,
        title: 'Confeitaria de teste',
        tagline: 'Módulo fictício do ensaio de ingestão.',
        area: { id: 'demo', label: 'Cozinha (teste)', icon: 'layers' },
        root: 'd02/root',
        structure: [
          { id: 'd02/root', kind: 'root', label: 'Confeitaria de teste', icon: 'layers', summary: 'Raiz do módulo de teste.', order: 0 },
          { id: 'd02/g-doces', kind: 'group', parent: 'd02/root', label: 'Doces', short: 'Doces', color: '#01A88D', icon: 'power', summary: 'Grupo de teste.', order: 1 },
        ],
      },
      appearances: [
        { entity: 'demo:bolo', role: 'focus', parent: 'd02/g-doces', group: 'd02/g-doces', order: 1, display: { nodeKind: 'service' } },
        { entity: 'demo:cobertura', role: 'support', parent: 'demo:bolo', order: 1, display: { nodeKind: 'concept' } },
        { entity: 'demo:forno', role: 'support', parent: 'demo:bolo', order: 2, display: { nodeKind: 'concept' } },
      ],
      topics: [{ id: 'd02/dica-peneirar', parent: 'demo:bolo', label: 'Peneirar a farinha', summary: 'Dica de teste.', icon: 'info', order: 3, nodeKind: 'detail' }],
      relations: [{ ref: 'demo:bolo>uses>demo:forno' }],
      content: [
        { module: 'd02', subject: 'demo:bolo', validation: 'proposed', essence: 'Bolo é uma massa doce assada.' },
        { module: 'd02', subject: 'd02/dica-peneirar', validation: 'proposed', essence: 'Peneire a farinha antes de misturar.' },
      ],
    },
  }
  const proposal = {
    proposalVersion: 1,
    id: '2026-12-28-confeitaria-teste',
    title: 'Confeitaria de teste',
    createdOn: TODAY,
    preparedBy: 'teste',
    material: { description: 'Material fictício de confeitaria.', origin: 'fixture de teste' },
    base: { catalogHash: catalogHash(loadTree(catalog)), validatorExit: 0 },
    target: { universe, moduleKey: 'd02' },
    duplication: [],
    vocabularyRequests: [],
    changes,
    idsToIssue: [],
  }
  Object.assign(proposal, over)
  proposal.idsToIssue = sortIds(deriveIds(proposal.changes))
  return proposal
}

/** Grava a proposta em `<raiz>/proposals/<id>/proposal.json` e devolve o caminho. */
export function writeProposal(root, proposal) {
  const dir = join(root, 'proposals', proposal.id)
  mkdirSync(dir, { recursive: true })
  const path = join(dir, 'proposal.json')
  writeFileSync(path, JSON.stringify(proposal, null, 2) + '\n')
  return path
}
