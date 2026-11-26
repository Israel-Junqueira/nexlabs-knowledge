// Carrega uma árvore knowledge/ (ou uma fixture) como { 'caminho/relativo.json': valor }.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

export function loadTree(root) {
  const files = {}
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name)
      if (statSync(full).isDirectory()) {
        if (name === 'schema') continue // contratos não são dados
        walk(full)
      } else if (name.endsWith('.json')) {
        const rel = relative(root, full).split(sep).join('/')
        const text = readFileSync(full, 'utf8')
        try {
          files[rel] = JSON.parse(text)
        } catch (e) {
          files[rel] = { __parseError: String(e.message) }
        }
      }
    }
  }
  walk(root)
  return files
}
