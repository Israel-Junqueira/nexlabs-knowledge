// Sonda complementar do diagnóstico visual (Rodada 2 da Onda 2). SOMENTE DIAGNÓSTICO: não altera limite, referências
// nem verificações. Separa "a geometria da página muda" de "só a rasterização muda": para uma cena, em N páginas novas
// (contextos novos no mesmo navegador) e em M navegadores novos, grava o hash da captura, o hash da geometria de TODOS os
// elementos (getBoundingClientRect em 3 casas + transform computado) e o elemento sob o ponto de cada região divergente.
// Uso (de `tests/`): node multiuniverso/diagnostico-visual-sonda.mjs <cena> <pastaDeSaida> [paginas=6] [navegadores=3] [--gpu-off] [--wait=<ms extra>]
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium, newPage, serveDist, settle } from '../baseline/lib.mjs'
import { scenes } from '../baseline/scenes.mjs'

const [name, outArg, pagesArg, browsersArg, ...flags] = process.argv.slice(2)
const scene = scenes.find((s) => s.name.startsWith(name))
if (!scene || !outArg) { console.error('uso: node multiuniverso/diagnostico-visual-sonda.mjs <cena> <pasta> [paginas] [navegadores] [--gpu-off] [--wait=ms]'); process.exit(2) }
const out = resolve(outArg)
mkdirSync(out, { recursive: true })
const PAGES = Number(pagesArg ?? 6), BROWSERS = Number(browsersArg ?? 3)
const extraWait = Number((flags.find((f) => f.startsWith('--wait=')) ?? '--wait=0').slice(7))
const launchArgs = flags.includes('--gpu-off') ? ['--disable-gpu'] : []
const sha = (b) => createHash('sha256').update(b).digest('hex').slice(0, 12)
const server = await serveDist(4398)
const rows = []
for (let b = 1; b <= BROWSERS; b++) {
  const browser = await chromium.launch({ args: launchArgs })
  for (let p = 1; p <= PAGES; p++) {
    const { context, page } = await newPage(browser, scene.viewport)
    await page.goto(server.url, { waitUntil: 'networkidle' })
    await settle(page, 1800)
    await scene.steps(page)
    await settle(page, 1800)
    if (extraWait) await page.waitForTimeout(extraWait)
    const geo = await page.evaluate(() => {
      const r = []
      for (const el of document.querySelectorAll('body *')) {
        const q = el.getBoundingClientRect()
        r.push(`${el.tagName}.${(el.getAttribute('class') ?? '').toString().slice(0, 30)}:${q.x.toFixed(3)},${q.y.toFixed(3)},${q.width.toFixed(3)},${q.height.toFixed(3)}:${getComputedStyle(el).transform}`)
      }
      return r
    })
    const shot = await page.screenshot()
    rows.push({ navegador: b, pagina: p, shaCaptura: sha(shot), shaGeometria: sha(geo.join('\n')), elementos: geo.length })
    if (b === 1 && p === 1) writeFileSync(join(out, 'geometria-ref.txt'), geo.join('\n'))
    if (!rows.at(-1).geoDiffVsRef && geo.join('\n') !== undefined) {
      /* guarda a primeira geometria diferente da referência para inspeção */
      if (rows.length > 1 && sha(geo.join('\n')) !== rows[0].shaGeometria && !globalThis.__g) { globalThis.__g = 1; writeFileSync(join(out, 'geometria-diferente.txt'), geo.join('\n')) }
    }
    await context.close()
  }
  await browser.close()
}
server.close()
const cls = (k) => [...new Set(rows.map((r) => r[k]))].length
const res = { cena: scene.name, flags, paginas: PAGES, navegadores: BROWSERS, capturasDistintas: cls('shaCaptura'), geometriasDistintas: cls('shaGeometria'), linhas: rows }
writeFileSync(join(out, 'sonda.json'), JSON.stringify(res, null, 2))
console.log(`${scene.name} ${flags.join(' ')}: ${rows.length} páginas · capturas distintas ${res.capturasDistintas} · geometrias distintas ${res.geometriasDistintas}`)
console.log(rows.map((r) => `${r.navegador}.${r.pagina}:${r.shaCaptura}/${r.shaGeometria}`).join('  '))
