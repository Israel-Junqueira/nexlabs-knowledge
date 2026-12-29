// 5.1b, etapa 8c, bloco (b): os PERFIS exclusivos e a sua REMOÇÃO (Dec-195; Dec-187; Dec-194 (1), (2), (10)).
//
// Cada perfil é `<base>\<identificador>\perfis\<nome>`, único, nunca reaproveitado, criado pelo controlador. A REMOÇÃO só ocorre depois da
// limpeza confirmada e da linha `execucao`/`verificacao-motor` confirmada; em qualquer outro caso o perfil é preservado (Dec-195 (3)).
//
// REMOÇÃO SEGURA (Dec-195 (4)): a API do Node não oferece operação atômica que impeça a troca de um componente do caminho por um ponto de
// reparse entre a validação e a remoção, e o `lstat` anterior NÃO é tratado como essa garantia. Camadas, todas obrigatórias:
//  (a) nenhuma remoção recursiva de uma só chamada: laço próprio, em profundidade, uma entrada por vez, só `unlink` de arquivo e `rmdir`
//      de diretório vazio;
//  (b) primeiro ato: renomear o diretório do perfil, no mesmo diretório, para `<nome>.removendo`, e conferir `dev`/`ino` (inteiros de
//      precisão total) iguais aos guardados na criação (comportamento do Windows ESPERADO e NÃO comprovado até a CV-3);
//  (c) antes de cada operação sobre uma entrada: `lstat` da entrada e reconferência da identidade do diretório pai;
//  (d) antes de cada operação: o caminho da entrada é conferido como contido no diretório `.removendo` (fronteira de caminho, sem `..`);
//  (e) ponto de reparse, mudança de identidade, tipo inesperado ou erro: a remoção PÁRA ali, sem seguir, sem remover o ponto e sem continuar;
//  (f) nunca se remove `registros.jsonl`, o manifesto, o relatório ou temporários; o alvo nunca vem de busca nem de nome.
// LIMITE DECLARADO: as verificações são por caminho e não por descritor; resta uma janela mínima não eliminável entre a reconferência e a
// operação seguinte. A garantia é de redução de risco, não de impossibilidade. Entradas com outras marcas de reparse que o Node não
// distingue como link simbólico (`lstat`) não são detectadas: verificação operacional futura.
//
// EXPIRAÇÃO (Dec-195 (6)): o laço é sequencial (no máximo uma operação em andamento); no vencimento marca-se o cancelamento no mesmo
// instante e o laço confere a marca ANTES de emitir qualquer operação. A expiração NÃO é encerramento confirmado: o estado do perfil é
// desconhecido, uma operação em andamento pode concluir depois, o resultado tardio é descartado e contabilizado e nunca grava linha.
import { lstat, mkdir, readdir, rename, rmdir, unlink } from 'node:fs/promises'
import { win32 as pathApi } from 'node:path'

export const PERFIS_VERSAO = 1
export const REMOVAL_LIMIT_MS = 30000
export const LSTAT_LIMIT_MS = 10000
export const ID_MAX = 32
export const PREFIX_MAX = 120
export const PROFILE_DIR = 'perfis'
export const REMOVING_SUFFIX = '.removendo'

/** E/S do sistema de arquivos injetável (testes); o padrão é o `node:fs/promises`. */
export const defaultFsp = Object.freeze({ lstat, mkdir, readdir, rename, rmdir, unlink })

const norm = (p) => pathApi.resolve(p).replace(/[\\/]+$/, '').toLowerCase()
/** Contenção com fronteira de caminho, sem diferenciar maiúsculas; `child === parent` não é contido. */
export function isContained(child, parent) {
  const c = norm(child)
  const p = norm(parent)
  return c.length > p.length && c.startsWith(`${p}\\`)
}

/** `true` se o identificador atende ao limite (até 32 caracteres, só letras, dígitos, ponto, hífen e sublinhado, sem começar por ponto). */
export const isValidIdentifier = (id) => typeof id === 'string' && id.length >= 1 && id.length <= ID_MAX && /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(id)
export const isValidProfileName = (nome) => typeof nome === 'string' && nome.length >= 1 && nome.length <= 32 && /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(nome) && !nome.endsWith(REMOVING_SUFFIX)

/** Os caminhos de um perfil. Lança se identificador ou nome forem inválidos ou o prefixo passar de 120 caracteres. */
export function profilePaths({ base, id, nome }) {
  if (typeof base !== 'string' || !pathApi.isAbsolute(base)) throw new RangeError('perfis: o diretório-base precisa ser um caminho absoluto')
  if (!isValidIdentifier(id)) throw new RangeError('perfis: identificador inválido (máximo de 32 caracteres)')
  if (!isValidProfileName(nome)) throw new RangeError('perfis: nome de perfil inválido')
  const perfisDir = pathApi.join(base, id, PROFILE_DIR)
  const perfil = pathApi.join(perfisDir, nome)
  const prefixoCurto = perfil.length <= PREFIX_MAX
  if (!prefixoCurto) throw new RangeError(`perfis: o prefixo do perfil tem ${perfil.length} caracteres (máximo ${PREFIX_MAX}); o limite vale só para o prefixo, não para os caminhos internos dos navegadores`)
  return { perfisDir, perfil, removendo: `${perfil}${REMOVING_SUFFIX}`, tamanhoDoPrefixo: perfil.length }
}

