// Executa o carregador da aplicação (src/knowledge/catalog-core.ts) e o adaptador num processo separado,
// para funcionar no Node 22 (--experimental-strip-types) e no Node 24. Mesmo modelo do adapt-cli.mjs.
// Entrada (stdin, JSON): { files: { caminhoDeImportação: valor }, prefix, key? }.
// Saída: { ok: true, keys, module? } ou { ok: false, error, loadError, adapterError }.
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const { toCatalog } = await import(pathToFileURL(join(repo, 'src/knowledge/catalog-core.ts')).href)
const { adaptModule } = await import(pathToFileURL(join(repo, 'src/knowledge/adapter.ts')).href)
const { files, prefix, key } = JSON.parse(readFileSync(0, 'utf8'))
try {
  const catalog = toCatalog(files, prefix)
  const out = { ok: true, keys: Object.keys(catalog) }
  if (key) out.module = adaptModule(catalog, key)
  process.stdout.write(JSON.stringify(out))
} catch (e) {
  const kind = e?.constructor?.name
  process.stdout.write(JSON.stringify({ ok: false, error: String(e.message), loadError: kind === 'CatalogLoadError', adapterError: kind === 'AdapterError' }))
}
