// 5.1b, etapa 8c, bloco (a): a PERSISTÊNCIA dos registros brutos da medição (Dec-194 itens (1) a (5) e (9), Anexo B parte A).
//
// `registros.jsonl`: criado com recusa de existência (`ax`), só com acréscimos, nunca reescrito, truncado, reparado ou apagado pela
// medição. Cada linha é `<sha256-hex> <corpo>\n`; o corpo é JSON de dados puros (Dec-183) com `seq`, `tipo`, `anterior` (64 zeros na
// primeira) e `dados`; o hash é o SHA-256 dos bytes exatos do corpo.
//
// "Confirmada" é reservado ao escritor: escrita integral (em laço até esgotar o buffer) e `fsync` sem erro, dentro de UM limite de
// 30 000 ms por linha. O resultado tardio é descartado e contabilizado e NUNCA confirma. Depois de erro ou expiração não há nova
// tentativa no mesmo descritor nem outra linha (inclusive o manifesto); o descritor é abandonado sem aguardar o `close()`.
//
// O módulo só decide sobre o arquivo de registros. Quem classifica a falha para o código de saída é `classifyWriteFailure` (Anexo B, A1 a A14).
// A E/S é injetável (`fsApi`) para a injeção de falhas dos testes; o padrão usa `node:fs/promises`.
import { createHash } from 'node:crypto'
import { open as fsOpen } from 'node:fs/promises'

export const PERSISTENCIA_VERSAO = 1
export const LINE_LIMIT_MS = 30000
export const ZERO_HASH = '0'.repeat(64)
/** Tipos de linha (Dec-194 (1)). */
export const TIPOS = Object.freeze(['cabecalho', 'inicio-execucao', 'execucao', 'inicio-verificacao', 'verificacao-motor', 'evento-medicao', 'manifesto'])
/** Causas externas que a Dec-194 (3) admite como "identificadas"; o detalhe da causa nunca é inferido do código. */
export const EXTERNAL_CODES = Object.freeze(['EACCES', 'EPERM', 'EROFS', 'EBUSY', 'ENOSPC', 'EDQUOT', 'EIO'])
const ARG_ERRORS = Object.freeze(['ERR_INVALID_ARG_TYPE', 'ERR_INVALID_ARG_VALUE', 'ERR_OUT_OF_RANGE'])

export class R27PersistenceContractError extends Error {
  constructor(message) {
    super(message)
    this.name = 'R27PersistenceContractError'
  }
}
const bad = (msg) => {
  throw new R27PersistenceContractError(`persistencia: ${msg}`)
}

export const sha256Hex = (data) => createHash('sha256').update(data).digest('hex')

/** JSON canônico de dados puros: chaves ordenadas, sem `undefined`, função, símbolo, BigInt, número não finito nem objeto exótico. */
export function canonical(v) {
  if (v === null) return 'null'
  switch (typeof v) {
    case 'string':
    case 'boolean':
      return JSON.stringify(v)
    case 'number':
      if (!Number.isFinite(v)) bad('número não finito')
      return Object.is(v, -0) ? '0' : JSON.stringify(v)
    case 'object': {
      if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`
      const proto = Object.getPrototypeOf(v)
      if (proto !== Object.prototype && proto !== null) bad('objeto que não é dado puro')
      return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`
    }
    default:
      return bad(`tipo que não é dado puro: ${typeof v}`)
  }
}

/** Monta uma linha: `<hash> <corpo>\n`. Lança `R27PersistenceContractError` se os dados não forem puros (classe E, A14). */
export function encodeLine({ seq, tipo, anterior, dados }) {
  if (!Number.isInteger(seq) || seq < 0) bad('seq inválido')
  if (!TIPOS.includes(tipo)) bad(`tipo desconhecido: ${String(tipo)}`)
  if (typeof anterior !== 'string' || !/^[0-9a-f]{64}$/.test(anterior)) bad('hash anterior inválido')
  const body = canonical({ seq, tipo, anterior, dados })
  const hash = sha256Hex(Buffer.from(body, 'utf8'))
  return { body, hash, line: `${hash} ${body}\n`, bytes: Buffer.from(`${hash} ${body}\n`, 'utf8') }
}

