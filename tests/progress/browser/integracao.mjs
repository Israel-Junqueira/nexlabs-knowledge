// 5.1b, etapa 3: progresso v2 ligado ao app, no Chromium. R3 (nenhuma gravação na v1, no build novo), R18 (parte funcional,
// o restante está em tests/baseline) e a parte funcional da R19 (D1–D6, D8, D9) contra o build publicado `a8cc54f`
// (tests/baseline/build-publicado). Não mede a R27, não usa Firefox nem WebKit.
// Uso (da raiz): node tests/progress/browser/integracao.mjs [saida.json]   (exige `npm run build`: usa dist/)
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, settle } from '../../baseline/lib.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const NEW = process.env.NEXLABS_NEW_DIST ? resolve(process.env.NEXLABS_NEW_DIST) : join(ROOT, 'dist')
const OLD = join(ROOT, 'tests/baseline/build-publicado')
const V1 = 'nexlabs.progress.v1'
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }

function serve(dir, port) {
  if (!existsSync(join(dir, 'index.html'))) throw new Error(`${dir}/index.html não existe`)
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url ?? '/').split('?')[0].split('#')[0])
    let file = join(dir, path === '/' ? 'index.html' : path)
    if (!file.startsWith(dir) || !existsSync(file) || statSync(file).isDirectory()) file = join(dir, 'index.html')
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' })
    createReadStream(file).pipe(res)
  })
  return new Promise((ok) => server.listen(port, () => ok({ url: `http://localhost:${port}/`, close: () => new Promise((r) => server.close(r)) })))
}

/** Roda antes de qualquer script da página: semeia a v1 uma vez por aba, instala o espião e as falhas de `Storage`. */
function init({ raw, hasRaw, failSet, failGet }) {
  const S = Storage.prototype
  const orig = { get: S.getItem, set: S.setItem, rem: S.removeItem, clr: S.clear }
  window.__orig = orig
  window.__ops = []
  if (orig.get.call(sessionStorage, '__seeded') === null) {
    orig.set.call(sessionStorage, '__seeded', '1')
    if (hasRaw) orig.set.call(localStorage, 'nexlabs.progress.v1', raw)
  }
  S.setItem = function (k, v) {
    if (this === localStorage) window.__ops.push(['set', String(k)])
    if (failSet && this === localStorage) throw new DOMException('cheio', 'QuotaExceededError')
    return orig.set.call(this, k, v)
  }
  S.removeItem = function (k) {
    if (this === localStorage) window.__ops.push(['remove', String(k)])
    return orig.rem.call(this, k)
  }
  S.clear = function () {
    if (this === localStorage) window.__ops.push(['clear', ''])
    return orig.clr.call(this)
  }
  S.getItem = function (k) {
    if (failGet && this === localStorage) throw new DOMException('bloqueado', 'SecurityError')
    return orig.get.call(this, k)
  }
}

async function context(browser, opts) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 }, deviceScaleFactor: 1, reducedMotion: 'reduce', locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' })
  await ctx.addInitScript(init, { raw: opts.raw ?? null, hasRaw: opts.raw !== undefined, failSet: !!opts.failSet, failGet: !!opts.failGet })
  return ctx
}

async function observe(page) {
  return page.evaluate((V1k) => {
    const q = (s) => document.querySelector(s)
    const node = q('.react-flow__node[data-id="route53"] .service-tile, .react-flow__node[data-id="route53"] .concept-node')
    let v1 = null
    try {
      v1 = window.__orig.get.call(localStorage, V1k)
    } catch (e) {
      v1 = `exceção: ${e.name}`
    }
    return {
      counter: q('.rail-progress span')?.textContent ?? null,
      tip: q('.rail-progress')?.getAttribute('data-tip') ?? null,
      on: [...document.querySelectorAll('.mastery-opt.on')].map((b) => b.className.replace(/\s+/g, ' ').trim()),
      nodeClass: node ? node.className.replace(/\s+/g, ' ').trim() : null,
      v1,
    }
  }, V1)
}

async function open(page, url) {
  try {
    await page.goto(`${url}#route53`, { waitUntil: 'networkidle' })
    await page.waitForSelector('.rail-progress', { timeout: 8000 })
    await settle(page, 1200)
    return true
  } catch {
    return false
  }
}

/** Um cenário: abre, observa, muda o status do Route 53 para "Estudando", observa, recarrega e observa. */
async function run(browser, url, opts) {
  const ctx = await context(browser, opts)
  const page = await ctx.newPage()
  const problems = []
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
  const out = { opened: await open(page, url), ops: [] }
  if (out.opened) {
    out.obs0 = await observe(page)
    out.ops.push(...(await page.evaluate(() => window.__ops)))
    const btn = page.locator('.mastery-opt.learning')
    if ((await btn.count()) > 0) {
      await btn.click()
      await page.waitForTimeout(400)
    }
    out.obs1 = await observe(page)
    out.ops.push(...(await page.evaluate(() => window.__ops)))
    await page.evaluate(() => (window.__ops.length = 0))
    await page.reload({ waitUntil: 'networkidle' })
    await page.waitForSelector('.rail-progress', { timeout: 8000 }).catch(() => {})
    await settle(page, 1200)
    out.obs2 = await observe(page)
    out.ops.push(...(await page.evaluate(() => window.__ops)))
  }
  out.problems = problems
  await ctx.close()
  return out
}

