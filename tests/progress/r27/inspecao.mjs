// 5.1b, etapa 8c, bloco (g): a INSPEÇÃO (Dec-194 (9) e (10)): SÓ LEITURA. Porta de inspeção de processos INJETADA (`listProcesses`): a 8c a
// testa com dublê; a inspeção REAL do Windows é verificação da etapa 9 (Dec-196 (5), D4). O modo `inspecionar` não cria arquivos nem
// encerra processos; nada continua uma medição anterior (Dec-171).
//
// Candidato é SÓ o processo cuja linha de comando contém, com fronteira de caminho (comparação normalizada, sem diferenciar maiúsculas), o
// caminho de um perfil exclusivo registrado em `inicio-execucao` ou `inicio-verificacao` de medição anterior, ou um caminho dentro do
// diretório-base; também gera candidato o PID de controlador de um cabeçalho que ainda exista com a mesma hora de início. Um processo não
// é candidato por ser Chrome, Firefox ou WebKit. Categorias: `associacao-comprovada` (perfil registrado com fronteira de caminho e criação
// posterior ao cabeçalho da medição), `associacao-nao-comprovada` (candidato sem as duas provas) e `nao-verificavel` (linha de comando
// ilegível e executável sob o diretório dos navegadores do Playwright do projeto). Todas impedem o início até a resolução/avaliação do Israel.
import { promises as fsPromises } from 'node:fs'
import { join } from 'node:path'
import { analyzeRecords, measurementState, sha256Hex, canonical } from './persistencia.mjs'
import { listProfiles, profileStateFromEvents } from './perfis.mjs'
import { matchesProfile, normalizePath } from './encerramento.mjs'

export const INSPECAO_VERSAO = 1
export const CATEGORIAS = Object.freeze(['associacao-comprovada', 'associacao-nao-comprovada', 'nao-verificavel'])

