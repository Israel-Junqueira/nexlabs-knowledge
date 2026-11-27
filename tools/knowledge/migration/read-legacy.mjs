// Lê o M01 atual (somente leitura) e imprime como JSON. Usado pelo extrator e pelos testes.
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const base = join(resolve(dirname(fileURLToPath(import.meta.url)), '../../..'), 'src/content/aws-global-infra')
const { nodes, groups } = await import(pathToFileURL(join(base, 'nodes.ts')).href)
const { relations } = await import(pathToFileURL(join(base, 'relations.ts')).href)
const { content } = await import(pathToFileURL(join(base, 'content.ts')).href)
// index.ts importa sem extensão e não pode ser carregado direto; os metadados do módulo são lidos do texto.
const index = readFileSync(join(base, 'index.ts'), 'utf8')
const str = (key) => /'((?:[^'\\]|\\.)*)'/.exec(index.slice(index.indexOf(`${key}:`)))[1]
const area = /area:\s*\{\s*id:\s*'([^']+)',\s*label:\s*'([^']+)',\s*icon:\s*'([^']+)'\s*\}/.exec(index)
const module = { id: str('id'), title: str('title'), tagline: str('tagline'), rootId: str('rootId'), area: { id: area[1], label: area[2], icon: area[3] } }
process.stdout.write(JSON.stringify({ nodes, groups, relations, content, module }))
