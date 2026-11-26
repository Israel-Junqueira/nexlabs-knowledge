// Roteiro de interações do M01 que precisam continuar funcionando (contrato de comportamento).
// Cada verificação roda em página nova e registra aprovado/reprovado com o motivo.
// Uso: node baseline/interactions.mjs [arquivoResultado.json]
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { chromium, clickNode, contentNodeCount, hoverNode, newPage, serveDist, settle } from './lib.mjs'

const expect = (cond, msg) => {
  if (!cond) throw new Error(msg)
}
const visible = async (page, id) => (await page.locator(`.react-flow__node[data-id="${id}"]`).count()) > 0
const panelTitle = (page) => page.locator('.detail-panel h2').innerText()
const crumbs = async (page) => (await page.locator('.crumbs').innerText()).replace(/\s+/g, ' ')
const go = async (page, ids) => {
  for (const id of ids) {
    await clickNode(page, id)
    await page.waitForTimeout(1500)
  }
}

const checks = [
  ['I01', 'Carrega sem erros de página nem de console', async (p, problems) => {
    expect(problems.length === 0, problems.join(' | '))
  }],
  ['I02', 'Visão inicial: núcleo + 5 grupos (6 nós) e minimapa visível', async (p) => {
    expect((await contentNodeCount(p)) === 6, `nós = ${await contentNodeCount(p)}`)
    expect((await p.locator('.minimap').count()) === 1, 'minimapa ausente')
  }],
  ['I03', 'Hover em grupo mostra tooltip com a descrição', async (p) => {
    await hoverNode(p, 'g-fisica')
    await p.waitForTimeout(500)
    const t = await p.locator('.node-tooltip').innerText()
    expect(/Regiões, zonas/.test(t), `tooltip: ${t}`)
  }],
  ['I04', 'Clique em grupo expande tecnologias, abre painel, atualiza trilha e endereço', async (p) => {
    await go(p, ['g-distribuicao'])
    expect(await visible(p, 'route53'), 'Route 53 não apareceu')
    expect((await panelTitle(p)) === 'Distribuição e acesso global', `painel: ${await panelTitle(p)}`)
    expect((await crumbs(p)).includes('Distribuição e acesso global'), 'trilha sem o grupo')
    expect((await p.evaluate(() => location.hash)) === '#g-distribuicao', 'hash incorreto')
  }],
  ['I05', 'Botão de recolher no grupo esconde as tecnologias', async (p) => {
    await go(p, ['g-distribuicao'])
    await p.locator('.react-flow__node[data-id="g-distribuicao"] .expand-badge').click()
    await p.waitForTimeout(1200)
    expect(!(await visible(p, 'route53')), 'Route 53 continua visível')
  }],
  ['I06', 'Caminho completo até o detalhamento: Delegação DNS (NS)', async (p) => {
    await go(p, ['g-distribuicao', 'route53', 'hosted-zones', 'public-hosted-zone', 'dns-delegation'])
    expect((await panelTitle(p)) === 'Delegação DNS (NS)', `painel: ${await panelTitle(p)}`)
    expect((await crumbs(p)).includes('…'), 'trilha longa não foi abreviada')
    expect((await p.locator('.detail-panel .practice.done').count()) === 1, 'bloco de lab realizado ausente')
  }],
  ['I07', 'Botão Voltar retorna à seleção anterior', async (p) => {
    await go(p, ['g-distribuicao', 'route53'])
    await p.getByRole('button', { name: 'Voltar ao nível anterior' }).click()
    await p.waitForTimeout(1200)
    expect((await panelTitle(p)) === 'Distribuição e acesso global', `painel: ${await panelTitle(p)}`)
  }],
  ['I08', 'Esc volta um nível', async (p) => {
    await go(p, ['g-distribuicao', 'route53'])
    await p.keyboard.press('Escape')
    await p.waitForTimeout(1200)
    expect((await panelTitle(p)) === 'Distribuição e acesso global', `painel: ${await panelTitle(p)}`)
  }],
  ['I09', 'Busca: botão abre, "anycast" encontra resultados, Enter seleciona', async (p) => {
    await p.locator('.search-btn').click()
    await p.keyboard.type('anycast')
    await p.waitForTimeout(400)
    const n = await p.locator('[cmdk-item]').count()
    expect(n >= 2, `resultados = ${n}`)
    await p.keyboard.press('Enter')
    await p.waitForTimeout(1500)
    expect((await panelTitle(p)) === 'AWS Global Accelerator', `painel: ${await panelTitle(p)}`)
  }],
  ['I10', 'Atalho Ctrl+K abre a busca', async (p) => {
    await p.keyboard.press('Control+k')
    await p.waitForTimeout(400)
    expect((await p.locator('[cmdk-input]').count()) === 1, 'busca não abriu')
  }],
  ['I11', 'Diagrama do painel abre ampliado e Esc fecha', async (p) => {
    await go(p, ['g-distribuicao', 'cloudfront'])
    await p.locator('.diagram-card').first().click()
    await p.waitForTimeout(600)
    expect((await p.locator('.modal').count()) === 1, 'modal não abriu')
    await p.keyboard.press('Escape')
    await p.waitForTimeout(600)
    expect((await p.locator('.modal').count()) === 0, 'modal não fechou')
  }],
  ['I12', 'Clique no rótulo de uma conexão explica a relação', async (p) => {
    await go(p, ['g-distribuicao', 'cloudfront'])
    await p.locator('.edge-label', { hasText: 'Alias' }).first().click()
    await p.waitForTimeout(500)
    const t = await p.locator('.edge-pop').innerText()
    expect(/registro Alias/.test(t), `popover: ${t.slice(0, 80)}`)
  }],
  ['I13', 'Selecionar CloudFront revela parceiros de relação (S3 e Edge Locations)', async (p) => {
    await go(p, ['g-distribuicao', 'cloudfront'])
    expect(await visible(p, 's3'), 'S3 não apareceu')
    expect(await visible(p, 'edge-locations'), 'Edge Locations não apareceu')
  }],
  ['I14', 'Status "Dominado" atualiza o contador e persiste após recarregar', async (p) => {
    await go(p, ['g-distribuicao', 'route53'])
    await p.locator('.mastery-opt.mastered').click()
    await p.waitForTimeout(300)
    expect((await p.locator('.rail-progress span').innerText()) === '1', 'contador não foi para 1')
    await p.reload({ waitUntil: 'networkidle' })
    await settle(p, 1500)
    expect((await p.locator('.rail-progress span').innerText()) === '1', 'progresso não persistiu')
  }],
  ['I15', 'Link direto #cloudfront abre o painel do CloudFront', async (p, _pr, url) => {
    await p.goto(`${url}#cloudfront`, { waitUntil: 'networkidle' })
    await settle(p, 1800)
    expect((await panelTitle(p)) === 'Amazon CloudFront', `painel: ${await panelTitle(p)}`)
  }],
  ['I16', 'Legenda oculta e mostra um grupo', async (p) => {
    const chip = p.locator('.gchip', { hasText: 'Conectividade' })
    await chip.click()
    await p.waitForTimeout(1000)
    expect(!(await visible(p, 'g-conectividade')), 'grupo continua visível')
    await chip.click()
    await p.waitForTimeout(1000)
    expect(await visible(p, 'g-conectividade'), 'grupo não voltou')
  }],
  ['I17', 'Expandir tudo mostra as tecnologias; Recolher volta à visão inicial', async (p) => {
    await p.getByRole('button', { name: 'Expandir', exact: true }).click()
    await p.waitForTimeout(1500)
    const all = await contentNodeCount(p)
    expect(all > 60, `nós após expandir = ${all}`)
    await p.getByRole('button', { name: 'Recolher', exact: true }).click()
    await p.waitForTimeout(1500)
    expect((await contentNodeCount(p)) === 6, `nós após recolher = ${await contentNodeCount(p)}`)
  }],
  ['I18', 'Contrastes: aparecem ao focar Route 53 e somem ao desligar', async (p) => {
    await go(p, ['g-distribuicao', 'route53'])
    const n1 = await p.locator('.react-flow__edge[data-id*="__contrast__"]').count()
    expect(n1 >= 1, `contrastes visíveis = ${n1}`)
    await p.locator('.tool', { hasText: 'Contrastes' }).click()
    await p.waitForTimeout(500)
    const n2 = await p.locator('.react-flow__edge[data-id*="__contrast__"]').count()
    expect(n2 === 0, `contrastes após desligar = ${n2}`)
  }],
  ['I19', 'Controles de zoom alteram a escala do mapa', async (p) => {
    const before = await p.locator('.react-flow__viewport').getAttribute('style')
    await p.getByRole('button', { name: 'Aproximar' }).click()
    await p.waitForTimeout(500)
    const after = await p.locator('.react-flow__viewport').getAttribute('style')
    expect(before !== after, 'viewport não mudou')
  }],
  ['I20', 'Fechar o painel (X) remove a seleção', async (p) => {
    await go(p, ['g-distribuicao'])
    await p.getByRole('button', { name: 'Fechar painel' }).click()
    await p.waitForTimeout(800)
    expect((await p.locator('.detail-panel').count()) === 0, 'painel continua aberto')
  }],
]

