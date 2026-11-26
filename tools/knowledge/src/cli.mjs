#!/usr/bin/env node
// Uso: node src/cli.mjs <pasta knowledge> [--json] [--no-presentation] [--repo <raiz do repositório>]
// Código de saída: 0 = válido; 1 = há erros; 2 = sem erros, mas com pendências de decisão.
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadTree } from './load.mjs'
import { loadPresentation } from './presentation.mjs'
import { validateTree } from './validate.mjs'

const args = process.argv.slice(2)
const flag = (f) => args.includes(f)
const opt = (f) => (args.includes(f) ? args[args.indexOf(f) + 1] : undefined)
const target = resolve(args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--repo') ?? join(dirname(fileURLToPath(import.meta.url)), '../../../knowledge'))
const repo = resolve(opt('--repo') ?? join(dirname(fileURLToPath(import.meta.url)), '../../..'))

const presentation = flag('--no-presentation') ? undefined : loadPresentation(repo)
const tree = loadTree(target)
const result = validateTree(tree, { presentation })

if (flag('--json')) {
  console.log(JSON.stringify({ target, files: Object.keys(tree).length, ...result }, null, 2))
} else {
  console.log(`Catálogo: ${target}`)
  console.log(`Arquivos JSON lidos: ${Object.keys(tree).length}`)
  if (presentation) console.log(`Ícones conhecidos no app: ${presentation.icons.size} · diagramas: ${presentation.diagrams.size}`)
  for (const e of result.errors) console.log(`ERRO      ${e.code}  ${e.file}  ${e.message}`)
  for (const p of result.pending) console.log(`PENDENTE  ${p.code}  ${p.file}  ${p.message}`)
  console.log(
    result.errors.length
      ? `REPROVADO: ${result.errors.length} erro(s), ${result.pending.length} pendência(s).`
      : result.pending.length
        ? `PENDENTE: nenhum erro, ${result.pending.length} pendência(s) de decisão.`
        : 'VÁLIDO: nenhum erro e nenhuma pendência.',
  )
}
process.exit(result.errors.length ? 1 : result.pending.length ? 2 : 0)
