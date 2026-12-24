// 5.1b, ETAPA 9: TESTE REAL dos três motores do Playwright 1.63.0 no Windows (Dec-185, Dec-186, Dec-189 (4), Dec-195 (2); plano, seções 14.50, 14.52, 14.53).
// FORA dos mutantes e da suíte de unidade: `node --test --test-concurrency=1 tests/progress/real/r27-motores-reais.test.mjs`. Exige os três motores instalados (Dec-190); o que não
// estiver instalado é "skip" com o motivo. NÃO É A MEDIÇÃO DA R27: não usa os 31 textos oficiais, não classifica nada e não grava em `C:\nexlabs-medicoes`;
// usa só diretórios temporários que este teste cria e remove, e encerra só os processos dos motores que ele mesmo lançou, por PID.
// O que se OBSERVA (e é impresso como `# obs ...`; com `R27_E9_OUT=<arquivo>` também vai a um JSON): nomes dos executáveis, PID/PPID/linha de comando/executável,
// perfil na linha de comando nas formas longa e curta (8.3), sinais `disconnected` e `crash`, transporte de unidades de código isoladas e de valores especiais,
// identidade da exceção de cota, comprimento dos caminhos dos perfis, tempos de remoção. O que se AFIRMA: só as invariantes (o motor sobe, a consulta real vê o perfil,
// a limpeza é confirmada, nenhum processo do teste sobra, o transporte devolve exatamente o que foi gravado).
// EXECUÇÃO SERIAL OBRIGATÓRIA (decisão de consolidação de 2026-12-24; plano, 14.57 D4): os testes reais de `tests/progress/real/*.test.mjs` só valem em série, com
// `node --test --test-concurrency=1 tests/progress/real/*.test.mjs`. Este arquivo lança navegadores reais e consulta os processos do sistema; `r27-encerramento-real` cria e
// encerra processos e verifica remanescentes; `r27-perfis-real` não faz nenhum dos dois (a série vale para ele por precaução). A interferência em paralelo foi OBSERVADA no Node 24
// (na verificação de limpeza); a causa específica é INFERIDA (a contagem de processos de um arquivo pode incluir os de outro) e não foi repetida na consolidação de 2026-12-24.
// O Firefox exige `PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1` (falta `msvcp140_1.dll`), definida só no processo de teste, nunca no ambiente permanente nem na medição.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, statSync } from 'node:fs'
import * as fsp from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CANDIDATE_NAMES, matchesProfile, normalizePath, verifyCleanup } from '../r27/encerramento.mjs'
import { listProcessesReal } from '../r27/entrada.mjs'
import { createPlaywrightDriver, loadEngine, observe } from '../r27/driver-playwright.mjs'
import { createProfile, removeProfile } from '../r27/perfis.mjs'
import { realExecutableInfo, createVerifier } from '../r27/preparacao.mjs'
import { createWriter } from '../r27/persistencia.mjs'
import { PREFIX } from '../r27/textos.mjs'

const WINDOWS = process.platform === 'win32'
const R27 = fileURLToPath(new URL('../r27/', import.meta.url))
const DRIVER = join(R27, 'driver-playwright.mjs')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const OUT = process.env.R27_E9_OUT ?? null
const raiz = mkdtempSync(join(tmpdir(), 'r27-etapa9-diretorio-com-nome-longo-'))
let preservarRaiz = null // um teste que não conseguiu limpar com segurança preenche: o diretório raiz é preservado para investigação
const meus = new Set() // PIDs de processos de motor observados por este teste (só para o registro; nada é encerrado por PID guardado, que poderia ter sido reaproveitado)
// Ciclo de vida da limpeza (o diretório raiz só pode ser removido DEPOIS que a árvore de processos do teste não existir mais):
//  1. cada teste fecha o seu contexto, espera a árvore sumir, e só então remove o seu perfil (blocos `finally`, que também rodam em falha);
//  2. este gancho, que roda ao fim do arquivo (também depois de falha ou de tempo esgotado de um teste), encerra o que ainda for descendente DESTE processo,
//     lido agora, e confere que a árvore ficou vazia; se não ficou, falha SEM remover o diretório (a falha de limpeza não vira sucesso);
//  3. a remoção do diretório raiz é feita uma só vez, sem repetições.
after(async () => {
  const restantes = await encerrarDescendentes()
  if (restantes.length > 0) throw new Error(`limpeza: restaram processos do teste, o diretório raiz foi preservado em ${raiz}: ${JSON.stringify(restantes.map((p) => [p.pid, p.name]))}`)
  if (preservarRaiz) throw new Error(`limpeza: o diretório raiz foi preservado para investigação em ${raiz}: ${preservarRaiz}`)
  rmSync(raiz, { recursive: true, force: true })
})

const obs = (motor, forma, dados) => {
  const linha = { motor, forma, ...dados }
  console.log(`# obs ${JSON.stringify(linha)}`)
  if (OUT) appendFileSync(OUT, `${JSON.stringify(linha)}\n`)
}
const shortPath = (p) => execFileSync('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', `(New-Object -ComObject Scripting.FileSystemObject).GetFolder('${p}').ShortPath`], { encoding: 'utf8', timeout: 20000 }).trim()
const baseName = (p) => String(p ?? '').split('\\').pop().toLowerCase()

/** Os PIDs descendentes (por ParentProcessId) de `rootPid` no instantâneo. */
function descendants(all, rootPid) {
  const kids = new Map()
  for (const p of all) (kids.get(p.ppid) ?? kids.set(p.ppid, []).get(p.ppid)).push(p)
  const out = []
  const stack = [...(kids.get(rootPid) ?? [])]
  while (stack.length) {
    const p = stack.pop()
    out.push(p)
    stack.push(...(kids.get(p.pid) ?? []))
  }
  return out
}