const sameId = (a, b) => a.dev === b.dev && a.ino === b.ino
const idOf = (st) => ({ dev: st.dev, ino: st.ino })
/** A identidade serializável (BigInt vira texto) para os registros. */
export const idText = (i) => ({ dev: String(i.dev), ino: String(i.ino) })

/** Cria o perfil (diretório novo, com recusa de existência) e guarda `dev`/`ino`. O pai `perfis` é criado se faltar. */
export async function createProfile({ fsp = defaultFsp, base, id, nome }) {
  let paths
  try {
    paths = profilePaths({ base, id, nome })
  } catch (error) {
    return { ok: false, etapa: 'validacao', error }
  }
  try {
    await fsp.mkdir(paths.perfisDir, { recursive: true })
    await fsp.mkdir(paths.perfil) // sem `recursive`: EEXIST se já existir (V3)
    const st = await fsp.lstat(paths.perfil, { bigint: true })
    if (!st.isDirectory() || st.isSymbolicLink()) return { ok: false, etapa: 'identidade', error: new Error('o perfil criado não é um diretório comum') }
    return { ok: true, ...paths, identidade: idOf(st) }
  } catch (error) {
    return { ok: false, etapa: 'criacao', error }
  }
}

class Refusal extends Error {
  constructor(motivo, caminho) {
    super(`remoção recusada: ${motivo}`)
    this.name = 'Refusal'
    this.motivo = motivo
    this.caminho = caminho ?? null
  }
}
const CANCELLED = Symbol('cancelada')

/** O laço de remoção. `token.cancelled` é conferido ANTES de cada operação emitida (Dec-195 (6)). */
async function removalLoop({ fsp, paths, identidade, token, hooks, counts }) {
  const root = paths.removendo
  const step = async (op, caminho, fn) => {
    if (token.cancelled) throw CANCELLED
    await hooks.antes?.(op, caminho)
    if (token.cancelled) throw CANCELLED
    return fn()
  }
  // (b) a renomeação da entrada do diretório, seguida da conferência de identidade
  await step('rename', paths.perfil, () => fsp.rename(paths.perfil, root))
  counts.renomeado = true
  const rst = await step('lstat', root, () => fsp.lstat(root, { bigint: true }))
  if (rst.isSymbolicLink()) throw new Refusal('ponto-de-reparse', root)
  if (!rst.isDirectory()) throw new Refusal('tipo-inesperado', root)
  if (!sameId(idOf(rst), identidade)) throw new Refusal('identidade-diferente', root)

  const walk = async (dir, dirId, depth) => {
    const recheck = async () => {
      const st = await step('lstat', dir, () => fsp.lstat(dir, { bigint: true }))
      if (st.isSymbolicLink()) throw new Refusal('ponto-de-reparse', dir)
      if (!st.isDirectory() || !sameId(idOf(st), dirId)) throw new Refusal('identidade-do-pai-mudou', dir)
    }
    await recheck()
    const nomes = await step('readdir', dir, () => fsp.readdir(dir))
    for (const nome of nomes) {
      const full = pathApi.join(dir, nome)
      if (!isContained(full, root)) throw new Refusal('fora-do-diretorio-de-remocao', full)
      await recheck()
      const st = await step('lstat', full, () => fsp.lstat(full, { bigint: true }))
      if (st.isSymbolicLink()) throw new Refusal('ponto-de-reparse', full)
      if (st.isDirectory()) {
        await walk(full, idOf(st), depth + 1)
        await recheck()
        await step('rmdir', full, () => fsp.rmdir(full))
        counts.diretorios += 1
      } else if (st.isFile()) {
        await recheck()
        await step('unlink', full, () => fsp.unlink(full))
        counts.arquivos += 1
      } else throw new Refusal('tipo-inesperado', full)
    }
  }
  await walk(root, idOf(rst), 0)
  await step('rmdir', root, () => fsp.rmdir(root))
  counts.diretorios += 1
}

