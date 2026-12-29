// Verificação no navegador da fundação multiuniverso (Missão 134.1). Uso (de tests/): node multiuniverso/check.mjs
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { chromium, clickNode, contentNodeCount, newPage, ROOT, settle } from '../baseline/lib.mjs'
import { serve } from './serve.mjs'

// evidências: a pasta vem do run.mjs; sozinho, o script cria uma nova e exclusiva
const out = process.env.MU_OUT ?? join(ROOT, 'tests/output/multiuniverso', `check-${new Date().toISOString().replace(/[:.]/g, '-')}`)
if (!process.env.MU_OUT) {
  mkdirSync(dirname(out), { recursive: true })
  mkdirSync(out) // falha se já existir
}
assert.ok(!existsSync(join(out, 'check.json')), `${out} já tem evidências`)

const PUBLISHED = join(ROOT, 'dist')
const MULTI = join(ROOT, 'tests/output/dist-multi')
const BASE = join(ROOT, 'tests/output/dist-base')
const browser = await chromium.launch()
const results = []

async function check(name, dir, fn) {
  let server, p
  try {
    server = await serve(dir)
    p = await newPage(browser)
    await fn(p.page, server)
    assert.deepEqual(p.problems, [], p.problems.join(' | '))
    results.push({ name, ok: true })
    console.log(`PASS ${name}`)
  } catch (e) {
    const erro = String(e.message).split('\n').slice(0, 6).join(' ')
    results.push({ name, ok: false, erro })
    console.log(`FAIL ${name} — ${erro}`)
  } finally {
    await p?.context.close()
    await server?.close()
  }
}

const open = async (page, url) => {
  await page.goto('about:blank')
  await page.goto(url, { waitUntil: 'networkidle' })
  await settle(page, 1800)
}
const title = (page) => page.locator('.root-title').innerText()
const panel = (page) => page.locator('.detail-panel h2').innerText()
const counter = (page) => page.locator('.rail-progress span').innerText()
const status = (page) => page.locator('.mastery-opt[aria-checked="true"]').getAttribute('class')
const selector = (page) => page.getByRole('button', { name: 'Universos e módulos' }).click()
const switchTo = async (page, key) => {
  await selector(page)
  await page.locator(`[data-module="${key}"]`).click()
  await settle(page, 1800)
}
const keys = (page) => page.locator('[data-module]').evaluateAll((els) => els.map((e) => e.dataset.module))

await check('publicado: 6 universos, só o M01 abre; Esc fecha o seletor sem mexer no mapa', PUBLISHED, async (p, s) => {
  await open(p, s.url)
  await clickNode(p, 'g-distribuicao')
  await p.waitForTimeout(1500)
  await selector(p)
  assert.equal(await p.locator('[data-universe]').count(), 6)
  assert.deepEqual(await keys(p), ['m01'])
  assert.ok(!(await p.locator('.universes').innerText()).includes('(teste)'))
  await p.screenshot({ path: join(out, 'publicado-seletor.png') })
  await p.keyboard.press('Escape')
  await p.waitForTimeout(600)
  assert.equal(await p.locator('.universes').count(), 0)
  assert.equal(await panel(p), 'Distribuição e acesso global')
})

for (const suffix of ['?m=d01', '?m=d02', '?m=d02#demo:bolo', '?m=d02#d02/root']) {
  await check(`publicado: ${suffix} abre o M01, sem nada fictício`, PUBLISHED, async (p, s) => {
    await open(p, s.url + suffix)
    assert.equal(await title(p), 'Infraestrutura Global')
    assert.equal(await contentNodeCount(p), 6)
    assert.equal(await p.locator('.detail-panel').count(), 0)
    assert.equal(await p.locator('[data-id^="demo:"], [data-id^="d02/"], [data-id^="d01/"]').count(), 0)
    await selector(p)
    assert.deepEqual(await keys(p), ['m01'])
    for (const word of ['Confeitaria', 'Cozinha']) assert.ok(!(await p.content()).includes(word), word)
    if (suffix === '?m=d02') await p.screenshot({ path: join(out, 'publicado-m-d02.png') })
  })
}

await check('teste: 8 universos e 3 módulos; d01 e d02 abrem pelo seletor; volta ao M01', MULTI, async (p, s) => {
  await open(p, s.url)
  await selector(p)
  assert.equal(await p.locator('[data-universe]').count(), 8)
  assert.deepEqual((await keys(p)).sort(), ['d01', 'd02', 'm01'])
  await p.screenshot({ path: join(out, 'teste-seletor.png') })
  await p.keyboard.press('Escape')
  for (const [key, name] of [['d01', 'Cozinha de teste'], ['d02', 'Confeitaria de teste']]) {
    await switchTo(p, key)
    assert.equal(await title(p), name)
    assert.ok(p.url().endsWith(`?m=${key}`), p.url())
    await p.screenshot({ path: join(out, `teste-${key}.png`) })
  }
  await switchTo(p, 'm01')
  assert.equal(await title(p), 'Infraestrutura Global')
  assert.ok(!p.url().includes('?'), p.url())
  assert.equal(await contentNodeCount(p), 6)
})