/** Descendentes deste processo agora. Uma falha ao listar PROPAGA (não é "nenhum processo"). */
const descendentesAgora = async () => descendants(await listProcessesReal(), process.pid)
/** Espera, sem encerrar nada, até não haver descendente; devolve o que restou no fim do prazo. */
async function aguardarSemDescendentes(limiteMs = 10_000) {
  const fim = Date.now() + limiteMs
  for (;;) {
    const r = await descendentesAgora()
    if (r.length === 0 || Date.now() >= fim) return r
    await sleep(200)
  }
}
// ---- Windows: um único handle por processo, aberto UMA vez com PROCESS_QUERY_LIMITED_INFORMATION | SYNCHRONIZE | PROCESS_TERMINATE; a identidade é validada por esse handle
// e o encerramento (TerminateProcess), a espera (WaitForSingleObject) e o código de saída (GetExitCodeProcess) usam EXATAMENTE o mesmo handle (nunca se reabre por PID).
// O PowerShell recebe o código por -EncodedCommand (a política de execução do sistema bloqueia arquivos .ps1).
const PS_TIPO = String.raw`
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices; using System.Text;
public static class H {
  [DllImport("kernel32.dll", SetLastError=true)] public static extern IntPtr OpenProcess(uint acc, bool inh, uint pid);
  [DllImport("kernel32.dll", SetLastError=true)] public static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", SetLastError=true)] public static extern bool GetProcessTimes(IntPtr h, out long c, out long e, out long k, out long u);
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)] public static extern bool QueryFullProcessImageNameW(IntPtr h, uint f, StringBuilder s, ref uint n);
  [DllImport("kernel32.dll", SetLastError=true)] public static extern uint WaitForSingleObject(IntPtr h, uint ms);
  [DllImport("kernel32.dll", SetLastError=true)] public static extern bool GetExitCodeProcess(IntPtr h, out uint code);
  [DllImport("kernel32.dll", SetLastError=true)] public static extern bool TerminateProcess(IntPtr h, uint code);
  [DllImport("kernel32.dll")] public static extern uint GetProcessId(IntPtr h);
  [DllImport("ntdll.dll")] public static extern int NtQueryInformationProcess(IntPtr h, int cls, IntPtr buf, int len, out int ret);
  public static long Pai(IntPtr h) { IntPtr b = Marshal.AllocHGlobal(48); try { int r; int s = NtQueryInformationProcess(h, 0, b, 48, out r); if (s != 0) return -s; return Marshal.ReadIntPtr(b, 40).ToInt64(); } finally { Marshal.FreeHGlobal(b); } }
  public static string Cmd(IntPtr h) { int r; IntPtr b = Marshal.AllocHGlobal(16384); try { int s = NtQueryInformationProcess(h, 60, b, 16384, out r); if (s != 0) return "ERRO:0x" + s.ToString("X"); int len = (ushort)Marshal.ReadInt16(b, 0); IntPtr p = Marshal.ReadIntPtr(b, 8); return Marshal.PtrToStringUni(p, len / 2); } finally { Marshal.FreeHGlobal(b); } }
  public static long CriadoMs(IntPtr h) { long c, e, k, u; if (!GetProcessTimes(h, out c, out e, out k, out u)) return -1; return (c - 116444736000000000L) / 10000L; }
  public static string Exe(IntPtr h) { StringBuilder s = new StringBuilder(4096); uint n = 4096; if (!QueryFullProcessImageNameW(h, 0, s, ref n)) return null; return s.ToString(); }
  public static long AgoraMs() { return (DateTime.UtcNow.Ticks - 621355968000000000L) / 10000L; }
}
'@
$ErrorActionPreference = 'Stop'
$ACESSO = 0x1000 -bor 0x100000 -bor 0x1
$LEITURA = 0x1000 -bor 0x100000
function Esperar($h, $ms) { switch ([H]::WaitForSingleObject($h, $ms)) { 0 { 'saiu' } 0x102 { 'tempo-esgotado' } default { 'outro' } } }
function Codigo($h) { $c = [uint32]0; [void][H]::GetExitCodeProcess($h, [ref]$c); [int64]$c }
`
// modo "alvo": valida TUDO pelo handle (o do alvo e o do pai) e só então encerra o alvo com esse mesmo handle; qualquer falha aborta sem encerrar nada
const PS_ALVO = PS_TIPO + String.raw`
$o = [ordered]@{ abortado = $null; validacoes = [ordered]@{} }
$h = [IntPtr]::Zero; $hp = [IntPtr]::Zero
try {
  $h = [H]::OpenProcess($ACESSO, $false, [uint32]$A.pid)
  if ($h -eq [IntPtr]::Zero) { $o.abortado = 'abertura-do-alvo-falhou:' + [Runtime.InteropServices.Marshal]::GetLastWin32Error() }
  else {
    $v = $o.validacoes
    $v.pid = ([H]::GetProcessId($h) -eq $A.pid)
    $v.criacao = ([Math]::Abs([H]::CriadoMs($h) - $A.created) -le 2)
    $exe = [H]::Exe($h); $o.exe = $exe
    $v.exe = ($exe -ne $null -and $exe -ieq $A.exe)
    $v.instalacao = ($exe -ne $null -and $exe.ToLower().StartsWith($A.dirInstalacao.ToLower()))
    $v.ppid = ([H]::Pai($h) -eq $A.ppid)
    $cmd = [H]::Cmd($h); $o.linhaDeComando = $cmd
    $v.linha = ($cmd -ceq $A.cmd -and $cmd.StartsWith('"' + $A.exe + '" -type 0 '))
    $v.vivo = ([H]::WaitForSingleObject($h, 0) -eq 0x102)
    $hp = [H]::OpenProcess($LEITURA, $false, [uint32]$A.ppid)
    if ($hp -eq [IntPtr]::Zero) { $v.paiAberto = $false }
    else {
      $v.paiAberto = $true
      $v.paiCriacao = ([Math]::Abs([H]::CriadoMs($hp) - $A.paiCriado) -le 2)
      $v.paiAntesDoFilho = ([H]::CriadoMs($hp) -le [H]::CriadoMs($h))
      $pexe = [H]::Exe($hp)
      $v.paiExe = ($pexe -ne $null -and $pexe -ieq $A.paiExe)
      $v.paiPerfil = ([H]::Cmd($hp)).Contains($A.perfilArg)
      $v.paiVivo = ([H]::WaitForSingleObject($hp, 0) -eq 0x102)
    }
    $o.codigoEnquantoVivo = Codigo $h
    $falhas = @($v.Keys | Where-Object { $v[$_] -ne $true })
    if ($falhas.Count -gt 0) { $o.abortado = 'validacao-falhou:' + ($falhas -join ',') }
    else {
      $o.terminateEmMs = [H]::AgoraMs()
      $o.terminateProcess = [H]::TerminateProcess($h, 233)
      $o.espera = Esperar $h 5000
      $o.esperaEmMs = [H]::AgoraMs()
      $o.codigoDeSaida = Codigo $h
    }
  }
} finally {
  if ($hp -ne [IntPtr]::Zero) { [void][H]::CloseHandle($hp) }
  if ($h -ne [IntPtr]::Zero) { [void][H]::CloseHandle($h) }
}
$o | ConvertTo-Json -Compress -Depth 4
`
// modo "lista": rede de segurança da limpeza. Cada item só é encerrado se o handle aberto confirmar a hora de criação e o caminho do executável da listagem
const PS_LISTA = PS_TIPO + String.raw`
$res = @()
foreach ($i in @($A)) {
  $r = [ordered]@{ pid = $i.pid; encerrado = $false; motivo = $null }
  $h = [H]::OpenProcess($ACESSO, $false, [uint32]$i.pid)
  if ($h -eq [IntPtr]::Zero) { $r.motivo = 'nao-abriu:' + [Runtime.InteropServices.Marshal]::GetLastWin32Error() }
  else {
    try {
      $exe = [H]::Exe($h)
      if ($i.created -eq $null -or $i.exe -eq $null) { $r.motivo = 'sem-identidade-na-listagem' }
      elseif ([Math]::Abs([H]::CriadoMs($h) - $i.created) -gt 2) { $r.motivo = 'hora-de-criacao-diferente' }
      elseif ($exe -eq $null -or $exe -ine $i.exe) { $r.motivo = 'executavel-diferente' }
      elseif ([H]::WaitForSingleObject($h, 0) -ne 0x102) { $r.encerrado = $true; $r.motivo = 'ja-tinha-saido' }
      else { [void][H]::TerminateProcess($h, 1); $r.encerrado = ((Esperar $h 5000) -eq 'saiu'); if (-not $r.encerrado) { $r.motivo = 'nao-saiu-em-5s' } }
    } finally { [void][H]::CloseHandle($h) }
  }
  $res += $r
}
ConvertTo-Json -Compress -InputObject @($res)
`
const psQ = (s) => `'${String(s).replace(/'/g, "''")}'`
async function executarPs(corpo, argumentos) {
  const pre = `$A = ConvertFrom-Json ${psQ(JSON.stringify(argumentos))}\n`
  const out = await new Promise((resolve, reject) => execFile('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(pre + corpo, 'utf16le').toString('base64')], { encoding: 'utf8', timeout: 60_000, windowsHide: true, maxBuffer: 4_000_000 }, (e, so, se) => (e ? reject(new Error(`powershell: ${e.message}\n${se}`)) : resolve(so))))
  const linha = out.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('{"') || l.startsWith('[')).at(-1)
  if (!linha) throw new Error(`powershell sem JSON: ${out.slice(0, 300)}`)
  return JSON.parse(linha)
}
/** Encerra cada processo da lista (da listagem real) só depois de o handle confirmar hora de criação e executável; devolve o resultado de cada um. Uma falha PROPAGA. */
async function encerrarValidado(lista) {
  if (lista.length === 0) return []
  for (const p of lista) meus.add(p.pid)
  const r = await executarPs(PS_LISTA, lista.map((p) => ({ pid: p.pid, created: p.created ?? null, exe: p.exe ?? null })))
  return Array.isArray(r) ? r : [r]
}
/** Rede de segurança: encerra, com handle validado, só os descendentes deste processo NESTE instante e devolve o que restou depois de esperar (o que não pôde ser validado fica e conta como resto). */
async function encerrarDescendentes(limiteMs = 10_000) {
  await encerrarValidado(await descendentesAgora())
  return aguardarSemDescendentes(limiteMs)
}

/** Maior comprimento de caminho absoluto dentro de `dir`, com contagem e tamanho total. */
function medirArvore(dir) {
  let max = { abs: dir.length, rel: 0, caminho: dir }
  let arquivos = 0
  let bytes = 0
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name)
      if (p.length > max.abs) max = { abs: p.length, rel: relative(dir, p).length, caminho: p }
      if (e.isDirectory()) walk(p)
      else { arquivos += 1; try { bytes += statSync(p).size } catch {} }
    }
  }
  try { walk(dir) } catch {}
  return { maiorCaminhoAbsoluto: max.abs, maiorCaminhoRelativo: max.rel, arquivos, bytes, exemploDoMaior: max.caminho.slice(0, 400) }
}

