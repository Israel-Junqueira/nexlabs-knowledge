// Recusa publicar se a configuração do Wrangler for diferente da autorizada (ver docs/infra/CLOUDFLARE.md).
// Lista de permissão: qualquer chave nova (bindings, routes, main, build, env...) é recusada.
// Uso: node tools/infra/check-wrangler.mjs [pasta-do-projeto]. Sem dependências: não precisa do `npm ci`.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL('../../', import.meta.url))

// Valores exatos. Além destas chaves, só existe `compatibility_date`, validada à parte.
const FIXED = {
  $schema: './node_modules/wrangler/config-schema.json',
  name: 'nexlabs-knowledge',
  assets: { directory: './dist' },
  workers_dev: false,
  preview_urls: false,
}
const ALLOWED_KEYS = [...Object.keys(FIXED), 'compatibility_date']

// Outras configurações, arquivos de variáveis e arquivos do npm, que mudariam o que o Wrangler publica, o código que
// roda com o token ou para onde ele é enviado. O npm-shrinkwrap.json teria prioridade sobre o package-lock.json.
const FORBIDDEN_FILES =
  /^(wrangler\.toml|wrangler\.json|cloudflare\.config\.[cm]?[jt]s|\.npmrc|npm-shrinkwrap\.json|\.env(\..*)?|\.dev\.vars(\..*)?)$/i

// O Wrangler encerra um comentário `//` também em um \r isolado; um leitor que só considere \n deixaria passar o que vem
// depois. Recusa esse caso e outros caracteres de controle ou separadores que parsers tratam de formas diferentes.
const AMBIGUOUS_CHARS = /\r(?!\n)|[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u2028\u2029\uFEFF]/

const REGISTRY = 'https://registry.npmjs.org/'

// Formato aceito no package-lock.json. O que não estiver aqui (como `name`, que dá a uma pasta a identidade de outro
// pacote, ou `link`) é recusado.
const PACKAGE_NAME = '(?:@[a-z0-9~-][a-z0-9._~-]*/)?[a-z0-9~-][a-z0-9._~-]*'
const LOCK_PATH = new RegExp(`^node_modules/${PACKAGE_NAME}(?:/node_modules/${PACKAGE_NAME})*$`)
const LOCK_KEYS = ['name', 'version', 'lockfileVersion', 'requires', 'packages']
const ENTRY_FIELDS = new Set(
  ('version resolved integrity inBundle bundleDependencies dependencies optionalDependencies peerDependencies ' +
    'peerDependenciesMeta dev optional devOptional peer license engines funding bin cpu os libc hasInstallScript deprecated').split(' '),
)
const VERSION = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/
const INTEGRITY = /^sha512-[A-Za-z0-9+/]{86}==$/ // um único hash: uma lista permitiria um conteúdo alternativo

// Dependências só podem ser pedidas ao registro, por versão ou intervalo semver. URL, git, `file:`, atalho do GitHub,
// alias `npm:` e tags ficam de fora: o npm poderia consultar uma origem arbitrária ou trocar o pacote.
const NAME_ONLY = new RegExp(`^${PACKAGE_NAME}$`)
const DEPENDENCY_MAPS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']
// Versão parcial (1, 1.x, 1.2) ou completa; o sufixo de pré-lançamento só vale na completa.
const NUM = String.raw`(?:\d+|[xX*])`
const PARTIAL = String.raw`${NUM}(?:\.${NUM}(?:\.${NUM}(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?)?)?`
const COMPARATOR = new RegExp(`^(?:\\^|~|>=|<=|>|<|=)?${PARTIAL}$`)
const HYPHEN_RANGE = new RegExp(`^${PARTIAL} - ${PARTIAL}$`)
const TARBALL_SUFFIX = /\.(tgz|tar|tar\.gz)$/i // o npm leria como caminho de arquivo

const isVersion = (v) => typeof v === 'string' && VERSION.test(v) && !TARBALL_SUFFIX.test(v)
const isRange = (spec) =>
  typeof spec === 'string' &&
  spec.split('||').every((part) => {
    const range = part.replace(/^ +| +$/g, '') // só espaços: quebra de linha não é separador aceito
    const tokens = HYPHEN_RANGE.test(range) ? range.split(' - ') : range.split(/ +/)
    return tokens.every((token) => COMPARATOR.test(token) && !TARBALL_SUFFIX.test(token))
  })

const errors = []
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

