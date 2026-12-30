// 5.1b, etapas 4 e 5: avisos do progresso v2 na interface (P23), R20, R26, e as partes de navegador de R6 e R7; R3 em todos
// os cenários. Cada cenário é uma sequência de passos executada em dois lugares com o mesmo armazenamento: na lógica pura de
// `src/progress/` (Node: `load`/`setStatus`/`dismiss`/`visibleNotices`/`moduleView`, o oráculo) e no app real (build em dist/,
// Chromium). Depois de cada passo, a tela (cartões: tipo, texto exato e ordem; contador) precisa ser igual ao oráculo, e o texto de
// cada cartão precisa ser um dos aprovados na P23 (lido da especificação). Verificações próprias de cada cenário (`verify`) conferem
// o conteúdo do armazenamento, que o oráculo não vê na tela.
// Passos: load | goto <id> | click <status> | dismiss <tipo> | v1 <texto|null> | fault <falhas> (só até a próxima carga) |
//         faults <falhas> (valem também nas cargas seguintes) | expectIds <tipo> <mínimo> | nav | snap <rótulo> | observe <rótulo>
// Falhas: { set: [chaves ou prefixo*], get: bool (toda leitura), getKeys: [chaves ou prefixo*] (leitura só dessas chaves) }
// Uso (da raiz): node tests/progress/browser/avisos.mjs [saida.json]   (exige `npm run build`: usa dist/, ou NEXLABS_NEW_DIST)
//   NEXLABS_SHOTS=<pasta>: captura de cada carga com aviso · AVISOS_ONLY=<texto>: só os cenários cujo nome contém o texto
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, contentNodeCount, settle } from '../../baseline/lib.mjs'
import { dismiss, load, setStatus } from '../../../src/progress/session.ts'
import { visibleNotices } from '../../../src/progress/notices.ts'
import { entryKeyOf, moduleView } from '../../../src/progress/view.ts'
import { canonical, contentId } from '../../../src/progress/json.ts'
import { LIMIT, PREFIX_BACKUP, PREFIX_HELD_V1E } from '../../../src/progress/classify.ts'
import { encodeHeldName } from '../../../src/progress/held-name.ts'
import { err, m01, memStorage, SPEC_TEXTS, v1WriteAttempts, v2 } from '../unit/helpers.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const DIST = process.env.NEXLABS_NEW_DIST ? resolve(process.env.NEXLABS_NEW_DIST) : join(ROOT, 'dist')
const V1 = 'nexlabs.progress.v1'
const V2 = 'nexlabs.progress.v2'
// I6 (A3.5.1b; Dec-198, Dec-201): a cópia preservada da v1 está na família `held-v1e.`. O padrão `held-v1.*` (família antiga,
// que o app não grava mais) não casa com nenhuma chave dela: com ele a falha simulada nunca disparava e os cenários passavam
// em silêncio. `HELD_OLD` só existe para o controle negativo, que prova que a conferência de injeção reprova esse caso.
const HELD = `${PREFIX_HELD_V1E}*`
const HELD_OLD = 'nexlabs.progress.v2.held-v1.*'
const BACKUP = 'nexlabs.progress.v2.backup-v1.*'
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }
const { module: MOD } = m01()
const K53 = entryKeyOf(MOD, 'route53')
const KCF = entryKeyOf(MOD, 'cloudfront')

function serve(dir, port) {
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url ?? '/').split('?')[0].split('#')[0])
    let file = join(dir, path === '/' ? 'index.html' : path)
    if (!file.startsWith(dir) || !existsSync(file) || statSync(file).isDirectory()) file = join(dir, 'index.html')
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' })
    createReadStream(file).pipe(res)
  })
  return new Promise((ok) => server.listen(port, () => ok({ url: `http://localhost:${port}/`, close: () => new Promise((r) => server.close(r)) })))
}

