// Diagnóstico da instabilidade visual (Rodada 2 da Onda 2): capturas do MESMO build diferem em alguns pixels.
// SOMENTE DIAGNÓSTICO: não altera limite, referências (`tests/baseline/reference`), verificações nem comportamento do app.
// Reaproveita `tests/baseline/{lib,scenes}.mjs` sem alterá-los. Pixelmatch com a mesma configuração do `compare.mjs`
// (threshold 0,1), para os números serem comparáveis com os do `VERIFICACAO.md`.
//
// Uso (de `tests/`): [NEXLABS_DIST=<pasta do build>] node multiuniverso/diagnostico-visual.mjs <pastaDeSaida> [execucoes=4]
// Para cada cena e cada execução (navegador novo):
//   - captura A no momento padrão (mesmos passos e esperas do `capture.mjs`);
//   - sonda do estado: transformação da câmera (viewport do React Flow), animações da página (quantas, estado, tempo),
//     nós selecionados, textos/fontes carregados, contagem de nós/arestas;
//   - captura B na MESMA página, 700 ms depois (instabilidade dentro da página, sem nova carga);
// e depois compara A×B (mesma página), execução i × execução 1 (mesmo build, páginas diferentes), listando as regiões
// divergentes (caixas, tamanho, posição, elemento do DOM no centro da região) e gravando as imagens de diferença.
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'
import { chromium, newPage, serveDist, settle } from '../baseline/lib.mjs'
import { scenes } from '../baseline/scenes.mjs'

const out = resolve(process.argv[2] ?? 'output/diagnostico-visual')
const RUNS = Number(process.argv[3] ?? 4)
mkdirSync(out, { recursive: true })
const sha = (b) => createHash('sha256').update(b).digest('hex')

const server = await serveDist(4399)
const probes = []
const shots = {} // `${cena}|${run}|${A|B}` -> PNG decodificado

for (let run = 1; run <= RUNS; run++) {
  const browser = await chromium.launch()
  for (const s of scenes) {
    const { context, page, problems } = await newPage(browser, s.viewport)
    const rec = { cena: s.name, execucao: run }
    try {
      const t0 = Date.now()
      await page.goto(server.url, { waitUntil: 'networkidle' })
      await settle(page, 1800)
      await s.steps(page)
      await settle(page, 1800)
      rec.msAteCaptura = Date.now() - t0
      rec.estadoA = await page.evaluate(() => ({
        camera: document.querySelector('.react-flow__viewport')?.style.transform ?? null,
        animacoes: document.getAnimations().map((a) => ({ estado: a.playState, t: Math.round(Number(a.currentTime) || 0), alvo: (a.effect?.target?.className?.baseVal ?? a.effect?.target?.className ?? a.effect?.target?.tagName ?? '').toString().slice(0, 50) })),
        svgAnimados: [...document.querySelectorAll('svg')].filter((v) => v.animationsPaused?.()).length,
        selecionados: [...document.querySelectorAll('.react-flow__node.selected, [aria-selected="true"], .node.selected')].map((n) => n.dataset?.id ?? n.className).slice(0, 5),
        nos: document.querySelectorAll('.react-flow__node').length,
        arestas: document.querySelectorAll('.react-flow__edge').length,
        fontes: document.fonts.status,
        foco: document.activeElement?.tagName + '.' + (document.activeElement?.className ?? '').toString().slice(0, 40),
      }))
      const a = await page.screenshot()
      await page.waitForTimeout(700)
      const b = await page.screenshot()
      rec.estadoB = await page.evaluate(() => ({
        camera: document.querySelector('.react-flow__viewport')?.style.transform ?? null,
        animacoes: document.getAnimations().map((x) => ({ estado: x.playState, t: Math.round(Number(x.currentTime) || 0) })),
      }))
      rec.shaA = sha(a)
      rec.shaB = sha(b)
      shots[`${s.name}|${run}|A`] = PNG.sync.read(a)
      shots[`${s.name}|${run}|B`] = PNG.sync.read(b)
      if (run === 1) {
        mkdirSync(join(out, 'capturas'), { recursive: true })
        writeFileSync(join(out, 'capturas', `${s.name}.run1.png`), a)
      }
      rec.problemas = problems
    } catch (e) {
      rec.erro = String(e.message ?? e)
    }
    probes.push(rec)
    await context.close()
  }
  await browser.close()
  console.log(`execução ${run}/${RUNS} capturada`)
}
server.close()

