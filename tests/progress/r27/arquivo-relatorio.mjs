// 5.1b, etapa 8c, bloco (e): o RELATÓRIO EM ARQUIVO (Dec-194 (6) e (8); Anexo B, parte B). Finalização por `link`, NUNCA por `rename`, por
// cópia sobre o destino nem por sobrescrita:
//  (a) temporário `relatorio.<id>.<aleatório>.tmp`, criado com `wx` no mesmo diretório do destino, escrito e sincronizado, com verificação
//      de NTFS e de `dev` igual;
//  (b) `link(temporário, final)`, no máximo UMA vez, no limite de 30 000 ms (distinto do limite por linha);
//  (c) identidade: o final é arquivo comum com `dev`, `ino` e `size` iguais aos guardados antes do `link` e `nlink` >= 2 enquanto o temporário existir;
//  (d) conteúdo: releitura com SHA-256 igual ao esperado;
//  (e) `unlink` do temporário, no limite próprio de 30 000 ms, só do caminho do temporário e nunca do final;
//  (f) UMA reconferência final, de identidade e de releitura.
// Estados: gravado-e-verificado | gravado-identidade-comprovada-conteudo-nao-verificado | divergente | indeterminado | nao-gravado.
// Os cinco, exceto o primeiro, são do código 30. Nunca lança exceção por E/S; nunca sobrescreve nem apaga relatório existente.
import { createHash, randomBytes } from 'node:crypto'
import { promises as fsPromises } from 'node:fs'
import { join, dirname, resolve } from 'node:path'

export const ARQUIVO_RELATORIO_VERSAO = 1
export const LINK_LIMIT_MS = 30000
export const UNLINK_LIMIT_MS = 30000
export const STAT_LIMIT_MS = 10000
export const ESTADOS = Object.freeze(['gravado-e-verificado', 'gravado-identidade-comprovada-conteudo-nao-verificado', 'divergente', 'indeterminado', 'nao-gravado'])
const TIMEOUT = Symbol('expirou')
const sha = (buf) => createHash('sha256').update(buf).digest('hex')
const msg = (e) => String(e?.message ?? e)
const eq = (a, b) => String(a) === String(b)

/** Executa `fn` com um limite; devolve `{ ok, value }`, `{ ok:false, erro }` ou `{ ok:false, expirou:true, tardio: Promise }` (o resultado tardio só é observado, nunca usado). */
export async function withLimit(fn, limitMs) {
  let timer
  let promise
  try {
    promise = Promise.resolve().then(fn)
  } catch (e) {
    return { ok: false, erro: e }
  }
  const tardio = promise.then(() => null, () => null)
  const r = await Promise.race([promise.then((value) => ({ ok: true, value }), (erro) => ({ ok: false, erro })), new Promise((res) => (timer = setTimeout(() => res(TIMEOUT), limitMs)))])
  clearTimeout(timer)
  if (r === TIMEOUT) return { ok: false, expirou: true, tardio }
  return r
}

const idOf = (st) => ({ dev: String(st.dev), ino: String(st.ino), size: String(st.size) })
const same = (a, b) => a !== null && b !== null && eq(a.dev, b.dev) && eq(a.ino, b.ino) && eq(a.size, b.size)

/**
 * @param {{ dir: string, id: string, finalName: string, content: string|Buffer, fsp?: object, ntfsCheck?: (dir: string) => Promise<boolean>,
 *   linkLimitMs?: number, unlinkLimitMs?: number, statLimitMs?: number, random?: () => string, stderrSink?: (s: string) => void }} o
 */
