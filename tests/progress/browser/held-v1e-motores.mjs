// A3.5.1b, I8 (Rodada 2 da Onda 2): validação da família `held-v1e.` em navegador REAL, num motor por execução
// (Chromium, Firefox ou WebKit; Dec-198, Dec-201 (1) e (3); plano, seção 14.67, etapa I8).
//
// NÃO É A MEDIÇÃO DA R27 (Dec-198 (8)(d), Dec-201 (2)): não usa o lançador em modo `medir`, a base de medições, os módulos
// congelados de `tests/progress/r27/` nem os 31 textos oficiais; usa perfil exclusivo próprio, diretório de evidências próprio
// e rotulagem própria. Não altera nenhum requisito funcional de módulo congelado.
//
// FASE A (nomes): para cada grupo de textos, grava a chave `held-v1e.` + codificação do texto com valor vazio, e confere a
//   enumeração (`length`/`key(i)`) e `getItem` em três momentos: L1 (mesmo contexto, logo depois de gravar), L2 (depois de
//   recarregar a página) e L3 (depois de FECHAR e REABRIR o contexto persistente, com o mesmo perfil). Classifica, sem decidir
//   nada: nome alterado (nome da família enumerado que não foi gravado), nome alterado com valor (esperado que não aparece na
//   enumeração mas `getItem` devolve valor), ausência silenciosa (esperado sem exceção na gravação, não enumerado e sem valor),
//   valor inesperado, nomes repetidos, e exceção na gravação (cota).
// FASE B (produto): o app real (dist/) é semeado no limite da numeração com uma v1 de cada tipo de texto; a carga grava a cópia
//   `held-v1e.`; confere o conjunto de chaves contra o oráculo (lógica pura de `src/progress/`), fecha e reabre o contexto e
//   confere que os nomes continuam exatos, que a carga seguinte NÃO grava a chave de novo e que nenhum aviso de falha aparece.
// CONTROLES (em cada execução, no navegador): uma ausência plantada e um nome extra plantado precisam ser acusados pelo
//   comparador, com contagem exata; sem isso a execução reprova. Há também uma autoverificação do comparador em Node.
//
// Uso (da raiz, Node 24, depois de `npm run build` para a fase B):
//   node tests/progress/browser/held-v1e-motores.mjs --engine chromium|firefox|webkit --out <pasta> [--run N] [--quick]
// Saída: 0 = tudo conforme; 1 = divergência real (evidências gravadas; nada é classificado como resolvido ou não);
//        2 = falha de infraestrutura (motor não sobe, etc.). O Firefox no Windows pode exigir
//        PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 (falta msvcp140_1.dll); o script só o define, no próprio processo, se
//        o lançamento normal falhar por requisito do sistema, e registra isso na evidência.
import { createHash } from 'node:crypto'
import { appendFileSync, createReadStream, existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { load } from '../../../src/progress/session.ts'
import { canonical } from '../../../src/progress/json.ts'
import { LIMIT, PREFIX_HELD_V1E } from '../../../src/progress/classify.ts'
import { encodeHeldName } from '../../../src/progress/held-name.ts'
import { m01, memStorage, v2 } from '../unit/helpers.mjs'

const require = createRequire(import.meta.url)
const pw = require('playwright')
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')

// ---------------------------------------------------------------------------------------------- argumentos
const args = process.argv.slice(2)
const opt = (name, def = null) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : def
}
const ENGINE = opt('engine')
const OUT = opt('out') ? resolve(opt('out')) : null
const RUN = opt('run', '1')
const QUICK = args.includes('--quick')
const DIST = process.env.NEXLABS_NEW_DIST ? resolve(process.env.NEXLABS_NEW_DIST) : join(ROOT, 'dist')
if (!['chromium', 'firefox', 'webkit'].includes(ENGINE) || !OUT) {
  console.error('uso: node held-v1e-motores.mjs --engine chromium|firefox|webkit --out <pasta> [--run N] [--quick]')
  process.exit(2)
}
mkdirSync(OUT, { recursive: true })
const LOG = join(OUT, 'log.txt')
writeFileSync(LOG, '')
const log = (...a) => {
  const line = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')
  console.log(line)
  appendFileSync(LOG, line + '\n')
}
const sha = (s) => createHash('sha256').update(s).digest('hex')

