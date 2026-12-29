// 5.1b, etapa 8c (CV-3): TESTE REAL da criação e da remoção de perfis no Windows/NTFS (Dec-195; plano, seção 14.54).
// FORA dos mutantes e da suíte de unidade: `node --test tests/progress/real/r27-perfis-real.test.mjs`, uma vez em cada Node.
// Usa EXCLUSIVAMENTE diretórios temporários criados por este teste (fora do OneDrive) e o único processo auxiliar que ele mesmo cria
// (um `node` com o diretório de trabalho dentro do perfil), encerrado por PID. Nunca toca em `C:\nexlabs-medicoes`.
// As semânticas da renomeação no Windows (junção, handle aberto, diretório em uso) eram "esperadas, não comprovadas": ESTE teste as observa e
// registra o que de fato ocorre; as asserções verificam as INVARIANTES da remoção (nunca segue junção, nunca remove fora do perfil,
// o estado final coincide com o evento, o perfil é preservado em qualquer falha), e não a mecânica interna do Windows.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { closeSync, existsSync, lstatSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createProfile, removeProfile } from '../r27/perfis.mjs'

const WINDOWS = process.platform === 'win32'
const skip = WINDOWS ? false : 'só no Windows'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const raiz = mkdtempSync(join(tmpdir(), 'r27pr-'))
const pids = new Set()
const abertos = new Set()
after(() => {
  for (const fd of abertos) { try { closeSync(fd) } catch {} }
  for (const pid of pids) { try { process.kill(pid, 'SIGKILL') } catch {} }
  rmSync(raiz, { recursive: true, force: true })
})

const writer = () => ({ lines: [], async append(tipo, dados) { this.lines.push({ tipo, dados }); return { ok: true } } })
let n = 0
async function novoPerfil(nome = 'p') {
  const base = join(raiz, `b${++n}`)
  mkdirSync(base)
  const c = await createProfile({ base, id: 'm1', nome })
  assert.equal(c.ok, true, String(c.error))
  return { base, c }
}
const remover = (c, w, o = {}) => removeProfile({ writer: w, paths: c, identidade: c.identidade, nome: 'p', limpeza: 'confirmada', linhaConfirmada: true, ...o })
const resultado = (w) => w.lines.filter((l) => l.dados.subtipo === 'perfil-remocao-resultado').map((l) => l.dados)

test('identidade real: dev e ino do perfil criado coincidem com o lstat (BigInt)', { skip }, async () => {
  const { c } = await novoPerfil()
  const st = lstatSync(c.perfil, { bigint: true })
  assert.equal(c.identidade.dev, st.dev)
  assert.equal(c.identidade.ino, st.ino)
  assert.equal(st.isDirectory(), true)
})

test('remoção real de uma árvore: renomeia, remove só arquivos e diretórios vazios, confirma por lstat; evento com caminho e contagens', { skip }, async () => {
  const { c } = await novoPerfil()
  mkdirSync(join(c.perfil, 'a', 'b'), { recursive: true })
  writeFileSync(join(c.perfil, 'x.txt'), 'x')
  writeFileSync(join(c.perfil, 'a', 'y.txt'), 'y')
  writeFileSync(join(c.perfil, 'a', 'b', 'z.txt'), 'z')
  const w = writer()
  const r = await remover(c, w)
  assert.equal(r.acao, 'tentada')
  assert.equal(r.estado, 'confirmada', JSON.stringify(r))
  assert.equal(existsSync(c.perfil), false)
  assert.equal(existsSync(c.removendo), false)
  const ev = resultado(w)[0]
  assert.deepEqual([ev.entradasRemovidas.arquivos, ev.entradasRemovidas.diretorios >= 3], [3, true])
  assert.equal(w.lines[0].dados.subtipo, 'perfil-remocao-iniciada', 'a intenção vem antes')
  assert.equal(existsSync(join(c.perfisDir)), true, 'o diretório `perfis` não é removido')
})

test('junção dentro do perfil: a remoção PÁRA no ponto de reparse, não segue nem remove o alvo, e o perfil fica preservado', { skip }, async () => {
  const { c } = await novoPerfil()
  const alvo = join(raiz, `alvo${++n}`)
  mkdirSync(alvo)
  writeFileSync(join(alvo, 'NAO-REMOVER.txt'), 'importante')
  writeFileSync(join(c.perfil, 'antes.txt'), 'x')
  symlinkSync(alvo, join(c.perfil, 'juncao'), 'junction')
  const w = writer()
  const r = await remover(c, w)
  assert.equal(r.estado, 'falha', JSON.stringify(r))
  assert.equal(readFileSync(join(alvo, 'NAO-REMOVER.txt'), 'utf8'), 'importante', 'o alvo da junção ficou intacto')
  assert.equal(existsSync(join(alvo)), true)
  assert.equal(resultado(w)[0].resultado, 'falha')
  // o que restou continua sob o perfil (renomeado ou não), nunca foi tocado fora dele
  const restou = existsSync(c.perfil) || existsSync(c.removendo)
  assert.equal(restou, true, 'perfil preservado')
  assert.match(JSON.stringify(r.detalhe ?? r), /ponto-de-reparse/)
})