function compare(actual, expected, path) {
  if (!isObject(expected)) {
    if (actual !== expected) errors.push(`"${path}" deve ser ${JSON.stringify(expected)}`)
    return
  }
  if (!isObject(actual)) {
    errors.push(`"${path}" deve ser um objeto`)
    return
  }
  for (const key of Object.keys(actual)) {
    if (!Object.hasOwn(expected, key)) errors.push(`chave não autorizada: "${path}.${key}"`)
  }
  for (const key of Object.keys(expected)) compare(actual[key], expected[key], `${path}.${key}`)
}

// O JSON.parse aceita chave repetida em silêncio (vale a última). Recebe um texto que ele já aceitou.
function findDuplicateKeys(json) {
  const tokens = json.match(/"(?:\\.|[^"\\])*"|[{}[\]:]/g) ?? []
  const open = [] // um conjunto de chaves por objeto aberto; null para listas
  const duplicates = []
  tokens.forEach((token, i) => {
    if (token === '{') open.push(new Set())
    else if (token === '[') open.push(null)
    else if (token === '}' || token === ']') open.pop()
    else if (token.startsWith('"') && tokens[i + 1] === ':') {
      const key = JSON.parse(token) // compara o nome decodificado: "n\u0061me" é "name"
      const keys = open.at(-1)
      if (keys.has(key)) duplicates.push(key)
      keys.add(key)
    }
  })
  return duplicates
}

// Confere os pedidos de dependência de um package.json ou de uma entrada do lock.
function checkSpecs(entry, where) {
  for (const field of DEPENDENCY_MAPS) {
    const map = entry[field]
    if (map === undefined) continue
    if (!isObject(map)) {
      errors.push(`"${field}" deve ser um objeto: ${where}`)
      continue
    }
    for (const [name, spec] of Object.entries(map)) {
      if (!NAME_ONLY.test(name) || !isRange(spec)) {
        errors.push(`especificação de dependência não autorizada: ${where} (${field}.${name})`)
      }
    }
  }
  const bundle = entry.bundleDependencies
  if (bundle === undefined) return
  if (!Array.isArray(bundle)) errors.push(`"bundleDependencies" deve ser uma lista: ${where}`)
  else if (!bundle.every((name) => typeof name === 'string' && NAME_ONLY.test(name))) {
    errors.push(`nome inválido em "bundleDependencies": ${where}`)
  }
}

// Uma entrada incorporada (inBundle) vem dentro do tarball do pacote pai: não pode ter origem nem hash próprios, e o
// pai precisa declará-la em `bundleDependencies` e em suas dependências.
function isBundled(packages, path, entry) {
  const cut = path.lastIndexOf('/node_modules/')
  if (entry.inBundle !== true || entry.resolved !== undefined || entry.integrity !== undefined || cut < 0) return false
  const parent = packages[path.slice(0, cut)]
  const name = path.slice(cut + '/node_modules/'.length)
  return (
    isObject(parent) &&
    parent.inBundle === undefined &&
    Array.isArray(parent.bundleDependencies) &&
    parent.bundleDependencies.includes(name) &&
    (Object.hasOwn(parent.dependencies ?? {}, name) || Object.hasOwn(parent.optionalDependencies ?? {}, name))
  )
}

// Cada pacote precisa vir do registro do npm, no tarball do próprio nome e versão. Confere a identidade, não o
// conteúdo nem se a versão é a desejada: mudanças no lock continuam precisando de revisão.
function checkLock(lock) {
  for (const key of Object.keys(lock)) {
    if (!LOCK_KEYS.includes(key)) errors.push(`chave não autorizada no package-lock.json: ${key}`)
  }
  if (lock.lockfileVersion !== 3 || !isObject(lock.packages)) {
    errors.push('o package-lock.json deve ter lockfileVersion 3 e "packages"')
    return
  }
  const hashes = new Map()
  for (const [path, entry] of Object.entries(lock.packages)) {
    if (path === '') {
      if (isObject(entry)) checkSpecs(entry, 'raiz do package-lock.json')
      else errors.push('entrada raiz inválida no package-lock.json')
      continue
    }
    if (!LOCK_PATH.test(path) || !isObject(entry)) {
      errors.push(`entrada inválida no lock: ${path}`)
      continue
    }
    for (const field of Object.keys(entry)) {
      if (!ENTRY_FIELDS.has(field)) errors.push(`campo não autorizado no lock: ${path} (${field})`)
    }
    checkSpecs(entry, path)
    if (entry.inBundle !== undefined) {
      if (!isBundled(lock.packages, path, entry)) {
        errors.push(`entrada incorporada (inBundle) sem vínculo válido ou com origem própria: ${path}`)
      }
      if (!isVersion(entry.version)) errors.push(`versão inválida em entrada incorporada (inBundle): ${path}`)
      continue
    }
    const { resolved, integrity, version } = entry
    if (typeof resolved !== 'string' || !resolved.startsWith(REGISTRY) || !INTEGRITY.test(integrity)) {
      errors.push(`pacote fora do registro do npm ou sem sha512 no lock: ${path}`)
      continue
    }
    const name = path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length)
    if (!isVersion(version) || resolved !== `${REGISTRY}${name}/-/${name.split('/').pop()}-${version}.tgz`) {
      errors.push(`"resolved" não corresponde ao nome e à versão: ${path}`)
    }
    // O npm guarda o cache pelo hash: o mesmo hash em pacotes diferentes poderia trocar o conteúdo de um pelo do outro.
    if (hashes.has(integrity) && hashes.get(integrity) !== resolved) errors.push(`integrity repetido em pacotes diferentes: ${path}`)
    hashes.set(integrity, resolved)
  }
}