// ------------------------------------------------------------------------------------------------ E/S injetável
/** `fsApi` padrão: handles de `node:fs/promises`. */
export const defaultFs = Object.freeze({
  open: (path, flags) => fsOpen(path, flags),
  write: (fh, buf, off, len) => fh.write(buf, off, len),
  sync: (fh) => fh.sync(),
  close: (fh) => fh.close(),
})

const EXPIRED = Symbol('expirada')

/**
 * O escritor de `registros.jsonl`. Nunca lança por falha de E/S: devolve `{ ok: false, falha }`.
 * @param {{ path: string, fsApi?: typeof defaultFs, limitMs?: number }} o
 */
export function createWriter({ path, fsApi = defaultFs, limitMs = LINE_LIMIT_MS }) {
  if (typeof path !== 'string' || path === '') bad('caminho ausente')
  let fh = null
  let opened = false
  let seq = 0
  let prev = ZERO_HASH
  let failed = null
  let closed = false
  let late = 0
  const confirmed = [] // { seq, tipo, hash, body }
  let naoPersistido = null // a linha que falhou, mantida na memória

  const race = async (work) => {
    let timer
    const timeout = new Promise((res) => {
      timer = setTimeout(() => res(EXPIRED), limitMs)
    })
    const w = work()
    try {
      const r = await Promise.race([w, timeout])
      if (r === EXPIRED) {
        w.then(() => late++, () => late++) // resultado tardio: descartado e contabilizado, nunca confirma
        return { expired: true }
      }
      return { value: r }
    } catch (error) {
      return { error }
    } finally {
      clearTimeout(timer)
    }
  }
  const fail = (falha) => {
    failed = falha
    return { ok: false, falha }
  }

  return {
    /** Cria o arquivo com recusa de existência (V3: um único `open` por escritor). */
    async open() {
      if (failed) return { ok: false, falha: { tipo: 'sem-tentativa', motivo: 'escritor-encerrado', anterior: failed } }
      if (opened) return fail({ tipo: 'invariante', invariante: 'V3', motivo: 'arquivo ja criado por este escritor', operacao: 'open' })
      opened = true
      const r = await race(() => fsApi.open(path, 'ax'))
      if (r.expired) return fail({ tipo: 'expiracao', operacao: 'open', limiteMs: limitMs })
      if (r.error) return fail({ tipo: 'erro', operacao: 'open', error: r.error })
      fh = r.value
      return { ok: true }
    },
    /** Acrescenta uma linha e só a dá por confirmada depois da escrita integral e do `fsync` (um único limite). */
    async append(tipo, dados) {
      if (failed) return { ok: false, falha: { tipo: 'sem-tentativa', motivo: 'escritor-encerrado', anterior: failed } } // sem outra linha, inclusive o manifesto
      if (!fh || closed) return fail({ tipo: 'invariante', invariante: 'V1', motivo: 'descritor ausente ou fechado', operacao: 'append' })
      let enc
      try {
        enc = encodeLine({ seq, tipo, anterior: prev, dados })
      } catch (error) {
        return fail({ tipo: 'teste', operacao: 'serializacao', error }) // A14: exceção sem `syscall` em função do teste
      }
      naoPersistido = { seq, tipo, hash: enc.hash, body: enc.body }
      const buf = enc.bytes
      const r = await race(async () => {
        let off = 0
        while (off < buf.length) {
          const pedido = buf.length - off
          const { bytesWritten } = await fsApi.write(fh, buf, off, pedido)
          if (!(bytesWritten > 0)) throw Object.assign(new Error('escrita de 0 byte com pedido maior que 0'), { code: 'R27_ZERO_BYTES', pedido })
          off += bytesWritten
        }
        await fsApi.sync(fh)
      })
      if (r.expired) return fail({ tipo: 'expiracao', operacao: 'append', limiteMs: limitMs, seq })
      if (r.error) return fail({ tipo: 'erro', operacao: 'append', error: r.error, seq })
      confirmed.push({ seq, tipo, hash: enc.hash, body: enc.body })
      prev = enc.hash
      seq += 1
      naoPersistido = null
      return { ok: true, seq: confirmed.length - 1, hash: enc.hash }
    },
    /** Fecha o descritor. Depois de uma falha o descritor é abandonado, sem aguardar o `close()`. */
    async close() {
      if (closed) return { ok: true }
      closed = true
      if (!fh) return { ok: true }
      if (failed) return { ok: true, abandonado: true }
      const r = await race(() => fsApi.close(fh))
      if (r.expired) return { ok: false, falha: { tipo: 'expiracao', operacao: 'close', limiteMs: limitMs } }
      if (r.error) return { ok: false, falha: { tipo: 'erro', operacao: 'close', error: r.error } }
      return { ok: true }
    },
    get confirmed() {
      return confirmed.map((c) => ({ ...c }))
    },
    get lastHash() {
      return prev
    },
    get nextSeq() {
      return seq
    },
    get failed() {
      return failed
    },
    get naoPersistido() {
      return naoPersistido === null ? null : { ...naoPersistido }
    },
    get tardios() {
      return late
    },
    get opened() {
      return opened
    },
  }
}