// o rótulo só aparece nas arestas do nó selecionado; por isso duas seleções
const RELATIONS = [
  ['demo:forno', 'serves-as', 'pode ser', 'rgb(103, 232, 249)'],
  ['demo:forno', 'points-to', 'aponta para', 'rgb(165, 180, 252)'],
  ['demo:forno-eletrico', 'evolved-from', 'evoluiu de', 'rgb(216, 180, 254)'],
]
for (const [node, verb, label, color] of RELATIONS) {
  await check(`teste: ${verb} tem linha, cor, rótulo e explicação`, MULTI, async (p, s) => {
    await open(p, `${s.url}?m=d01#${node}`)
    const path = p.locator(`.react-flow__edge[data-id*="__${verb}__"] path.react-flow__edge-path`)
    assert.equal(await path.count(), 1, 'aresta')
    assert.equal(await path.evaluate((el) => getComputedStyle(el).stroke), color, 'cor da linha')
    await p.locator('.edge-label', { hasText: label }).first().dispatchEvent('click')
    await p.waitForTimeout(500)
    const chip = p.locator('.edge-pop .edge-verb', { hasText: label })
    assert.equal(await chip.evaluate((el) => getComputedStyle(el).color), color, 'cor no quadro')
    await p.screenshot({ path: join(out, `teste-${verb}.png`) })
  })
}

await check('teste: progresso independente por módulo (mesma entidade em d01 e d02) e persistente', MULTI, async (p, s) => {
  const mark = async (value) => {
    await p.locator(`.mastery-opt.${value}`).click()
    await p.waitForTimeout(300)
  }
  await open(p, `${s.url}?m=d02#demo:forno`)
  assert.equal(await counter(p), '0')
  await mark('mastered')
  assert.equal(await counter(p), '1')
  await open(p, `${s.url}?m=d01#demo:forno`)
  assert.match(await status(p), /\bnew\b/)
  await mark('learning')
  assert.equal(await counter(p), '0')
  await open(p, `${s.url}#route53`)
  assert.equal(await counter(p), '0')
  await mark('mastered')
  const expected = [
    ['?m=d02#demo:forno', 'mastered', '1'],
    ['?m=d01#demo:forno', 'learning', '0'],
    ['#route53', 'mastered', '1'],
  ]
  for (const [url, value, count] of expected) {
    await open(p, s.url + url)
    await p.reload({ waitUntil: 'networkidle' })
    await settle(p, 1800)
    assert.match(await status(p), new RegExp(`\\b${value}\\b`), url)
    assert.equal(await counter(p), count, url)
  }
  writeFileSync(join(out, 'progresso-por-modulo.json'), await p.evaluate(() => localStorage.getItem('nexlabs.progress.v2')))
})

await check('progresso do M01: controle negativo (armazenamento vazio mostra 0)', PUBLISHED, async (p, s) => {
  await open(p, `${s.url}#route53`)
  assert.equal(await counter(p), '0')
  assert.match(await status(p), /\bnew\b/)
})

await check('progresso do M01 gravado pelo build-base é preservado no build novo, na mesma origem', BASE, async (p, s) => {
  const dump = () => p.evaluate(() => ({ ...localStorage }))
  const button = () => p.getByRole('button', { name: 'Universos e módulos' }).count()
  await open(p, `${s.url}#route53`)
  assert.equal(await button(), 0, 'deveria ser o build-base')
  await p.locator('.mastery-opt.mastered').click()
  await p.waitForTimeout(500)
  await open(p, `${s.url}#cloudfront`)
  await p.locator('.mastery-opt.learning').click()
  await p.waitForTimeout(500)
  const before = await dump()
  const entries = JSON.parse(before['nexlabs.progress.v2']).entries
  assert.equal(Object.keys(entries).length, 2)
  s.use(PUBLISHED)
  await open(p, `${s.url}#route53`)
  assert.equal(await button(), 1, 'deveria ser o build novo')
  assert.match(await status(p), /\bmastered\b/)
  assert.equal(await counter(p), '1')
  await open(p, `${s.url}#cloudfront`)
  assert.match(await status(p), /\blearning\b/)
  assert.equal(await counter(p), '1')
  await open(p, `${s.url}#route53`)
  assert.match(await status(p), /\bmastered\b/)
  assert.equal(await counter(p), '1')
  const after = await dump()
  writeFileSync(join(out, 'progresso-base-para-novo.json'), JSON.stringify({ before, after }, null, 2))
  assert.deepEqual(Object.keys(after).sort(), Object.keys(before).sort())
  assert.deepEqual(JSON.parse(after['nexlabs.progress.v2']).entries, entries)
})

await browser.close()
writeFileSync(join(out, 'check.json'), JSON.stringify(results, null, 2))
const failed = results.filter((r) => !r.ok).length
console.log(`${results.length - failed}/${results.length} verificações aprovadas`)
process.exit(failed ? 1 : 0)
