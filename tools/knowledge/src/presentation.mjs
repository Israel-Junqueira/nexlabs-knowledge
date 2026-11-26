// Lê do código do app (somente leitura) quais ícones e diagramas existem,
// para que o validador recuse chaves que a interface não conseguiria desenhar.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

function objectKeys(source, constName) {
  const start = source.indexOf(`const ${constName}`)
  if (start < 0) throw new Error(`objeto ${constName} não encontrado`)
  const open = source.indexOf('{', source.indexOf('=', start))
  let depth = 0
  let end = open
  for (; end < source.length; end++) {
    if (source[end] === '{') depth++
    else if (source[end] === '}' && --depth === 0) break
  }
  const body = source.slice(open + 1, end)
  const keys = new Set()
  // chaves no primeiro nível: `nome:` ou `'nome-com-hifen':`
  let level = 0
  const re = /(['"]?)([a-z0-9][a-z0-9-]*)\1\s*:/gi
  let last = 0
  for (const m of body.matchAll(re)) {
    for (const ch of body.slice(last, m.index)) {
      if (ch === '{') level++
      else if (ch === '}') level--
    }
    last = m.index
    if (level === 0) keys.add(m[2])
  }
  return keys
}

export function loadPresentation(repoRoot) {
  const icons = new Set()
  for (const f of readdirSync(join(repoRoot, 'src/assets/aws'))) if (f.endsWith('.svg')) icons.add(f.slice(0, -4))
  const iconsTs = readFileSync(join(repoRoot, 'src/icons/index.tsx'), 'utf8')
  for (const name of ['AWS_ALIAS', 'CUSTOM', 'LUCIDE']) for (const k of objectKeys(iconsTs, name)) icons.add(k)
  const diagramsTs = readFileSync(join(repoRoot, 'src/diagrams/index.tsx'), 'utf8')
  const diagrams = objectKeys(diagramsTs, 'DIAGRAMS')
  return { icons, diagrams }
}