/** Antes de qualquer script da página: semeia o armazenamento uma vez por aba, instala o espião e as falhas de `Storage`. */
function init({ seed, faults }) {
  const S = Storage.prototype
  const orig = { get: S.getItem, set: S.setItem, rem: S.removeItem, clr: S.clear }
  window.__orig = orig
  window.__ops = []
  window.__hits = [] // I6: cada falha que DE FATO foi injetada (operação e chave), para provar que a simulação disparou
  const override = orig.get.call(sessionStorage, '__faults') // `faults` dos passos: valem nas recargas da aba
  const f = override ? JSON.parse(override) : faults
  window.__faults = { set: f.set ?? [], get: !!f.get, getKeys: f.getKeys ?? [] }
  if (orig.get.call(sessionStorage, '__seeded') === null) {
    orig.set.call(sessionStorage, '__seeded', '1')
    for (const [k, v] of Object.entries(seed)) orig.set.call(localStorage, k, v)
  }
  const match = (list, k) => list.some((p) => (p.endsWith('*') ? String(k).startsWith(p.slice(0, -1)) : k === p))
  S.setItem = function (k, v) {
    if (this === localStorage) {
      window.__ops.push(['set', String(k)])
      if (match(window.__faults.set, k)) {
        window.__hits.push(['set', String(k)])
        throw new DOMException('cheio', 'QuotaExceededError')
      }
    }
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
    if (this === localStorage && (window.__faults.get || match(window.__faults.getKeys, k))) {
      window.__hits.push(['get', String(k)])
      throw new DOMException('bloqueado', 'SecurityError')
    }
    return orig.get.call(this, k)
  }
}

// ------------------------------------------------------------------ cenários
const BASE = '{"route53":"learning"}'
const EFFECT = '{"route53":"mastered"}'
const NO_EFFECT = '{ "route53":"learning"}' // texto diferente, mesmo conteúdo: sem efeito real (Dec-54, Dec-77)
const TWO = '{"route53":"mastered","cloudfront":"learning"}'
const FUTURE = '{"version":3,"x":1,"entries":{}}'

/** v2 válida no limite da numeração (a receita do teste de unidade das chaves `held-v1e.`), com a v1 atual `v1`. */
function atLimit(v1) {
  const st = memStorage({ [V1]: BASE })
  load(st, [MOD], '2026-12-20T10:00:00.000Z')
  const env = v2(st)
  env.sync.seq = LIMIT
  return { [V1]: v1, [V2]: canonical(env) }
}
const parse = (t) => (t === undefined || t === null ? null : JSON.parse(t))
/** Nome exato da cópia preservada da v1 (Dec-198): prefixo da família nova mais o nome codificado do texto da v1. */
function heldKey(v1Text) {
  return PREFIX_HELD_V1E + encodeHeldName(v1Text)
}
const patternHit = (hits, p) => hits.some(([op, k]) => op === 'set' && (p.endsWith('*') ? k.startsWith(p.slice(0, -1)) : k === p))
/**
 * I6: prova de que as falhas pedidas de fato dispararam (e na chave esperada), no navegador e na lógica pura. Devolve as
 * mensagens de problema; vazio = injeção comprovada. Um cenário sem `expectInjected` não é conferido aqui.
 */
function injectionProblems(sc, browserHits, oracleHits) {
  const out = []
  for (const [where, hits] of [['no navegador', browserHits], ['na lógica pura', oracleHits]]) {
    for (const p of sc.expectInjected ?? []) if (!patternHit(hits, p)) out.push(`a falha ${p} não foi injetada ${where}`)
    for (const k of sc.expectKeys ?? []) if (!hits.some(([op, key]) => op === 'set' && key === k)) out.push(`a chave ${k} não recebeu a falha injetada ${where}`)
  }
  return out
}