// ------------------------------------------------------------------------------------------------ falha como dado puro
/**
 * Um erro como DADO PURO (Dec-183): `structuredClone` e `JSON.stringify` descartam `code`, `errno` e `syscall` de um `Error`, e a causa
 * externa precisa chegar ao relatório. Só o que o erro traz: nome, mensagem e, se houver, `code`, `errno`, `syscall`, `path`, `dest`, `pedido`.
 */
export function errorToData(e) {
  if (e === null || typeof e !== 'object') return { valor: String(e) }
  const d = { name: String(e.name ?? 'Error'), message: String(e.message ?? '') }
  for (const k of ['code', 'errno', 'syscall', 'path', 'dest', 'pedido']) if (e[k] !== undefined) d[k] = typeof e[k] === 'bigint' ? e[k].toString() : e[k]
  return d
}

/** A falha de uma operação do escritor (`{ tipo, operacao, error, anterior, ... }`) como dado puro; o erro e `anterior` são convertidos. */
export function failureToData(falha) {
  if (falha === null || falha === undefined) return null
  const out = {}
  for (const [k, v] of Object.entries(falha)) {
    if (k === 'error') out.error = errorToData(v)
    else if (k === 'anterior') out.anterior = failureToData(v)
    else out[k] = typeof v === 'bigint' ? v.toString() : v
  }
  return out
}

// ------------------------------------------------------------------------------------------------ classificação (Anexo B, parte A)
/**
 * Classifica a falha de uma operação sobre o arquivo de registros (Anexo B, A1 a A14). O código de erro, sozinho, nunca classifica
 * (Dec-194 (3)): valem as invariantes V1 a V4, a fase e as evidências do contexto.
 * @param {{ fase: 'N'|'P', falha: object, contexto?: { criacaoAnterior?: boolean, diagnostico?: 'entrada-de-outra-medicao'|'nao-identificavel'|'falho', guardas?: 'violada'|'autorizacao'|'reinspecao-divergente'|null, diretorioBaseSumiu?: boolean, guardasRevalidadas?: boolean, idRepetido?: boolean } }} i
 * @returns {{ classe: 'E'|'N'|'P', codigoSaida: 50|40|20, regra: string, causa: 'externa-identificada'|'externa-demonstrada'|'indeterminada'|'defeito-do-teste'|'preexistente-ou-colisao-externa', indeterminada: boolean, detalhe: string }}
 */
