// Onda 2: migração das 95 chaves legadas do M01, repetição, duas abas e rollback seguido de republicação, no Chromium.
// O build antigo e o novo são servidos na MESMA origem, alternando a pasta, como num deploy.
// Uso (da raiz): npm run build && node tests/progress/browser/migracao.mjs [saida.json]
//   NEXLABS_OLD_DIST=<pasta>: build "antigo" (padrão tests/baseline/build-publicado; use o da produção atual se houver)
//   NEXLABS_NEW_DIST=<pasta>: build novo (padrão dist/)
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, settle } from '../../baseline/lib.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const DIR = {
  old: resolve(process.env.NEXLABS_OLD_DIST ?? join(ROOT, 'tests/baseline/build-publicado')),
  new: resolve(process.env.NEXLABS_NEW_DIST ?? join(ROOT, 'dist')),
}
const V1 = 'nexlabs.progress.v1'
const V2 = 'nexlabs.progress.v2'
const legacy = JSON.parse(readFileSync(join(ROOT, 'knowledge/modules/m01-infra-global/legacy-ids.json'), 'utf8')).entries
const seed = Object.fromEntries(legacy.map((e, i) => [e.legacyKey, i % 3 === 0 ? 'mastered' : 'learning']))
const count = (o, s) => Object.values(o).filter((v) => v === s).length

let serving = 'old'
const server = createServer((_req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
  res.end(readFileSync(join(DIR[serving], 'index.html')))
})
await new Promise((ok) => server.listen(4394, ok))
const url = 'http://localhost:4394/'

const browser = await chromium.launch()
const results = []
const step = async (name, fn) => {
  try {
    const info = await fn()
    results.push({ name, ok: true, ...(info ? { info } : {}) })
  } catch (e) {
    results.push({ name, ok: false, error: e.message.slice(0, 600) })
  }
}

const problems = []
const context = await browser.newContext({ viewport: { width: 1600, height: 950 }, reducedMotion: 'reduce', locale: 'pt-BR' })
async function open(build, id) {
  serving = build
  const page = await context.newPage()
  page.on('pageerror', (e) => problems.push(`${build}: ${e.message}`))
  await page.goto(`${url}?t=${Math.random()}#${id}`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.rail-progress', { timeout: 8000 })
  await settle(page, 700)
  return page
}
const read = (page, key) => page.evaluate((k) => localStorage.getItem(k), key)
const tip = (page) => page.locator('.rail-progress').getAttribute('data-tip')
const entries = async (page) => JSON.parse(await read(page, V2)).entries
const set = async (page, status) => {
  await page.locator(`.mastery-opt.${status}`).click()
  await page.waitForTimeout(400)
}
const active = async (page) => (await page.locator('.mastery-opt.on').getAttribute('class')).split(' ').find((c) => ['new', 'learning', 'mastered'].includes(c))
const statusOf = async (build, id) => {
  const page = await open(build, id)
  const s = await active(page)
  await page.close()
  return s
}

const v1Text = JSON.stringify(seed)
let tipBefore
await step(`semente: ${legacy.length} chaves legadas na v1, abertas pelo build antigo`, async () => {
  assert.equal(legacy.length, 95)
  const page = await open('old', 'route53')
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [V1, v1Text])
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('.rail-progress')
  tipBefore = await tip(page)
  await page.close()
  return { v1: { mastered: count(seed, 'mastered'), learning: count(seed, 'learning') }, contador: tipBefore }
})

let firstV2
await step('migração: 95 chaves na v2 sem perda, v1 byte a byte intacta', async () => {
  const page = await open('new', 'route53')
  firstV2 = await read(page, V2)
  assert.equal(await read(page, V1), v1Text, 'v1 mudou')
  const v2 = JSON.parse(firstV2)
  const migrated = Object.values(v2.entries)
  assert.equal(migrated.length, 95, `entradas na v2: ${migrated.length}`)
  assert.equal(Object.keys(v2.unmapped ?? {}).length, 0, 'há chaves sem destino')
  const byStatus = (s) => migrated.filter((v) => (v.status ?? v) === s).length
  assert.deepEqual([byStatus('mastered'), byStatus('learning')], [count(seed, 'mastered'), count(seed, 'learning')])
  const contador = await tip(page)
  assert.equal(contador, tipBefore, 'o contador mudou na migração')
  await page.close()
  return { entradas: migrated.length, contador }
})

