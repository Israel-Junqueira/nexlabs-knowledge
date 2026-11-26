// Prova de build reproduzível (A2).
// Faz duas cópias limpas do repositório (arquivos versionados + não ignorados), instala com `npm ci`,
// gera o build e compara os SHA-256. Depois "suja" uma das cópias com documentação contendo nomes de
// utilitários do Tailwind e um dist/ antigo, gera de novo e exige o mesmo hash.
// Uso: node baseline/build-reproducible.mjs   (rodar dentro de tests/ ou na raiz)
import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { ROOT } from './lib.mjs'

const sh = (cmd, cwd) => execSync(cmd, { cwd, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' })
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

const files = sh('git ls-files -co --exclude-standard', ROOT).split('\n').filter(Boolean).filter((f) => !f.startsWith('tests/'))

function cleanCopy(label) {
  const dir = mkdtempSync(join(tmpdir(), `nexlabs-${label}-`))
  for (const f of files) {
    mkdirSync(dirname(join(dir, f)), { recursive: true })
    cpSync(join(ROOT, f), join(dir, f))
  }
  sh('npm ci --no-audit --no-fund', dir)
  return dir
}
const build = (dir) => {
  sh('npm run build', dir)
  return sha(join(dir, 'dist', 'index.html'))
}

const results = []
const a = cleanCopy('a')
const b = cleanCopy('b')
try {
  const hA = build(a)
  const hB = build(b)
  results.push({ caso: 'cópia limpa A', sha256: hA })
  results.push({ caso: 'cópia limpa B', sha256: hB })

  // Ruído fora de src/: documentação com nomes de utilitários + um dist/ antigo com classes.
  writeFileSync(join(b, 'docs', '_ruido-reprodutibilidade.md'), 'Classes: underline decoration-wavy outline-dashed grid-cols-7 backdrop-blur-xl rotate-45\n')
  mkdirSync(join(b, 'dist-antigo'), { recursive: true })
  writeFileSync(join(b, 'dist-antigo', 'index.html'), '<div class="skew-x-12 ring-8 columns-3 tracking-widest"></div>')
  const hC = build(b)
  results.push({ caso: 'cópia B + docs e dist antigo alterados', sha256: hC })
  // Rebuild sobre o dist/ já existente.
  const hD = build(b)
  results.push({ caso: 'cópia B, segundo build sobre dist/ existente', sha256: hD })
} finally {
  rmSync(a, { recursive: true, force: true })
  rmSync(b, { recursive: true, force: true })
}

console.table(results)
const unique = new Set(results.map((r) => r.sha256))
if (unique.size === 1) {
  console.log(`REPRODUZÍVEL: os ${results.length} builds têm o mesmo SHA-256 (${[...unique][0]})`)
  process.exit(0)
}
console.log('NÃO REPRODUZÍVEL: os builds diferem')
process.exit(1)