test('junção NO LUGAR do perfil antes da operação: a identidade e o tipo são recusados; o alvo não é tocado', { skip }, async () => {
  const { c } = await novoPerfil()
  const alvo = join(raiz, `alvo${++n}`)
  mkdirSync(alvo)
  writeFileSync(join(alvo, 'NAO-REMOVER.txt'), 'importante')
  rmSync(c.perfil, { recursive: true })
  symlinkSync(alvo, c.perfil, 'junction')
  const w = writer()
  const r = await remover(c, w)
  assert.notEqual(r.estado, 'confirmada', JSON.stringify(r))
  assert.equal(readFileSync(join(alvo, 'NAO-REMOVER.txt'), 'utf8'), 'importante')
  assert.equal(existsSync(alvo), true)
})

test('observação: renomear uma JUNÇÃO renomeia o link e não o alvo (semântica do Windows registrada)', { skip }, () => {
  const alvo = join(raiz, `alvo${++n}`)
  mkdirSync(alvo)
  writeFileSync(join(alvo, 'f.txt'), 'f')
  const j = join(raiz, `j${n}`)
  symlinkSync(alvo, j, 'junction')
  const j2 = `${j}.removendo`
  renameSync(j, j2)
  assert.equal(existsSync(j), false)
  assert.equal(lstatSync(j2).isSymbolicLink(), true, 'o que foi renomeado é o ponto de reparse')
  assert.equal(readFileSync(join(alvo, 'f.txt'), 'utf8'), 'f', 'o alvo continua no lugar')
})

test('diretório com um arquivo ABERTO (handle) dentro: a remoção termina de forma coerente (confirmada, ou falha com perfil preservado)', { skip }, async () => {
  const { c } = await novoPerfil()
  const f = join(c.perfil, 'aberto.lock')
  writeFileSync(f, 'x')
  const fd = openSync(f, 'r')
  abertos.add(fd)
  const w = writer()
  const r = await remover(c, w)
  const ev = resultado(w)[0]
  assert.equal(ev.resultado, r.estado)
  if (r.estado === 'confirmada') {
    assert.equal(existsSync(c.perfil) || existsSync(c.removendo), false)
    console.log('# observado: o Windows permitiu remover/renomear com handle aberto neste ambiente')
  } else {
    assert.equal(existsSync(c.perfil) || existsSync(c.removendo), true, 'falha: perfil preservado')
    console.log(`# observado: com handle aberto a remoção terminou como "${r.estado}"`)
  }
  closeSync(fd)
  abertos.delete(fd)
})

test('diretório em uso como diretório de trabalho de outro processo: a renomeação falha, o perfil é preservado e o resultado é "falha"', { skip }, async () => {
  const { c } = await novoPerfil()
  const filho = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { cwd: c.perfil, stdio: 'ignore', windowsHide: true })
  pids.add(filho.pid)
  try {
    await sleep(400)
    const w = writer()
    const r = await remover(c, w)
    assert.equal(r.estado, 'falha', JSON.stringify(r))
    assert.equal(existsSync(c.perfil), true, 'não foi renomeado nem removido')
    assert.equal(resultado(w)[0].resultado, 'falha')
    assert.equal(resultado(w).length, 1, 'uma única tentativa')
  } finally {
    try { process.kill(filho.pid, 'SIGKILL') } catch {}
    pids.delete(filho.pid)
  }
  await sleep(300)
  // depois que o processo saiu, a remoção (nova medição de teste) funciona
  const w2 = writer()
  const r2 = await remover(c, w2)
  assert.equal(r2.estado, 'confirmada', JSON.stringify(r2))
})

test('expiração real: nenhuma operação nova é emitida depois do vencimento; resultado "expirada"; o perfil não é apagado por inteiro', { skip }, async () => {
  const { c } = await novoPerfil()
  for (let i = 0; i < 20; i += 1) writeFileSync(join(c.perfil, `f${i}.txt`), 'x')
  const w = writer()
  let ops = 0
  const r = await remover(c, w, { limitMs: 60, hooks: { antes: async () => { ops += 1; await sleep(25) } } })
  assert.equal(r.estado, 'expirada', JSON.stringify(r))
  const antes = ops
  await sleep(300)
  assert.ok(ops <= antes + 1, `depois da expiração no máximo uma operação em andamento (${antes} → ${ops})`)
  assert.equal(readdirSync(c.perfisDir).length >= 1, true, 'resta o perfil (renomeado ou não)')
  assert.equal(resultado(w)[0].resultado, 'expirada')
})

test('limpeza do próprio teste: nada sobrou além do diretório temporário que o `after` remove', { skip }, () => {
  assert.equal(pids.size, 0)
  assert.equal(abertos.size, 0)
})