const SCENARIOS = [
  // ---- etapa 4 (avisos, R20, R26)
  { name: 'armazenamento limpo: nenhum aviso', seed: {}, steps: [['load'], ['click', 'learning'], ['click', 'mastered']] },
  {
    name: 'dados-ilegiveis: fecha, continua fechado depois de recarregar, e um evento novo volta (Dec-16)',
    seed: { [V1]: '{quebrado' },
    steps: [['load'], ['dismiss', 'dados-ilegiveis'], ['load'], ['v1', '{outro'], ['load'], ['dismiss', 'dados-ilegiveis'], ['load']],
  },
  {
    name: 'versao-futura (R26): único aviso, só na sessão, volta a cada carga, só em memória',
    seed: { [V2]: FUTURE, [V1]: TWO },
    steps: [['load'], ['click', 'learning'], ['dismiss', 'versao-futura'], ['load']],
    noProgressWrites: true,
  },
  { name: 'versao-futura com número não finito (R26)', seed: { [V2]: '{"version":3,"x":1e400}' }, steps: [['load'], ['click', 'mastered']], noProgressWrites: true },
  {
    name: 'falha-gravacao-v2: some depois de uma gravação certa e volta numa falha nova (TR20, Dec-15)',
    seed: { [V1]: TWO },
    faults: { set: [V2] },
    steps: [['load'], ['click', 'mastered'], ['fault', { set: [] }], ['click', 'learning'], ['fault', { set: [V2] }], ['click', 'mastered'], ['dismiss', 'falha-gravacao-v2'], ['load']],
  },
  {
    name: 'falha-leitura-storage na carga, com o fechamento e as operações em memória',
    seed: { [V1]: TWO },
    faults: { get: true },
    steps: [['load'], ['click', 'learning'], ['dismiss', 'falha-leitura-storage']],
    noProgressWrites: true,
  },
  { name: 'falha-leitura-storage durante a sessão (TR34): zero gravações a partir da falha', seed: { [V1]: TWO }, steps: [['load'], ['fault', { get: true }], ['snap', 'antes'], ['click', 'learning'], ['click', 'mastered']], noWritesAfter: 'antes' },
  { name: 'versao-futura com a leitura em falha: só versao-futura (Dec-21)', seed: { [V2]: FUTURE, [V1]: TWO }, faults: { get: true }, steps: [['load']], noProgressWrites: true },
  {
    name: 'falha-copia-v1: fechado não volta com o mesmo evento; outro texto da v1 volta (Dec-44); v1 ausente: nenhum aviso (Dec-25)',
    seed: { [V1]: TWO },
    faults: { set: [BACKUP] },
    steps: [['load'], ['dismiss', 'falha-copia-v1'], ['load'], ['v1', EFFECT], ['load'], ['v1', null], ['load']],
  },
  {
    name: 'vários avisos juntos, na ordem da P23 (dados-ilegiveis antes de falha-copia-v1)',
    seed: { [V1]: '{quebrado' },
    faults: { set: [BACKUP] },
    steps: [['load'], ['dismiss', 'dados-ilegiveis'], ['load']],
  },
  {
    name: 'reducoes-retidas (descontinuidade da v1, R9 (k))',
    seed: { [V1]: TWO },
    steps: [['load'], ['v1', null], ['load'], ['v1', '{"route53":"learning","cloudfront":"mastered"}'], ['load'], ['dismiss', 'reducoes-retidas'], ['load']],
  },
  {
    name: 'remocoes-retidas com causa indeterminada (texto neutro, Dec-42)',
    seed: { [V1]: TWO },
    steps: [['load'], ['v1', null], ['load'], ['v1', '{"route53":"mastered"}'], ['load']],
  },
  { name: 'remocoes-retidas com causa v1 (esvaziamento, texto da Dec-9)', seed: { [V1]: TWO }, steps: [['load'], ['v1', '{}'], ['load'], ['dismiss', 'remocoes-retidas'], ['load']] },
  {
    name: 'limite-sequencia e falha-preservacao-v1 (F14, Dec-46, Dec-61), com a gravação recusada',
    seed: atLimit(EFFECT),
    faults: { set: [V2, HELD] },
    steps: [['load']],
    // I6: a falha precisa ter disparado na chave exata da família `held-v1e.` (nome codificado da v1), no navegador e na lógica
    expectInjected: [HELD],
    expectKeys: [heldKey(EFFECT)],
  },
  { name: 'limite-sequencia: fecha só na sessão e volta na carga seguinte', seed: atLimit(EFFECT), steps: [['load'], ['dismiss', 'limite-sequencia'], ['load']] },

  // ---- etapa 5: R20 que faltava
  {
    name: 'R20: os avisos não bloqueiam a navegação (Expandir, Ctrl+K, contêiner sem captura de cliques)',
    seed: { [V1]: '{quebrado' },
    faults: { set: [BACKUP] },
    steps: [['load'], ['nav']],
  },
  {
    name: 'R20 (Dec-15): falha-gravacao-v2 não aparece numa carga sem nada a gravar, mesmo com a gravação recusada',
    seed: { [V1]: TWO },
    steps: [['load'], ['faults', { set: [V2] }], ['load'], ['load']],
  },
  {
    name: 'R20 (Dec-16): fechar um tipo com várias identidades visíveis as mantém todas fechadas depois de recarregar',
    seed: { [V2]: '{quebrado', [V1]: '{outro-quebrado' },
    steps: [['load'], ['expectIds', 'dados-ilegiveis', 2], ['dismiss', 'dados-ilegiveis'], ['load'], ['load']],
  },
  {
    name: 'R20 (Dec-36, Dec-43): falha-copia-v1 sem chave livre; fechado, não reaparece quando as chaves se esgotam',
    seed: (() => {
      const id = contentId(TWO)
      return { [V1]: TWO, [`${PREFIX_BACKUP}${id}`]: 'x1', [`${PREFIX_BACKUP}${id}-2`]: 'x2', [`${PREFIX_BACKUP}${id}-3`]: 'x3' }
    })(),
    steps: [['load'], ['dismiss', 'falha-copia-v1'], ['load'], ['load']],
  },
  { name: 'R20 (Dec-25): falha-copia-v1 não aparece com a v1 vazia, mesmo com a cópia recusada', seed: { [V1]: '{}' }, faults: { set: [BACKUP] }, steps: [['load']] },
  {
    name: 'R20 (Dec-45): falha-copia-v1 não aparece na carga em falha de leitura',
    seed: { [V1]: TWO },
    faults: { set: [BACKUP], get: true },
    steps: [['load']],
  },
  { name: 'R20 (Dec-48): limite-sequencia não aparece com a v1 ilegível', seed: atLimit('{quebrado'), steps: [['load']] },
  { name: 'R20 (Dec-54): limite-sequencia não aparece quando a v1 mudou só o texto, sem efeito', seed: atLimit(NO_EFFECT), steps: [['load']] },
  {
    name: 'R20 (Dec-77): sem efeito real, a cópia held-v1e recusada não gera falha-preservacao-v1',
    seed: atLimit(NO_EFFECT),
    faults: { set: [HELD] },
    steps: [['load']],
    expectInjected: [HELD],
    expectKeys: [heldKey(NO_EFFECT)],
  },
  // I6, controle negativo: com o padrão da família ANTIGA a falha não dispara em nenhuma chave `held-v1e.`. A conferência de
  // injeção precisa acusar isso (e este cenário só passa se acusar). Sem ele, voltar a `held-v1.*` deixaria os de cima passarem em silêncio.
  {
    name: 'I6, controle negativo: o padrão held-v1.* da família antiga não é injetado na held-v1e. e a conferência reprova',
    seed: atLimit(EFFECT),
    faults: { set: [V2, HELD_OLD] },
    steps: [['load']],
    expectInjected: [HELD_OLD],
    expectMiss: true,
  },

  // ---- etapa 5: R6 no navegador, (a), (c) e (d), com Storage.prototype.setItem substituído
  {
    name: 'R6 (a), (c), (d): falha no W4 do clique em a, clique em b sem falha; visão com a fila; aviso só em memória; depois, fila vazia',
    seed: {},
    steps: [['load'], ['fault', { set: [V2] }], ['click', 'learning'], ['snap', 'falha'], ['fault', { set: [] }], ['goto', 'cloudfront'], ['click', 'mastered'], ['snap', 'depois'], ['load']],
    verify: ({ snaps }) => {
      const out = []
      if (parse(snaps.falha[V2])?.entries?.[K53] !== undefined) out.push('R6 (c): a v2 não pode conter o clique que falhou no W4 (fica como antes)')
      for (const [k, v] of Object.entries(snaps.falha)) if (String(v).includes('falha-gravacao-v2')) out.push(`R6 (c): o aviso foi para o armazenamento (${k})`)
      const e = parse(snaps.depois[V2])?.entries
      if (!e || e[K53] !== 'learning' || e[KCF] !== 'mastered') out.push(`R6 (a): a v2 gravada precisa ter a e b, em ordem: ${JSON.stringify(e)}`)
      if (String(snaps.depois[V2]).includes('falha-gravacao-v2')) out.push('R6 (d): o aviso está na v2')
      return out
    },
  },
  {
    name: 'R6 (a): dois cliques na mesma chave, o primeiro com falha: vale o último, em ordem',
    seed: {},
    steps: [['load'], ['fault', { set: [V2] }], ['click', 'learning'], ['fault', { set: [] }], ['click', 'mastered'], ['snap', 'depois']],
    verify: ({ snaps }) => (parse(snaps.depois[V2])?.entries?.[K53] === 'mastered' ? [] : [`R6 (a): esperado mastered em ${K53}: ${snaps.depois[V2]}`]),
  },

  // ---- etapa 5: R7 no navegador
  {
    name: 'R7 (a), navegador: cópia recusada → v2 gravada, backup failed, aviso com o texto aprovado, v1 intacta; depois, cópia permitida → backup done e sem aviso',
    seed: { [V1]: TWO },
    faults: { set: [BACKUP] },
    steps: [['load'], ['snap', 'falha'], ['faults', { set: [] }], ['load'], ['snap', 'feita']],
    verify: ({ snaps }) => {
      const out = []
      const a = parse(snaps.falha[V2])
      if (!a) out.push('R7: a v2 não foi gravada com a cópia recusada')
      else if (a.backup?.status !== 'failed' || typeof a.backup.reason !== 'string' || typeof a.backup.since !== 'string') out.push(`R7: backup esperado failed com motivo e since: ${JSON.stringify(a.backup)}`)
      if (snaps.falha[V1] !== TWO || snaps.feita[V1] !== TWO) out.push('R7: a v1 mudou')
      if (Object.keys(snaps.falha).some((k) => k.startsWith('nexlabs.progress.v2.backup-v1.'))) out.push('R7: havia chave de cópia com a gravação recusada')
      const b = parse(snaps.feita[V2])
      if (b?.backup?.status !== 'done') out.push(`R7: backup esperado done depois da cópia permitida: ${JSON.stringify(b?.backup)}`)
      const key = b?.backup?.key
      if (typeof key !== 'string' || snaps.feita[key] !== TWO) out.push(`R7: a chave de cópia (${key}) precisa ter o texto da v1`)
      if (!Array.isArray(b?.notices) || !b.notices.some((n) => n.type === 'falha-copia-v1')) out.push('R7 (f): o item continua em notices (Dec-17)')
      return out
    },
  },

  // ---- etapa 5: R26 no navegador
  {
    name: 'R26: v2 futura com entries da forma da P2: visão montada de entries, operações só em memória, zero gravações, texto idêntico, sem corrupt',
    seed: { [V2]: `{"version":3,"x":1,"entries":{"${K53}":"mastered"}}`, [V1]: TWO },
    faults: { set: ['*'] },
    steps: [['load'], ['observe', 'carga'], ['click', 'learning'], ['observe', 'clique'], ['snap', 'fim']],
    noProgressWrites: true,
    verify: ({ snaps, obs, seed }) => {
      const out = []
      if (obs.carga !== '1 dominados · 0 estudando') out.push(`R26: visão de entries esperada na carga: ${obs.carga}`)
      if (obs.clique !== '0 dominados · 1 estudando') out.push(`R26: o clique deveria funcionar em memória: ${obs.clique}`)
      if (snaps.fim[V2] !== seed[V2]) out.push('R26: o texto da v2 mudou')
      if (snaps.fim[V1] !== seed[V1]) out.push('R26: a v1 mudou')
      if (Object.keys(snaps.fim).some((k) => k.includes('.corrupt.'))) out.push('R26: apareceu chave corrupt')
      if (JSON.stringify(Object.keys(snaps.fim).sort()) !== JSON.stringify(Object.keys(seed).sort())) out.push(`R26: chaves diferentes das semeadas: ${Object.keys(snaps.fim)}`)
      return out
    },
  },
  {
    name: 'R26: v2 futura com entries fora da forma da P2: visão vazia, operações em memória, zero gravações',
    seed: { [V2]: '{"version":3,"entries":[1,2,3],"x":{"y":1}}' },
    steps: [['load'], ['observe', 'carga'], ['click', 'mastered'], ['observe', 'clique'], ['snap', 'fim']],
    noProgressWrites: true,
    verify: ({ snaps, obs, seed }) => {
      const out = []
      if (obs.carga !== '0 dominados · 0 estudando') out.push(`R26: visão vazia esperada: ${obs.carga}`)
      if (obs.clique !== '1 dominados · 0 estudando') out.push(`R26: o clique deveria funcionar em memória: ${obs.clique}`)
      if (snaps.fim[V2] !== seed[V2] || Object.keys(snaps.fim).length !== 1) out.push('R26: o armazenamento mudou')
      return out
    },
  },
  {
    name: 'R26: {"version":3,"x":1e400} recebe o mesmo tratamento: sem corrupt, sem gravação, texto idêntico',
    seed: { [V2]: '{"version":3,"x":1e400}', [V1]: TWO },
    steps: [['load'], ['click', 'learning'], ['snap', 'fim']],
    noProgressWrites: true,
    verify: ({ snaps, seed }) =>
      snaps.fim[V2] === seed[V2] && snaps.fim[V1] === seed[V1] && JSON.stringify(Object.keys(snaps.fim).sort()) === JSON.stringify(Object.keys(seed).sort()) ? [] : ['R26: o armazenamento mudou ou há chave corrupt'],
  },
]