// ---------------------------------------------------------------------------------------------- oráculo do nome
/** Codificação escrita de outro modo que a do produto (Dec-198 (4)): o teste a compara com a do produto antes de usá-la. */
function oracleEncode(text) {
  let out = ''
  for (let i = 0; i < text.length; i++) {
    const u = text.charCodeAt(i)
    out += u >= 0x20 && u <= 0x7e && u !== 0x5c ? text.charAt(i) : '\\u' + u.toString(16).padStart(4, '0')
  }
  return out
}
const nameOf = (text) => PREFIX_HELD_V1E + encodeHeldName(text)

// ---------------------------------------------------------------------------------------------- catálogo de textos
const c = (u) => String.fromCodePoint(u)
const mid = (u) => `a${c(u)}b`
const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i)

/** Grupos de textos. Cada texto vira a chave `nameOf(texto)`. As unidades isoladas cobrem as 65.536, em 8 blocos (cota). */
function buildGroups() {
  const groups = []
  const blocks = QUICK ? 1 : 8
  for (let b = 0; b < blocks; b++) {
    groups.push({ id: `unidades-${b}`, texts: range(b * 8192, (b + 1) * 8192).map((u) => String.fromCharCode(u)) })
  }
  const validPairs = []
  for (let hi = 0xd800; hi <= 0xdbff; hi += 16) for (let lo = 0xdc00; lo <= 0xdfff; lo += 64) validPairs.push(String.fromCharCode(hi, lo))
  validPairs.push('\ud800\udc00', '\udbff\udfff', c(0x1f600), c(0x10ffff))
  groups.push({ id: 'pares-validos', texts: [...new Set(validPairs)] })
  groups.push({
    id: 'pares-invalidos-e-isolados',
    texts: [
      '\ud800', '\udc00', '\udc00\ud800', 'a\ud800', '\ud800a', 'a\udc00', '\udc00a', '\ud800\ud800', '\udc00\udc00', '\ud800\udc00\udc00',
      '\ud800\ud800\udc00', 'a\ud800b', 'a\udc00b', '\udbff', '\udfff', '\udbff\udbff', '\udfff\udfff', '\ud83d', '\ude00', '\ude00\ud83d',
      '\ud800\u0041', '\u0041\udc00', '\ud800 ', ' \udc00', 'x\ud800\udc00y\ud800', 'x\udc00\ud800y',
    ],
  })
  groups.push({
    id: 'barra-e-escapes-literais',
    texts: [
      '\\', '\\\\', '\\u0041', '\\u00e9', 'a\\u', '\\u12', '\\uD800', '\\ud800\\udc00', 'é\\u00e9', '\\u005c', '\\u', 'a\\b', 'a/b\\c',
      PREFIX_HELD_V1E, PREFIX_HELD_V1E + PREFIX_HELD_V1E, 'nexlabs.progress.v2.held-v1.x', 'held-v1e.', 'held-v1e.\\u0041',
    ],
  })
  groups.push({
    id: 'basicos-e-controles',
    texts: [
      '', ' ', '   a  b   c   ', 'a"b"c\'d', 'a.b..c...', 'abc', 'ABC', '{"route53":"mastered","cloudfront":"learning","vpc":"mastered"}',
      c(0xe9), 'e' + c(0x301), '日本語中文한국어', 'مرحبا', 'שלום', mid(0x200d), mid(0xfeff), mid(0xfffd), mid(0xffff), mid(0xfffe),
      `a${c(0x2028)}b${c(0x2029)}c`, c(0xa0), mid(0x0), 'a\u0000', 'a\u0000b', mid(0x1), mid(0x9), 'a\nb\rc\r\nd', mid(0x7f), mid(0x85),
      [0x1f468, 0x200d, 0x1f469, 0x200d, 0x1f467, 0x200d, 0x1f466].map(c).join(''), mid(0x7e), mid(0x20), mid(0x1f),
    ],
  })
  // textos longos: um grupo para cada, por causa da cota (o nome conta na cota). O tamanho do NOME fica entre n e 6n.
  groups.push({ id: 'longo-ascii-1Mi', texts: ['a'.repeat(QUICK ? 4096 : 1048576)] })
  groups.push({ id: 'longo-nao-ascii-64Ki', texts: [c(0xe9).repeat(QUICK ? 1024 : 65536)] })
  const pool = ['\ud800', '\udc00', c(0x1f600), '\\', 'é', '\u0000', 'a', c(0xffff)]
  groups.push({ id: 'longo-misto-96Ki', texts: [Array.from({ length: QUICK ? 1024 : 98304 }, (_, i) => pool[i % pool.length]).join('')] })
  return groups
}