const withTimeout = async (work, ms) => {
  let timer
  const timeout = new Promise((res) => {
    timer = setTimeout(() => res(CANCELLED), ms)
  })
  try {
    const r = await Promise.race([work, timeout])
    return r === CANCELLED ? { expired: true } : { value: r }
  } catch (error) {
    return { error }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Remove o perfil de uma execução ou verificação (Dec-195 (3) a (7)). Nunca lança por falha de E/S.
 * Devolve `{ acao, estado, ... }`:
 *  - `acao: 'preservado'`, com `motivo`: as condições do item (3) não valem; nenhum evento é gravado;
 *  - `acao: 'falha-de-persistencia'`, com `falha`: um dos dois eventos não foi confirmado (Dec-194 (4)); se foi o primeiro, a remoção NÃO começa;
 *  - `acao: 'tentada'`, com `estado` em `confirmada`, `falha`, `expirada` ou `indeterminada`.
 * @param {{ writer: { append: Function }, fsp?: typeof defaultFsp, paths: ReturnType<typeof profilePaths>, identidade: {dev: bigint, ino: bigint},
 *   nome: string, limpeza: string, linhaConfirmada: boolean, limitMs?: number, lstatLimitMs?: number, hooks?: { antes?: Function } }} o
 */
export async function removeProfile({ writer, fsp = defaultFsp, paths, identidade, nome, limpeza, linhaConfirmada, limitMs = REMOVAL_LIMIT_MS, lstatLimitMs = LSTAT_LIMIT_MS, hooks = {} }) {
  if (limpeza !== 'confirmada') return { acao: 'preservado', motivo: limpeza === 'nao-confirmada' ? 'limpeza-nao-confirmada' : 'limpeza-sem-informacao' }
  if (linhaConfirmada !== true) return { acao: 'preservado', motivo: 'linha-nao-confirmada' }
  const base = { execucao: nome, caminho: paths.perfil, caminhoRemovendo: paths.removendo }
  const ini = await writer.append('evento-medicao', { subtipo: 'perfil-remocao-iniciada', ...base })
  if (!ini.ok) return { acao: 'falha-de-persistencia', evento: 'iniciada', falha: ini.falha, removido: false }

  const token = { cancelled: false }
  const counts = { arquivos: 0, diretorios: 0, renomeado: false }
  const work = removalLoop({ fsp, paths, identidade, token, hooks, counts })
  let timer
  const timeout = new Promise((res) => {
    timer = setTimeout(() => {
      token.cancelled = true // no mesmo instante do vencimento
      res(CANCELLED)
    }, limitMs)
  })
  let estado
  let detalhe = {}
  let tardios = 0
  try {
    const r = await Promise.race([work.then(() => 'ok'), timeout])
    if (r === CANCELLED) {
      estado = 'expirada'
      work.then(() => (tardios += 1), () => (tardios += 1)) // resultado tardio: descartado e contabilizado
    } else estado = 'laco-concluido'
  } catch (error) {
    if (error === CANCELLED) estado = 'expirada'
    else {
      estado = 'falha'
      detalhe = error instanceof Refusal ? { motivo: error.motivo, entradaRecusada: error.caminho } : { motivo: 'erro-de-sistema-de-arquivos', codigo: error?.code ?? null, syscall: error?.syscall ?? null, mensagem: String(error?.message ?? error) }
    }
  } finally {
    clearTimeout(timer)
  }
  if (estado === 'laco-concluido') {
    const v = await withTimeout(fsp.lstat(paths.removendo, { bigint: true }), lstatLimitMs)
    if (v.error?.code === 'ENOENT') estado = 'confirmada'
    else if (v.value) {
      estado = 'falha'
      detalhe = { motivo: 'o-diretorio-ainda-existe' }
    } else {
      estado = 'indeterminada'
      detalhe = { motivo: v.expired ? 'lstat-expirou' : 'lstat-falhou', codigo: v.error?.code ?? null }
    }
  }
  const resultado = { subtipo: 'perfil-remocao-resultado', ...base, resultado: estado, entradasRemovidas: { arquivos: counts.arquivos, diretorios: counts.diretorios }, renomeado: counts.renomeado, ...detalhe }
  const fim = await writer.append('evento-medicao', resultado)
  if (!fim.ok) return { acao: 'falha-de-persistencia', evento: 'resultado', falha: fim.falha, estado, removido: estado === 'confirmada', detalhe }
  return { acao: 'tentada', estado, detalhe, entradasRemovidas: { arquivos: counts.arquivos, diretorios: counts.diretorios }, tardios, resultado }
}

/** Lista os perfis (e os `.removendo`) de `<base>\*\perfis`, só de leitura (Dec-195 (8)). */
export async function listProfiles({ fsp = defaultFsp, base }) {
  const out = []
  let ids = []
  try {
    ids = await fsp.readdir(base)
  } catch (error) {
    return { ok: false, error, perfis: [] }
  }
  for (const id of ids) {
    const dir = pathApi.join(base, id, PROFILE_DIR)
    let nomes
    try {
      nomes = await fsp.readdir(dir)
    } catch {
      continue
    }
    for (const nome of nomes) out.push({ id, nome: nome.endsWith(REMOVING_SUFFIX) ? nome.slice(0, -REMOVING_SUFFIX.length) : nome, removendo: nome.endsWith(REMOVING_SUFFIX), caminho: pathApi.join(dir, nome) })
  }
  return { ok: true, perfis: out }
}

/** O estado de cada perfil a partir dos eventos de remoção já lidos dos registros (item (8)): nenhum evento, preservado; `iniciada` sem resultado, indeterminada. */
export function profileStateFromEvents(events, nome) {
  const mine = events.filter((e) => e.execucao === nome)
  const res = [...mine].reverse().find((e) => e.subtipo === 'perfil-remocao-resultado')
  if (res) return { estado: res.resultado }
  if (mine.some((e) => e.subtipo === 'perfil-remocao-iniciada')) return { estado: 'indeterminada', motivo: 'iniciada-sem-resultado' }
  return { estado: 'preservado' }
}
