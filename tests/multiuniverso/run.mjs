// Validação completa da Missão 134.1. Uso (da raiz): node tests/multiuniverso/run.mjs
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..')
const TESTS = join(ROOT, 'tests')
const KIT = join(ROOT, 'tools/knowledge')
const RUN = new Date().toISOString().replace(/[:.]/g, '-')
const O = `output/multiuniverso/${RUN}`
const out = join(TESTS, O)
mkdirSync(dirname(out), { recursive: true })
mkdirSync(out) // falha (EEXIST) se a pasta já existir: nenhuma evidência é sobrescrita
console.log(`evidências: ${out}`)

const sha = (b) => createHash('sha256').update(b).digest('hex')
const treeHash = (dir) => sha(readdirSync(dir, { recursive: true }).sort()
  .filter((f) => statSync(join(dir, f)).isFile()).map((f) => `${f}:${sha(readFileSync(join(dir, f)))}`).join('\n'))
const REF = join(TESTS, 'baseline/reference')
const refBefore = treeHash(REF)
const knowledgeBefore = treeHash(join(ROOT, 'knowledge'))
const manifest = (dir) => JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')).scenes
const need = (ok, msg) => { if (!ok) throw new Error(msg) }

const npm = (script) => ({ cmd: `npm run ${script}` })
const published = { NEXLABS_DIST: 'baseline/build-publicado' }
const steps = [
  { name: 'pre-condicoes', fn: () => {
    const s = manifest(REF)
    need(s.length === 17, `referência com ${s.length} cenas`)
    for (const c of s) need(!c.error && sha(readFileSync(join(REF, `${c.name}.png`))) === c.sha256, `referência alterada: ${c.name}`)
    need(existsSync(join(TESTS, 'output/base/manifest.json')) && existsSync(join(TESTS, 'output/dist-base/index.html')), 'faltam as capturas ou o build da base')
  } },
  { name: 'kit-testes', cwd: KIT, cmd: 'npm test' },
  { name: 'validador', cwd: KIT, ...npm('validate') },
  { name: 'progresso', cwd: ROOT, args: ['--test', 'tests/progress/unit/*.test.mjs'] },
  { name: 'typescript', cwd: ROOT, cmd: 'npx tsc -p .' },
  { name: 'build', cwd: ROOT, ...npm('build') },
  { name: 'build-multi', cwd: ROOT, ...npm('build:multi') },
  { name: 'navegador', cwd: TESTS, args: ['multiuniverso/check.mjs'], env: { MU_OUT: out }, needs: ['build', 'build-multi'] },
  { name: 'cenas-candidato', cwd: TESTS, args: ['baseline/capture.mjs', `${O}/cenas-candidato`], needs: ['build'] },
  { name: 'cenas-sem-erro', needs: ['cenas-candidato'], fn: () => {
    const s = manifest(join(out, 'cenas-candidato'))
    need(s.length === 17, `${s.length} cenas`)
    const bad = s.filter((c) => c.error || c.problems.length)
    need(!bad.length, `cenas com erro: ${bad.map((c) => c.name).join(', ')}`)
  } },
  { name: 'cmp-referencia-original', cwd: TESTS, args: ['baseline/compare.mjs', 'baseline/reference', `${O}/cenas-candidato`, '0.05', `${O}/diff-referencia`], needs: ['cenas-candidato'] },
  { name: 'cenas-publicado-local', cwd: TESTS, args: ['baseline/capture.mjs', `${O}/cenas-publicado-local`], env: published },
  { name: 'cmp-publicado-local', cwd: TESTS, args: ['baseline/compare.mjs', `${O}/cenas-publicado-local`, `${O}/cenas-candidato`, '0.05', `${O}/diff-publicado`], needs: ['cenas-candidato', 'cenas-publicado-local'] },
  { name: 'diagnostico-publicado-x-referencia', info: true, cwd: TESTS, args: ['baseline/compare.mjs', 'baseline/reference', `${O}/cenas-publicado-local`, '0.05'], needs: ['cenas-publicado-local'] },
  { name: 'cmp-base', cwd: TESTS, args: ['baseline/compare.mjs', 'output/base', `${O}/cenas-candidato`, '0.05', `${O}/diff-base`], needs: ['cenas-candidato'] },
  { name: 'interacoes', cwd: TESTS, args: ['baseline/interactions.mjs', `${O}/interacoes.json`], needs: ['build'] },
  { name: 'referencia-e-knowledge-intactos', fn: () => {
    need(treeHash(REF) === refBefore, 'baseline/reference mudou')
    need(treeHash(join(ROOT, 'knowledge')) === knowledgeBefore, 'knowledge/ mudou')
  } },
]

const report = []
for (const s of steps) {
  const blocked = (s.needs ?? []).filter((n) => report.find((r) => r.etapa === n)?.saida !== 0)
  let saida = null
  let log = ''
  if (blocked.length) log = `não executada: depende de ${blocked.join(', ')}`
  else if (s.fn) {
    try { s.fn(); saida = 0 } catch (e) { saida = 1; log = e.message }
  } else {
    const opts = { cwd: s.cwd, encoding: 'utf8', env: { ...process.env, ...s.env }, shell: Boolean(s.cmd), timeout: 600_000, maxBuffer: 64 * 1024 * 1024 }
    const r = s.cmd ? spawnSync(s.cmd, opts) : spawnSync(process.execPath, s.args, opts)
    saida = r.status
    log = `${r.stdout ?? ''}${r.stderr ?? ''}${r.error ?? ''}${r.signal ? `\nsinal ${r.signal}` : ''}`
  }
  writeFileSync(join(out, `${s.name}.log`), log)
  report.push({ etapa: s.name, saida, informativa: Boolean(s.info), executada: !blocked.length })
  console.log(`${saida === 0 ? 'ok   ' : s.info ? 'info ' : 'FALHA'} ${s.name}: saída ${saida ?? 'sem código'}`)
}
const aprovado = report.every((r) => r.informativa || r.saida === 0)
writeFileSync(join(out, 'relatorio.json'), JSON.stringify({ aprovado, etapas: report }, null, 2))
console.log(aprovado ? 'VALIDAÇÃO APROVADA' : 'VALIDAÇÃO REPROVADA')
process.exit(aprovado ? 0 : 1)
