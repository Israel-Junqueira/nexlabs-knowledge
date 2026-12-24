// 5.1b, etapa 8c, bloco (f) e (g), e etapa 9: a ENTRADA do controlador (executada pelo lançador) e o modo `inspecionar`.
// Etapa 9: a porta REAL de inspeção de processos (Dec-194 (10), Dec-196 (5)) existe: uma consulta CIM do Windows (a mesma técnica do
// `encerramento.mjs`, com o executável acrescentado), e a cola passa a ligar o instalador e o verificador reais, o commit, a hora de
// criação do controlador, a verificação do Playwright e as raízes proibidas. O código de entrada é só a cola: tudo o que decide está nos
// módulos testados. Executada com `--modo medir` e um diretório-base válido, esta entrada INICIA A MEDIÇÃO OFICIAL (etapa 10).
import { fileURLToPath, pathToFileURL } from 'node:url'
import { randomBytes } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { readdir } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { inspect, measurementAuthorizationValue } from './inspecao.mjs'
import { loadMeasurement, sendCodeAndAwaitAck, controllerSummary } from './bootstrap.mjs'
import { generateIdentifier, realPorts } from './guardas.mjs'
import { parseSnapshot, runAux } from './encerramento.mjs'
import { ENGINES, createInstaller, createVerifier, realExecutableInfo, resolvePlaywrightCli } from './preparacao.mjs'

export const ENTRADA_VERSAO = 1

/** Limite da consulta de processos (Dec-168). */
export const INSPECTION_LIMIT_MS = 10_000

/** Consulta de processos (Windows PowerShell 5.1, só leitura): como a do `encerramento.mjs`, com o executável (`ExecutablePath`). */
export const INSPECTION_SCRIPT = String.raw`$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
try {
  $rows = @(Get-CimInstance Win32_Process | ForEach-Object {
    $c = $null
    try { if ($_.CreationDate) { $c = ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds() } } catch { $c = $null }
    [pscustomobject]@{ pid = [int]$_.ProcessId; ppid = [int]$_.ParentProcessId; name = [string]$_.Name; exe = $_.ExecutablePath; cmd = $_.CommandLine; created = $c }
  })
  $out = [pscustomobject]@{ versao = 1; completo = $true; consultaPid = [int]$PID; processos = $rows }
  [Console]::Out.Write(($out | ConvertTo-Json -Compress -Depth 4))
  exit 0
} catch {
  [Console]::Error.Write([string]$_.Exception.Message)
  exit 2
}`
export const inspectionArgs = () => ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(INSPECTION_SCRIPT, 'utf16le').toString('base64')]

/**
 * A porta real de `listProcesses`: todos os processos `{ pid, ppid, name, exe, cmd, created }`, menos o da própria consulta. Falha (lança) se a
 * consulta não terminar no limite ou a saída não for íntegra e completa: a falha da inspeção impede o início (Dec-153).
 */
export async function listProcessesReal({ run = runAux, limitMs = INSPECTION_LIMIT_MS, powershell = 'powershell.exe' } = {}) {
  const r = await run({ kind: 'consulta', command: powershell, args: inspectionArgs(), limitMs })
  if (r.status !== 'exit' || r.code !== 0) throw new Error(`consulta de processos sem saída íntegra: ${r.status}, código ${r.code}`)
  const p = parseSnapshot(r.stdout)
  if (!p.ok) throw new Error(`consulta de processos inválida: ${p.motivo}`)
  return p.snapshot.processos.filter((x) => x.pid !== p.snapshot.consultaPid).map((x) => ({ pid: x.pid, ppid: x.ppid, name: x.name, exe: x.exe ?? null, cmd: x.cmd ?? null, created: x.created ?? null }))
}

/** `pidAlive({ pid, criadoEm })`: o PID existe agora e com a mesma hora de criação do cabeçalho (sem a hora, não se afirma). */
export async function pidAliveReal(controlador, list = listProcessesReal) {
  if (!controlador || !Number.isInteger(controlador.pid) || typeof controlador.criadoEm !== 'number') return false
  const all = await list()
  return all.some((p) => p.pid === controlador.pid && p.created === controlador.criadoEm)
}

export const realInspectionPorts = Object.freeze({ listProcesses: listProcessesReal, pidAlive: pidAliveReal })

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const browsersDir = () => process.env.PLAYWRIGHT_BROWSERS_PATH ?? join(process.env.LOCALAPPDATA ?? '', 'ms-playwright')