// ---------------------------------------------------------------- comparação e regiões
const CELL = 8
/** Agrupa pixels divergentes em regiões (células de 8 px vizinhas se juntam) e devolve caixas. */
function regions(mask, w, h) {
  const cw = Math.ceil(w / CELL), ch = Math.ceil(h / CELL)
  const cells = new Map()
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) {
    const k = Math.floor(y / CELL) * cw + Math.floor(x / CELL)
    cells.set(k, (cells.get(k) ?? 0) + 1)
  }
  const seen = new Set()
  const regs = []
  for (const k of cells.keys()) {
    if (seen.has(k)) continue
    const stack = [k]
    seen.add(k)
    let px = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1
    while (stack.length) {
      const c = stack.pop()
      px += cells.get(c)
      const cx = c % cw, cy = Math.floor(c / cw)
      x0 = Math.min(x0, cx * CELL); y0 = Math.min(y0, cy * CELL); x1 = Math.max(x1, cx * CELL + CELL); y1 = Math.max(y1, cy * CELL + CELL)
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx, ny = cy + dy
        if (nx < 0 || ny < 0 || nx >= cw || ny >= ch) continue
        const nk = ny * cw + nx
        if (cells.has(nk) && !seen.has(nk)) { seen.add(nk); stack.push(nk) }
      }
    }
    regs.push({ x: x0, y: y0, largura: Math.min(x1, w) - x0, altura: Math.min(y1, h) - y0, pixels: px })
  }
  return regs.sort((p, q) => q.pixels - p.pixels)
}

function cmp(a, b) {
  if (!a || !b) return null
  const { width: w, height: h } = a
  const diff = new PNG({ width: w, height: h })
  const n = pixelmatch(a.data, b.data, diff.data, w, h, { threshold: 0.1 })
  const mask = new Uint8Array(w * h)
  // pixelmatch pinta as diferenças em vermelho (255,0,0); o resto é cinza claro
  for (let i = 0; i < w * h; i++) if (diff.data[i * 4] === 255 && diff.data[i * 4 + 1] === 0 && diff.data[i * 4 + 2] === 0) mask[i] = 1
  const pixels = n
  return { pixels, pct: Number(((pixels / (w * h)) * 100).toFixed(4)), regioes: n ? regions(mask, w, h).slice(0, 8) : [], diffPng: n ? PNG.sync.write(diff) : null, mask, w, h }
}

const relatorio = { geradoEm: new Date().toISOString(), execucoes: RUNS, cenas: [] }
const dirDiff = join(out, 'diffs')
mkdirSync(dirDiff, { recursive: true })
for (const s of scenes) {
  const c = { cena: s.name, mesmaPagina_AxB: [], entrePaginas_AxA1: [], entrePaginas_AxB1: [], estado: probes.filter((p) => p.cena === s.name).map((p) => ({ execucao: p.execucao, msAteCaptura: p.msAteCaptura, camera: p.estadoA?.camera, cameraDepois: p.estadoB?.camera, animacoes: p.estadoA?.animacoes, animacoesDepois: p.estadoB?.animacoes, selecionados: p.estadoA?.selecionados, nos: p.estadoA?.nos, arestas: p.estadoA?.arestas, fontes: p.estadoA?.fontes, foco: p.estadoA?.foco, erro: p.erro, shaA: p.shaA?.slice(0, 12), shaB: p.shaB?.slice(0, 12) })) }
  const masksAxA1 = []
  for (let run = 1; run <= RUNS; run++) {
    const A = shots[`${s.name}|${run}|A`], B = shots[`${s.name}|${run}|B`]
    const r1 = cmp(A, B)
    if (r1) { c.mesmaPagina_AxB.push({ execucao: run, pixels: r1.pixels, pct: r1.pct, regioes: r1.regioes }); if (r1.diffPng) writeFileSync(join(dirDiff, `${s.name}.run${run}.A-B.diff.png`), r1.diffPng) }
    if (run > 1) {
      const r2 = cmp(shots[`${s.name}|1|A`], A)
      if (r2) { c.entrePaginas_AxA1.push({ execucao: run, pixels: r2.pixels, pct: r2.pct, regioes: r2.regioes }); if (r2.diffPng) writeFileSync(join(dirDiff, `${s.name}.run${run}-x-run1.diff.png`), r2.diffPng); masksAxA1.push(r2) }
      const r3 = cmp(shots[`${s.name}|1|B`], B)
      if (r3) c.entrePaginas_AxB1.push({ execucao: run, pixels: r3.pixels, pct: r3.pct })
    }
  }
  // reprodutibilidade: os mesmos pixels divergem em todas as execuções?
  if (masksAxA1.length > 1) {
    const w = masksAxA1[0].w * masksAxA1[0].h
    const inter = Array.from({ length: w }, (_, i) => masksAxA1.every((m) => m.mask[i]))
    const uni = Array.from({ length: w }, (_, i) => masksAxA1.some((m) => m.mask[i]))
    c.reprodutibilidade = { pixelsEmTodasAsExecucoes: inter.filter(Boolean).length, pixelsEmAlgumaExecucao: uni.filter(Boolean).length }
  }
  relatorio.cenas.push(c)
  const maxEntre = Math.max(0, ...c.entrePaginas_AxA1.map((x) => x.pct))
  const maxMesma = Math.max(0, ...c.mesmaPagina_AxB.map((x) => x.pct))
  console.log(`${s.name}: entre páginas (máx) ${maxEntre}% · mesma página A×B (máx) ${maxMesma}%${c.reprodutibilidade ? ` · pixels em todas ${c.reprodutibilidade.pixelsEmTodasAsExecucoes}/algum ${c.reprodutibilidade.pixelsEmAlgumaExecucao}` : ''}`)
}
writeFileSync(join(out, 'diagnostico.json'), JSON.stringify(relatorio, null, 2))
console.log(`diagnóstico em ${out}`)
