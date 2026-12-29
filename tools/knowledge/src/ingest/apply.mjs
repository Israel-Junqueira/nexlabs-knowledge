// proposal-approve e proposal-apply (contrato: design.md, D6, D7, D9).
//
// Garantias do kit: vínculo da aprovação ao conteúdo exato (proposalHash) e à base (catalogHash), nova validação
// antes de gravar, recusa de base alterada, aplicação com restauração e o ledger só dentro da mesma aplicação.
// NÃO é prova de identidade humana: approval.json é um arquivo; a confirmação humana é exigida pelas permissões do
// Claude Code (.claude/settings.json) e fica registrada no Git.
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, rmdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { loadTree } from '../load.mjs'
import { validateTree } from '../validate.mjs'
import { canonicalize, catalogHash, proposalHash, sha256Hex } from './canonical.mjs'
import { vocabKey } from './candidate.mjs'
import { validateProposal } from './proposal.mjs'
import { renderSummary } from './summary.mjs'

export const EXIT = { OK: 0, CONTENT: 1, PENDING: 2, BASE: 3, APPROVAL: 4, FAILED: 5, USAGE: 64 }

/** Frase literal de aprovação (H3). Só esta frase, com os dados exatos, vale como aprovação. */
export const approvalStatement = (proposalId, pHash, cHash) => `Aprovo a proposta ${proposalId} com o hash ${pHash} sobre o catálogo ${cHash}`

const json = (v) => JSON.stringify(v, null, 2) + '\n'
const sha = (path) => sha256Hex(readFileSync(path, 'utf8'))
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'))

const approvalDigest = (a) => {
  const { approvalDigest: _omit, ...rest } = a
  return sha256Hex(canonicalize(rest))
}
const vocabApproved = (proposal) => proposal.vocabularyRequests.map(vocabKey).sort()

function writeAtomic(path, text) {
  mkdirSync(dirname(path), { recursive: true })
  const tmp = `${path}.tmp-${process.pid}`
  try {
    writeFileSync(tmp, text, 'utf8')
    renameSync(tmp, path)
  } catch (e) {
    // um temporário esquecido em knowledge/ deixaria o catálogo "sujo" e impediria repetir a aplicação
    try {
      rmSync(tmp, { force: true })
    } catch {
      /* não era nosso arquivo (ou não pôde sair): o erro original é o que importa */
    }
    throw e
  }
}

/** Pasta de trabalho do kit: `<pai do catálogo>/.kb` (ignorada pelo Git). */
export const kbDir = (catalogDir) => join(dirname(resolve(catalogDir)), '.kb')