export function classifyWriteFailure({ fase, falha, contexto = {} }) {
  if (fase !== 'N' && fase !== 'P') bad('fase inválida')
  const porFase = fase === 'N' ? { classe: 'N', codigoSaida: 40 } : { classe: 'P', codigoSaida: 20 }
  const E = (regra, detalhe) => ({ classe: 'E', codigoSaida: 50, regra, causa: 'defeito-do-teste', indeterminada: false, detalhe })
  const R = (regra, causa, detalhe, forcaN = false) => ({ ...(forcaN ? { classe: 'N', codigoSaida: 40 } : porFase), regra, causa, indeterminada: causa === 'indeterminada', detalhe })
  const c = contexto
  if (c.idRepetido) return E('A1', 'identificador repetido (V4)')
  if (c.guardas === 'violada') return R('A5', 'externa-demonstrada', 'guarda do operador violada', true)
  if (c.guardas === 'autorizacao' || c.guardas === 'reinspecao-divergente') return R('A5b', 'externa-demonstrada', 'autorização ausente, inválida ou reutilizada, ou reinspeção divergente', true)
  if (falha.tipo === 'invariante') return E('A9', `invariante ${falha.invariante} violada antes da chamada`)
  if (falha.tipo === 'teste') return E('A14', 'exceção sem syscall em função do teste')
  if (falha.tipo === 'expiracao') return R('A13', 'indeterminada', 'expiração do limite por linha; resultado tardio descartado')
  if (falha.tipo !== 'erro') bad(`tipo de falha desconhecido: ${String(falha.tipo)}`)
  const e = falha.error ?? {}
  const code = e.code
  const semSyscall = e.syscall === undefined && e.errno === undefined
  if (code === 'R27_ZERO_BYTES') return e.pedido === 0 ? E('A12a', 'pedido de escrita de 0 byte (V2)') : R('A12b', 'indeterminada', 'escrita de 0 byte com pedido maior que 0')
  if (falha.operacao === 'append' && e.pedido === 0) return E('A12a', 'pedido de escrita de 0 byte (V2)')
  if (code === 'EEXIST' && falha.operacao === 'open') {
    if (c.criacaoAnterior) return E('A2', 'EEXIST com criação anterior registrada (V3)')
    if (c.diagnostico === 'entrada-de-outra-medicao') return R('A3', 'preexistente-ou-colisao-externa', 'entrada de outra medição', true)
    return R('A4', 'indeterminada', 'EEXIST não identificável ou diagnóstico falho', true)
  }
  if (code === 'ENOENT') return c.guardasRevalidadas && c.diretorioBaseSumiu ? R('A6', 'externa-demonstrada', 'o diretório-base sumiu') : R('A6b', 'indeterminada', 'ENOENT sem demonstração')
  if (ARG_ERRORS.includes(code) && semSyscall) return E('A10', 'argumento inválido, sem syscall nem errno (V2)')
  if (typeof code === 'string' && code.startsWith('ERR_')) return R('A11', 'indeterminada', 'outro ERR_* ou argumento inválido com syscall')
  if (EXTERNAL_CODES.includes(code) && !semSyscall) return R('A7', 'externa-identificada', `causa externa pelo código ${code}`)
  if (!semSyscall) return R('A8', 'indeterminada', 'outro código com syscall')
  return E('A14', 'exceção sem syscall em função do teste')
}

// ------------------------------------------------------------------------------------------------ manifesto
/** O consolidado das linhas anteriores: `[{seq, tipo, hash}]`, na ordem. */
export const consolidated = (lines) => lines.map(({ seq, tipo, hash }) => ({ seq, tipo, hash }))
export const consolidatedSha256 = (lines) => sha256Hex(Buffer.from(canonical(consolidated(lines)), 'utf8'))

