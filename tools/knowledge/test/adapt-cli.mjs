// Executa src/knowledge/adapter.ts (TypeScript) num processo separado, para funcionar no Node 22
// (que precisa de --experimental-strip-types) e no Node 24. Entrada: { catalog, key } em JSON no stdin.
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const { adaptModule } = await import(pathToFileURL(join(repo, 'src/knowledge/adapter.ts')).href)
const { catalog, key } = JSON.parse(readFileSync(0, 'utf8'))
try {
  process.stdout.write(JSON.stringify({ ok: true, module: adaptModule(catalog, key) }))
} catch (e) {
  process.stdout.write(JSON.stringify({ ok: false, error: String(e.message), adapterError: e?.constructor?.name === 'AdapterError' }))
}