const v1Writes = (ops) => ops.filter(([op, key]) => key === V1 || op === 'clear')
const S1 = '{"route53":"mastered","cloudfront":"learning"}'
const CASES = [
  ['S0', 'armazenamento limpo', undefined],
  ['S1', 'v1 válida comum', S1],
  ['D1a', 'chave sem correspondência', '{"zzz":"mastered","route53":"learning"}'],
  ['D1b', 'nomes especiais', '{"__proto__":"mastered","constructor":"mastered","toString":"learning","route53":"learning"}'],
  ['D2a', 'valor "dominado"', '{"route53":"dominado"}'],
  ['D2b', 'valor 5', '{"route53":5}'],
  ['D2c', 'valor "new"', '{"route53":"new"}'],
  ['D3', 'v1 null', 'null'],
  ['D4', 'JSON inválido', '{quebrado'],
  ['D5a', 'array', '["mastered","learning"]'],
  ['D5b', 'número', '5'],
  ['D5c', 'texto', '"abc"'],
  ['D5d', 'booleano', 'true'],
  ['D5e', 'número não finito', '{"route53":"mastered","x":1e400}'],
]
const FAULTS = [
  ['D9w', 'gravação recusada (cota)', S1, { failSet: true }],
  ['D9r', 'leitura com exceção', S1, { failGet: true }],
]

const results = {}
const failures = []
const check = (id, cond, msg) => {
  if (!cond) failures.push(`${id}: ${msg}`)
}
const tip = (o) => o?.tip ?? null