// ------------------------------------------------------------------ oráculo (lógica pura)
const T = '2026-12-21T09:00:00.000Z'
const match = (list, k) => list.some((p) => (p.endsWith('*') ? k.startsWith(p.slice(0, -1)) : k === p))
const tipOf = (s) => {
  const v = Object.values(moduleView(s.env.entries ?? {}, MOD))
  return `${v.filter((x) => x === 'mastered').length} dominados · ${v.filter((x) => x === 'learning').length} estudando`
}

function simulate(sc, failures) {
  const st = memStorage({ ...sc.seed })
  const initial = { set: [...(sc.faults?.set ?? [])], get: !!sc.faults?.get, getKeys: [...(sc.faults?.getKeys ?? [])] }
  const faults = { ...initial }
  const hits = [] // I6: as falhas realmente injetadas na lógica pura
  const apply = () => {
    st.fail.set = (k) => {
      if (!match(faults.set, k)) return null
      hits.push(['set', k])
      return err('QuotaExceededError')
    }
    st.fail.get = (k) => {
      if (!(faults.get || match(faults.getKeys, k))) return null
      hits.push(['get', k])
      return err('SecurityError')
    }
  }
  apply()
  let s = null
  let cur = 'route53'
  return {
    initial,
    hits,
    run(step) {
      const [op, a, b] = step
      if (op === 'load') {
        Object.assign(faults, { set: [...initial.set], get: initial.get, getKeys: [...initial.getKeys] })
        apply()
        s = load(st, [MOD], T)
      } else if (op === 'goto') cur = a
      else if (op === 'click') setStatus(s, entryKeyOf(MOD, cur), a, T)
      else if (op === 'dismiss') dismiss(s, a, visibleNotices(s).find((n) => n.type === a)?.ids ?? [], T)
      else if (op === 'v1') a === null ? st.data.delete(V1) : st.data.set(V1, a)
      else if (op === 'fault') {
        Object.assign(faults, a)
        apply()
      } else if (op === 'faults') {
        Object.assign(initial, a)
        Object.assign(faults, a)
        apply()
      } else if (op === 'expectIds') {
        const n = visibleNotices(s).find((x) => x.type === a)
        if (!n || n.ids.length < b) failures.push(`${sc.name}: esperava ao menos ${b} identidades de ${a} visíveis na lógica, e há ${n?.ids.length ?? 0}`)
      }
      if (['v1', 'fault', 'faults', 'expectIds'].includes(op)) return null
      return { notices: visibleNotices(s).map((n) => [n.type, n.text]), tip: tipOf(s) }
    },
  }
}