// O Wrangler roda no passo que recebe o token: precisa ser o pacote oficial, em versão exata.
function checkDependencies() {
  let manifest, lock
  try {
    manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
    lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'))
  } catch (error) {
    errors.push(`não foi possível ler package.json ou package-lock.json: ${error.message}`)
    return
  }
  if (!isObject(lock)) {
    errors.push('o package-lock.json deve conter um objeto')
    return
  }
  checkLock(lock)
  if (!isObject(manifest)) {
    errors.push('o package.json deve conter um objeto')
    return
  }
  checkSpecs(manifest, 'package.json')
  // Também pedem pacotes ao npm, em formatos que a conferência acima não cobre.
  for (const key of ['overrides', 'workspaces', 'bundledDependencies']) {
    if (manifest[key] !== undefined) errors.push(`chave não autorizada no package.json: ${key}`)
  }
  const version = manifest.devDependencies?.wrangler
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) {
    errors.push('"devDependencies.wrangler" deve ser uma versão exata, como 1.2.3')
    return
  }
  const wrangler = lock.packages?.['node_modules/wrangler']
  if (wrangler?.resolved !== `${REGISTRY}wrangler/-/wrangler-${version}.tgz` || wrangler.name !== undefined) {
    errors.push(`o package-lock.json deve resolver o pacote oficial wrangler ${version}`)
  }
}

// Exige uma data que exista no calendário e não esteja no futuro (UTC).
function isValidDate(value) {
  const match = typeof value === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const [, year, month, day] = match.map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.toISOString().slice(0, 10) === value && value <= new Date().toISOString().slice(0, 10)
}

for (const name of readdirSync(root)) {
  if (FORBIDDEN_FILES.test(name)) errors.push(`arquivo não autorizado na raiz: ${name}`)
}
if (existsSync(join(root, '.wrangler', 'deploy', 'config.json'))) {
  errors.push('arquivo não autorizado: .wrangler/deploy/config.json (redireciona a configuração)')
}

checkDependencies()

let config
try {
  const text = readFileSync(join(root, 'wrangler.jsonc'), 'utf8')
  if (AMBIGUOUS_CHARS.test(text)) throw new Error('caractere de controle, \\r isolado ou separador Unicode')
  // Remove comentários, preservando as strings. Vírgula sobrando é recusada pelo JSON.parse.
  const json = text.replace(/("(?:\\.|[^"\\\r\n])*")|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g, (_, string) => string ?? ' ')
  config = JSON.parse(json)
  for (const key of findDuplicateKeys(json)) errors.push(`chave repetida: "${key}"`)
} catch (error) {
  errors.push(`não foi possível ler wrangler.jsonc: ${error.message}`)
}

if (config !== undefined) {
  if (!isObject(config)) {
    errors.push('wrangler.jsonc deve conter um objeto')
  } else {
    for (const key of Object.keys(config)) {
      if (!ALLOWED_KEYS.includes(key)) errors.push(`chave não autorizada: "${key}"`)
    }
    for (const [key, expected] of Object.entries(FIXED)) compare(config[key], expected, key)
    if (!isValidDate(config.compatibility_date)) {
      errors.push('"compatibility_date" deve ser uma data existente, AAAA-MM-DD, não futura')
    }
  }
}

if (errors.length > 0) {
  console.error('Configuração de publicação recusada:')
  for (const error of errors) console.error(`  - ${error}`)
  process.exit(1)
}
console.log('Configuração de publicação autorizada.')