/** Os `dados` do manifesto (Dec-194 (5)): última linha, sem confirmação da própria persistência. */
export function buildManifestData({ confirmedLines, estado, causa = null }) {
  if (estado !== 'concluida' && estado !== 'interrompida') bad('estado do manifesto inválido')
  const last = confirmedLines[confirmedLines.length - 1] ?? null
  return {
    contagemExecucao: confirmedLines.filter((l) => l.tipo === 'execucao').length,
    seqAnterior: last ? last.seq : null,
    hashAnterior: last ? last.hash : ZERO_HASH,
    estado,
    causa,
    consolidadoSha256: consolidatedSha256(confirmedLines),
  }
}

// ------------------------------------------------------------------------------------------------ leitura e verificação (itens (5) e (9))
/**
 * Analisa o texto de um `registros.jsonl`: cada linha é "íntegra" (hash e cadeia válidos), "incompleta" (a última, sem quebra de linha)
 * ou "não confiável" (quebra de cadeia e tudo depois dela). Só leitura. Não afirma "confirmada" (reservado ao escritor).
 */
export function analyzeRecords(text) {
  if (text === '') return { linhas: [], integras: 0, cadeiaIntegra: true, temManifesto: false }
  const parts = text.split('\n')
  const endsWithNewline = text.endsWith('\n')
  const raw = endsWithNewline ? parts.slice(0, -1) : parts
  const linhas = []
  let prev = ZERO_HASH
  let broken = false
  for (let i = 0; i < raw.length; i += 1) {
    const l = raw[i]
    const ultimaSemQuebra = i === raw.length - 1 && !endsWithNewline
    const entry = { n: i + 1, estado: null, seq: null, tipo: null, hash: null, motivo: null, dados: null }
    linhas.push(entry)
    if (broken) {
      Object.assign(entry, { estado: 'nao-confiavel', motivo: 'depois-da-quebra-da-cadeia' })
      continue
    }
    const sp = l.indexOf(' ')
    const hash = sp === 64 ? l.slice(0, 64) : null
    const body = sp === 64 ? l.slice(65) : null
    let obj = null
    if (body !== null) {
      try {
        obj = JSON.parse(body)
      } catch {
        obj = null
      }
    }
    if (ultimaSemQuebra) {
      Object.assign(entry, { estado: 'incompleta', motivo: 'sem-quebra-de-linha-final' })
      broken = true
      continue
    }
    if (hash === null || obj === null || sha256Hex(Buffer.from(body, 'utf8')) !== hash) {
      Object.assign(entry, { estado: 'nao-confiavel', motivo: hash === null ? 'formato' : obj === null ? 'json-invalido' : 'hash-diferente' })
      broken = true
      continue
    }
    if (obj.seq !== i || obj.anterior !== prev || !TIPOS.includes(obj.tipo) || canonical(obj) !== body) {
      Object.assign(entry, { estado: 'nao-confiavel', motivo: obj.seq !== i ? 'seq' : obj.anterior !== prev ? 'cadeia' : 'tipo-ou-corpo-nao-canonico', hash })
      broken = true
      continue
    }
    Object.assign(entry, { estado: 'integra', seq: obj.seq, tipo: obj.tipo, hash, dados: obj.dados })
    prev = hash
  }
  const integras = linhas.filter((x) => x.estado === 'integra')
  return { linhas, integras: integras.length, cadeiaIntegra: linhas.every((x) => x.estado === 'integra'), temManifesto: integras.some((x) => x.tipo === 'manifesto') }
}

/**
 * Verifica o manifesto contra as linhas íntegras anteriores (contagem, hash anterior, estado e consolidado). Devolve `{ ok, motivos }`.
 */