/** O commit do código em execução (`git rev-parse HEAD`); `null` com o motivo, se não puder ser lido. Nunca lança. */
export function readCommit(cwd = REPO_ROOT, run = spawnSync) {
  try {
    const r = run('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8', timeout: 10_000, windowsHide: true })
    const c = String(r.stdout ?? '').trim()
    return /^[0-9a-f]{40}$/.test(c) ? { commit: c } : { commit: null, commitErro: `git rev-parse HEAD: status ${r.status}` }
  } catch (e) {
    return { commit: null, commitErro: String(e?.message ?? e) }
  }
}

/**
 * O estado do repositório (Dec-197): o commit (`git rev-parse HEAD`) e se a árvore está LIMPA (`git status --porcelain --untracked-files=all`: alterações
 * staged, unstaged e arquivos não rastreados). `limpa: null` se não puder ser verificado (nunca se presume limpa). Nunca lança.
 */
export function readRepoState(cwd = REPO_ROOT, run = spawnSync) {
  const c = readCommit(cwd, run)
  try {
    const r = run('git', ['status', '--porcelain', '--untracked-files=all'], { cwd, encoding: 'utf8', timeout: 30_000, windowsHide: true })
    if (r.error || r.status !== 0 || typeof r.stdout !== 'string') return { ...c, limpa: null, alteracoes: [], statusErro: String(r.error?.message ?? `git status: status ${r.status}`) }
    const linhas = r.stdout.split(/\r?\n/).filter((l) => l !== '')
    return { ...c, limpa: linhas.length === 0, alteracoes: linhas.slice(0, 50), totalDeAlteracoes: linhas.length }
  } catch (e) {
    return { ...c, limpa: null, alteracoes: [], statusErro: String(e?.message ?? e) }
  }
}

export function parseArgs(argv) {
  const o = { modo: 'medir', base: null, autorizacaoSha256: null, autorizacaoDeMedicao: null, engines: null, raizes: [] }
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i]
    if (a === '--modo') o.modo = argv[++i]
    else if (a === '--base') o.base = argv[++i]
    else if (a === '--autorizacao-sha256') o.autorizacaoSha256 = argv[++i]
    else if (a === '--autorizacao-medicao') o.autorizacaoDeMedicao = argv[++i] // Dec-197: só o Israel a fornece; vale só para `medir`
    else if (a === '--motores') o.engines = String(argv[++i]).split(',')
    else if (a === '--raizes-proibidas') o.raizes = String(argv[++i]).split(';').filter(Boolean) // clone de backup e recuperação (Dec-195 (1))
    else return { erro: `argumento desconhecido: ${a}` }
  }
  if (!['medir', 'inspecionar'].includes(o.modo)) return { erro: `modo desconhecido: ${o.modo}` }
  if (typeof o.base !== 'string' || o.base === '') return { erro: 'o diretório-base é obrigatório (--base), sem valor padrão' }
  if (o.modo === 'inspecionar' && o.autorizacaoDeMedicao !== null) return { erro: 'o modo inspecionar nunca inicia nem consome autorização de medição (Dec-197)' }
  return o
}

/** Modo `inspecionar`: só leitura, sem criar arquivos, fora do processo da medição (Dec-194 (10), passo 1). */
export async function runInspectMode({ base, ports = realInspectionPorts, out = (s) => process.stdout.write(s), repo = readRepoState, engines = null, ...rest }) {
  const r = await inspect({ base, ports, excluidos: [process.pid, process.ppid], playwrightBrowsersDir: browsersDir(), ...rest })
  const estado = repo()
  let valor
  if (!r.ok) valor = { ok: false, motivo: 'inspecao-falhou' }
  else if (typeof estado.commit !== 'string') valor = { ok: false, motivo: 'commit-ilegivel' }
  else if (estado.limpa !== true) valor = { ok: false, motivo: 'arvore-de-trabalho-nao-limpa-ou-nao-verificavel' }
  else valor = measurementAuthorizationValue({ base, commit: estado.commit, arvoreLimpa: true, versaoDoTeste: ENTRADA_VERSAO, motores: engines ?? ENGINES, inspecaoSha256: r.sha256, medicoesExistentes: (r.medicoes ?? []).map((m) => m.id) })
  // Dec-197 (5): SÓ o valor a autorizar, com o aviso; nunca é aplicado nem consumido aqui
  const autorizacaoDeMedicao = {
    aviso: 'VALOR A AUTORIZAR; NÃO É UMA AUTORIZAÇÃO. A medição oficial só começa quando o Israel citar expressamente este valor e autorizar. Nenhum agente o fornece, assume ou aplica em nome do Israel.',
    valorAAutorizar: valor.ok ? valor.sha256 : null,
    motivoSemValor: valor.ok ? null : valor.motivo,
    configuracao: valor.ok ? valor.configuracao : null,
    repositorio: { commit: estado.commit ?? null, limpa: estado.limpa ?? null, alteracoes: estado.alteracoes ?? [], totalDeAlteracoes: estado.totalDeAlteracoes ?? 0 },
  }
  out(`${JSON.stringify({ modo: 'inspecionar', ...r, autorizacaoDeMedicao }, null, 2)}\n`)
  return r
}