await step('repetição: três recargas não alteram a v2 nem a v1', async () => {
  const page = await open('new', 'route53')
  for (let i = 0; i < 3; i++) {
    await page.reload({ waitUntil: 'networkidle' })
    await page.waitForSelector('.rail-progress')
  }
  assert.equal(await read(page, V2), firstV2, 'a v2 mudou em recargas sem operação')
  assert.equal(await read(page, V1), v1Text)
  await page.close()
})

await step('duas abas novas: cada uma grava uma chave e nenhuma apaga a da outra', async () => {
  const a = await open('new', 'route53')
  const b = await open('new', 'cloudfront')
  const prior = await entries(a)
  await set(a, 'new')
  await set(b, 'new')
  await a.close()
  await b.close()
  assert.deepEqual([await statusOf('new', 'route53'), await statusOf('new', 'cloudfront')], ['new', 'new'])
  const page = await open('new', 'route53')
  const after = await entries(page)
  const changed = Object.keys({ ...prior, ...after }).filter((k) => JSON.stringify(prior[k]) !== JSON.stringify(after[k]))
  assert.equal(changed.length, 2, `mudaram: ${changed.join(', ')}`)
  await page.close()
})

await step('aba antiga e aba nova abertas juntas: as duas escritas sobrevivem no build novo', async () => {
  assert.equal(seed.wavelength, 'learning', 'o caso precisa partir de um valor diferente do que será gravado')
  const oldTab = await open('old', 'wavelength')
  const newTab = await open('new', 'route53')
  await set(newTab, 'mastered')
  await set(oldTab, 'mastered') // a aba antiga só conhece a v1
  await oldTab.close()
  await newTab.close()
  const got = [await statusOf('new', 'route53'), await statusOf('new', 'wavelength')]
  assert.deepEqual(got, ['mastered', 'mastered'])
})

let beforeRollback
await step('rollback: o build antigo abre e lê só a v1; a v2 fica guardada', async () => {
  const prep = await open('new', 'cloudfront')
  await set(prep, 'mastered') // progresso feito só no v2
  beforeRollback = await read(prep, V2)
  await prep.close()
  const page = await open('old', 'cloudfront')
  assert.equal(await read(page, V2), beforeRollback, 'o build antigo mexeu na v2')
  const seen = await active(page)
  await page.close()
  return { statusNoAntigo: seen, statusNoNovo: 'mastered' }
})

await step('republicação: mudança feita durante o rollback entra, progresso do v2 permanece', async () => {
  assert.equal(seed['us-east-1'], 'learning')
  const old = await open('old', 'us-east-1')
  await set(old, 'new')
  await set(old, 'mastered')
  await old.close()
  assert.equal(await statusOf('new', 'us-east-1'), 'mastered', 'a mudança feita no antigo não entrou')
  assert.equal(await statusOf('new', 'cloudfront'), 'mastered', 'o progresso só do v2 se perdeu')
  assert.equal(await statusOf('new', 'route53'), 'mastered')
})

await step('redução feita durante um rollback: registrar o que o build novo faz com ela', async () => {
  assert.equal(seed['sa-east-1'], 'learning', 'o caso precisa partir de um status que possa ser reduzido')
  const old = await open('old', 'sa-east-1')
  await set(old, 'new')
  await old.close()
  const page = await open('new', 'sa-east-1')
  const info = { noAntigo: 'new', noNovo: await active(page), avisos: (await page.locator('body').innerText()).match(/[^\n]*(reduç|reduz|mantid|retid)[^\n]*/gi)?.slice(0, 3) ?? [] }
  await page.close()
  return info
})

await step('sem erros de página', async () => assert.deepEqual(problems, []))

await browser.close()
server.close()
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(results, null, 2) + '\n')
for (const r of results) console.log(`${r.ok ? 'ok   ' : 'FALHA'} ${r.name}${r.info ? `  ${JSON.stringify(r.info)}` : ''}${r.error ? `\n       ${r.error}` : ''}`)
process.exit(results.every((r) => r.ok) ? 0 : 1)
