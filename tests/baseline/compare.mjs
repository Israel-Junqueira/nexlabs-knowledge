// Compara duas pastas de capturas, pixel a pixel.
// Uso: node baseline/compare.mjs <referencia> <candidata> [limite%=0.05] [pastaDiff]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'

const [ref, cand, limitArg, diffDir] = process.argv.slice(2)
if (!ref || !cand) {
  console.error('uso: node baseline/compare.mjs <referencia> <candidata> [limite%] [pastaDiff]')
  process.exit(2)
}
const limit = Number(limitArg ?? 0.05)
const manifest = JSON.parse(readFileSync(join(ref, 'manifest.json'), 'utf8'))
if (diffDir) mkdirSync(diffDir, { recursive: true })
const rows = []
let worst = 0
for (const s of manifest.scenes) {
  if (s.error) continue
  const a = PNG.sync.read(readFileSync(join(ref, `${s.name}.png`)))
  let b
  try {
    b = PNG.sync.read(readFileSync(join(cand, `${s.name}.png`)))
  } catch {
    rows.push({ cena: s.name, diferenca: 'AUSENTE', ok: false })
    worst = Infinity
    continue
  }
  if (a.width !== b.width || a.height !== b.height) {
    rows.push({ cena: s.name, diferenca: 'TAMANHO DIFERENTE', ok: false })
    worst = Infinity
    continue
  }
  const diff = new PNG({ width: a.width, height: a.height })
  const n = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.1 })
  const pct = (n / (a.width * a.height)) * 100
  worst = Math.max(worst, pct)
  if (diffDir && n) writeFileSync(join(diffDir, `${s.name}.diff.png`), PNG.sync.write(diff))
  rows.push({ cena: s.name, pixels: n, diferenca: `${pct.toFixed(4)}%`, ok: pct <= limit })
}
console.table(rows)
const bad = rows.filter((r) => !r.ok)
console.log(`maior diferença: ${worst === Infinity ? '∞' : worst.toFixed(4) + '%'} · limite: ${limit}% · ${bad.length ? 'REPROVADO' : 'APROVADO'}`)
process.exit(bad.length ? 1 : 0)
