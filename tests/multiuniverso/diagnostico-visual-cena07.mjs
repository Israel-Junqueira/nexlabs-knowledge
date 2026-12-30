// Diagnóstico complementar (somente leitura do app): o que muda na cena 07 entre a captura A e a B (700 ms depois)?
// Depois de `steps` + `settle`, observa mutações de DOM/atributos e a lista de animações/transições por 1,5 s.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium, newPage, serveDist, settle } from '../baseline/lib.mjs'
import { scenes } from '../baseline/scenes.mjs'
const out = resolve(process.argv[2]); mkdirSync(out, { recursive: true })
const s = scenes.find((x) => x.name.startsWith('07'))
const server = await serveDist(4397)
const browser = await chromium.launch()
const { context, page } = await newPage(browser, s.viewport)
await page.goto(server.url, { waitUntil: 'networkidle' })
await settle(page, 1800); await s.steps(page); await settle(page, 1800)
await page.evaluate(() => {
  window.__m = []; const t0 = performance.now()
  new MutationObserver((l) => { for (const m of l) window.__m.push({ t: Math.round(performance.now() - t0), tipo: m.type, alvo: (m.target.getAttribute?.('class') ?? m.target.nodeName ?? '').toString().slice(0, 60), attr: m.attributeName ?? null, valor: m.attributeName ? String(m.target.getAttribute(m.attributeName)).slice(0, 80) : null }) })
    .observe(document.body, { subtree: true, attributes: true, childList: true, characterData: true })
  window.__anim = []
  const tick = () => { window.__anim.push({ t: Math.round(performance.now() - t0), n: document.getAnimations().length, estados: [...new Set(document.getAnimations().map((a) => a.playState))] }); if (performance.now() - t0 < 1500) setTimeout(tick, 100) }
  tick()
})
await page.waitForTimeout(1700)
const r = await page.evaluate(() => ({ mut: window.__m.slice(0, 60), total: window.__m.length, anim: window.__anim, estilosSvg: [...document.querySelectorAll('.react-flow__edge-path')].slice(0, 3).map((p) => ({ dash: getComputedStyle(p).strokeDasharray, offset: getComputedStyle(p).strokeDashoffset, anim: getComputedStyle(p).animationName })) }))
writeFileSync(join(out, 'cena07-mutacoes.json'), JSON.stringify(r, null, 2))
console.log('mutações em 1,5 s:', r.total, '· animações:', JSON.stringify(r.anim.slice(0, 4)), '...')
console.log(JSON.stringify(r.mut.slice(0, 8)))
await context.close(); await browser.close(); server.close()
