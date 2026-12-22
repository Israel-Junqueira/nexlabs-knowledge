// 5.1b, etapa 8: encerramento real da árvore de processos do worker e verificação da limpeza, no Windows (Dec-153, Dec-154,
// Dec-168, Dec-189 e o item (5) do protocolo; plano, seção 14.51). Nada aqui classifica a execução: classes e bloqueios são da
// etapa 8b, a recusa por plataforma e o orquestrador são da 8c, e a instalação e os motores reais, da 9.
//
// QUATRO PEÇAS, cada uma com o seu registro, que não se misturam:
//   A. espera pelo `exit` do worker      (`observeWorkerExit`)       10 000 ms, da emissão do comando de encerramento
//   B. execução do `taskkill`            (`createTerminator`)        a MESMA janela da A, sem janela adicional
//   C. verificação de remanescentes      (`verifyCleanup`)           10 000 ms, janela própria, só depois de a A terminar
//   D. encerramento do auxiliar que estourou (dentro de `runAux`)    sem espera adicional: `enviado` e `saidaObservada` à parte
// FORA das janelas A, B e C: a captura da identidade do worker (`captureWorkerIdentity`), depois do handshake e antes do `launch`,
// com limite próprio de 10 000 ms e o mesmo encerramento D do auxiliar que estourar.
// e o VEREDITO (`cleanupVerdict`), função pura calculada depois, a partir dos quatro registros.
//
// Regras fechadas pelo Israel (G1 e G2):
//  - G1: o `exit` já observado antes da emissão do encerramento satisfaz a A (`exited: true`, `waitedMs: 0`); nesse caso nenhum
//    `taskkill` é emitido, e a verificação C continua obrigatória (Dec-154);
//  - G2: QUALQUER código de saída diferente de 0 do `taskkill` é erro e deixa a limpeza não confirmada, inclusive o 128 (processo
//    não encontrado), mesmo com o worker já morto e a consulta limpa (Dec-153, leitura literal). O código bruto é preservado e
//    NENHUMA mensagem (stdout, stderr, localizada) classifica o resultado: a mensagem é só evidência.
//
// Só `sem-remanescentes` conta como limpo: executar o comando nunca é prova de limpeza. Os remanescentes NÃO são mortos aqui
// (a Dec-189 limita o encerramento ao PID do worker e à sua árvore): só são reportados.
import { spawn } from 'node:child_process'
import { basename, resolve as resolvePath } from 'node:path'
import { performance } from 'node:perf_hooks'
import { CLEANUP_LIMITS } from './limites.mjs'

/** Teto da saída de um processo auxiliar (a consulta devolve cerca de 60 KB); acima disso a saída é tratada como erro. */
export const MAX_OUTPUT = 4 * 1024 * 1024
/** Candidatos a worker ou motor (plano 14.51, item 4). Só `node` e os nomes do Chromium estão verificados nesta máquina; os de
 *  Firefox e WebKit são PROVISÓRIOS, sujeitos à confirmação na etapa 9 (esses motores não estão instalados). */
export const CANDIDATE_NAMES = Object.freeze([
  'node.exe',
  'chrome.exe', 'chrome-headless-shell.exe', 'chrome_proxy.exe',
  'firefox.exe', 'crashhelper.exe', 'plugin-container.exe',
  'playwright.exe', 'webkitwebprocess.exe', 'webkitnetworkprocess.exe', 'webkitgpuprocess.exe',
])
/** Processos auxiliares (plano 14.51, item 4): nunca são candidatos por nome; os do próprio controlador são identificados por PID, processo pai (o controlador) e nome esperado. */
export const AUX_NAMES = Object.freeze(['powershell.exe', 'taskkill.exe', 'conhost.exe', 'cmd.exe'])
const CANDIDATES = new Set(CANDIDATE_NAMES)

/** Nome esperado do executável de um auxiliar (`taskkill` → `taskkill.exe`), em minúsculas. */
const exeName = (command) => {
  const b = basename(String(command)).toLowerCase()
  return b.includes('.') ? b : `${b}.exe`
}
const msg = (e) => String(e?.message ?? e)
const trunc = (s, n = 300) => (typeof s === 'string' ? s.slice(0, n) : '')