export async function finalizeReport({ dir, id, finalName, content, fsp = fsPromises, ntfsCheck = async () => true, linkLimitMs = LINK_LIMIT_MS, unlinkLimitMs = UNLINK_LIMIT_MS, statLimitMs = STAT_LIMIT_MS, random = () => randomBytes(6).toString('hex') }) {
  const buf = Buffer.isBuffer(content) ? content : Buffer.from(String(content), 'utf8')
  const esperado = sha(buf)
  const ocorrencias = []
  const occ = (o) => ocorrencias.push(o)
  const tmpName = `relatorio.${id}.${random()}.tmp`
  const tmp = join(dir, tmpName)
  const fin = join(dir, finalName)
  const base = { tmp, final: fin, sha256Esperado: esperado, bytes: buf.length }
  const res = (estado, extra = {}) => ({ estado, ...base, ocorrencias, ...extra })
  if (resolve(dirname(tmp)) !== resolve(dirname(fin)) || finalName.includes('/') || finalName.includes('\\') || finalName.endsWith('.tmp')) return res('nao-gravado', { motivo: 'nome-invalido' })

  // (a) temporário, com `wx`, escrita e sincronização
  let dirDev = null
  const sd = await withLimit(() => fsp.stat(dir, { bigint: true }), statLimitMs)
  if (!sd.ok) return res('nao-gravado', { motivo: 'diretorio-ilegivel', detalhe: sd.expirou ? 'expirou' : msg(sd.erro) })
  dirDev = sd.value.dev
  const nt = await withLimit(() => ntfsCheck(dir), statLimitMs)
  if (!nt.ok || nt.value !== true) return res('nao-gravado', { motivo: 'volume-nao-ntfs-ou-indeterminado', detalhe: nt.ok ? 'nao-ntfs' : nt.expirou ? 'expirou' : msg(nt.erro) })
  let fh = null
  try {
    fh = await fsp.open(tmp, 'wx')
    let off = 0
    while (off < buf.length) {
      const { bytesWritten } = await fh.write(buf, off, buf.length - off)
      if (!(bytesWritten > 0)) throw new Error('escrita sem progresso')
      off += bytesWritten
    }
    await fh.sync()
    await fh.close()
    fh = null
  } catch (e) {
    try { await fh?.close() } catch (e2) { occ({ tipo: 'close-do-temporario', erro: msg(e2) }) }
    return res('nao-gravado', { motivo: 'falha-ao-escrever-o-temporario', detalhe: msg(e), temporarioPreservado: true, rotulo: 'nao-e-relatorio' })
  }
  const st0 = await withLimit(() => fsp.stat(tmp, { bigint: true }), statLimitMs)
  if (!st0.ok) return res('nao-gravado', { motivo: 'temporario-ilegivel', detalhe: st0.expirou ? 'expirou' : msg(st0.erro), temporarioPreservado: true, rotulo: 'nao-e-relatorio' })
  if (!eq(st0.value.dev, dirDev)) return res('nao-gravado', { motivo: 'dev-diferente', temporarioPreservado: true, rotulo: 'nao-e-relatorio' })
  const guardada = idOf(st0.value)

  // o destino não pode existir (nunca sobrescrever)
  const pre = await withLimit(() => fsp.lstat(fin, { bigint: true }), statLimitMs)
  if (pre.ok) return res('nao-gravado', { motivo: 'destino-ja-existe', temporarioPreservado: true, rotulo: 'nao-e-relatorio' })
  if (!pre.ok && !pre.expirou && pre.erro?.code !== 'ENOENT') return res('indeterminado', { motivo: 'estado-do-destino-desconhecido', detalhe: msg(pre.erro), temporarioPreservado: true, rotulo: 'nao-e-relatorio' })
  if (pre.expirou) return res('indeterminado', { motivo: 'estado-do-destino-desconhecido', detalhe: 'expirou', temporarioPreservado: true, rotulo: 'nao-e-relatorio' })

  // (b) o `link`, uma única vez
  const lk = await withLimit(() => fsp.link(tmp, fin), linkLimitMs)
  let linkResultado = lk.ok ? 'resolvido' : lk.expirou ? 'expirado' : 'erro'
  if (!lk.ok && !lk.expirou) occ({ tipo: 'link-com-erro', codigo: lk.erro?.code ?? null, erro: msg(lk.erro) })
  if (lk.expirou) occ({ tipo: 'link-expirado', limiteMs: linkLimitMs })

  // (c) identidade do final
  const observar = async () => {
    const s = await withLimit(() => fsp.lstat(fin, { bigint: true }), statLimitMs)
    if (!s.ok) return s.expirou ? { estado: 'indeterminado', detalhe: 'expirou' } : s.erro?.code === 'ENOENT' ? { estado: 'ausente' } : { estado: 'indeterminado', detalhe: msg(s.erro) }
    const v = s.value
    if (!v.isFile() || v.isSymbolicLink()) return { estado: 'tipo-inesperado' }
    return { estado: 'presente', id: idOf(v), nlink: Number(v.nlink) }
  }
  let o1 = await observar()
  const idOk = (o, tmpExiste) => o.estado === 'presente' && same(o.id, guardada) && (!tmpExiste || o.nlink >= 2)
  if (lk.ok && !idOk(o1, true)) {
    if (o1.estado === 'indeterminado') return res('indeterminado', { motivo: 'identidade-nao-observavel', detalhe: o1.detalhe, link: linkResultado, temporarioPreservado: true, rotulo: 'nao-e-relatorio' })
    return res('divergente', { motivo: 'identidade-nao-confere', observado: o1, link: linkResultado, temporarioPreservado: true, rotulo: 'nao-e-relatorio' })
  }
  if (!lk.ok) {
    // erro ou expiração do `link`: o destino pode ter surgido; uma observação no vencimento (e a reconferência final, adiante)
    if (o1.estado === 'indeterminado') return res('indeterminado', { motivo: 'identidade-nao-observavel', detalhe: o1.detalhe, link: linkResultado, temporarioPreservado: true, rotulo: 'nao-e-relatorio' })
    if (o1.estado === 'presente' && !same(o1.id, guardada)) return res('indeterminado', { motivo: 'existe-arquivo-final-de-identidade-diferente', observado: o1, link: linkResultado, temporarioPreservado: true, rotulo: 'nao-e-relatorio' })
    if (!idOk(o1, true)) {
      if (lk.expirou) occ({ tipo: 'link-pode-efetivar-depois', nota: 'a inspeção posterior deve verificar se o relatório surgiu' })
      return res('nao-gravado', { motivo: lk.expirou ? 'link-nao-efetivado-no-prazo' : 'link-nao-efetivado', link: linkResultado, temporarioPreservado: true, rotulo: 'nao-e-relatorio' })
    }
    occ({ tipo: 'link-efetivado-fora-do-prazo-e-observado' })
    linkResultado = 'efetivado-depois-do-prazo'
  }

  // (d) o conteúdo
  const ler = async () => {
    const r = await withLimit(() => fsp.readFile(fin), statLimitMs)
    if (!r.ok) return { ok: false, detalhe: r.expirou ? 'expirou' : msg(r.erro) }
    return { ok: true, sha: sha(r.value) }
  }
  const c1 = await ler()
  if (c1.ok && c1.sha !== esperado) return res('divergente', { motivo: 'conteudo-diferente', sha256Lido: c1.sha, link: linkResultado })

  // (e) o `unlink` do temporário
  const ul = await withLimit(() => fsp.unlink(tmp), unlinkLimitMs)
  let temporario = 'removido'
  if (!ul.ok) {
    const l = await withLimit(() => fsp.lstat(tmp, { bigint: true }), statLimitMs)
    temporario = l.ok ? 'presente' : l.expirou ? 'indeterminado' : l.erro?.code === 'ENOENT' ? 'removido' : 'indeterminado'
    occ({ tipo: ul.expirou ? 'unlink-expirado' : 'unlink-com-erro', erro: ul.expirou ? null : msg(ul.erro), temporario }) // não altera o relatório gravado nem o código
  }

  // (f) uma reconferência final: identidade e releitura
  const o2 = await observar()
  const c2 = c1.ok ? await ler() : await ler()
  const idFinal = o2.estado === 'presente' && same(o2.id, guardada) && (temporario !== 'presente' || o2.nlink >= 2)
  if (o2.estado === 'indeterminado') return res('indeterminado', { motivo: 'reconferencia-ilegivel', detalhe: o2.detalhe, link: linkResultado, temporario })
  if (!idFinal) return res('divergente', { motivo: 'identidade-mudou-na-reconferencia', observado: o2, link: linkResultado, temporario })
  if (c2.ok && c2.sha !== esperado) return res('divergente', { motivo: 'conteudo-mudou-na-reconferencia', sha256Lido: c2.sha, link: linkResultado, temporario })
  if (c1.ok && c2.ok) return res('gravado-e-verificado', { link: linkResultado, temporario, sha256Lido: c2.sha })
  // releitura impossível: identidade comprovada, conteúdo não verificado
  if (!c1.ok && !c2.ok) return res('gravado-identidade-comprovada-conteudo-nao-verificado', { link: linkResultado, temporario, detalhe: { primeira: c1.detalhe, segunda: c2.detalhe } })
  return res('gravado-e-verificado', { link: linkResultado, temporario, sha256Lido: (c2.ok ? c2 : c1).sha, nota: 'uma das duas leituras falhou; a outra confere' })
}

/** O nome final de um relatório regenerado: nome novo, sempre diferente do original (Dec-194 (8)). */
export const regeneratedName = (id, random = () => randomBytes(4).toString('hex')) => `relatorio.${id}.regenerado.${random()}.json`