const out = process.argv[2]
const server = await serveDist()
const browser = await chromium.launch()
const results = []
for (const [id, desc, fn] of checks) {
  const { context, page, problems } = await newPage(browser)
  const t0 = Date.now()
  try {
    await page.goto(server.url, { waitUntil: 'networkidle' })
    await settle(page, 1800)
    await fn(page, problems, server.url)
    results.push({ id, desc, ok: true, ms: Date.now() - t0 })
    console.log(`PASS ${id} ${desc}`)
  } catch (e) {
    results.push({ id, desc, ok: false, erro: String(e.message ?? e).split('\n')[0], ms: Date.now() - t0 })
    console.log(`FAIL ${id} ${desc} — ${String(e.message ?? e).split('\n')[0]}`)
  }
  await context.close()
}
await browser.close()
server.close()
const passed = results.filter((r) => r.ok).length
console.log(`\n${passed}/${results.length} verificações aprovadas`)
if (out) {
  // cria a pasta de destino (ex.: tests/output/) antes de gravar o resultado
  mkdirSync(dirname(resolve(out)), { recursive: true })
  writeFileSync(out, JSON.stringify({ executedAt: new Date().toISOString(), dist: process.env.NEXLABS_DIST ?? 'dist', results }, null, 2))
}
process.exit(passed === results.length ? 0 : 1)
