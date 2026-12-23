// 5.1b, etapa 8c: as GUARDAS do diretório-base e a geração do identificador (Dec-194 (1), Dec-195 (1) e (2), Anexo B A5).
//
// O diretório-base é parâmetro obrigatório, sem valor padrão, externo ao repositório, ao clone de backup ou recuperação e às pastas
// sincronizadas (variáveis `OneDrive`, `OneDriveConsumer` e `OneDriveCommercial`; a detecção é por caminho e NÃO é garantia), em volume
// NTFS, com espaço livre de pelo menos 2 GiB. Se um requisito falha, a medição não inicia (BLQ-5, "medição não iniciada", código 40).
// Este módulo só VERIFICA; nunca cria o diretório-base (a conferência operacional da Dec-195 (1) não o cria).
// As consultas ao sistema (volume e espaço) entram por portas injetáveis; o padrão usa `statfs` e o CIM do Windows.
import { randomBytes } from 'node:crypto'
import { stat, statfs } from 'node:fs/promises'
import { win32 as pathApi } from 'node:path'
import { spawn } from 'node:child_process'
import { isContained, isValidIdentifier } from './perfis.mjs'

export const GUARDAS_VERSAO = 1
export const MIN_FREE_BYTES = 2 * 1024 ** 3
export const ONEDRIVE_VARS = Object.freeze(['OneDrive', 'OneDriveConsumer', 'OneDriveCommercial'])

/** Identificador da medição (até 32 caracteres): `m<AAAAMMDD>T<HHMMSS>Z-<6 hex>`; V4 exige que não se repita. */
export function generateIdentifier({ now = new Date(), random = () => randomBytes(3).toString('hex'), exists = () => false } = {}) {
  const p = (n, w = 2) => String(n).padStart(w, '0')
  const stamp = `${p(now.getUTCFullYear(), 4)}${p(now.getUTCMonth() + 1)}${p(now.getUTCDate())}T${p(now.getUTCHours())}${p(now.getUTCMinutes())}${p(now.getUTCSeconds())}Z`
  for (let i = 0; i < 16; i += 1) {
    const id = `m${stamp}-${random()}`
    if (!isValidIdentifier(id)) throw new RangeError(`identificador inválido: ${id}`)
    if (!exists(id)) return id
  }
  throw new Error('não foi possível gerar um identificador sem repetição (V4)')
}

/** A porta real do sistema de arquivos: o tipo do volume por CIM e o espaço por `statfs`. */
export const realPorts = Object.freeze({
  async freeBytes(path) {
    const s = await statfs(path)
    return Number(s.bavail) * Number(s.bsize)
  },
  async isDirectory(path) {
    try {
      return (await stat(path)).isDirectory()
    } catch {
      return false
    }
  },
  /** O sistema de arquivos da unidade (`NTFS`, `FAT32`...), ou `null` se não foi possível consultar. Nunca lança. */
  fileSystemOf(letter) {
    return new Promise((resolve) => {
      if (!/^[A-Za-z]$/.test(letter)) return resolve(null)
      const script = `$ErrorActionPreference='Stop'; (Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='${letter.toUpperCase()}:'").FileSystem`
      const args = ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')]
      let out = ''
      let done = false
      const fin = (v) => {
        if (!done) {
          done = true
          resolve(v)
        }
      }
      try {
        const c = spawn('powershell.exe', args, { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true })
        c.stdout.on('data', (d) => (out += d))
        c.on('error', () => fin(null))
        c.on('exit', (code) => fin(code === 0 && out.trim() !== '' ? out.trim() : null))
        setTimeout(() => {
          try {
            c.kill()
          } catch {}
          fin(null)
        }, 20000).unref()
      } catch {
        fin(null)
      }
    })
  },
})

/**
 * Verifica o diretório-base. Devolve `{ ok, falhas: [{ requisito, detalhe }] }`; sem exceção para falha de E/S (uma consulta que falha é
 * falha do requisito). `repoRoots` são o repositório, o clone de backup e a recuperação (caminhos absolutos).
 */
export async function checkBase({ base, env = process.env, repoRoots = [], ports = realPorts, minFreeBytes = MIN_FREE_BYTES }) {
  const falhas = []
  const falha = (requisito, detalhe) => falhas.push({ requisito, detalhe })
  if (typeof base !== 'string' || base === '' || !pathApi.isAbsolute(base)) {
    falha('caminho-absoluto', 'o diretório-base é obrigatório, sem valor padrão, e precisa ser um caminho absoluto')
    return { ok: false, falhas }
  }
  const letter = /^([A-Za-z]):[\\/]/.exec(base)?.[1] ?? null
  if (letter === null) falha('volume-local', 'caminho sem letra de unidade (UNC ou outro): o volume NTFS local não pode ser verificado')
  for (const r of repoRoots) if (isContained(base, r) || pathApi.resolve(base).toLowerCase() === pathApi.resolve(r).toLowerCase()) falha('fora-do-repositorio-e-dos-backups', `dentro de ${r}`)
  for (const v of ONEDRIVE_VARS) {
    const root = env[v]
    if (typeof root === 'string' && root !== '' && (isContained(base, root) || pathApi.resolve(base).toLowerCase() === pathApi.resolve(root).toLowerCase())) falha('fora-de-pasta-sincronizada', `dentro de ${v}`)
  }
  if (pathApi.resolve(base).split('\\').some((s) => /^onedrive/i.test(s))) falha('fora-de-pasta-sincronizada', 'um componente do caminho começa por "OneDrive"')
  if (!(await ports.isDirectory(base))) falha('diretorio-existente', 'o diretório-base não existe ou não é diretório (a medição não o cria)')
  if (letter !== null) {
    const fsName = await ports.fileSystemOf(letter)
    if (fsName === null) falha('volume-ntfs', 'o sistema de arquivos do volume não pôde ser consultado')
    else if (fsName.toUpperCase() !== 'NTFS') falha('volume-ntfs', `o volume é ${fsName}, e não NTFS`)
  }
  try {
    const free = await ports.freeBytes(base)
    if (!(free >= minFreeBytes)) falha('espaco-livre', `${free} bytes livres; mínimo ${minFreeBytes}`)
  } catch (e) {
    falha('espaco-livre', `consulta falhou: ${e?.code ?? e?.message ?? e}`)
  }
  return { ok: falhas.length === 0, falhas }
}