async function info(motor) {
  try { return await realExecutableInfo(motor) } catch (e) { return { exists: false, erro: String(e?.message ?? e) } }
}

const NOMES_SINTETICOS = [
  ['surrogate alto isolado', 'a\ud800b'],
  ['surrogate baixo isolado', 'a\udc00b'],
  ['surrogates invertidos', 'a\udc00\ud800b'],
  ['par válido (emoji)', 'a\ud83d\ude00b'],
  ['NUL', 'a\u0000b'],
  ['U+FFFD', 'a\ufffdb'],
  ['acentos e símbolos', 'ação-é-€-日本語'],
  ['fim em surrogate alto', 'fim\ud83d'],
  ['100 mil unidades', `${'x'.repeat(99_990)}\ud800fim`],
]

for (const motor of ['chromium', 'firefox', 'webkit']) {
  for (const forma of ['longa', 'curta']) {
    const skip = !WINDOWS ? 'só no Windows' : false
    test(`R27 etapa 9, real, ${motor}, caminho ${forma}: processos, perfil na linha de comando, sinais, transporte, cota, caminhos e remoção`, { skip, timeout: 240_000 }, async (t) => {
      const exe = await info(motor)
      if (exe.exists !== true) return t.skip(`o executável do ${motor} não está instalado (Dec-190)`)
      const baseLonga = mkdtempSync(join(raiz, `${motor}-`))
      const baseUsada = forma === 'curta' ? shortPath(baseLonga) : baseLonga
      const ev = { executavel: exe.path ?? null, nomeDoExecutavel: baseName(exe.path), baseUsada, baseLonga, curtaDiferenteDaLonga: shortPath(baseLonga).toLowerCase() !== baseLonga.toLowerCase() }
      const prof = await createProfile({ fsp, base: baseUsada, id: 'e9', nome: `p-${motor}` })
      assert.equal(prof.ok, true, String(prof.error?.message ?? prof.etapa))
      const perfil = prof.perfil
      const perfilLongo = realpathSync.native(perfil)
      const driver = createPlaywrightDriver(await loadEngine(motor))
      const fins = []
      driver.onEngineEnd((s) => fins.push({ sinal: s, em: Date.now() }))
      let lancou = null
      try {
        const t0 = Date.now()
        lancou = await driver.launch({ profileDir: perfil })
        ev.lancamentoMs = Date.now() - t0
      } catch (e) {
        ev.lancamentoErro = String(e?.message ?? e).split('\n').slice(0, 4).join(' | ')
      }
      obs(motor, forma, { fase: 'lancamento', ...ev })
      assert.ok(lancou, `o ${motor} não subiu: ${ev.lancamentoErro}`)
      ev.watching = lancou.watching
      await driver.newPage()
      await driver.route()
      await driver.goto()

      // ---- processos reais: PID, PPID, linha de comando, executável e associação ao perfil (Dec-189 (4))
      const todos = await listProcessesReal()
      const meusFilhos = descendants(todos, process.pid)
      const nPerfilLongo = normalizePath(perfilLongo)
      const nPerfilUsado = normalizePath(perfil)
      const linhas = meusFilhos.map((p) => ({
        pid: p.pid, ppid: p.ppid, nome: p.name, exe: p.exe, cmdLen: (p.cmd ?? '').length, semCmd: p.cmd === null,
        perfilLongo: p.cmd ? matchesProfile(p.cmd, nPerfilLongo) : null,
        perfilUsado: p.cmd ? matchesProfile(p.cmd, nPerfilUsado) : null,
        textoUsado: p.cmd ? p.cmd.toLowerCase().includes(perfil.toLowerCase()) : null,
        textoLongo: p.cmd ? p.cmd.toLowerCase().includes(perfilLongo.toLowerCase()) : null,
        nomeEhCandidato: CANDIDATE_NAMES.includes(String(p.name).toLowerCase()),
      }))
      for (const p of meusFilhos) meus.add(p.pid)
      const doMotor = linhas.filter((l) => l.nomeEhCandidato && !['node.exe'].includes(String(l.nome).toLowerCase()))
      const comPerfil = linhas.filter((l) => l.perfilUsado === true || l.perfilLongo === true)
      ev.processos = { descendentes: linhas.length, nomes: [...new Set(linhas.map((l) => l.nome))], candidatosDoMotor: doMotor.length, comPerfilNaLinhaDeComando: comPerfil.length, semLinhaDeComando: linhas.filter((l) => l.semCmd).length, naoCandidatosDescendentes: [...new Set(linhas.filter((l) => !l.nomeEhCandidato).map((l) => l.nome))] }
      ev.perfilNaLinhaDeComando = { formaPassada: forma, achouPelaFormaUsada: comPerfil.some((l) => l.perfilUsado), achouPelaFormaLonga: comPerfil.some((l) => l.perfilLongo), textoLiteralUsado: linhas.some((l) => l.textoUsado), textoLiteralLongo: linhas.some((l) => l.textoLongo) }
      ev.amostra = linhas.slice(0, 8)
      ev.arvoreAntes = medirArvore(perfil)
      obs(motor, forma, { fase: 'processos', processos: ev.processos, perfilNaLinhaDeComando: ev.perfilNaLinhaDeComando, amostra: ev.amostra, watching: ev.watching, arvoreAntes: ev.arvoreAntes })
      assert.ok(comPerfil.length >= 1, `nenhum processo do ${motor} tem o perfil na linha de comando (Dec-189 (4))`)

      // ---- transporte real de unidades de código isoladas (Dec-186) e leitura por length/key(i)
      const gravados = []
      for (const [rotulo, texto] of NOMES_SINTETICOS) {
        const nome = PREFIX + texto
        const r = await driver.setItem({ name: nome, value: '' })
        gravados.push({ rotulo, nome, gravou: r.threw === false, erro: r.threw ? r.name : null })
      }
      const len = await driver.length()
      const lidos = []
      for (let i = 0; i < len.obs.valor; i += 1) lidos.push((await driver.key({ index: i })).obs?.valor)
      const transporte = gravados.map((g) => {
        const achou = g.gravou ? lidos.includes(g.nome) : null
        const tamanhoLido = lidos.find((l) => typeof l === 'string' && l.length === g.nome.length && l.slice(0, 40) === g.nome.slice(0, 40)) // dica para o diagnóstico
        return { rotulo: g.rotulo, gravou: g.gravou, erro: g.erro, nomeExatoRelido: achou, divergiu: g.gravou && !achou, relidoComMesmoTamanho: tamanhoLido !== undefined }
      })
      obs(motor, forma, { fase: 'transporte-de-nomes', length: len.obs, relidas: lidos.length, transporte })

      // ---- sinais (Dec-185): `disconnected` ao encerrar o processo principal do motor (só o que este teste lançou, por PID)
      const principal = linhas.find((l) => l.ppid === process.pid && (l.perfilUsado === true || l.perfilLongo === true)) ?? linhas.find((l) => l.ppid === process.pid && l.nomeEhCandidato)
      ev.processoPrincipal = principal ? { pid: principal.pid, nome: principal.nome } : null
      let sinalObservado = null
      if (principal) {
        const t0 = Date.now()
        process.kill(principal.pid)
        for (let i = 0; i < 100 && fins.length === 0; i += 1) await sleep(100)
        sinalObservado = fins.length ? { sinal: fins[0].sinal, aposMs: fins[0].em - t0 } : null
      }
      obs(motor, forma, { fase: 'sinal-disconnected', watching: ev.watching, principal: ev.processoPrincipal, sinalObservado, todosOsSinais: fins.map((f) => f.sinal) })

      // ---- limpeza real: encerra o que sobrou (por PID, só descendentes do teste) e confere pela consulta real do perfil
      const depois = await listProcessesReal()
      const sobra = descendants(depois, process.pid)
      await encerrarValidado(sobra)
      await sleep(800)
      const ver = await verifyCleanup({ profileDir: perfil, worker: null })
      obs(motor, forma, { fase: 'limpeza', encerradosPorPid: sobra.map((p) => ({ pid: p.pid, nome: p.name })), verificacao: { status: ver.status, remanescentes: (ver.remanescentes ?? []).map((r) => ({ pid: r.pid, name: r.name, motivos: r.motivos })) } })
      assert.equal(ver.status, 'sem-remanescentes', `sobraram processos do ${motor} ligados ao perfil: ${JSON.stringify(ver.remanescentes)}`)

      // ---- remoção real do perfil usado por um motor real (Dec-195)
      ev.arvoreDepois = medirArvore(perfil)
      const w = { lines: [], async append(tipo, dados) { this.lines.push({ tipo, dados }); return { ok: true } } }
      const t1 = Date.now()
      const rem = await removeProfile({ writer: w, fsp, paths: prof, identidade: prof.identidade, nome: `p-${motor}`, limpeza: 'confirmada', linhaConfirmada: true })
      ev.remocao = { acao: rem.acao, estado: rem.estado, detalhe: rem.detalhe ?? null, ms: Date.now() - t1, restou: existsSync(perfil) || existsSync(prof.removendo) }
      obs(motor, forma, { fase: 'remocao', arvoreDepoisDeFechar: ev.arvoreDepois, remocao: ev.remocao })
      assert.ok(['confirmada'].includes(rem.estado), `a remoção do perfil do ${motor} terminou como ${rem.estado}: ${JSON.stringify(rem.detalhe)}`)
      assert.equal(ev.remocao.restou, false)
    })
  }
}