// ---------------------------------------------------------------------------------------------- comparador (puro)
/**
 * @param {{name:string, text:string, wrote:boolean}[]} expected  o que foi pedido e se a gravação terminou sem exceção
 * @param {string[]} enumerated  todos os nomes vistos por `key(i)`
 * @param {(string|null)[]} values  `getItem` de cada esperado (na ordem de `expected`)
 */
export function compareNames(expected, enumerated, values, prefix = PREFIX_HELD_V1E) {
  const family = enumerated.filter((n) => n.startsWith(prefix))
  const seen = new Map()
  for (const n of family) seen.set(n, (seen.get(n) ?? 0) + 1)
  const wrote = new Set(expected.filter((e) => e.wrote).map((e) => e.name))
  const altered = []
  for (const n of seen.keys()) if (!wrote.has(n)) altered.push(n)
  const alteredWithValue = []
  const silentAbsence = []
  const unexpectedValue = []
  expected.forEach((e, i) => {
    if (!e.wrote) return
    const v = values[i]
    if (!seen.has(e.name)) {
      if (v !== null && v !== undefined) alteredWithValue.push(e.name)
      else silentAbsence.push(e.name)
    } else if (v !== '') unexpectedValue.push(e.name)
  })
  const repeated = [...seen.entries()].filter(([, k]) => k > 1).map(([n]) => n)
  const outside = enumerated.filter((n) => !n.startsWith(prefix))
  const sample = (a) => a.slice(0, 20).map((n) => (n.length > 200 ? n.slice(0, 200) + `…(${n.length})` : n))
  return {
    esperados: wrote.size,
    enumeradosDaFamilia: family.length,
    nomeAlterado: altered.length,
    nomeAlteradoComValor: alteredWithValue.length,
    ausenciaSilenciosa: silentAbsence.length,
    valorInesperado: unexpectedValue.length,
    repetidos: repeated.length,
    foraDaFamilia: outside.length,
    amostras: {
      nomeAlterado: sample(altered), nomeAlteradoComValor: sample(alteredWithValue), ausenciaSilenciosa: sample(silentAbsence),
      valorInesperado: sample(unexpectedValue), repetidos: sample(repeated), foraDaFamilia: sample(outside),
    },
    digestEnumeracao: sha([...seen.keys()].sort().join('\n')),
    limpo: altered.length + alteredWithValue.length + silentAbsence.length + unexpectedValue.length + repeated.length + outside.length === 0 && family.length === wrote.size,
  }
}

/** Autoverificação do comparador, em Node, antes de qualquer navegador: ele precisa acusar cada tipo de divergência. */
function selfCheck() {
  const e = (t, wrote = true) => ({ name: nameOf(t), text: t, wrote })
  const exp = [e('a'), e('b'), e('c')]
  const names = exp.map((x) => x.name)
  const ok = compareNames(exp, names, ['', '', ''])
  const alt = compareNames(exp, [names[0], names[1], names[2] + 'X'], ['', '', null])
  const alt2 = compareNames(exp, [names[0], names[1], names[2] + 'X'], ['', '', ''])
  const absent = compareNames(exp, [names[0], names[1]], ['', '', null])
  const val = compareNames(exp, names, ['', 'x', ''])
  const rep = compareNames(exp, [...names, names[0]], ['', '', ''])
  const quota = compareNames([e('a'), e('b', false)], [nameOf('a')], ['', null])
  const checks = [
    ['íntegro', ok.limpo],
    ['nome alterado (sem valor)', alt.nomeAlterado === 1 && alt.ausenciaSilenciosa === 1 && !alt.limpo],
    ['nome alterado com valor', alt2.nomeAlterado === 1 && alt2.nomeAlteradoComValor === 1 && !alt2.limpo],
    ['ausência silenciosa', absent.ausenciaSilenciosa === 1 && !absent.limpo],
    ['valor inesperado', val.valorInesperado === 1 && !val.limpo],
    ['nome repetido', rep.repetidos === 1 && !rep.limpo],
    ['exceção na gravação não é ausência', quota.ausenciaSilenciosa === 0 && quota.limpo],
  ]
  return checks.map(([nome, passou]) => ({ nome, passou }))
}