/**
 * Tudo o que a entrada liga para a medição: o cabeçalho (commit, hora de criação do controlador), as portas reais (guardas, inspeção,
 * instalador e verificador, o identificador já gerado porque o verificador precisa dele), as raízes proibidas e a autorização. Só monta;
 * não executa nada da medição. Injetável para teste.
 */
export async function buildRunConfig(args, t0, { list = listProcessesReal, repo = readRepoState, readDir = (d) => readdir(d), cliPath = resolvePlaywrightCli, pid = process.pid, now = () => new Date() } = {}) {
  const driverPath = fileURLToPath(new URL('./driver-playwright.mjs', import.meta.url))
  const propria = (await list().catch(() => [])).find((p) => p.pid === pid)
  const existentes = new Set(await Promise.resolve(readDir(args.base)).catch(() => []))
  const id = generateIdentifier({ now: now(), exists: (x) => existentes.has(x) })
  const estado = repo()
  return {
    base: args.base,
    header: { commit: estado.commit ?? null, ...(estado.commitErro ? { commitErro: estado.commitErro } : {}), arvoreLimpa: estado.limpa === true, versaoDoTeste: ENTRADA_VERSAO, plataforma: process.platform, controlador: { pid, criadoEm: propria?.created ?? null }, iniciadoEmMs: t0 },
    ports: {
      guardas: realPorts,
      repositorio: async () => repo(), // conferido ao vivo (Dec-197): commit legível e árvore limpa, antes de criar e antes da primeira execução
      inspecao: realInspectionPorts,
      playwrightBrowsersDir: browsersDir(),
      id,
      installer: createInstaller({ cliPath: await cliPath() }),
      verifier: createVerifier({ base: args.base, id, driverPath, executableInfo: realExecutableInfo }),
    },
    driverPath,
    engines: args.engines ?? undefined,
    autorizacao: args.autorizacaoSha256 ? { sha256: args.autorizacaoSha256 } : null,
    autorizacaoDeMedicao: args.autorizacaoDeMedicao ? { sha256: args.autorizacaoDeMedicao } : null,
    repoRoots: [REPO_ROOT, ...args.raizes],
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.erro) {
    process.stderr.write(`BOOTSTRAP_FALHA ${args.erro}\n`)
    process.exit(1)
  }
  if (args.modo === 'inspecionar') {
    const r = await runInspectMode({ base: args.base, engines: args.engines })
    process.exit(r.ok ? 0 : 1)
  }
  const nonce = randomBytes(16).toString('hex')
  const carregado = await loadMeasurement({ importMain: () => import('./medicao.mjs'), checkPlaywright: async () => { await import('playwright') } })
  let codigo
  let ocorrenciasPosteriores = []
  if (!carregado.ok) {
    if (carregado.bootstrapFalhou) {
      process.stderr.write(`BOOTSTRAP_FALHA ${carregado.erro}\n`)
      process.exit(1)
    }
    codigo = carregado.codigoEfetivo
  } else {
    const t0 = Date.now()
    let r
    try {
      r = await carregado.main.executeMeasurement(await buildRunConfig(args, t0))
    } catch {
      r = { codigoEfetivo: 50 } // exceção no código do teste: erro do próprio teste (Dec-192/193 (1); Anexo B, A14)
    }
    codigo = r.codigoEfetivo
    ocorrenciasPosteriores = Array.isArray(r.stderr) ? r.stderr : []
  }
  for (const linha of ocorrenciasPosteriores) process.stderr.write(linha) // Dec-194 (6m): síncrona, depois do fechamento; nada é reaberto
  process.stderr.write(controllerSummary({ codigoInformado: codigo, ackConfirmado: null }))
  const fim = await sendCodeAndAwaitAck({ send: (m, cb) => process.send(m, cb), onMessage: (h) => process.on('message', h), offMessage: (h) => process.off('message', h), nonce, codigoEfetivo: codigo })
  process.exit(fim.saida)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