// ---- cota e valores especiais: contexto à parte por motor (a identidade da exceção em cada motor real é pendência da etapa 9, plano 14.53)
for (const motor of ['chromium', 'firefox', 'webkit']) {
  const skip = !WINDOWS ? 'só no Windows' : false
  test(`R27 etapa 9, real, ${motor}: identidade da exceção de cota e transporte de valores especiais pela função de observação`, { skip, timeout: 240_000 }, async (t) => {
    const exe = await info(motor)
    if (exe.exists !== true) return t.skip(`o executável do ${motor} não está instalado (Dec-190)`)
    const pw = await loadEngine(motor)
    const dir = mkdtempSync(join(raiz, `q-${motor}-`))
    const ctx = await pw.launchPersistentContext(dir, { timeout: 30_000 })
    try {
      const pids = descendants(await listProcessesReal(), process.pid)
      for (const p of pids) meus.add(p.pid)
      const page = await ctx.newPage()
      await page.route('**/*', (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>r27</title>' }))
      await page.goto('http://r27-origem.test/', { timeout: 30_000 })
      // cota: nomes de tamanho crescente até a exceção; a identidade é só `name` (plano 14.53, item 2)
      const tentativas = []
      for (const n of [1 << 20, 1 << 22, 1 << 23, 1 << 24]) {
        const r = await page.evaluate(observe, { op: 'setItem', arg: { name: `${PREFIX}${'q'.repeat(n)}`, value: '' } })
        tentativas.push({ unidades: n, lancou: r.threw, nome: r.name ?? null, mensagem: r.message ? String(r.message).slice(0, 120) : null })
        if (r.threw) break
      }
      obs(motor, 'n/a', { fase: 'cota', tentativas })
      // valores especiais: a função de observação codifica NO PONTO da observação; aqui se sobrescreve `Storage.prototype` na página e se confere o dado que chega
      const casos = [
        ['length NaN', 'length', `Object.defineProperty(Storage.prototype, 'length', { get() { return NaN }, configurable: true })`, { tipo: 'number', especial: 'NaN' }],
        ['length -0', 'length', `Object.defineProperty(Storage.prototype, 'length', { get() { return -0 }, configurable: true })`, { tipo: 'number', especial: '-0' }],
        ['length Infinity', 'length', `Object.defineProperty(Storage.prototype, 'length', { get() { return Infinity }, configurable: true })`, { tipo: 'number', especial: 'Infinity' }],
        ['length -Infinity', 'length', `Object.defineProperty(Storage.prototype, 'length', { get() { return -Infinity }, configurable: true })`, { tipo: 'number', especial: '-Infinity' }],
        ['length bigint', 'length', `Object.defineProperty(Storage.prototype, 'length', { get() { return 10n }, configurable: true })`, { tipo: 'bigint', valor: '10' }],
        ['key undefined', 'key', `Storage.prototype.key = function () { return undefined }`, { tipo: 'undefined' }],
        ['key objeto', 'key', `Storage.prototype.key = function () { return {} }`, { tipo: 'object', rotulo: '[object Object]' }],
        ['key string com surrogate isolado', 'key', `Storage.prototype.key = function () { return 'a\\ud800b' }`, { tipo: 'string', valor: 'a\ud800b' }],
        ['key string com NUL', 'key', `Storage.prototype.key = function () { return 'a\\u0000b' }`, { tipo: 'string', valor: 'a\u0000b' }],
        ['getItem null', 'getItem', `Storage.prototype.getItem = function () { return null }`, { tipo: null }],
      ]
      const resultados = []
      for (const [rotulo, op, codigo, esperado] of casos) {
        await page.evaluate(codigo)
        const r = await page.evaluate(observe, { op, arg: op === 'key' ? 0 : 'x' })
        resultados.push({ rotulo, igual: JSON.stringify(r.obs) === JSON.stringify(esperado), recebido: r.obs ?? r })
      }
      obs(motor, 'n/a', { fase: 'valores-especiais', resultados })
      assert.deepEqual(resultados.filter((x) => !x.igual), [], 'a codificação no ponto da observação chega intacta pelo Playwright (Dec-183 (5), Dec-186)')
      const r = tentativas.at(-1)
      assert.ok(r.lancou === true || r.lancou === false, 'registrado')
    } finally {
      await ctx.close().catch(() => {})
      await encerrarDescendentes().catch(() => {})
    }
  })
}

test('R27 etapa 9, real, chromium: o sinal `crash` da página (provocado por chrome://crash); o Firefox tem teste próprio abaixo e o WebKit não tem meio seguro autorizado', { skip: !WINDOWS ? 'só no Windows' : false, timeout: 120_000 }, async (t) => {
  const exe = await info('chromium')
  if (exe.exists !== true) return t.skip('chromium não instalado')
  const pw = await loadEngine('chromium')
  const dir = mkdtempSync(join(raiz, 'crash-'))
  const ctx = await pw.launchPersistentContext(dir, { timeout: 30_000 })
  try {
    for (const p of descendants(await listProcessesReal(), process.pid)) meus.add(p.pid)
    const page = await ctx.newPage()
    const sinais = []
    page.on('crash', () => sinais.push('crash'))
    ctx.browser()?.on('disconnected', () => sinais.push('disconnected'))
    await page.goto('chrome://crash', { timeout: 15_000 }).catch(() => {})
    for (let i = 0; i < 60 && !sinais.includes('crash'); i += 1) await sleep(100)
    obs('chromium', 'n/a', { fase: 'sinal-crash', sinais, navegadorContinuaConectado: ctx.browser()?.isConnected() ?? null })
    assert.ok(sinais.includes('crash'), 'a página emitiu o evento crash')
    assert.equal(sinais.includes('disconnected'), false, 'o crash da página não é queda do navegador')
  } finally {
    await ctx.close().catch(() => {})
    await encerrarDescendentes().catch(() => {})
  }
})

test('R27 etapa 9, real, firefox: o sinal `crash` da página, provocado por about:crashcontent (perfil temporário exclusivo; sem encerrar processo algum)', { skip: !WINDOWS ? 'só no Windows' : false, timeout: 120_000 }, async (t) => {
  const exe = await info('firefox')
  if (exe.exists !== true) return t.skip('firefox não instalado')
  // O ambiente do Firefox neste computador não passa na validação de requisitos (falta msvcp140_1.dll): a variável vale só durante este teste e é restaurada.
  const anterior = process.env.PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS
  process.env.PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = '1'
  const dir = mkdtempSync(join(raiz, 'crash-ff-'))
  let marca = Date.now()
  const sinais = [] // { sinal, aposMs: desde o início da navegação } na ordem em que chegam, cada um separado
  const registra = (sinal) => sinais.push({ sinal, aposMs: Date.now() - marca })
  let ctx = null
  let navegacao = 'nao-tentada'
  let conectadoDepois = null
  let paginaFechada = null
  let contagemTab = { antes: null, depois: null }
  const tabs = (lista) => lista.filter((p) => /-contentproc/.test(p.cmd ?? '') && / tab\s*$/.test(String(p.cmd ?? '').trim().replace(/"$/, ''))).length
  try {
    const pw = await loadEngine('firefox')
    ctx = await pw.launchPersistentContext(dir, { timeout: 40_000 })
    const browser = ctx.browser()
    for (const p of descendants(await listProcessesReal(), process.pid)) meus.add(p.pid)
    const page = await ctx.newPage()
    page.on('crash', () => registra('crash'))
    page.on('close', () => registra('close'))
    browser?.on('disconnected', () => registra('disconnected'))
    await sleep(800)
    for (const p of descendants(await listProcessesReal(), process.pid)) meus.add(p.pid)
    contagemTab.antes = tabs(descendants(await listProcessesReal(), process.pid))
    const inicio = Date.now()
    marca = inicio
    try { await page.goto('about:crashcontent', { timeout: 6_000 }); navegacao = 'concluida' } catch (e) { navegacao = `erro: ${String(e?.message ?? e).split('\n')[0].slice(0, 160)}` }
    for (let i = 0; i < 60 && !sinais.some((s) => s.sinal === 'crash') && Date.now() - inicio < 6_000; i += 1) await sleep(100)
    await sleep(500) // um `close` ou `disconnected` tardio ainda seria visto
    for (const p of descendants(await listProcessesReal(), process.pid)) meus.add(p.pid)
    contagemTab.depois = tabs(descendants(await listProcessesReal(), process.pid))
    conectadoDepois = browser?.isConnected() ?? null
    paginaFechada = page.isClosed()
    obs('firefox', 'n/a', { fase: 'sinal-crash', gatilho: 'about:crashcontent', navegacao, sinais, tempoAteSinalMs: sinais.find((s) => s.sinal === 'crash')?.aposMs ?? null, navegadorContinuaConectado: conectadoDepois, paginaFechada, processosTab: contagemTab })
    assert.ok(sinais.some((s) => s.sinal === 'crash'), `a página emitiu o evento crash: ${JSON.stringify({ navegacao, sinais })}`)
    assert.equal(sinais.filter((s) => s.sinal === 'crash').length, 1, 'um só evento crash')
    assert.equal(sinais.some((s) => s.sinal === 'disconnected'), false, 'o crash da página não é queda do navegador')
    // No Firefox a página é fechada pelo próprio motor logo DEPOIS do crash: o que distingue o crash do fechamento normal é a ordem (crash primeiro) e a ausência de pedido de fechamento do teste.
    const iCrash = sinais.findIndex((s) => s.sinal === 'crash')
    const iClose = sinais.findIndex((s) => s.sinal === 'close')
    assert.ok(iClose === -1 || iClose > iCrash, 'o `close` não veio antes do `crash`: não é fechamento normal')
    assert.equal(sinais.filter((s) => s.sinal === 'close').length <= 1, true, 'no máximo um `close`')
    assert.equal(conectadoDepois, true, 'o navegador continua conectado')
    assert.match(navegacao, /Page crashed/, 'a navegação foi rejeitada com "Page crashed", não com tempo esgotado nem fechamento')
  } finally {
    let apos = { vivos: null, restantes: null, forcados: false, perfilRemovido: null }
    try {
      await ctx?.close().catch(() => {}) // 1. o contexto é fechado primeiro
      let restantes = await aguardarSemDescendentes(10_000) // 2. espera (sem encerrar nada) a árvore sumir sozinha
      apos.vivos = restantes.filter((p) => /firefox/i.test(p.name ?? '')).length
      if (restantes.length > 0) { apos.forcados = true; restantes = await encerrarDescendentes() } // rede de segurança: só descendentes deste processo, lidos agora
      apos.restantes = restantes.length
      if (restantes.length === 0) rmSync(dir, { recursive: true, force: true }) // 3. só depois, o perfil, uma única vez, sem repetições
      else preservarRaiz = `o perfil do teste do Firefox ficou com processos vivos: ${dir}`
      apos.perfilRemovido = !existsSync(dir)
      obs('firefox', 'n/a', { fase: 'limpeza-crash', processosDoTesteVivosAposClose: apos.vivos, descendentesRestantes: apos.restantes, encerradosPelaRedeDeSeguranca: apos.forcados, perfilRemovido: apos.perfilRemovido })
    } finally {
      if (anterior === undefined) delete process.env.PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS
      else process.env.PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = anterior
    }
    assert.equal(apos.vivos, 0, 'depois do close normal nenhum processo firefox do teste sobrou')
    assert.equal(apos.forcados, false, 'a árvore sumiu sozinha depois do close: nada precisou ser encerrado à força')
    assert.equal(apos.restantes, 0, 'nenhum processo descendente sobrou')
    assert.equal(apos.perfilRemovido, true, 'o perfil temporário foi removido')
  }
})

test('R27 etapa 9, real, webkit: o sinal `crash` da página ao encerrar o ÚNICO WebKitWebProcess novo da página-alvo, por handle validado (sem taskkill, sem PID guardado)', { skip: !WINDOWS ? 'só no Windows' : false, timeout: 150_000 }, async (t) => {
  const exe = await info('webkit')
  if (exe.exists !== true) return t.skip('webkit não instalado')
  const pw = await loadEngine('webkit')
  const dirInstalacao = dirname(exe.path) + '\\'
  const dir = mkdtempSync(join(raiz, 'crash-wk-'))
  const sinais = [] // { pagina: 'alvo'|'ancora'|'navegador', sinal, emMs }
  const registra = (pagina, sinal) => sinais.push({ pagina, sinal, emMs: Date.now() })
  let ctx = null
  let encerramento = null
  let candidatos = null
  let estado = {}
  try {
    ctx = await pw.launchPersistentContext(dir, { timeout: 40_000 })
    const browser = ctx.browser()
    browser?.on('disconnected', () => registra('navegador', 'disconnected'))
    const ancoraPagina = ctx.pages()[0] ?? (await ctx.newPage())
    ancoraPagina.on('crash', () => registra('ancora', 'crash'))
    ancoraPagina.on('close', () => registra('ancora', 'close'))
    await ancoraPagina.setContent('<p>âncora</p>')
    await sleep(1_000)
    const antes = new Set((await descendentesAgora()).filter((p) => p.name === 'WebKitWebProcess.exe').map((p) => p.pid))
    const alvo = await ctx.newPage()
    alvo.on('crash', () => registra('alvo', 'crash'))
    alvo.on('close', () => registra('alvo', 'close'))
    await alvo.setContent('<p>alvo</p>')
    await sleep(1_500)
    const arvore = descendants(await listProcessesReal(), process.pid)
    for (const p of arvore) meus.add(p.pid)
    const novos = arvore.filter((p) => p.name === 'WebKitWebProcess.exe' && !antes.has(p.pid))
    const principais = arvore.filter((p) => p.name === 'Playwright.exe' && String(p.cmd ?? '').includes('--user-data-dir=' + dir))
    candidatos = { novosWebProcess: novos.length, principaisDoPerfil: principais.length }
    // exatamente um candidato e um único processo principal desta instância; senão aborta SEM encerrar nada
    assert.equal(novos.length, 1, 'exatamente um WebKitWebProcess.exe novo (ambiguidade aborta sem encerrar nada)')
    assert.equal(principais.length, 1, 'exatamente um Playwright.exe com o perfil temporário do teste')
    const alvoProc = novos[0]
    const principal = principais[0]
    assert.equal(alvoProc.ppid, principal.pid, 'o pai do candidato é o processo principal desta instância')
    assert.ok(alvoProc.created !== null && principal.created !== null && alvoProc.exe && principal.exe && alvoProc.cmd, 'a listagem trouxe a identidade completa')
    // validação e encerramento pelo MESMO handle, dentro de uma única chamada (nada é reaberto por PID entre a validação e o TerminateProcess)
    encerramento = await executarPs(PS_ALVO, {
      pid: alvoProc.pid, created: alvoProc.created, ppid: alvoProc.ppid, exe: alvoProc.exe, cmd: alvoProc.cmd, dirInstalacao,
      paiCriado: principal.created, paiExe: principal.exe, perfilArg: '--user-data-dir=' + dir,
    })
    assert.equal(encerramento.abortado, null, `validação pelo handle: ${JSON.stringify({ abortado: encerramento.abortado, validacoes: encerramento.validacoes })}`)
    assert.equal(encerramento.terminateProcess, true, 'TerminateProcess chamado no handle validado e bem-sucedido')
    const zero = encerramento.terminateEmMs
    // até 6 s pelo evento específico (os eventos que chegaram enquanto o PowerShell esperava já estão em `sinais`)
    for (let i = 0; i < 60 && !sinais.some((s) => s.pagina === 'alvo' && s.sinal === 'crash'); i += 1) await sleep(100)
    await sleep(700) // um `close` ou `disconnected` tardio ainda seria visto
    const rel = (s) => ({ pagina: s.pagina, sinal: s.sinal, aposTerminateMs: s.emMs - zero })
    // a âncora continua viva (responde) e o navegador continua conectado
    let ancoraResponde = null
    try { ancoraResponde = (await ancoraPagina.evaluate(() => 40 + 2)) === 42 } catch (e) { ancoraResponde = `erro: ${String(e?.message ?? e).split('\n')[0].slice(0, 120)}` }
    estado = { ancoraFechada: ancoraPagina.isClosed(), ancoraResponde, navegadorConectado: browser?.isConnected() ?? null, alvoFechado: alvo.isClosed() }
    const alvoCrash = sinais.find((s) => s.pagina === 'alvo' && s.sinal === 'crash')
    const alvoClose = sinais.find((s) => s.pagina === 'alvo' && s.sinal === 'close')
    obs('webkit', 'n/a', {
      fase: 'sinal-crash', gatilho: 'TerminateProcess no WebKitWebProcess.exe da página-alvo, por handle único validado', candidatos,
      identidade: { pid: alvoProc.pid, ppid: alvoProc.ppid, exeDoHandle: encerramento.exe, cmd: alvoProc.cmd, criado: alvoProc.created, pai: { pid: principal.pid, exe: principal.exe, criado: principal.created }, validacoes: encerramento.validacoes },
      codigoDeSaida: encerramento.codigoDeSaida, codigoEnquantoVivo: encerramento.codigoEnquantoVivo, espera: encerramento.espera, esperaMs: encerramento.esperaEmMs - encerramento.terminateEmMs,
      sinais: sinais.map(rel), crashObservado: Boolean(alvoCrash),
      ordemCrashClose: alvoCrash && alvoClose ? (alvoCrash.emMs <= alvoClose.emMs ? 'crash-antes-de-close' : 'close-antes-de-crash') : alvoClose ? 'so-close' : alvoCrash ? 'so-crash' : 'nenhum', estado,
    })
    assert.equal(encerramento.espera, 'saiu', 'o handle foi sinalizado: o processo saiu')
    assert.equal(encerramento.codigoDeSaida, 233, 'o código de saída lido no mesmo handle é o do TerminateProcess (evidência de término, NÃO de crash)')
    // a prova de crash é exclusivamente o evento do Playwright na página-alvo
    assert.ok(alvoCrash, `a página-alvo emitiu o evento crash: ${JSON.stringify(sinais.map(rel))}`)
    assert.equal(sinais.filter((s) => s.pagina === 'alvo' && s.sinal === 'crash').length, 1, 'um só evento crash')
    assert.equal(sinais.some((s) => s.sinal === 'disconnected'), false, 'o crash da página não é queda do navegador')
    assert.equal(sinais.some((s) => s.pagina === 'ancora'), false, 'nenhum sinal na página âncora')
    assert.equal(estado.ancoraFechada, false, 'a página âncora continua aberta')
    assert.equal(estado.ancoraResponde, true, 'a página âncora continua respondendo')
    assert.equal(estado.navegadorConectado, true, 'o navegador continua conectado')
  } finally {
    const apos = { restantes: null, forcados: false, perfilRemovido: null }
    await ctx?.close().catch(() => {}) // o contexto é fechado primeiro
    let restantes = await aguardarSemDescendentes(10_000)
    if (restantes.length > 0) { apos.forcados = true; restantes = await encerrarDescendentes() } // só com handle validado; nunca o processo-alvo por outro meio
    apos.restantes = restantes.length
    if (restantes.length === 0) rmSync(dir, { recursive: true, force: true })
    else preservarRaiz = `o perfil do teste do WebKit ficou com processos vivos: ${dir}`
    apos.perfilRemovido = !existsSync(dir)
    obs('webkit', 'n/a', { fase: 'limpeza-crash', descendentesRestantes: apos.restantes, encerradosPelaRedeDeSeguranca: apos.forcados, perfilRemovido: apos.perfilRemovido })
    assert.equal(apos.forcados, false, 'a árvore sumiu sozinha depois do close normal: nada precisou ser encerrado à força')
    assert.equal(apos.restantes, 0, 'nenhum processo descendente sobrou')
    assert.equal(apos.perfilRemovido, true, 'o perfil temporário foi removido')
  }
})

test('R27 etapa 9, real: o verificador do Anexo C (VM-1 a VM-5) com os motores reais', { skip: !WINDOWS ? 'só no Windows' : false, timeout: 480_000 }, async () => {
  const base = mkdtempSync(join(raiz, 'vm-'))
  const writer = createWriter({ path: join(base, 'registros.jsonl') })
  assert.deepEqual(await writer.open(), { ok: true })
  await writer.append('cabecalho', { id: 'e9', iniciadoEmMs: Date.now() })
  const v = createVerifier({ base, id: 'e9', driverPath: DRIVER, executableInfo: realExecutableInfo })
  const resultados = {}
  for (const motor of ['chromium', 'firefox', 'webkit']) {
    const t0 = Date.now()
    const o = await v.verify(motor, { writer, nome: `V-${motor}` })
    const linhaOk = (await writer.append('verificacao-motor', { motor, resultado: o.resultado, limpeza: o.limpeza })).ok
    const rem = await v.removeProfileOf(o, { writer, nome: `V-${motor}`, linhaConfirmada: linhaOk })
    resultados[motor] = { resultado: o.resultado, limpeza: o.limpeza, etapas: { 'VM-1': o.etapas['VM-1']?.ok, 'VM-2': o.etapas['VM-2']?.ok, 'VM-3': o.etapas['VM-3']?.disponibilidade ?? null, 'VM-4': o.etapas['VM-4']?.ok ?? null, 'VM-5': o.etapas['VM-5']?.ok }, vm4: o.etapas['VM-4']?.processos?.map((p) => p.name) ?? null, falha: o.falha, remocao: rem.estado ?? rem.acao, ms: Date.now() - t0 }
    for (const pid of Object.values(o.pids ?? {}).flat()) if (Number.isInteger(pid)) meus.add(pid)
  }
  await writer.close()
  obs('todos', 'n/a', { fase: 'verificador-anexo-c', resultados })
  assert.deepEqual(Object.fromEntries(Object.entries(resultados).map(([m, r]) => [m, r.resultado])), { chromium: 'sucesso', firefox: 'sucesso', webkit: 'sucesso' })
})

test('R27 etapa 9, real: tempos do ambiente (antivírus, fsync, link e remoção) no diretório temporário', { skip: !WINDOWS ? 'só no Windows' : false, timeout: 120_000 }, async () => {
  const dir = mkdtempSync(join(raiz, 'amb-'))
  const w = createWriter({ path: join(dir, 'registros.jsonl') })
  await w.open()
  const linha = 'x'.repeat(900)
  const tempos = []
  for (let i = 0; i < 100; i += 1) {
    const t0 = performance.now()
    const r = await w.append('evento-medicao', { n: i, texto: linha })
    tempos.push(performance.now() - t0)
    assert.equal(r.ok, true)
  }
  await w.close()
  tempos.sort((a, b) => a - b)
  const { linkSync, writeFileSync, unlinkSync } = await import('node:fs')
  writeFileSync(join(dir, 'a.tmp'), 'conteudo')
  const t1 = performance.now()
  linkSync(join(dir, 'a.tmp'), join(dir, 'a.final'))
  const linkMs = performance.now() - t1
  unlinkSync(join(dir, 'a.tmp'))
  const arquivoBytes = statSync(join(dir, 'registros.jsonl')).size
  obs('ambiente', 'n/a', { fase: 'tempos', appendMs: { mediana: +tempos[50].toFixed(2), p95: +tempos[94].toFixed(2), max: +tempos.at(-1).toFixed(2) }, linkMs: +linkMs.toFixed(2), bytesPor100Linhas: arquivoBytes, bytesPorLinhaMedio: Math.round(arquivoBytes / 100) })
  assert.ok(tempos.at(-1) < 30_000, 'cada linha é confirmada dentro do limite de 30 000 ms')
})