// ---------------------------------------------------------------------------------------------- servidor e origens
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }
const PORT = 4470
const ORIGIN_A = 'http://i8-origem.test/' // fase A: página em branco servida por `route` (mesma origem entre aberturas)
const ORIGIN_A_HTML = '<!doctype html><meta charset="utf-8"><title>I8</title>'
function serveDist(dir, port) {
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url ?? '/').split('?')[0].split('#')[0])
    if (path === '/__seed.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end('<!doctype html><meta charset="utf-8"><title>seed</title>')
      return
    }
    let file = join(dir, path === '/' ? 'index.html' : path)
    if (!file.startsWith(dir) || !existsSync(file) || statSync(file).isDirectory()) file = join(dir, 'index.html')
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' })
    createReadStream(file).pipe(res)
  })
  return new Promise((ok, bad) => {
    server.once('error', bad)
    server.listen(port, '127.0.0.1', () => ok({ url: `http://localhost:${port}/`, close: () => new Promise((r) => server.close(r)) }))
  })
}

// ---------------------------------------------------------------------------------------------- motor
const engine = pw[ENGINE]
let usedHostOverride = false
async function launchPersistent(profile) {
  const opts = { timeout: 60000, viewport: { width: 1280, height: 800 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' }
  try {
    return await engine.launchPersistentContext(profile, opts)
  } catch (e) {
    const msg = String(e?.message ?? e)
    if (ENGINE === 'firefox' && !usedHostOverride && /host requirements|msvcp|missing dependencies|dll/i.test(msg)) {
      usedHostOverride = true
      process.env.PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = '1'
      log('AVISO: lançamento normal do Firefox falhou por requisito do sistema; repetindo com PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 só neste processo')
      return await engine.launchPersistentContext(profile, opts)
    }
    throw e
  }
}
async function openOriginA(ctx) {
  const page = await ctx.newPage()
  await page.route('**/*', (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: ORIGIN_A_HTML }))
  await page.goto(ORIGIN_A, { timeout: 60000 })
  return page
}
const writeNames = (page, names) =>
  page.evaluate((ns) => {
    const r = []
    for (const n of ns) {
      try {
        localStorage.setItem(n, '')
        r.push(null)
      } catch (e) {
        r.push((e && e.name) || String(e))
      }
    }
    return r
  }, names)
const readAll = (page, names) =>
  page.evaluate((ns) => {
    const out = []
    const len = localStorage.length
    for (let i = 0; i < len; i++) out.push(localStorage.key(i))
    const values = ns.map((n) => {
      try {
        return localStorage.getItem(n)
      } catch (e) {
        return '!' + ((e && e.name) || 'erro')
      }
    })
    return { len, names: out, values }
  }, names)

// ---------------------------------------------------------------------------------------------- fase A
async function phaseA(profile, report) {
  const groups = buildGroups()
  // controles: precisam ser acusados com contagem exata
  groups.push({ id: 'controle-ausencia-e-extra', texts: ['ctl-gravado-1', 'ctl-gravado-2'], control: true })
  // SONDA INFORMATIVA (fora do veredito): nomes LITERAIS, sem codificação e fora da família `held-v1e.`, com os textos que a
  // medição histórica (Missão 35, família antiga) registrou como alterados em Firefox e WebKit. Mostra se este teste enxerga
  // uma alteração real de nome neste ambiente; o motor não está sob teste aqui. Não usa a R27 nem a família `held-v1e.`.
  groups.push({
    id: 'sonda-informativa-nomes-literais',
    informative: true,
    prefix: 'i8-sonda-literal.',
    texts: ['\ud800', '\udc00', '\udc00\ud800', 'a\ud800', mid(0xffff), mid(0xfffd), c(0x1f600), 'é', 'a\u0000b'],
  })
  for (const g of groups) {
    const pfx = g.prefix ?? PREFIX_HELD_V1E
    const nameFn = g.prefix ? (t) => g.prefix + t : nameOf
    const names = g.texts.map(nameFn)
    const res = { grupo: g.id, control: !!g.control, informativo: !!g.informative, textos: g.texts.length, nomesUnicos: new Set(names).size, tamanhoMaximoDoNome: names.reduce((m, n) => Math.max(m, n.length), 0) }
    const t0 = Date.now()
    try {
      let ctx = await launchPersistent(profile)
      try {
        let page = await openOriginA(ctx)
        await page.evaluate(() => localStorage.clear())
        const exceptions = await writeNames(page, names)
        const expected = g.texts.map((text, i) => ({ name: names[i], text, wrote: exceptions[i] === null }))
        res.excecoesNaGravacao = {}
        for (const x of exceptions) if (x !== null) res.excecoesNaGravacao[x] = (res.excecoesNaGravacao[x] ?? 0) + 1
        if (g.control) {
          // ausência plantada (esperado e nunca gravado) e nome extra plantado (gravado e nunca esperado)
          expected.push({ name: nameFn('ctl-nunca-gravado'), text: 'ctl-nunca-gravado', wrote: true })
          await page.evaluate((n) => localStorage.setItem(n, ''), nameFn('ctl-extra-plantado'))
        }
        const snap = async (label, p) => {
          const r = await readAll(p, expected.map((e) => e.name))
          const cmp = compareNames(expected, r.names, r.values, pfx)
          res[label] = cmp
          if (r.len !== r.names.length) cmp.alertaLength = { length: r.len, enumerados: r.names.length }
          if (expected.length <= 200 || cmp.nomeAlterado + cmp.ausenciaSilenciosa + cmp.nomeAlteradoComValor > 0) {
            writeFileSync(join(OUT, `enumeracao-${g.id}-${label}.json`), JSON.stringify({ esperados: expected.map((e) => e.name).slice(0, 5000), enumerados: r.names.slice(0, 5000), totalEnumerados: r.names.length }, null, 1))
          }
          return cmp
        }
        await snap('L1_mesmoContexto', page)
        await page.reload({ timeout: 60000 })
        await snap('L2_aposRecarregar', page)
        await ctx.close()
        ctx = await launchPersistent(profile) // REABERTURA: mesmo perfil, contexto novo
        page = await openOriginA(ctx)
        await snap('L3_aposReabrir', page)
        await page.evaluate(() => localStorage.clear())
      } finally {
        await ctx.close().catch(() => {})
      }
    } catch (e) {
      res.erroDeExecucao = String(e?.message ?? e).split('\n')[0]
    }
    res.ms = Date.now() - t0
    if (g.control) {
      const l = (k) => res[k]
      const exact = ['L1_mesmoContexto', 'L2_aposRecarregar', 'L3_aposReabrir'].every((k) => l(k) && l(k).ausenciaSilenciosa === 1 && l(k).nomeAlterado === 1 && l(k).nomeAlteradoComValor === 0)
      res.controleAcusadoComContagemExata = exact
    }
    report.faseA.push(res)
    log(`A ${g.id}: ${res.erroDeExecucao ? 'ERRO ' + res.erroDeExecucao : ['L1_mesmoContexto', 'L2_aposRecarregar', 'L3_aposReabrir'].map((k) => `${k.slice(0, 2)}:${res[k]?.limpo ? 'ok' : `alt=${res[k]?.nomeAlterado}/${res[k]?.nomeAlteradoComValor} aus=${res[k]?.ausenciaSilenciosa}`}`).join(' ')} (${res.ms} ms)`)
  }
}

// ---------------------------------------------------------------------------------------------- fase B
const V1 = 'nexlabs.progress.v1'
const V2 = 'nexlabs.progress.v2'
const { module: MOD } = m01()
const T_ORACLE = '2026-12-21T09:00:00.000Z'
const BASE = '{"route53":"learning"}'
/** v2 válida no limite da numeração, com a v1 atual `v1` (a receita do `avisos.mjs`). */
function atLimit(v1) {
  const st = memStorage({ [V1]: BASE })
  load(st, [MOD], '2026-12-20T10:00:00.000Z')
  const env = v2(st)
  env.sync.seq = LIMIT
  return { [V1]: v1, [V2]: canonical(env) }
}
const E = (extra) => `{"route53":"mastered","${extra}":"x"}` // efeito real (`route53`) e um item não mapeado com a chave exótica
const PRODUCT_CASES = [
  ['ascii', '{"route53":"mastered"}'],
  ['bmp-nao-ascii', E('é日本')],
  ['par-valido', E(c(0x1f600))],
  ['surrogate-alto-isolado', E('a\ud800b')],
  ['surrogate-baixo-isolado', E('a\udc00b')],
  ['par-invertido', E('\udc00\ud800')],
  ['barra-e-escape-literal', E('a\\\\u00e9\\\\')],
  ['nul-e-ffff', E('a\\u0000b' + c(0xffff))],
]
const lg = (page) => page.evaluate(() => [...document.querySelectorAll('.notice')].map((n) => n.dataset.notice))
async function phaseB(profileRoot, server, report) {
  for (const [id, raw] of PRODUCT_CASES) {
    const res = { caso: id, tamanhoDaV1: raw.length, nomeEsperado: nameOf(raw), tamanhoDoNome: nameOf(raw).length }
    const problems = []
    try {
      const seed = atLimit(raw)
      // oráculo: a lógica pura de `src/progress/` sobre o mesmo armazenamento
      const st = memStorage({ ...seed })
      load(st, [MOD], T_ORACLE)
      const oracleKeys = [...st.data.keys()].sort()
      const heldOracle = oracleKeys.filter((k) => k.startsWith(PREFIX_HELD_V1E))
      res.oraculo = { chaves: oracleKeys.map((k) => (k.length > 120 ? k.slice(0, 120) + '…' : k)), chavesHeld: heldOracle }
      if (heldOracle.length !== 1 || heldOracle[0] !== nameOf(raw)) problems.push(`o oráculo não gravou exatamente a chave esperada: ${JSON.stringify(heldOracle)}`)
      const profile = mkdtempSync(join(profileRoot, `b-${id}-`))
      let ctx = await launchPersistent(profile)
      try {
        const ops = []
        const page1 = await ctx.newPage()
        const errs = []
        page1.on('pageerror', (e) => errs.push(e.message))
        await page1.goto(server.url + '__seed.html', { timeout: 60000 })
        await page1.evaluate((s) => {
          localStorage.clear()
          for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v)
        }, seed)
        await ctx.addInitScript(() => {
          const S = Storage.prototype
          const o = S.setItem
          const r = S.removeItem
          window.__ops = []
          S.setItem = function (k, v) {
            if (this === localStorage) window.__ops.push(['set', String(k)])
            return o.call(this, k, v)
          }
          S.removeItem = function (k) {
            if (this === localStorage) window.__ops.push(['remove', String(k)])
            return r.call(this, k)
          }
        })
        await page1.goto(server.url + '#route53', { waitUntil: 'networkidle', timeout: 60000 })
        await page1.waitForSelector('.rail-progress', { timeout: 15000 })
        await page1.waitForTimeout(800)
        const read = (p) =>
          p.evaluate(() => {
            const o = {}
            for (let i = 0; i < localStorage.length; i++) {
              const k = localStorage.key(i)
              o[k] = localStorage.getItem(k)
            }
            return o
          })
        const s1 = await read(page1)
        const k1 = Object.keys(s1).sort()
        res.L1 = { chaves: k1.length, chavesHeld: k1.filter((k) => k.startsWith(PREFIX_HELD_V1E)), avisos: await lg(page1), digest: sha(k1.join('\n')) }
        if (JSON.stringify(k1) !== JSON.stringify(oracleKeys)) problems.push('L1: o conjunto de chaves do navegador difere do oráculo')
        if (res.L1.chavesHeld.length !== 1 || res.L1.chavesHeld[0] !== nameOf(raw)) problems.push(`L1: chave held-v1e. esperada ausente ou com outro nome: ${JSON.stringify(res.L1.chavesHeld.map((n) => n.slice(0, 160)))}`)
        else if (s1[nameOf(raw)] !== '') problems.push('L1: o valor da chave held-v1e. não é vazio')
        if (res.L1.avisos.includes('falha-preservacao-v1')) problems.push('L1: apareceu falha-preservacao-v1')
        if (errs.length) problems.push(`L1: pageerror ${errs.join(' | ')}`)
        await page1.close()
        await ctx.close()
        // REABERTURA: mesmo perfil, contexto novo, app de novo
        ctx = await launchPersistent(profile)
        await ctx.addInitScript(() => {
          const S = Storage.prototype
          const o = S.setItem
          const r = S.removeItem
          window.__ops = []
          S.setItem = function (k, v) {
            if (this === localStorage) window.__ops.push(['set', String(k)])
            return o.call(this, k, v)
          }
          S.removeItem = function (k) {
            if (this === localStorage) window.__ops.push(['remove', String(k)])
            return r.call(this, k)
          }
        })
        const page3 = await ctx.newPage()
        const errs3 = []
        page3.on('pageerror', (e) => errs3.push(e.message))
        await page3.goto(server.url + '#route53', { waitUntil: 'networkidle', timeout: 60000 })
        await page3.waitForSelector('.rail-progress', { timeout: 15000 })
        await page3.waitForTimeout(800)
        const s3 = await read(page3)
        const k3 = Object.keys(s3).sort()
        const ops3 = await page3.evaluate(() => window.__ops.splice(0))
        const avisos3 = await lg(page3)
        res.L3 = { chaves: k3.length, chavesHeld: k3.filter((k) => k.startsWith(PREFIX_HELD_V1E)), avisos: avisos3, gravacoesNaCargaDaReabertura: ops3, digest: sha(k3.join('\n')) }
        if (k3.join('\n') !== k1.join('\n')) problems.push('L3: o conjunto de chaves mudou depois de fechar e reabrir o contexto')
        if (!k3.includes(nameOf(raw))) problems.push('L3: a chave held-v1e. esperada não está na enumeração depois da reabertura (nome alterado ou ausência)')
        else if (s3[nameOf(raw)] !== '') problems.push('L3: o valor da chave held-v1e. mudou')
        if (ops3.some(([, k]) => k.startsWith(PREFIX_HELD_V1E))) problems.push(`L3: a carga depois da reabertura gravou a chave held-v1e. de novo: ${JSON.stringify(ops3.slice(0, 5).map((o) => [o[0], o[1].slice(0, 80)]))}`)
        if (ops3.some(([op]) => op === 'remove')) problems.push('L3: a carga depois da reabertura apagou chave')
        if (avisos3.includes('falha-preservacao-v1')) problems.push('L3: apareceu falha-preservacao-v1 depois da reabertura')
        if (errs3.length) problems.push(`L3: pageerror ${errs3.join(' | ')}`)
      } finally {
        await ctx.close().catch(() => {})
        rmSync(profile, { recursive: true, force: true, maxRetries: 3 })
      }
    } catch (e) {
      problems.push(`erro de execução: ${String(e?.message ?? e).split('\n')[0]}`)
    }
    res.problemas = problems
    report.faseB.push(res)
    log(`B ${id}: ${problems.length ? 'DIVERGÊNCIA ' + problems.join(' || ') : 'ok'}`)
  }
}