export function verifyManifest(analysis) {
  const motivos = []
  const integras = analysis.linhas.filter((l) => l.estado === 'integra')
  const idx = integras.findIndex((l) => l.tipo === 'manifesto')
  if (idx < 0) return { ok: false, motivos: ['sem-manifesto'] }
  if (idx !== integras.length - 1 || analysis.linhas.length !== integras.length) motivos.push('manifesto-nao-e-a-ultima-linha')
  const man = integras[idx]
  const antes = integras.slice(0, idx)
  const d = man.dados ?? {}
  const prevLine = antes[antes.length - 1] ?? null
  if (d.contagemExecucao !== antes.filter((l) => l.tipo === 'execucao').length) motivos.push('contagem')
  if (d.seqAnterior !== (prevLine ? prevLine.seq : null)) motivos.push('seq-anterior')
  if (d.hashAnterior !== (prevLine ? prevLine.hash : ZERO_HASH)) motivos.push('hash-anterior')
  if (d.estado !== 'concluida' && d.estado !== 'interrompida') motivos.push('estado')
  if (d.consolidadoSha256 !== consolidatedSha256(antes)) motivos.push('consolidado')
  return { ok: motivos.length === 0, motivos }
}

/**
 * A persistência dos registros só é "confirmada" quando o manifesto foi sincronizado, o arquivo relido do disco tem cadeia, contagens e
 * conteúdo iguais aos da memória e o consolidado recalculado do disco é igual ao da memória (Dec-194 (5)).
 * @param {string} diskText relido do disco  @param {{ seq: number, tipo: string, hash: string, body: string }[]} memoryLines as linhas confirmadas
 */
export function verifyPersistence(diskText, memoryLines) {
  const a = analyzeRecords(diskText)
  const motivos = []
  if (!a.cadeiaIntegra) motivos.push('cadeia-do-disco-nao-integra')
  const man = verifyManifest(a)
  if (!man.ok) motivos.push(...man.motivos.map((m) => `manifesto:${m}`))
  if (a.linhas.length !== memoryLines.length) motivos.push('contagem-de-linhas')
  const raw = diskText.split('\n')
  for (let i = 0; i < memoryLines.length && i < a.linhas.length; i += 1) {
    const m = memoryLines[i]
    if (a.linhas[i].hash !== m.hash || raw[i] !== `${m.hash} ${m.body}`) {
      motivos.push(`conteudo-da-linha-${i}`)
      break
    }
  }
  if (a.integras === memoryLines.length && consolidatedSha256(a.linhas.slice(0, -1).map((l) => ({ seq: l.seq, tipo: l.tipo, hash: l.hash }))) !== consolidatedSha256(memoryLines.slice(0, -1))) motivos.push('consolidado-diferente')
  return { confirmada: motivos.length === 0, motivos }
}

/**
 * Estado da medição a partir dos registros (item (9)): não iniciada; em andamento (o PID existe e a hora de início confere); concluída
 * verificada; interrompida com causa; interrompida sem manifesto (a causa não está no arquivo); manifesto inconsistente; corrompida.
 * @param {ReturnType<typeof analyzeRecords>} a  @param {{ pidVivoComMesmaHora?: boolean }} o
 */
export function measurementState(a, { pidVivoComMesmaHora = false } = {}) {
  if (a.linhas.length === 0) return { estado: 'nao-iniciada' }
  if (!a.cadeiaIntegra) {
    // a última linha truncada, sem manifesto e com todas as anteriores íntegras: a escrita foi interrompida no meio de uma linha
    const ultima = a.linhas[a.linhas.length - 1]
    const soAUltima = a.integras === a.linhas.length - 1 && ultima.estado === 'incompleta'
    return { estado: soAUltima && a.integras > 0 && !a.temManifesto ? 'interrompida-sem-manifesto' : 'corrompida', integras: a.integras }
  }
  const cab = a.linhas[0]
  if (cab.tipo !== 'cabecalho') return { estado: 'corrompida', integras: a.integras }
  if (!a.temManifesto) return pidVivoComMesmaHora ? { estado: 'em-andamento' } : { estado: 'interrompida-sem-manifesto', causaRegistrada: false }
  const v = verifyManifest(a)
  if (!v.ok) return { estado: 'manifesto-inconsistente', motivos: v.motivos }
  const man = a.linhas[a.linhas.length - 1].dados
  return man.estado === 'concluida' ? { estado: 'concluida-verificada' } : { estado: 'interrompida-com-causa', causa: man.causa }
}