// ------------------------------------------------------------------ navegador
const snapshot = (page) =>
  page.evaluate(() => {
    const o = {}
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      o[k] = window.__orig.get.call(localStorage, k)
    }
    return o
  })
const screen = (page) =>
  page.evaluate(() => ({
    notices: [...document.querySelectorAll('.notice')].map((n) => [n.dataset.notice, n.querySelector('p').textContent]),
    tip: document.querySelector('.rail-progress')?.getAttribute('data-tip') ?? null,
  }))

/** R20: os avisos não bloqueiam a navegação. */
async function navigate(page, name, failures) {
  const css = await page.evaluate(() => {
    const c = document.querySelector('.notices')
    const cards = [...c.querySelectorAll('.notice')]
    const gap = cards.length > 1 ? (cards[0].getBoundingClientRect().bottom + cards[1].getBoundingClientRect().top) / 2 : null
    const x = cards[0].getBoundingClientRect().left + 20
    return { pe: getComputedStyle(c).pointerEvents, cardPe: getComputedStyle(cards[0]).pointerEvents, gapHit: gap === null ? 'sem-lacuna' : document.elementFromPoint(x, gap)?.closest('.notices') ? 'bloqueado' : 'livre' }
  })
  if (css.pe !== 'none') failures.push(`${name}: o contêiner dos avisos captura cliques (pointer-events ${css.pe})`)
  if (css.cardPe !== 'auto') failures.push(`${name}: o cartão não recebe cliques (${css.cardPe})`)
  if (css.gapHit === 'bloqueado') failures.push(`${name}: a lacuna entre os cartões bloqueia o mapa`)
  await page.getByRole('button', { name: 'Expandir', exact: true }).click()
  await page.waitForTimeout(1500)
  const all = await contentNodeCount(page)
  if (all <= 60) failures.push(`${name}: Expandir com aviso aberto mostrou ${all} nós`)
  await page.keyboard.press('Control+k')
  await page.waitForTimeout(400)
  if ((await page.locator('[cmdk-input]').count()) !== 1) failures.push(`${name}: Ctrl+K não abriu a busca com aviso aberto`)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
}

