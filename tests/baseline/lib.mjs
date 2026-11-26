// Utilitários compartilhados dos testes de linha de base do M01.
// Não alteram o app: servem o build (dist/) em um servidor estático local e dirigem o Chromium.
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
export const { chromium } = require('playwright')

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
// Pasta servida: dist/ (build atual) ou outra via NEXLABS_DIST (ex.: o build publicado de referência).
export const DIST = process.env.NEXLABS_DIST ? resolve(process.env.NEXLABS_DIST) : join(ROOT, 'dist')

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' }

/** Servidor estático mínimo para dist/. */
export function serveDist(port = 4321) {
  if (!existsSync(join(DIST, 'index.html'))) throw new Error(`${DIST}/index.html não existe — rode npm run build na raiz antes.`)
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url ?? '/').split('?')[0].split('#')[0])
    let file = join(DIST, path === '/' ? 'index.html' : path)
    if (!file.startsWith(DIST) || !existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html')
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' })
    createReadStream(file).pipe(res)
  })
  return new Promise((ok) => server.listen(port, () => ok({ url: `http://localhost:${port}/`, close: () => server.close() })))
}

/**
 * Página determinística: movimento reduzido (o app já respeita prefers-reduced-motion),
 * armazenamento limpo, fontes carregadas e animações SMIL (partículas) pausadas no instante zero.
 */
export async function newPage(browser, { width = 1600, height = 950 } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: 'reduce', locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' })
  const page = await context.newPage()
  const problems = []
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && problems.push(`console.error: ${m.text()}`))
  return { context, page, problems }
}

export async function settle(page, ms = 1600) {
  await page.waitForTimeout(ms)
  await page.evaluate(async () => {
    await document.fonts.ready
    for (const svg of document.querySelectorAll('svg')) {
      if (typeof svg.pauseAnimations === 'function') {
        svg.pauseAnimations()
        svg.setCurrentTime(0)
      }
    }
    for (const a of document.getAnimations()) {
      const iterations = a.effect?.getTiming?.().iterations
      if (iterations === Infinity) {
        a.pause()
        a.currentTime = 0
      } else {
        try { a.finish() } catch { /* animação sem fim definido */ }
      }
    }
  })
  await page.waitForTimeout(150)
}

/**
 * Clique "humano" em um nó do grafo. Um clique instantâneo (mousedown/up no mesmo milissegundo)
 * pode ser interpretado pelo React Flow como início de arrasto do painel — por isso o atraso.
 */
export async function clickNode(page, id) {
  const box = await page.locator(`.react-flow__node[data-id="${id}"]`).boundingBox()
  if (!box) throw new Error(`nó ${id} não está visível`)
  const x = box.x + box.width / 2
  const y = box.y + Math.min(box.height / 2, 40)
  await page.mouse.move(x, y)
  await page.waitForTimeout(250)
  await page.mouse.down()
  await page.waitForTimeout(80)
  await page.mouse.up()
  await page.mouse.move(5, 500)
}

export async function hoverNode(page, id) {
  const box = await page.locator(`.react-flow__node[data-id="${id}"]`).boundingBox()
  if (!box) throw new Error(`nó ${id} não está visível`)
  await page.mouse.move(box.x + box.width / 2, box.y + Math.min(box.height / 2, 40))
}

export const contentNodeCount = (page) =>
  page.locator('.react-flow__node:not(.deco)').count()