/** Lê, só leitura, as medições do diretório-base: cabeçalho, perfis registrados e estado. Nunca cria nem altera arquivo. */
export async function readMeasurements({ base, fsp = fsPromises, pidAlive = async () => false }) {
  const out = []
  let ids = []
  try {
    ids = (await fsp.readdir(base, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name)
  } catch (e) {
    return { ok: false, erro: String(e?.message ?? e), medicoes: [] }
  }
  for (const id of ids.sort()) {
    const dir = join(base, id)
    let eventosDeRemocao = []
    const m = { id, dir, estado: null, cabecalho: null, perfisRegistrados: [], temporariosDeRelatorio: [], relatorios: [], erro: null }
    try {
      const entries = await fsp.readdir(dir)
      m.temporariosDeRelatorio = entries.filter((n) => /^relatorio\..*\.tmp$/.test(n))
      m.relatorios = entries.filter((n) => /^relatorio\..*\.json$/.test(n))
      if (entries.includes('registros.jsonl')) {
        const a = analyzeRecords(await fsp.readFile(join(dir, 'registros.jsonl'), 'utf8'))
        const cab = a.linhas.find((l) => l.tipo === 'cabecalho' && l.estado === 'integra')
        m.cabecalho = cab?.dados ?? null
        const vivo = m.cabecalho?.controlador ? await pidAlive(m.cabecalho.controlador) : false
        m.estado = measurementState(a, { pidVivoComMesmaHora: vivo === true }).estado
        m.perfisRegistrados = a.linhas.filter((l) => (l.tipo === 'inicio-execucao' || l.tipo === 'inicio-verificacao') && l.estado === 'integra' && typeof l.dados?.perfil === 'string').map((l) => l.dados.perfil)
        // Dec-195 (8): o estado de cada perfil vem dos eventos de remoção já gravados (linhas íntegras de `evento-medicao`)
        eventosDeRemocao = a.linhas.filter((l) => l.tipo === 'evento-medicao' && typeof l.dados?.subtipo === 'string' && l.dados.subtipo.startsWith('perfil-remocao-')).map((l) => l.dados)
        m.linhas = { total: a.linhas.length, integras: a.integras, cadeiaIntegra: a.cadeiaIntegra, temManifesto: a.temManifesto }
      } else m.estado = 'nao-iniciada'
      const lp = await listProfiles({ fsp, base })
      m.perfisNoDisco = lp.ok ? lp.perfis.filter((p) => p.id === id).map((p) => perfilComEstado(p, eventosDeRemocao)) : []
      m.incoerenciasDePerfil = lp.ok ? incoerencias(m.perfisNoDisco, eventosDeRemocao) : []
    } catch (e) {
      m.erro = String(e?.message ?? e)
    }
    out.push(m)
  }
  return { ok: true, medicoes: out }
}

/**
 * O perfil existente no disco com o estado do último evento de remoção (Dec-195 (8)): nenhum evento, `preservado`; `iniciada` sem resultado,
 * `indeterminada`; senão o resultado (`confirmada`, `falha`, `expirada` ou `indeterminada`). Só leitura.
 */
export function perfilComEstado(perfil, eventos) {
  const st = profileStateFromEvents(eventos, perfil.nome)
  return { ...perfil, existe: true, estadoDaRemocao: st.estado, ...(st.motivo ? { motivoDoEstado: st.motivo } : {}) }
}

/** As incoerências entre os eventos de remoção e o disco (Dec-195 (8)); a existência vem da leitura do diretório. */
export function incoerencias(perfisNoDisco, eventos) {
  const out = []
  for (const p of perfisNoDisco) {
    if (p.estadoDaRemocao === 'confirmada') out.push({ nome: p.nome, caminho: p.caminho, tipo: 'remocao-confirmada-mas-o-diretorio-existe' })
    else if (p.removendo && p.estadoDaRemocao === 'preservado') out.push({ nome: p.nome, caminho: p.caminho, tipo: 'diretorio-removendo-sem-evento-de-remocao' })
  }
  const noDisco = new Set(perfisNoDisco.map((p) => p.nome))
  const nomes = [...new Set(eventos.map((e) => e.execucao).filter((n) => typeof n === 'string'))]
  for (const nome of nomes) {
    if (noDisco.has(nome)) continue
    const st = profileStateFromEvents(eventos, nome)
    if (st.estado === 'indeterminada') out.push({ nome, caminho: eventos.find((e) => e.execucao === nome)?.caminho ?? null, tipo: 'remocao-iniciada-sem-resultado-e-o-diretorio-nao-existe' })
    else if (st.estado === 'falha' || st.estado === 'expirada') out.push({ nome, caminho: eventos.find((e) => e.execucao === nome)?.caminho ?? null, tipo: `remocao-${st.estado}-e-o-diretorio-nao-existe` })
  }
  return out
}

/**
 * O que a inspeção apresenta ao Israel sobre os perfis (Dec-196 (7)): perfis preservados, indeterminados, com falha ou expirados e as
 * incoerências. NÃO entra no SHA-256 da inspeção e NÃO impede o início: perfil preservado, isoladamente, não é candidato (Dec-195 (10)).
 */
export function perfisParaApresentar(medicoes) {
  const out = []
  for (const m of medicoes) {
    for (const p of m.perfisNoDisco ?? []) if (['preservado', 'indeterminada', 'falha', 'expirada'].includes(p.estadoDaRemocao)) out.push({ tipo: 'perfil-' + p.estadoDaRemocao, medicao: m.id, nome: p.nome, caminho: p.caminho, removendo: p.removendo === true })
    for (const i of m.incoerenciasDePerfil ?? []) out.push({ ...i, incoerencia: i.tipo, tipo: 'incoerencia-de-perfil', medicao: m.id })
  }
  return out
}

/**
 * Categoriza os processos (função pura). `processos`: `[{ pid, ppid, name, exe, cmd|null, created }]` (a porta injetada). `excluidos`: PIDs que a
 * inspeção nunca considera (o próprio processo, o lançador, o controlador e a consulta).
 */
export function categorizeProcesses({ processos, medicoes, base, playwrightBrowsersDir = null, excluidos = [], pidsDeControlador = [] }) {
  const ex = new Set(excluidos)
  const baseNorm = normalizePath(base)
  const registrados = []
  for (const m of medicoes) for (const p of m.perfisRegistrados) registrados.push({ perfil: p, norm: normalizePath(p), medicao: m.id, cabecalhoEm: m.cabecalho?.iniciadoEmMs ?? null })
  const browsers = playwrightBrowsersDir ? normalizePath(playwrightBrowsersDir) : null
  const candidatos = []
  for (const r of processos) {
    if (ex.has(r.pid)) continue
    const cmd = typeof r.cmd === 'string' && r.cmd !== '' ? r.cmd : null
    const motivos = []
    let perfil = null
    let prova = false
    if (cmd !== null) {
      for (const g of registrados) {
        if (matchesProfile(cmd, g.norm)) {
          perfil = g.perfil
          motivos.push(`perfil-registrado:${g.medicao}`)
          prova = g.cabecalhoEm !== null && typeof r.created === 'number' && r.created > g.cabecalhoEm
          break
        }
      }
      if (perfil === null && new RegExp(`(^|[^a-z0-9_.-])${baseNorm.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')}(\\\\|["'\\s]|$)`).test(cmd.replace(/\//g, '\\').toLowerCase())) motivos.push('dentro-do-diretorio-base')
    }
    const controlador = pidsDeControlador.find((c) => c.pid === r.pid && c.created === r.created)
    if (controlador) motivos.push(`controlador-de-cabecalho:${controlador.medicao}`)
    let categoria = null
    if (motivos.length > 0) categoria = perfil !== null && prova ? 'associacao-comprovada' : 'associacao-nao-comprovada'
    else if (cmd === null && browsers !== null && typeof r.exe === 'string' && normalizePath(r.exe).startsWith(browsers)) {
      categoria = 'nao-verificavel'
      motivos.push('linha-de-comando-ilegivel-sob-o-diretorio-dos-navegadores')
    }
    if (categoria === null) continue
    candidatos.push({ pid: r.pid, ppid: r.ppid ?? null, criadoEm: r.created ?? null, executavel: r.exe ?? r.name ?? null, linhaDeComando: cmd, perfil, categoria, justificativa: motivos })
  }
  candidatos.sort((a, b) => a.pid - b.pid)
  return candidatos
}

/** O SHA-256 da inspeção: dos candidatos, em forma canônica (a autorização do Israel cita este valor). */
export const inspectionSha256 = (candidatos) => sha256Hex(Buffer.from(canonical({ versao: INSPECAO_VERSAO, candidatos }), 'utf8'))

/**
 * A inspeção inicial (modo `inspecionar`): só leitura. Falha ou expiração da própria inspeção IMPEDE o início (Dec-153).
 * @param {{ base: string, ports: { listProcesses: () => Promise<object[]>, pidAlive?: Function }, fsp?: object, excluidos?: number[], playwrightBrowsersDir?: string|null }} o
 */
export async function inspect({ base, ports, fsp = fsPromises, excluidos = [], playwrightBrowsersDir = null }) {
  const lida = await readMeasurements({ base, fsp, pidAlive: ports.pidAlive })
  if (!lida.ok) return { ok: false, motivo: 'diretorio-base-ilegivel', detalhe: lida.erro, impedeInicio: true }
  let processos
  try {
    processos = await ports.listProcesses()
    if (!Array.isArray(processos)) throw new Error('a porta não devolveu uma lista')
  } catch (e) {
    return { ok: false, motivo: 'falha-na-consulta-de-processos', detalhe: String(e?.message ?? e), medicoes: lida.medicoes, impedeInicio: true }
  }
  const pidsDeControlador = lida.medicoes.filter((m) => m.cabecalho?.controlador).map((m) => ({ pid: m.cabecalho.controlador.pid, created: m.cabecalho.controlador.criadoEm, medicao: m.id }))
  const candidatos = categorizeProcesses({ processos, medicoes: lida.medicoes, base, playwrightBrowsersDir, excluidos, pidsDeControlador })
  return {
    ok: true,
    versao: INSPECAO_VERSAO,
    medicoes: lida.medicoes.map((m) => ({ id: m.id, autorizacaoDoCabecalho: m.cabecalho?.autorizacao ?? null, autorizacaoDeMedicaoDoCabecalho: m.cabecalho?.autorizacaoDeMedicao ?? null, estado: m.estado, linhas: m.linhas ?? null, temporariosDeRelatorio: m.temporariosDeRelatorio, relatorios: m.relatorios, perfisRegistrados: m.perfisRegistrados.length, perfisNoDisco: m.perfisNoDisco ?? [], incoerenciasDePerfil: m.incoerenciasDePerfil ?? [], erro: m.erro })),
    candidatos,
    apresentarAoIsrael: perfisParaApresentar(lida.medicoes),
    sha256: inspectionSha256(candidatos),
    vazio: candidatos.length === 0,
    impedeInicio: candidatos.length > 0,
    limitacao: 'o motor sem a propriedade da linha de comando (Dec-189 (4)) fica invisível a esta inspeção',
  }
}

/**
 * Antes de criar qualquer arquivo (passos 4 e 5 do Anexo A): refaz a inspeção e compara com a autorizada. Sem candidatos não exige
 * autorização; com candidatos exige autorização expressa citando o SHA-256, que valha para uma única medição.
 * @returns {{ ok: boolean, motivo?: string }}
 */
export function checkAuthorization({ atual, autorizacao = null, cabecalhosDeOutrasMedicoes = [] }) {
  if (!atual?.ok) return { ok: false, motivo: 'inspecao-falhou-ou-expirou' }
  if (atual.vazio) return { ok: true, motivo: 'sem-candidatos' }
  if (!autorizacao || typeof autorizacao.sha256 !== 'string') return { ok: false, motivo: 'candidatos-sem-autorizacao' }
  if (autorizacao.sha256 !== atual.sha256) return { ok: false, motivo: 'divergencia-entre-a-inspecao-autorizada-e-a-atual' }
  if (cabecalhosDeOutrasMedicoes.some((c) => c?.autorizacao?.sha256 === autorizacao.sha256)) return { ok: false, motivo: 'autorizacao-ja-usada-por-outra-medicao' }
  return { ok: true, motivo: 'autorizada' }
}

/**
 * Dec-197: a AUTORIZAÇÃO DE MEDIÇÃO. Distinta da autorização de processos (Dec-194 (10)); vale para uma única medição e está vinculada à configuração
 * concreta. O valor é o SHA-256 (hexadecimal minúsculo, 64 caracteres) do UTF-8 da forma canônica (`canonical`: chaves ordenadas, sem espaços) do objeto
 * `{ arvoreLimpa: true, base, commit, inspecaoSha256, medicoesExistentes, motores, tipo: 'autorizacao-de-medicao', versao: 1, versaoDoTeste }`:
 *  - `base`: `normalizePath` (caminho resolvido, `/` vira `\\`, minúsculas, sem barra final, exceto a raiz da unidade);
 *  - `motores`: conjunto sem repetição, ordenado pela ordem padrão de unidades de código UTF-16 (`Array.prototype.sort()` sem comparador);
 *  - `medicoesExistentes`: os identificadores das medições já presentes na base, sem repetição, na mesma ordem;
 *  - `commit`: 40 hexadecimais minúsculos; `arvoreLimpa`: só `true` é aceito; `inspecaoSha256`: 64 hexadecimais minúsculos;
 *  - `versaoDoTeste`: inteiro ou texto não vazio.
 * Campo ausente, de tipo errado ou fora do formato NÃO é substituído por padrão: o valor não é calculado (`ok: false`, `motivo`). Controle operacional de
 * confirmação humana, não garantia criptográfica contra quem tem acesso ao ambiente.
 */
export const MEDICAO_AUTORIZACAO_VERSAO = 1
const HEX40 = /^[0-9a-f]{40}$/
const HEX64 = /^[0-9a-f]{64}$/
export const isMeasurementAuthorizationFormat = (v) => typeof v === 'string' && HEX64.test(v)
const unicosOrdenados = (v) => [...new Set(v)].sort()
/**
 * Dec-197 (3): a ÚNICA canonicalização da lista de motores. Os MESMOS motores canônicos são os da autorização, da preparação, da execução, do
 * cabeçalho e do manifesto. Função pura: a lista informada deve ser um arranjo não vazio de textos não vazios; repetidos são eliminados; a ordem é a
 * ordem padrão de unidades de código UTF-16 (`sort()` sem comparador), que para os motores reais coincide com a ordem padrão (chromium, firefox, webkit).
 * Com `conhecidos` (arranjo), um nome fora dele é recusado: motor desconhecido nunca é preparado nem executado. Sem `conhecidos`, só a estrutura é conferida.
 * Nunca lança e não altera a lista recebida.
 * @returns {{ ok: true, motores: string[] } | { ok: false, motivo: string }}
 */
export function canonicalEngineList(lista, conhecidos = null) {
  if (!Array.isArray(lista) || lista.length === 0) return { ok: false, motivo: 'lista-ausente-ou-vazia' }
  for (const m of lista) if (typeof m !== 'string' || m === '') return { ok: false, motivo: 'nome-de-motor-invalido' }
  if (conhecidos !== null) {
    const desconhecido = lista.find((m) => !conhecidos.includes(m))
    if (desconhecido !== undefined) return { ok: false, motivo: `motor-desconhecido:${desconhecido}` }
  }
  return { ok: true, motores: unicosOrdenados(lista) }
}
export function measurementAuthorizationValue({ base, commit, arvoreLimpa, versaoDoTeste, motores, inspecaoSha256, medicoesExistentes } = {}) {
  const invalida = (campo) => ({ ok: false, motivo: `configuracao-invalida:${campo}` })
  if (typeof base !== 'string' || base === '') return invalida('base')
  if (typeof commit !== 'string' || !HEX40.test(commit)) return invalida('commit')
  if (arvoreLimpa !== true) return invalida('arvoreLimpa')
  if (!(Number.isInteger(versaoDoTeste) || (typeof versaoDoTeste === 'string' && versaoDoTeste !== ''))) return invalida('versaoDoTeste')
  const listaDeMotores = canonicalEngineList(motores)
  if (!listaDeMotores.ok) return invalida('motores')
  if (typeof inspecaoSha256 !== 'string' || !HEX64.test(inspecaoSha256)) return invalida('inspecaoSha256')
  if (!Array.isArray(medicoesExistentes) || !medicoesExistentes.every((x) => typeof x === 'string' && x !== '')) return invalida('medicoesExistentes')
  const configuracao = { arvoreLimpa: true, base: normalizePath(base), commit, inspecaoSha256, medicoesExistentes: unicosOrdenados(medicoesExistentes), motores: listaDeMotores.motores, tipo: 'autorizacao-de-medicao', versao: MEDICAO_AUTORIZACAO_VERSAO, versaoDoTeste }
  return { ok: true, configuracao, sha256: sha256Hex(Buffer.from(canonical(configuracao), 'utf8')) }
}

/**
 * Dec-197 (6): confere o valor fornecido (`{ sha256 }` ou o texto) com o esperado e o uso único (`outras`: cabeçalhos de outras medições com
 * `autorizacaoDeMedicao`). Ausente, malformada, divergente ou já usada: recusa, sem exceção.
 */
export function checkMeasurementAuthorization({ esperado, fornecido = null, outras = [] }) {
  const f = typeof fornecido === 'string' ? fornecido : fornecido?.sha256
  if (f === null || f === undefined || f === '') return { ok: false, motivo: 'sem-autorizacao-de-medicao' }
  if (!isMeasurementAuthorizationFormat(f)) return { ok: false, motivo: 'autorizacao-de-medicao-malformada' }
  if (!esperado?.ok) return { ok: false, motivo: `autorizacao-de-medicao-indisponivel:${esperado?.motivo ?? 'sem-configuracao'}` }
  if (outras.some((c) => (c?.autorizacaoDeMedicao?.sha256 ?? c?.autorizacaoDeMedicao) === f)) return { ok: false, motivo: 'autorizacao-de-medicao-ja-usada' }
  if (f !== esperado.sha256) return { ok: false, motivo: 'autorizacao-de-medicao-divergente' }
  return { ok: true, motivo: 'autorizada' }
}

/** A reinspeção imediatamente antes da primeira execução exige conjunto VAZIO; a divergência interrompe como "não iniciada". */
export function checkReinspection(atual) {
  if (!atual?.ok) return { ok: false, motivo: 'inspecao-falhou-ou-expirou' }
  return atual.vazio ? { ok: true } : { ok: false, motivo: 'candidatos-na-reinspecao' }
}