function gitState(catalogDir) {
  const run = (args) => execFileSync('git', ['-C', catalogDir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  try {
    if (run(['rev-parse', '--is-inside-work-tree']).trim() !== 'true') return { inRepo: false }
  } catch {
    return { inRepo: false }
  }
  return { inRepo: true, dirty: run(['status', '--porcelain', '--', '.']).trim() !== '' }
}

export function approve({ proposalPath, catalogDir, presentation, today, hash, statement, by }) {
  const proposal = readJson(proposalPath)
  const v = validateProposal(proposal, { catalogDir, presentation, today })
  if (v.baseStale) return { code: EXIT.BASE, errors: v.errors }
  if (v.errors.length) return { code: EXIT.CONTENT, errors: v.errors }
  if (v.pending.length) return { code: EXIT.PENDING, errors: [], pending: v.pending }
  if (!by || !hash || !statement) return { code: EXIT.USAGE, errors: [{ code: 'USAGE', message: 'proposal-approve exige --hash, --statement e --by' }] }
  if (hash !== v.proposalHash) return { code: EXIT.APPROVAL, errors: [{ code: 'APPROVAL_HASH', message: `--hash difere do hash atual da proposta (${v.proposalHash})` }] }
  const expected = approvalStatement(proposal.id, v.proposalHash, v.catalogHash)
  if (statement !== expected) return { code: EXIT.APPROVAL, errors: [{ code: 'APPROVAL_STATEMENT', message: `--statement deve ser exatamente: ${expected}` }] }
  const approval = {
    approvalVersion: 1,
    proposalId: proposal.id,
    proposalHash: v.proposalHash,
    catalogHash: v.catalogHash,
    approvedBy: by,
    approvedOn: today,
    statement,
    vocabularyApproved: vocabApproved(proposal),
  }
  approval.approvalDigest = approvalDigest(approval)
  // Antes de gravar, e do mesmo objeto que foi validado e hasheado (nunca de uma nova leitura do arquivo)
  const summary = renderSummary(proposal, v)
  writeAtomic(join(dirname(proposalPath), 'approval.json'), json(approval))
  return { code: EXIT.OK, approval, proposalHash: v.proposalHash, catalogHash: v.catalogHash, summary }
}

function checkApproval(proposalPath, proposal, pHash) {
  const path = join(dirname(proposalPath), 'approval.json')
  const fail = (code, message) => ({ ok: false, errors: [{ code, message }] })
  if (!existsSync(path)) return fail('APPROVAL_MISSING', 'não há approval.json para esta proposta')
  let a
  try {
    a = readJson(path)
  } catch {
    return fail('APPROVAL_INVALID', 'approval.json ilegível')
  }
  if (a.approvalDigest !== approvalDigest(a)) return fail('APPROVAL_TAMPERED', 'o conteúdo de approval.json não corresponde ao seu approvalDigest')
  if (a.proposalId !== proposal.id) return fail('APPROVAL_INVALID', 'a aprovação é de outra proposta')
  if (a.proposalHash !== pHash) return fail('APPROVAL_HASH', 'a proposta foi alterada depois da aprovação (proposalHash diferente)')
  if (a.catalogHash !== proposal.base.catalogHash) return fail('APPROVAL_BASE', 'a aprovação foi dada sobre outra base de catálogo')
  if (a.statement !== approvalStatement(a.proposalId, a.proposalHash, a.catalogHash)) return fail('APPROVAL_STATEMENT', 'a frase de aprovação não é a frase literal exigida')
  if (JSON.stringify(a.vocabularyApproved) !== JSON.stringify(vocabApproved(proposal))) return fail('APPROVAL_VOCABULARY', 'os pedidos de vocabulário aprovados não correspondem aos da proposta')
  return { ok: true, approval: a }
}

function listDirs(path) {
  const out = []
  const walk = (d) => {
    for (const n of readdirSync(d, { withFileTypes: true })) if (n.isDirectory()) walk(join(d, n.name)), out.push(join(d, n.name))
  }
  if (existsSync(path)) walk(path)
  return new Set(out)
}

/**
 * @param {{ proposalPath: string, catalogDir: string, presentation?: any, today: string, allowNonGit?: boolean,
 *   hooks?: { beforeWrite?: (index: number, path: string) => void, afterWrite?: (index: number, path: string) => void, afterBaseCheck?: () => void } }} o
 */
export function applyProposal({ proposalPath, catalogDir, presentation, today, allowNonGit = false, hooks = {} }) {
  const catalog = resolve(catalogDir)
  const proposal = readJson(proposalPath)
  const pHash = proposalHash(proposal)

  // 1. Aprovação (código 4)
  const ap = checkApproval(proposalPath, proposal, pHash)
  if (!ap.ok) return { code: EXIT.APPROVAL, errors: ap.errors }

  // 2. Catálogo sob controle do Git e sem alterações não confirmadas (código 3)
  const git = gitState(catalog)
  if (!git.inRepo && !allowNonGit) return { code: EXIT.BASE, errors: [{ code: 'NOT_GIT', message: 'o catálogo não está num repositório Git (use --allow-non-git só em fixtures)' }] }
  if (git.inRepo && git.dirty) return { code: EXIT.BASE, errors: [{ code: 'CATALOG_DIRTY', message: 'knowledge/ tem alterações não confirmadas no Git' }] }

  // 3. Trava exclusiva contra outra aplicação (código 3)
  const kb = kbDir(catalog)
  mkdirSync(kb, { recursive: true })
  const lockPath = join(kb, 'apply.lock')
  try {
    writeFileSync(lockPath, JSON.stringify({ pid: process.pid, proposalId: proposal.id }), { flag: 'wx' })
  } catch {
    return { code: EXIT.BASE, errors: [{ code: 'LOCKED', message: `há outra aplicação em curso, ou uma interrompida; veja ${lockPath} e .kb/backup/` }] }
  }
  try {
    return applyLocked({ proposalPath, proposal, catalog, presentation, today, hooks, kb, pHash, approval: ap.approval })
  } finally {
    rmSync(lockPath, { force: true })
  }
}

function applyLocked({ proposal, catalog, presentation, today, hooks, kb, pHash, approval }) {
  // 4. Base e validação completa, de novo, sob a trava (a validação é a mesma de proposal-validate)
  const v = validateProposal(proposal, { catalogDir: catalog, presentation, today })
  if (v.baseStale) return { code: EXIT.BASE, errors: v.errors }
  if (v.catalogHash !== approval.catalogHash) return { code: EXIT.BASE, errors: [{ code: 'BASE_STALE', message: 'o catálogo mudou desde a aprovação' }] }
  if (v.errors.length) return { code: EXIT.CONTENT, errors: v.errors }
  if (v.pending.length) return { code: EXIT.PENDING, errors: [], pending: v.pending }
  const cand = v.candidate
  const baseTree = loadTree(catalog)
  hooks.afterBaseCheck?.()

  // 5. Plano e cópia de segurança dos arquivos compartilhados
  const backupDir = join(kb, 'backup', proposal.id)
  rmSync(backupDir, { recursive: true, force: true })
  const before = new Map(cand.modified.map((p) => [p, sha(join(catalog, p))]))
  for (const p of cand.modified) {
    mkdirSync(dirname(join(backupDir, 'files', p)), { recursive: true })
    copyFileSync(join(catalog, p), join(backupDir, 'files', p))
  }
  // Estados do manifesto: in-progress (não confirmado) · applied · rolled-back · rollback-incomplete.
  const writeManifest = (state) => writeAtomic(join(backupDir, 'manifest.json'), json({ proposalId: proposal.id, proposalHash: pHash, baseCatalogHash: v.catalogHash, expectedCatalogHash: cand.hash, created: cand.created, modified: cand.modified, state }))
  writeManifest('in-progress')
  const dirsBefore = listDirs(catalog)

  // 6. Verificação final imediatamente antes da primeira gravação (alteração concorrente → nada é gravado)
  hooks.beforeFirstWrite?.()
  if (catalogHash(loadTree(catalog)) !== v.catalogHash) {
    rmSync(backupDir, { recursive: true, force: true })
    return { code: EXIT.BASE, errors: [{ code: 'BASE_CHANGED_BEFORE_WRITE', message: 'o catálogo mudou entre a verificação e a gravação; nada foi gravado' }] }
  }

  // 7. Gravação: arquivos novos, depois compartilhados, o ledger por último
  const order = [...cand.created, ...cand.modified.filter((p) => p !== 'ids-ledger.json'), ...cand.modified.filter((p) => p === 'ids-ledger.json')]
  const written = new Map()
  try {
    order.forEach((p, i) => {
      const full = join(catalog, p)
      hooks.beforeWrite?.(i, p)
      if (cand.created.includes(p)) {
        if (existsSync(full)) throw new Error(`"${p}" passou a existir durante a aplicação`)
      } else if (sha(full) !== before.get(p)) throw new Error(`"${p}" mudou durante a aplicação`)
      const text = json(cand.tree[p])
      writeAtomic(full, text)
      written.set(p, sha256Hex(text))
      hooks.afterWrite?.(i, p)
    })
    // 8. Conferência final sobre o disco
    const disk = loadTree(catalog)
    if (catalogHash(disk) !== cand.hash) throw new Error('o catálogo em disco não corresponde ao candidato validado')
    const dv = validateTree(disk, { presentation })
    if (dv.errors.length || dv.pending.length) throw new Error(`o validador reprovou o resultado: ${[...dv.errors, ...dv.pending].map((e) => e.code).join(', ')}`)
    // 9. Confirmação no manifesto: faz parte da transação; se falhar, o catálogo volta à base
    hooks.beforeFinalize?.()
    writeManifest('applied')
  } catch (e) {
    const result = rollback({ catalog, backupDir, cand, written, dirsBefore, baseHash: v.catalogHash, cause: e })
    let manifestState = result.restored ? 'rolled-back' : 'rollback-incomplete'
    try {
      writeManifest(manifestState)
    } catch {
      manifestState = 'in-progress' // não pôde ser regravado: continua sem afirmar que a proposta foi aplicada
    }
    return { ...result, manifestState }
  }
  return { code: EXIT.OK, created: cand.created, modified: cand.modified, ledgerAdded: proposal.idsToIssue.length, catalogHash: cand.hash, baseCatalogHash: v.catalogHash, validator: 'ok' }
}

/** Restaura só o que a aplicação gravou; nunca sobrescreve arquivo que mudou por fora (conflito). */
function rollback({ catalog, backupDir, cand, written, dirsBefore, baseHash, cause }) {
  const conflicts = []
  const unrestored = []
  for (const [p, wroteSha] of written) {
    const full = join(catalog, p)
    try {
      if (!existsSync(full) || sha(full) !== wroteSha) {
        conflicts.push(p)
        continue
      }
      if (cand.created.includes(p)) rmSync(full)
      else writeAtomic(full, readFileSync(join(backupDir, 'files', p), 'utf8'))
    } catch {
      unrestored.push(p) // erro de E/S neste arquivo não impede restaurar os outros
    }
  }
  for (const d of [...listDirs(catalog)].filter((d) => !dirsBefore.has(d)).sort().reverse()) {
    try {
      rmdirSync(d)
    } catch {
      /* não vazia: fica */
    }
  }
  const ourFilesRestored = !conflicts.length && !unrestored.length
  let restored = false
  try {
    restored = ourFilesRestored && catalogHash(loadTree(catalog)) === baseHash
  } catch {
    /* catálogo ilegível: não está comprovadamente restaurado */
  }
  return { code: EXIT.FAILED, errors: [{ code: 'APPLY_FAILED', message: String(cause.message ?? cause) }], restored, ourFilesRestored, conflicts, unrestored, filesWritten: [...written.keys()] }
}