// ------------------------------------------------------------------------------------------------ D e o executor de auxiliares

/**
 * Executa UM processo auxiliar (`taskkill` ou a consulta) com limite de tempo. Sem shell, entrada padrão fechada, janela oculta.
 * Ao fim do limite o controlador envia o encerramento do auxiliar pelo PID dele (`child.kill()`) e NÃO espera: o registro separa
 * `enviado` (o comando foi enviado) de `saidaObservada` (o evento de saída foi de fato observado; nunca presumido).
 * `saidaObservada` pode passar a verdadeiro depois, se a saída chegar antes de o veredito ser composto.
 * @param {{kind: string, command: string, args: string[], limitMs: number, registry?: object[], maxOutput?: number}} spec
 * @param {Function} [spawnFn] injetável nos testes (processo simulado)
 * @returns {Promise<object>} nunca rejeita
 */
export function runAux(spec, spawnFn = spawn) {
  const { kind, command, args, limitMs, registry, maxOutput = MAX_OUTPUT } = spec
  return new Promise((resolve) => {
    const t0 = performance.now()
    const rec = {
      kind,
      status: null, // 'exit' | 'signal' | 'timeout' | 'spawn-error'
      code: null,
      signal: null,
      stdout: '',
      stderr: '',
      truncado: false,
      ms: null,
      auxPid: null,
      encerramentoDoAuxiliar: { enviado: false, saidaObservada: false },
    }
    let done = false
    let timer = null
    const end = (status) => {
      if (done) return
      done = true
      clearTimeout(timer)
      rec.status = status
      rec.ms = Math.round(performance.now() - t0)
      resolve(rec)
    }
    let child
    try {
      child = spawnFn(command, args, { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (e) {
      rec.erro = { name: e?.name ?? null, message: msg(e) }
      end('spawn-error')
      return
    }
    rec.auxPid = Number.isInteger(child?.pid) ? child.pid : null
    if (registry && rec.auxPid !== null) registry.push({ kind, pid: rec.auxPid, nome: exeName(command) })
    let bytes = 0
    const collect = (key) => (d) => {
      if (bytes >= maxOutput) {
        rec.truncado = true
        return
      }
      const chunk = String(d)
      bytes += Buffer.byteLength(chunk)
      rec[key] += chunk
      if (bytes > maxOutput) rec.truncado = true
    }
    child.stdout?.on('data', collect('stdout'))
    child.stderr?.on('data', collect('stderr'))
    child.on('error', (e) => {
      rec.erro = { name: e?.name ?? null, message: msg(e) }
      end('spawn-error')
    })
    child.on('exit', (code, signal) => {
      rec.code = code ?? null
      rec.signal = signal ?? null
      if (rec.encerramentoDoAuxiliar.enviado) rec.encerramentoDoAuxiliar.saidaObservada = true // só quando observada
    })
    child.on('close', (code, signal) => {
      if (rec.code === null) rec.code = code ?? null
      if (rec.signal === null) rec.signal = signal ?? null
      end(rec.signal ? 'signal' : 'exit')
    })
    timer = setTimeout(() => {
      let sent = false
      try {
        sent = child.kill() === true
      } catch (e) {
        rec.encerramentoDoAuxiliar.erroNoEnvio = msg(e)
      }
      rec.encerramentoDoAuxiliar.enviado = sent
      end('timeout') // sem espera adicional
    }, limitMs)
  })
}

// ------------------------------------------------------------------------------------------------ B: o `taskkill`

/** Resume o resultado do `taskkill`: só o status do processo decide (o código bruto é preservado; a mensagem é só evidência). */
function summarizeTaskkill(pid, r) {
  const base = { kind: 'taskkill', pid, codigo: r.code ?? null, sinal: r.signal ?? null, ms: r.ms, auxPid: r.auxPid, encerramentoDoAuxiliar: r.encerramentoDoAuxiliar, evidencia: { stdout: trunc(r.stdout), stderr: trunc(r.stderr) } }
  if (r.status === 'timeout') return { ...base, status: 'timeout' }
  if (r.status === 'spawn-error') return { ...base, status: 'erro', erro: r.erro ?? null }
  if (r.status === 'signal') return { ...base, status: 'erro', motivo: 'encerrado-por-sinal' }
  if (r.code === 0) return { ...base, status: 'ok' }
  return { ...base, status: 'codigo-nao-zero' } // inclusive o 128 (G2)
}

/**
 * A função `terminate` do `Execution` (Dec-189): `taskkill /PID <pid> /T /F` do PID do worker daquela execução. Nunca lança exceção
 * e recusa, sem executar nada, um PID que não seja inteiro positivo ou que seja o do próprio controlador.
 * @param {{limitMs?: number, run?: Function, registry?: object[], command?: string}} [o]
 */
export function createTerminator({ limitMs = CLEANUP_LIMITS.exit, run = runAux, registry = [], command = 'taskkill' } = {}) {
  const terminate = async ({ pid }) => {
    const base = { kind: 'taskkill', pid: Number.isInteger(pid) ? pid : null }
    try {
      if (!Number.isInteger(pid) || pid <= 0) return { ...base, status: 'recusado', motivo: 'pid-invalido' }
      if (pid === process.pid) return { ...base, status: 'recusado', motivo: 'pid-do-controlador' }
      const r = await run({ kind: 'taskkill', command, args: ['/PID', String(pid), '/T', '/F'], limitMs, registry })
      return summarizeTaskkill(pid, r)
    } catch (e) {
      return { ...base, status: 'erro', erro: { name: e?.name ?? null, message: msg(e) } }
    }
  }
  return { terminate, registry }
}

// ------------------------------------------------------------------------------------------------ C: a consulta de processos

/**
 * Resultado comum de um auxiliar que devolve uma saída a interpretar (a consulta e a captura da identidade): o estouro do limite, a
 * falha ao iniciar, o sinal, o código de saída diferente de 0 e a saída acima do teto são estados próprios e nunca viram saída lida.
 * `falha` é nulo quando a saída pode ser interpretada; `aux` leva sempre o registro do auxiliar (PID, código, tempo e o encerramento).
 */
function auxOutcome(r) {
  const aux = { auxPid: r.auxPid ?? null, codigo: r.code ?? null, sinal: r.signal ?? null, ms: r.ms ?? null, encerramentoDoAuxiliar: r.encerramentoDoAuxiliar ?? { enviado: false, saidaObservada: false } }
  let falha = null
  if (r.status === 'timeout') falha = { status: 'timeout', ...aux }
  else if (r.status === 'spawn-error') falha = { status: 'erro', motivo: 'falha-ao-iniciar', erro: r.erro ?? null, ...aux }
  else if (r.status === 'signal') falha = { status: 'erro', motivo: 'encerrada-por-sinal', ...aux }
  else if (r.code !== 0) falha = { status: 'erro', motivo: 'codigo-de-saida', evidencia: { stderr: trunc(r.stderr) }, ...aux }
  else if (r.truncado) falha = { status: 'erro', motivo: 'saida-excedida', ...aux }
  return { falha, aux }
}

/** Script da consulta (Windows PowerShell 5.1): lista TODOS os processos; quem filtra é o JavaScript, em função pura. O diretório do
 *  perfil não aparece no script nem na linha de comando, para a consulta não se encontrar. */
export const SNAPSHOT_SCRIPT = String.raw`$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
try {
  $rows = @(Get-CimInstance Win32_Process | ForEach-Object {
    $c = $null
    try { if ($_.CreationDate) { $c = ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds() } } catch { $c = $null }
    [pscustomobject]@{ pid = [int]$_.ProcessId; ppid = [int]$_.ParentProcessId; name = [string]$_.Name; cmd = $_.CommandLine; created = $c }
  })
  $out = [pscustomobject]@{ versao = 1; completo = $true; consultaPid = [int]$PID; processos = $rows }
  [Console]::Out.Write(($out | ConvertTo-Json -Compress -Depth 4))
  exit 0
} catch {
  [Console]::Error.Write([string]$_.Exception.Message)
  exit 2
}`

export const snapshotArgs = () => ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(SNAPSHOT_SCRIPT, 'utf16le').toString('base64')]

const isInt = (v) => Number.isInteger(v)
const validRow = (r) => r !== null && typeof r === 'object' && isInt(r.pid) && isInt(r.ppid) && typeof r.name === 'string' && (r.cmd === null || typeof r.cmd === 'string') && (r.created === null || Number.isFinite(r.created))

/** Interpreta a saída da consulta. Só uma saída íntegra e completa vale; qualquer outra coisa é erro. */
export function parseSnapshot(text) {
  if (typeof text !== 'string' || text.trim() === '') return { ok: false, motivo: 'saida-vazia' }
  let o
  try {
    o = JSON.parse(text)
  } catch {
    return { ok: false, motivo: 'json-invalido' }
  }
  if (o === null || typeof o !== 'object' || o.versao !== 1) return { ok: false, motivo: 'versao-desconhecida' }
  if (o.completo !== true) return { ok: false, motivo: 'incompleto' }
  if (!isInt(o.consultaPid)) return { ok: false, motivo: 'sem-pid-da-consulta' }
  if (!Array.isArray(o.processos) || o.processos.length === 0 || !o.processos.every(validRow)) return { ok: false, motivo: 'processos-invalidos' }
  return { ok: true, snapshot: o }
}

/** Caminho normalizado para a comparação: absoluto, minúsculo, `\`, sem separador final. */
export function normalizePath(p) {
  let s = resolvePath(String(p)).replace(/\//g, '\\').toLowerCase()
  while (s.length > 3 && s.endsWith('\\')) s = s.slice(0, -1)
  return s
}

/** A linha de comando contém o diretório do perfil (sem diferenciar maiúsculas e minúsculas, com `/` ou `\`), com fronteira depois do caminho. */
export function matchesProfile(cmd, profileNorm) {
  const hay = String(cmd).replace(/\//g, '\\').toLowerCase()
  for (let i = hay.indexOf(profileNorm); i !== -1; i = hay.indexOf(profileNorm, i + 1)) {
    const next = hay[i + profileNorm.length]
    if (next === undefined || !/[a-z0-9_.-]/.test(next)) return true
  }
  return false
}

/**
 * Avalia o retrato dos processos (função pura). Remanescente: (1) a linha de comando contém o diretório do perfil exclusivo; ou
 * (2) parentesco: a cadeia de `ParentProcessId` chega ao worker, validada pela DATA DE CRIAÇÃO (o filho é criado depois ou junto do
 * pai; o worker é o PID com a MESMA data de criação capturada do Windows, sem tolerância, o que afasta PID reutilizado). Sem a
 * identidade do worker (`worker: null`) o parentesco fica desligado. Um candidato a worker ou motor sem linha de comando é
 * INDETERMINADO: a verificação fica incompleta. O controlador e a consulta são excluídos pelo PID; os auxiliares do próprio
 * controlador, por PID, processo pai (o controlador) e nome esperado, e o `conhost` de um auxiliar pela relação com ele: nunca só pelo nome.
 */
export function evaluateSnapshot(snapshot, ctx) {
  const { profileDir, worker = null, registry = [], controllerPid = process.pid, now = Date.now() } = ctx
  const prof = normalizePath(profileDir)
  const rows = snapshot.processos
  const byPid = new Map(rows.map((r) => [r.pid, r]))
  const own = new Set([snapshot.consultaPid])
  for (const a of registry) for (const r of rows) if (r.pid === a.pid && r.ppid === controllerPid && r.name.toLowerCase() === a.nome) own.add(r.pid) // auxiliar do controlador: PID, pai e nome
  for (const r of rows) {
    const p = byPid.get(r.ppid)
    if (r.name.toLowerCase() === 'conhost.exe' && p && own.has(p.pid) && r.created !== null && p.created !== null && r.created >= p.created) own.add(r.pid) // o conhost de um auxiliar
  }
  const isWorker = (r) => worker !== null && r.pid === worker.pid && r.created !== null && r.created === worker.created
  const underOrphanRule = (r) => worker !== null && r.ppid === worker.pid && r.created !== null && r.created >= worker.created && r.created <= (worker.exitWall ?? now)
  const descends = (r) => {
    let cur = r
    for (let depth = 0; depth < 64; depth++) {
      const parent = byPid.get(cur.ppid)
      const link = parent !== undefined && cur.created !== null && parent.created !== null && cur.created >= parent.created
      if (!link) return underOrphanRule(cur) // pai ausente ou PID do pai reutilizado: só vale o filho direto de um worker já morto
      if (isWorker(parent)) return true
      cur = parent
    }
    return false
  }
  const remanescentes = []
  const indeterminados = []
  const semLinhaDeComando = []
  for (const r of rows) {
    if (r.pid === controllerPid || own.has(r.pid)) continue
    const hasCmd = typeof r.cmd === 'string' && r.cmd !== ''
    const motivos = []
    if (hasCmd && matchesProfile(r.cmd, prof)) motivos.push('perfil')
    if (isWorker(r)) motivos.push('worker-presente')
    else if (descends(r)) motivos.push('parentesco')
    if (motivos.length > 0) remanescentes.push({ pid: r.pid, ppid: r.ppid, name: r.name, created: r.created, motivos })
    else if (!hasCmd) {
      if (CANDIDATES.has(r.name.toLowerCase())) indeterminados.push({ pid: r.pid, name: r.name })
      else semLinhaDeComando.push({ pid: r.pid, name: r.name })
    }
  }
  const status = remanescentes.length > 0 ? 'remanescentes' : indeterminados.length > 0 ? 'incompleta' : 'sem-remanescentes'
  return { status, remanescentes, indeterminados, semLinhaDeComando: { total: semLinhaDeComando.length, amostra: semLinhaDeComando.slice(0, 20) }, processosVistos: rows.length }
}

/**
 * Verificação dos processos remanescentes do perfil exclusivo (item (5), Dec-154): limite de 10 000 ms da emissão da consulta.
 * Estados: `sem-remanescentes`, `remanescentes`, `incompleta` (candidato sem linha de comando), `erro` e `timeout`.
 * @param {{profileDir: string, worker?: object|null, registry?: object[], limitMs?: number, run?: Function, powershell?: string, controllerPid?: number, now?: number}} o
 */
export async function verifyCleanup({ profileDir, worker = null, registry = [], limitMs = CLEANUP_LIMITS.verificacao, run = runAux, powershell = 'powershell.exe', controllerPid = process.pid, now = Date.now() }) {
  if (typeof profileDir !== 'string' || profileDir === '') return { status: 'erro', motivo: 'perfil-invalido' }
  let r
  try {
    r = await run({ kind: 'consulta', command: powershell, args: snapshotArgs(), limitMs, registry })
  } catch (e) {
    return { status: 'erro', motivo: 'falha-ao-executar', erro: { name: e?.name ?? null, message: msg(e) } }
  }
  const { falha, aux } = auxOutcome(r)
  if (falha) return falha
  const parsed = parseSnapshot(r.stdout)
  if (!parsed.ok) return { status: 'erro', motivo: parsed.motivo, ...aux }
  let ev
  try {
    ev = evaluateSnapshot(parsed.snapshot, { profileDir, worker, registry, controllerPid, now })
  } catch (e) {
    return { status: 'erro', motivo: 'falha-na-avaliacao', erro: { name: e?.name ?? null, message: msg(e) }, ...aux }
  }
  return { ...ev, ...aux }
}

// ------------------------------------------------------------------------------------------------ a identidade do worker

/** Script da captura da identidade (Windows PowerShell 5.1): UM PID, lido do Windows. O PID é um inteiro já validado. */
export const identityScript = (pid) => String.raw`$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
try {
  $p = Get-CimInstance Win32_Process -Filter 'ProcessId = ${pid}'
  $row = $null
  if ($p) {
    $c = $null
    try { if ($p.CreationDate) { $c = ([DateTimeOffset]$p.CreationDate).ToUnixTimeMilliseconds() } } catch { $c = $null }
    $row = [pscustomobject]@{ pid = [int]$p.ProcessId; ppid = [int]$p.ParentProcessId; name = [string]$p.Name; cmd = $p.CommandLine; created = $c }
  }
  $out = [pscustomobject]@{ versao = 1; completo = $true; consultaPid = [int]$PID; processo = $row }
  [Console]::Out.Write(($out | ConvertTo-Json -Compress -Depth 4))
  exit 0
} catch {
  [Console]::Error.Write([string]$_.Exception.Message)
  exit 2
}`

export const identityArgs = (pid) => ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(identityScript(pid), 'utf16le').toString('base64')]

/**
 * Interpreta a captura. A identidade só vale se TODOS os critérios forem satisfeitos: PID, processo pai (o controlador), nome
 * `node.exe`, caminho do `worker.mjs` na linha de comando e data de criação presente. Devolve as falhas, uma a uma.
 */
export function parseIdentity(text, { pid, controllerPid, workerPath }) {
  if (typeof text !== 'string' || text.trim() === '') return { ok: false, motivo: 'saida-vazia', falhas: [] }
  let o
  try {
    o = JSON.parse(text)
  } catch {
    return { ok: false, motivo: 'json-invalido', falhas: [] }
  }
  if (o === null || typeof o !== 'object' || o.versao !== 1) return { ok: false, motivo: 'versao-desconhecida', falhas: [] }
  if (o.completo !== true) return { ok: false, motivo: 'incompleto', falhas: [] }
  const r = o.processo
  if (r === null || r === undefined) return { ok: false, motivo: 'processo-ausente', falhas: ['processo-ausente'] }
  if (!validRow(r)) return { ok: false, motivo: 'processo-invalido', falhas: ['processo-invalido'] }
  const falhas = []
  if (r.pid !== pid) falhas.push('pid')
  if (r.ppid !== controllerPid) falhas.push('processo-pai')
  if (r.name.toLowerCase() !== 'node.exe') falhas.push('nome')
  if (typeof r.cmd !== 'string' || r.cmd === '' || !matchesProfile(r.cmd, normalizePath(workerPath))) falhas.push('caminho-do-worker')
  if (r.created === null) falhas.push('data-de-criacao')
  if (falhas.length > 0) return { ok: false, motivo: 'criterios-nao-satisfeitos', falhas, identidade: { pid: r.pid, ppid: r.ppid, name: r.name, created: r.created } }
  return { ok: true, falhas: [], identidade: { pid: r.pid, ppid: r.ppid, name: r.name, created: r.created } }
}

/**
 * Captura a identidade do worker (PID e data de criação reais, lidas do Windows). Limite próprio de 10 000 ms; ao estourar, o
 * auxiliar é encerrado pelo PID, sem espera adicional (`runAux`). Estados: `capturada`, `timeout`, `erro`, `invalida`, `recusada`.
 * @param {{pid: number, controllerPid?: number, workerPath: string, registry?: object[], limitMs?: number, run?: Function, powershell?: string}} o
 */
export async function captureWorkerIdentity({ pid, controllerPid = process.pid, workerPath, registry = [], limitMs = CLEANUP_LIMITS.identidade, run = runAux, powershell = 'powershell.exe' }) {
  if (!Number.isInteger(pid) || pid <= 0) return { status: 'recusada', motivo: 'pid-invalido' }
  if (typeof workerPath !== 'string' || workerPath === '') return { status: 'recusada', motivo: 'caminho-do-worker-invalido' }
  let r
  try {
    r = await run({ kind: 'identidade', command: powershell, args: identityArgs(pid), limitMs, registry, pid })
  } catch (e) {
    return { status: 'erro', motivo: 'falha-ao-executar', erro: { name: e?.name ?? null, message: msg(e) } }
  }
  const { falha, aux } = auxOutcome(r)
  if (falha) return falha
  let p
  try {
    p = parseIdentity(r.stdout, { pid, controllerPid, workerPath })
  } catch (e) {
    return { status: 'erro', motivo: 'falha-na-avaliacao', erro: { name: e?.name ?? null, message: msg(e) }, ...aux }
  }
  if (!p.ok) return { status: 'invalida', motivo: p.motivo, falhas: p.falhas, ...(p.identidade ? { identidade: p.identidade } : {}), ...aux }
  return { status: 'capturada', identidade: p.identidade, ...aux }
}

// ------------------------------------------------------------------------------------------------ A: o `exit` do worker

/**
 * Registro da espera A. O `exit` observado ANTES da emissão do encerramento satisfaz a A (G1): `exited: true`, `waitedMs: 0`, sem
 * `taskkill`. Com emissão, vale o `exit` observado até 10 000 ms depois dela (`exit.at <= emissão + limite`).
 */
export function observeWorkerExit(exec, limitMs = CLEANUP_LIMITS.exit) {
  const call = exec.terminateCalls?.[0] ?? null
  const exit = exec.exit ?? null
  const base = { limitMs, terminateCalled: call !== null, code: exit?.code ?? null, signal: exit?.signal ?? null }
  if (exec.pid === null || exec.pid === undefined) return { ...base, exited: true, quando: 'nunca-iniciado', waitedMs: 0 }
  if (call === null) {
    if (exit !== null) return { ...base, exited: true, quando: 'antes-da-emissao', waitedMs: 0 }
    return { ...base, exited: false, quando: 'nao-observado', waitedMs: 0 } // vivo e sem pedido de encerramento
  }
  if (exit === null) return { ...base, exited: false, quando: 'nao-observado', waitedMs: limitMs }
  if (exit.at < call.at) return { ...base, exited: true, quando: 'antes-da-emissao', waitedMs: 0 }
  if (exit.at <= call.at + limitMs) return { ...base, exited: true, quando: 'na-janela', waitedMs: Math.round(exit.at - call.at) }
  return { ...base, exited: false, quando: 'apos-a-janela', waitedMs: limitMs }
}

/** O resultado de B: o que o `terminate` devolveu (a mesma janela da A). Sem emissão, `nao-chamado` (não é erro). */
async function collectTaskkill(exec, limitMs) {
  if ((exec.terminateCalls?.length ?? 0) === 0) return { status: 'nao-chamado' }
  let guard
  try {
    const pending = Promise.resolve(exec.terminating ?? null).then(() => 'voltou')
    const timeout = new Promise((r) => {
      guard = setTimeout(() => r('guarda'), limitMs) // só se o `terminate` injetado violar o contrato; o real nunca depende disto
    })
    if ((await Promise.race([pending, timeout])) === 'guarda') return { status: 'sem-resultado' }
  } finally {
    clearTimeout(guard)
  }
  if (exec.terminateError) return { status: 'erro', erro: { message: exec.terminateError } }
  const r = exec.terminateResult
  if (r === null || typeof r !== 'object' || typeof r.status !== 'string') return { status: 'erro', motivo: 'retorno-inesperado' }
  return r
}

// ------------------------------------------------------------------------------------------------ o veredito

/**
 * Veredito da limpeza (função pura). `confirmada` só se: (a) o worker saiu na janela da A (ou antes da emissão, G1); (b) o
 * `taskkill`, se foi chamado, terminou com código 0 (qualquer outro código é erro, inclusive o 128: G2); (c) a consulta terminou
 * com `sem-remanescentes`; (d) se o `launch` foi emitido, a identidade do worker foi comprovada. Qualquer outra situação é `nao-confirmada`, com os motivos atômicos (Dec-153: não é erro do teste).
 */
export function cleanupVerdict({ a, b, c, identidade }) {
  const motivos = []
  if (a?.exited !== true) motivos.push('worker-nao-saiu')
  switch (b?.status) {
    case 'nao-chamado':
    case 'ok':
      break
    case 'timeout':
      motivos.push('taskkill-timeout')
      break
    case 'codigo-nao-zero':
      motivos.push('taskkill-codigo')
      break
    case 'recusado':
      motivos.push('taskkill-recusado')
      break
    case 'sem-resultado':
      motivos.push('taskkill-sem-resultado')
      break
    default:
      motivos.push('taskkill-erro')
  }
  switch (c?.status) {
    case 'sem-remanescentes':
      break
    case 'remanescentes':
      motivos.push('remanescentes')
      break
    case 'incompleta':
      motivos.push('consulta-incompleta')
      break
    case 'timeout':
      motivos.push('consulta-timeout')
      break
    default:
      motivos.push('consulta-erro')
  }
  if ((c?.indeterminados?.length ?? 0) > 0) motivos.push('linha-de-comando-indisponivel')
  if (identidade?.penaliza === true) motivos.push('identidade-do-worker-indisponivel') // `launch` emitido e a identidade não comprovada
  return { situacao: motivos.length === 0 ? 'confirmada' : 'nao-confirmada', motivos }
}

// ------------------------------------------------------------------------------------------------ a montagem

/**
 * Um conjunto de limpeza POR EXECUÇÃO: o `terminate` que o `Execution` recebe e o `finalize`, chamado no fim da execução (Dec-154).
 * `captureIdentity` roda depois do handshake e ANTES do `launch` (fora das janelas A, B e C). `finalize` completa a janela da A (se
 * preciso), recolhe o resultado da B, e só então executa a C; devolve dados puros: `{ identidade, worker: A, taskkill: B, verificacao: C, veredito }`.
 */
export function createCleanup({ run = runAux, limits = CLEANUP_LIMITS, command = 'taskkill', powershell = 'powershell.exe' } = {}) {
  const registry = []
  const { terminate } = createTerminator({ limitMs: limits.exit, run, registry, command })
  let captured = null
  async function captureIdentity({ exec }) {
    if (exec.pid === null || exec.pid === undefined) return (captured = { status: 'nao-aplicavel' })
    try {
      captured = await captureWorkerIdentity({ pid: exec.pid, workerPath: exec.workerPath, registry, limitMs: limits.identidade ?? CLEANUP_LIMITS.identidade, run, powershell })
    } catch (e) {
      captured = { status: 'erro', motivo: 'falha-ao-executar', erro: { name: e?.name ?? null, message: msg(e) } }
    }
    return captured
  }
  async function finalize({ exec, profileDir }) {
    const call = exec.terminateCalls?.[0] ?? null
    if (call !== null && (exec.exit ?? null) === null) {
      const remaining = call.at + limits.exit - performance.now()
      if (remaining > 0) await exec.waitForExit(remaining) // completa a janela da A, contada da emissão
    }
    const a = observeWorkerExit(exec, limits.exit)
    const b = await collectTaskkill(exec, limits.exit)
    const hasWorker = exec.pid !== null && exec.pid !== undefined
    const proven = captured?.status === 'capturada'
    const launchEmitido = (exec.log ?? []).some((e) => e.op === 'launch')
    // sem a identidade comprovada o parentesco fica desligado; só há penalidade se algum motor pode ter sido iniciado (`launch` emitido)
    const identidade = { ...(captured ?? { status: 'nao-capturada' }), launchEmitido, penaliza: hasWorker && launchEmitido && !proven }
    const worker = hasWorker && proven ? { pid: exec.pid, created: captured.identidade.created, exitWall: exec.exit?.wall ?? null } : null
    const c = await verifyCleanup({ profileDir, worker, registry, limitMs: limits.verificacao, run, powershell })
    return { identidade, worker: a, taskkill: b, verificacao: c, veredito: cleanupVerdict({ a, b, c, identidade }) }
  }
  return { terminate, captureIdentity, finalize, registry }
}