// ---------------------------------------------------------------------------------------------- principal
const report = { rotulo: 'I8 (A3.5.1b), validação da família held-v1e.; NÃO é a medição da R27', motor: ENGINE, execucao: RUN, quick: QUICK, iniciouEm: new Date().toISOString(), faseA: [], faseB: [] }
let exitCode = 0
const profileRoot = mkdtempSync(join(tmpdir(), `i8-${ENGINE}-`))
let server = null
try {
  report.autoverificacaoDoComparador = selfCheck()
  if (!report.autoverificacaoDoComparador.every((x) => x.passou)) throw new Error('autoverificação do comparador falhou: ' + JSON.stringify(report.autoverificacaoDoComparador))
  // o oráculo do teste precisa coincidir com o codificador do produto (as 65.536 unidades e amostras)
  let diffs = 0
  for (let u = 0; u < 65536; u++) if (oracleEncode(String.fromCharCode(u)) !== encodeHeldName(String.fromCharCode(u))) diffs++
  report.oraculoDeNome = { unidadesDivergentes: diffs }
  if (diffs) throw new Error(`oráculo de nome diverge do codificador em ${diffs} unidades`)
  const pwVersion = require('playwright/package.json').version
  const b = await engine.launch({ timeout: 60000 }).catch(async (e) => {
    if (ENGINE === 'firefox') {
      usedHostOverride = true
      process.env.PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = '1'
      log('AVISO: lançamento normal do Firefox falhou; repetindo com PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 só neste processo:', String(e?.message ?? e).split('\n')[0])
      return engine.launch({ timeout: 60000 })
    }
    throw e
  })
  report.versoes = { playwright: pwVersion, navegador: b.version(), motor: ENGINE, executavel: engine.executablePath(), node: process.version, so: process.platform, hostRequirementsOverride: usedHostOverride }
  await b.close()
  log('versões', report.versoes)
  server = await serveDist(DIST, PORT)
  await phaseA(join(profileRoot, 'a'), report)
  await phaseB(profileRoot, server, report)
} catch (e) {
  report.erroDeInfraestrutura = String(e?.stack ?? e).split('\n').slice(0, 6).join(' | ')
  log('ERRO DE INFRAESTRUTURA', report.erroDeInfraestrutura)
  exitCode = 2
} finally {
  await server?.close().catch(() => {})
  rmSync(profileRoot, { recursive: true, force: true, maxRetries: 3 })
}
report.terminouEm = new Date().toISOString()
// veredito técnico (sem classificar BLQ-1, BLQ-2 nem risco 23)
const moments = ['L1_mesmoContexto', 'L2_aposRecarregar', 'L3_aposReabrir']
const divergentesA = report.faseA.filter((g) => !g.control && !g.informativo && (g.erroDeExecucao || moments.some((m) => !g[m]?.limpo)))
const controlesOk = report.faseA.filter((g) => g.control).every((g) => g.controleAcusadoComContagemExata === true)
const divergentesB = report.faseB.filter((r) => r.problemas.length)
report.veredito = {
  gruposComDivergenciaNaFaseA: divergentesA.map((g) => g.grupo),
  controlesAcusadosComContagemExata: controlesOk,
  sondaInformativaNomesLiterais: (report.faseA.find((g) => g.informativo) ?? {}) && Object.fromEntries(moments.map((m) => { const r = report.faseA.find((g) => g.informativo)?.[m]; return [m, r ? { nomeAlterado: r.nomeAlterado, nomeAlteradoComValor: r.nomeAlteradoComValor, ausenciaSilenciosa: r.ausenciaSilenciosa, esperados: r.esperados } : null] })),
  casosComDivergenciaNaFaseB: divergentesB.map((r) => r.caso),
  nomesAlteradosFaseA: report.faseA.filter((g) => !g.control && !g.informativo).reduce((s, g) => s + moments.reduce((t, m) => t + (g[m]?.nomeAlterado ?? 0) + (g[m]?.nomeAlteradoComValor ?? 0), 0), 0),
  ausenciasSilenciosasFaseA: report.faseA.filter((g) => !g.control && !g.informativo).reduce((s, g) => s + moments.reduce((t, m) => t + (g[m]?.ausenciaSilenciosa ?? 0), 0), 0),
}
if (exitCode === 0 && (divergentesA.length || divergentesB.length || !controlesOk)) exitCode = 1
report.codigoDeSaida = exitCode
writeFileSync(join(OUT, 'resultado.json'), JSON.stringify(report, null, 2))
log(`\nveredito técnico (${ENGINE}, execução ${RUN}):`, report.veredito, `saída ${exitCode}`)
process.exit(exitCode)