const browser = await chromium.launch()
const sNew = await serve(NEW, 4391)
const sOld = await serve(OLD, 4392)
try {
  for (const [id, , raw, extra = {}] of [...CASES, ...FAULTS]) {
    const o = { raw, ...extra }
    const n = await run(browser, sNew.url, o)
    const a = await run(browser, sOld.url, o)
    results[id] = { new: n, old: a }
    // R3 no build novo, em todos os cenários: nenhuma gravação, remoção ou limpeza na v1; texto da v1 igual ao semeado
    check(id, n.opened, 'o build novo não abriu')
    check(id, v1Writes(n.ops).length === 0, `R3: gravação na v1 (${JSON.stringify(v1Writes(n.ops))})`)
    for (const k of ['obs0', 'obs1', 'obs2']) check(id, n[k] && n[k].v1 === (raw ?? null) || extra.failGet, `R3: v1 mudou em ${k}: ${n[k]?.v1}`)
    check(id, n.problems.length === 0, `erro de página no build novo: ${n.problems.join(' | ')}`)
    // R24 (do detector): o build `a8cc54f` grava na v1, e o espião precisa acusar isso quando ele grava
    if (id === 'S1') check(id, v1Writes(a.ops).length > 0, 'R24: o espião não acusou a gravação do build antigo na v1')
  }

  const R = (id) => results[id]
  // armazenamento limpo e v1 comum: comportamento funcional igual ao do build publicado (R18/R19)
  for (const id of ['S0', 'S1', 'D2a', 'D2b', 'D2c', 'D5b', 'D5c', 'D5d']) {
    for (const k of ['obs0', 'obs1']) check(id, tip(R(id).new[k]) === tip(R(id).old[k]) && R(id).new[k].counter === R(id).old[k].counter, `${k}: novo ${tip(R(id).new[k])}/${R(id).new[k].counter} ≠ antigo ${tip(R(id).old[k])}/${R(id).old[k].counter}`)
  }
  check('S0', tip(R('S0').new.obs0) === '0 dominados · 0 estudando' && tip(R('S0').new.obs1) === '0 dominados · 1 estudando' && tip(R('S0').new.obs2) === '0 dominados · 1 estudando', `S0 novo: ${tip(R('S0').new.obs0)} | ${tip(R('S0').new.obs1)} | ${tip(R('S0').new.obs2)}`)
  check('S1', tip(R('S1').new.obs0) === '1 dominados · 1 estudando' && tip(R('S1').new.obs1) === '0 dominados · 2 estudando' && tip(R('S1').new.obs2) === '0 dominados · 2 estudando', `S1 novo: ${tip(R('S1').new.obs0)} | ${tip(R('S1').new.obs1)} | ${tip(R('S1').new.obs2)}`)
  // diferenças declaradas (P24), build novo
  check('D1a', tip(R('D1a').new.obs0) === '0 dominados · 1 estudando', `D1a novo: ${tip(R('D1a').new.obs0)}`)
  check('D1a', tip(R('D1a').old.obs0) === '1 dominados · 1 estudando', `D1a antigo (P24: órfã contada): ${tip(R('D1a').old.obs0)}`)
  check('D1b', tip(R('D1b').new.obs0) === '0 dominados · 1 estudando', `D1b novo: ${tip(R('D1b').new.obs0)}`)
  for (const id of ['D2a', 'D2b', 'D2c']) check(id, !/mastered|learning/.test(R(id).new.obs0.nodeClass ?? '') && JSON.stringify(R(id).new.obs0.on) === '["mastery-opt new on"]', `${id} novo marcou o nó ou o painel: ${R(id).new.obs0.nodeClass} ${R(id).new.obs0.on}`)
  check('D3', R('D3').old.opened === false, 'D3 antigo (P24: o app não abre): abriu')
  check('D3', tip(R('D3').new.obs0) === '0 dominados · 0 estudando', `D3 novo: ${tip(R('D3').new.obs0)}`)
  check('D4', R('D4').old.obs0?.v1 === '{}' || R('D4').old.obs2?.v1 === '{}', `D4 antigo (P24: grava {}): ${R('D4').old.obs0?.v1} / ${R('D4').old.obs2?.v1}`)
  check('D4', tip(R('D4').new.obs0) === '0 dominados · 0 estudando', `D4 novo: ${tip(R('D4').new.obs0)}`)
  check('D5a', tip(R('D5a').old.obs0) === '1 dominados · 1 estudando', `D5a antigo (P24: array contado): ${tip(R('D5a').old.obs0)}`)
  check('D5a', tip(R('D5a').new.obs0) === '0 dominados · 0 estudando', `D5a novo: ${tip(R('D5a').new.obs0)}`)
  check('D5e', tip(R('D5e').new.obs0) === '0 dominados · 0 estudando', `D5e novo: ${tip(R('D5e').new.obs0)}`)
  // D6: o antigo grava a v1 na primeira abertura e a cada mudança; o novo nunca (já conferido em cada cenário)
  check('D6', v1Writes(R('S0').old.ops).length > 0, 'D6 antigo: sem gravação na v1')
  // D9: falhas de armazenamento
  check('D9w', tip(R('D9w').new.obs0) === '1 dominados · 1 estudando' && tip(R('D9w').new.obs1) === '0 dominados · 2 estudando', `D9w novo, em memória: ${tip(R('D9w').new.obs0)} | ${tip(R('D9w').new.obs1)}`)
  check('D9r', tip(R('D9r').new.obs0) === '0 dominados · 0 estudando', `D9r novo: ${tip(R('D9r').new.obs0)}`)

  // D8: o armazenamento do build novo (v1 intacta e v2) aberto no build antigo, na mesma origem
  const d8 = await serve(NEW, 4393)
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 }, reducedMotion: 'reduce', locale: 'pt-BR' })
  await ctx.addInitScript(init, { raw: '{"cloudfront":"learning"}', hasRaw: true, failSet: false, failGet: false })
  const p1 = await ctx.newPage()
  await open(p1, d8.url)
  await p1.locator('.mastery-opt.mastered').click()
  await p1.waitForTimeout(400)
  const afterNew = await observe(p1)
  const keys = await p1.evaluate(() => Object.keys(localStorage).sort())
  await p1.close()
  await d8.close()
  const d8old = await serve(OLD, 4393)
  const p2 = await ctx.newPage()
  await ctx.clearCookies()
  const opened = await open(p2, d8old.url)
  const seenOld = opened ? await observe(p2) : null
  results.D8 = { afterNew, keys, seenOld }
  check('D8', afterNew.v1 === '{"cloudfront":"learning"}' && keys.includes('nexlabs.progress.v2') && tip(afterNew) === '1 dominados · 1 estudando', `D8 novo: ${tip(afterNew)} v1=${afterNew.v1} chaves=${keys}`)
  check('D8', opened && seenOld.tip === '0 dominados · 1 estudando', `D8 antigo (só a v1): ${seenOld?.tip}`)
  await ctx.close()
  await d8old.close()
} finally {
  await browser.close()
  await sNew.close()
  await sOld.close()
}

const out = process.argv[2] ?? join(ROOT, 'tests/output/integracao.json')
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, JSON.stringify({ results, failures }, null, 2))
for (const [id, r] of Object.entries(results)) if (r.new) console.log(`${id.padEnd(4)} novo: ${tip(r.new.obs0)} → ${tip(r.new.obs1)} → ${tip(r.new.obs2)} | antigo: ${r.old.opened ? `${tip(r.old.obs0)} → ${tip(r.old.obs1)}` : 'não abriu'}`)
console.log(failures.length ? `\nFALHAS (${failures.length}):\n- ${failures.join('\n- ')}` : '\nR3, R18 e R19 (parte funcional): tudo conforme')
process.exit(failures.length ? 1 : 0)
