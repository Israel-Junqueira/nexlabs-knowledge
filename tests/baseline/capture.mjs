// Gera capturas das cenas do M01.
// Uso: node baseline/capture.mjs [pastaDestino]   (padrão: baseline/reference)
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium, newPage, serveDist, settle } from './lib.mjs'
import { scenes } from './scenes.mjs'

const out = resolve(process.argv[2] ?? new URL('./reference', import.meta.url).pathname)
mkdirSync(out, { recursive: true })
const server = await serveDist()
const browser = await chromium.launch()
const manifest = { generatedAt: new Date().toISOString(), viewportDefault: '1600x950', scenes: [] }
let failed = 0

for (const s of scenes) {
  const { context, page, problems } = await newPage(browser, s.viewport)
  try {
    await page.goto(server.url, { waitUntil: 'networkidle' })
    await settle(page, 1800)
    await s.steps(page)
    await settle(page, 1800)
    const file = join(out, `${s.name}.png`)
    await page.screenshot({ path: file })
    const sha256 = createHash('sha256').update(readFileSync(file)).digest('hex')
    manifest.scenes.push({ name: s.name, viewport: s.viewport ? `${s.viewport.width}x${s.viewport.height}` : '1600x950', sha256, problems })
    console.log(`ok   ${s.name}${problems.length ? '  (' + problems.join('; ') + ')' : ''}`)
  } catch (e) {
    failed++
    manifest.scenes.push({ name: s.name, error: String(e.message ?? e) })
    console.log(`FAIL ${s.name}: ${e.message}`)
  }
  await context.close()
}
writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2))
await browser.close()
server.close()
console.log(`\n${scenes.length - failed}/${scenes.length} cenas capturadas em ${out}`)
process.exit(failed ? 1 : 0)