const results = []
const failures = []
const browser = await chromium.launch()
const server = await serve(DIST, 4401)
try {
  for (const sc of SCENARIOS.filter((x) => !process.env.AVISOS_ONLY || x.name.includes(process.env.AVISOS_ONLY))) {
    const sim = simulate(sc, failures)
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 }, deviceScaleFactor: 1, reducedMotion: 'reduce', locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' })
    await ctx.addInitScript(init, { seed: sc.seed, faults: sc.faults ?? {} })
    const page = await ctx.newPage()
    const problems = []
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
    const ops = []
    const hits = []
    const flush = async () => {
      ops.push(...(await page.evaluate(() => window.__ops.splice(0)).catch(() => [])))
      hits.push(...(await page.evaluate(() => window.__hits.splice(0)).catch(() => [])))
    }
    const row = { name: sc.name, steps: [] }
    const snaps = {}
    const obs = {}
    let first = true
    let opsAtMark = null
    let persistent = { ...sim.initial }
    for (const step of sc.steps) {
      const [op, a] = step
      const expected = sim.run(step)
      if (op === 'load') {
        await flush()
        if (first) await page.goto(`${server.url}#route53`, { waitUntil: 'networkidle' })
        else await page.reload({ waitUntil: 'networkidle' })
        first = false
        await page.waitForSelector('.rail-progress', { timeout: 8000 })
        await settle(page, 600)
      } else if (op === 'goto') {
        await page.evaluate((id) => (location.hash = `#${id}`), a)
        await page.waitForTimeout(900)
      } else if (op === 'click') {
        await page.locator(`.mastery-opt.${a}`).click()
        await page.waitForTimeout(250)
      } else if (op === 'dismiss') {
        const btn = page.locator(`.notice[data-notice="${a}"] button`)
        if ((await btn.count()) === 0) failures.push(`${sc.name}: aviso ${a} não está na tela para fechar`)
        else await btn.click()
        await page.waitForTimeout(250)
      } else if (op === 'v1') await page.evaluate(([k, t]) => (t === null ? window.__orig.rem.call(localStorage, k) : window.__orig.set.call(localStorage, k, t)), [V1, a])
      else if (op === 'fault') await page.evaluate((f) => Object.assign(window.__faults, f), a)
      else if (op === 'faults') {
        persistent = { ...persistent, ...a }
        await page.evaluate(([f, all]) => {
          Object.assign(window.__faults, f)
          window.__orig.set.call(sessionStorage, '__faults', JSON.stringify(all))
        }, [a, persistent])
      } else if (op === 'nav') await navigate(page, sc.name, failures)
      else if (op === 'snap') {
        snaps[a] = await snapshot(page)
        await flush()
        if (sc.noWritesAfter === a) opsAtMark = ops.length
      }
      if (expected !== null) {
        const onScreen = await screen(page)
        if (op === 'observe') obs[a] = onScreen.tip
        const ok = JSON.stringify(onScreen.notices) === JSON.stringify(expected.notices) && onScreen.tip === expected.tip
        for (const [t, text] of onScreen.notices) if (!Object.values(SPEC_TEXTS).includes(text)) failures.push(`${sc.name}: texto de ${t} na tela diferente do aprovado na P23`)
        if (process.env.NEXLABS_SHOTS && onScreen.notices.length > 0 && op === 'load') {
          mkdirSync(process.env.NEXLABS_SHOTS, { recursive: true })
          await page.screenshot({ path: join(process.env.NEXLABS_SHOTS, `${results.length + 1}-${row.steps.length + 1}-${onScreen.notices.map((x) => x[0]).join('+')}.png`) })
        }
        row.steps.push({ step: JSON.stringify(step), tela: onScreen.notices.map((x) => x[0]), esperado: expected.notices.map((x) => x[0]), ok })
        if (!ok) failures.push(`${sc.name} / ${JSON.stringify(step)}: tela ${JSON.stringify(onScreen.notices.map((x) => x[0]))} · ${onScreen.tip} ≠ lógica ${JSON.stringify(expected.notices.map((x) => x[0]))} · ${expected.tip}`)
      }
    }
    await flush()
    const v1w = ops.filter(([op, key]) => key === V1 || op === 'clear')
    if (v1w.length) failures.push(`${sc.name}: R3, gravação na v1 ${JSON.stringify(v1w)}`)
    if (sc.noProgressWrites && ops.some(([op, key]) => op === 'set' && key.startsWith('nexlabs.progress'))) failures.push(`${sc.name}: houve gravação de progresso, que a especificação proíbe neste cenário: ${JSON.stringify(ops)}`)
    if (sc.noWritesAfter && ops.slice(opsAtMark ?? 0).some(([op]) => op === 'set' || op === 'remove' || op === 'clear')) failures.push(`${sc.name}: houve gravação depois da falha de leitura: ${JSON.stringify(ops.slice(opsAtMark ?? 0))}`)
    if (sc.expectInjected || sc.expectKeys) {
      const inj = injectionProblems(sc, hits, sim.hits)
      row.injecao = { esperada: sc.expectInjected ?? [], chaves: sc.expectKeys ?? [], navegador: hits.filter(([op]) => op === 'set').map(([, k]) => k), logica: sim.hits.filter(([op]) => op === 'set').map(([, k]) => k), problemas: inj }
      if (sc.expectMiss) {
        // controle negativo: a conferência TEM de acusar a injeção ausente, nos dois lugares; se não acusar, ela não protege nada
        if (inj.length < 2) failures.push(`${sc.name}: o controle negativo não foi reprovado pela conferência de injeção (${inj.length} de 2 acusações)`)
      } else for (const m of inj) failures.push(`${sc.name}: ${m}`)
    }
    if (sc.verify) for (const m of sc.verify({ snaps, obs, ops, seed: sc.seed })) failures.push(`${sc.name}: ${m}`)
    if (problems.length) failures.push(`${sc.name}: ${problems.join(' | ')}`)
    results.push(row)
    await ctx.close()
  }
} finally {
  await browser.close()
  await server.close()
}
if (v1WriteAttempts.length) failures.push(`R3: a lógica pura tentou gravar na v1 (${v1WriteAttempts.length})`)

const out = process.argv[2] ?? join(ROOT, 'tests/output/avisos.json')
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, JSON.stringify({ results, failures }, null, 2))
for (const r of results) console.log(`${r.steps.every((s) => s.ok) ? 'ok   ' : 'FALHA'} ${r.name}\n       ${r.steps.map((s) => `[${s.tela.join(',') || '—'}]`).join(' ')}`)
console.log(failures.length ? `\nFALHAS (${failures.length}):\n- ${failures.join('\n- ')}` : '\nR6, R7, R20 e R26 no navegador, e R3 em todos os cenários: tudo conforme')
process.exit(failures.length ? 1 : 0)
