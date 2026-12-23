// 5.1b, etapa 8c, bloco (b): perfis exclusivos e remoção segura (Dec-195). O sistema de arquivos é simulado em memória para as falhas e as
// corridas (troca de componente por ponto de reparse, expiração, operação pendente); a remoção real, a junção real e o diretório bloqueado
// por handle ficam em `tests/progress/real/r27-perfis-real.test.mjs` (CV-3, Windows).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, win32 } from 'node:path'
import {
  ID_MAX, LSTAT_LIMIT_MS, PREFIX_MAX, REMOVAL_LIMIT_MS, createProfile, idText, isContained, isValidIdentifier, listProfiles, profilePaths, profileStateFromEvents, removeProfile,
} from '../r27/perfis.mjs'
import { MIN_FREE_BYTES, checkBase, generateIdentifier } from '../r27/guardas.mjs'

const BASE = 'C:\\nexlabs-medicoes'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

test('limites aprovados: 2 GiB, 32 caracteres, 120 de prefixo, 30 000 ms e 10 000 ms', () => {
  assert.equal(MIN_FREE_BYTES, 2 * 1024 ** 3)
  assert.equal(ID_MAX, 32)
  assert.equal(PREFIX_MAX, 120)
  assert.equal(REMOVAL_LIMIT_MS, 30000)
  assert.equal(LSTAT_LIMIT_MS, 10000)
})

test('identificador e prefixo: 32 e 120 caracteres passam, 33 e 121 não; o limite é só do prefixo', () => {
  assert.equal(isValidIdentifier('a'.repeat(32)), true)
  assert.equal(isValidIdentifier('a'.repeat(33)), false)
  for (const ruim of ['', '.x', 'a b', 'a/b', 'a\\b', '..', 'a:b']) assert.equal(isValidIdentifier(ruim), false, ruim)
  const fixo = join(BASE, 'm1', 'perfis').length + 1 // "\" antes do nome
  const nome120 = 'n'.repeat(Math.min(32, 120 - fixo))
  const p = profilePaths({ base: BASE, id: 'm1', nome: nome120 })
  assert.ok(p.tamanhoDoPrefixo <= 120)
  const baseLonga = `C:\\${'x'.repeat(120 - 3 - join('m1', 'perfis', 'n').length - 1)}`
  assert.equal(profilePaths({ base: baseLonga, id: 'm1', nome: 'n' }).tamanhoDoPrefixo, 120)
  assert.throws(() => profilePaths({ base: `${baseLonga}x`, id: 'm1', nome: 'n' }), /121 caracteres|prefixo/)
  assert.throws(() => profilePaths({ base: BASE, id: 'a'.repeat(33), nome: 'n' }), /identificador/)
  assert.throws(() => profilePaths({ base: 'relativo', id: 'm1', nome: 'n' }), /absoluto/)
  assert.throws(() => profilePaths({ base: BASE, id: 'm1', nome: 'n.removendo' }), /nome/)
  const p2 = profilePaths({ base: BASE, id: 'm1', nome: 'E001' })
  assert.equal(p2.perfil, 'C:\\nexlabs-medicoes\\m1\\perfis\\E001')
  assert.equal(p2.removendo, 'C:\\nexlabs-medicoes\\m1\\perfis\\E001.removendo')
})

test('isContained: fronteira de caminho, sem diferenciar maiúsculas, sem tratar o próprio diretório como contido', () => {
  assert.equal(isContained('C:\\a\\perfis\\E1\\x', 'C:\\a\\perfis\\E1'), true)
  assert.equal(isContained('C:\\A\\PERFIS\\e1\\x', 'c:\\a\\perfis\\E1'), true)
  assert.equal(isContained('C:\\a\\perfis\\E10\\x', 'C:\\a\\perfis\\E1'), false, 'prefixo parecido não é contenção')
  assert.equal(isContained('C:\\a\\perfis\\E1', 'C:\\a\\perfis\\E1'), false)
  assert.equal(isContained('C:\\a\\perfis\\E1\\..\\E2\\x', 'C:\\a\\perfis\\E1'), false, '.. é resolvido')
  assert.equal(isContained('C:\\a\\perfis\\E1\\', 'C:\\a\\perfis'), true)
  assert.equal(isContained('D:\\a\\perfis\\E1\\x', 'C:\\a\\perfis\\E1'), false)
})

// ---------------------------------------------------------------- sistema de arquivos simulado
function memFsp(initial, over = {}) {
  const nodes = new Map()
  let ino = 100n
  const key = (p) => win32.resolve(p).toLowerCase()
  const add = (p, type) => nodes.set(key(p), { type, ino: (ino += 1n), path: win32.resolve(p) })
  for (const [p, type] of initial) add(p, type)
  const calls = []
  const err = (code, op) => Object.assign(new Error(`${code} ${op}`), { code, syscall: op })
  const st = (n) => ({ dev: 1n, ino: n.ino, isDirectory: () => n.type === 'dir', isFile: () => n.type === 'file', isSymbolicLink: () => n.type === 'link' })
  const kids = (p) => [...nodes.values()].filter((n) => win32.dirname(n.path).toLowerCase() === key(p))
  const api = {
    nodes,
    calls,
    add,
    async lstat(p) {
      calls.push(['lstat', p])
      await over.lstat?.(p)
      const n = nodes.get(key(p))
      if (!n) throw err('ENOENT', 'lstat')
      return st(n)
    },
    async readdir(p) {
      calls.push(['readdir', p])
      await over.readdir?.(p)
      return kids(p).map((n) => win32.basename(n.path))
    },
    async rename(a, b) {
      calls.push(['rename', a, b])
      await over.rename?.(a, b)
      const n = nodes.get(key(a))
      if (!n) throw err('ENOENT', 'rename')
      for (const [k, v] of [...nodes]) {
        if (k === key(a) || k.startsWith(`${key(a)}\\`)) {
          nodes.delete(k)
          const np = win32.join(b, v.path.slice(win32.resolve(a).length))
          nodes.set(key(np), { ...v, path: win32.resolve(np) })
        }
      }
    },
    async unlink(p) {
      calls.push(['unlink', p])
      await over.unlink?.(p)
      nodes.delete(key(p))
    },
    async rmdir(p) {
      calls.push(['rmdir', p])
      await over.rmdir?.(p)
      if (kids(p).length) throw err('ENOTEMPTY', 'rmdir')
      nodes.delete(key(p))
    },
    async mkdir() {},
  }
  return api
}
function fakeWriter(failOn = []) {
  const events = []
  return {
    events,
    async append(tipo, dados) {
      const n = events.length + 1
      if (failOn.includes(n)) return { ok: false, falha: { tipo: 'erro', operacao: 'append', error: Object.assign(new Error('x'), { code: 'EIO', syscall: 'write' }) } }
      events.push({ tipo, ...dados })
      return { ok: true }
    },
  }
}
const P = profilePaths({ base: BASE, id: 'm1', nome: 'E001' })
const tree = () => [
  [P.perfil, 'dir'], [`${P.perfil}\\Default`, 'dir'], [`${P.perfil}\\Default\\a.txt`, 'file'], [`${P.perfil}\\Default\\sub`, 'dir'], [`${P.perfil}\\Default\\sub\\b.txt`, 'file'], [`${P.perfil}\\c.txt`, 'file'],
]
const run = (fsp, over = {}) => removeProfile({ writer: over.writer ?? fakeWriter(), fsp, paths: P, identidade: { dev: 1n, ino: fsp.nodes.get(P.perfil.toLowerCase()).ino }, nome: 'E001', limpeza: 'confirmada', linhaConfirmada: true, ...over })

test('condições da remoção: limpeza não confirmada, sem informação ou linha não confirmada preservam o perfil e não gravam nada', async () => {
  for (const [limpeza, linha, motivo] of [['nao-confirmada', true, 'limpeza-nao-confirmada'], ['informacao-ausente', true, 'limpeza-sem-informacao'], ['confirmada', false, 'linha-nao-confirmada']]) {
    const fsp = memFsp(tree())
    const w = fakeWriter()
    const r = await run(fsp, { writer: w, limpeza, linhaConfirmada: linha })
    assert.deepEqual([r.acao, r.motivo], ['preservado', motivo])
    assert.equal(w.events.length, 0)
    assert.equal(fsp.calls.length, 0, 'nenhuma operação no sistema de arquivos')
  }
})

test('a intenção é gravada ANTES de qualquer operação; se não for confirmada, a remoção não começa', async () => {
  const fsp = memFsp(tree())
  const w = fakeWriter([1])
  const r = await run(fsp, { writer: w })
  assert.deepEqual([r.acao, r.evento, r.removido], ['falha-de-persistencia', 'iniciada', false])
  assert.equal(fsp.calls.length, 0, 'nada foi tocado')
  assert.equal(fsp.nodes.has(P.perfil.toLowerCase()), true)
  // com a intenção confirmada, o primeiro evento precede o `rename`
  const fsp2 = memFsp(tree())
  const w2 = fakeWriter()
  const order = []
  const wrap = { async append(t, d) { order.push(`evento:${d.subtipo}`); return w2.append(t, d) } }
  const fsp3 = Object.assign(fsp2, { rename: ((orig) => async (a, b) => { order.push('rename'); return orig(a, b) })(fsp2.rename) })
  await run(fsp3, { writer: wrap })
  assert.deepEqual(order, ['evento:perfil-remocao-iniciada', 'rename', 'evento:perfil-remocao-resultado'])
})

test('remoção bem-sucedida: renomeia primeiro, só unlink de arquivo e rmdir de diretório vazio, confirma por lstat e grava o resultado com o caminho', async () => {
  const fsp = memFsp(tree())
  const w = fakeWriter()
  const r = await run(fsp, { writer: w })
  assert.equal(r.acao, 'tentada')
  assert.equal(r.estado, 'confirmada')
  assert.deepEqual(r.entradasRemovidas, { arquivos: 3, diretorios: 3 })
  assert.equal(fsp.calls.find((c) => c[0] === 'rename').at(1), P.perfil)
  assert.equal(fsp.calls.find((c) => c[0] === 'rename').at(2), P.removendo)
  assert.equal(fsp.calls.findIndex((c) => c[0] === 'rename'), 0, 'a renomeação é o primeiro ato')
  assert.deepEqual([...new Set(fsp.calls.map((c) => c[0]))].sort(), ['lstat', 'readdir', 'rename', 'rmdir', 'unlink'])
  assert.equal([...fsp.nodes.keys()].some((k) => k.startsWith(P.perfil.toLowerCase())), false)
  assert.deepEqual(w.events.map((e) => e.subtipo), ['perfil-remocao-iniciada', 'perfil-remocao-resultado'])
  assert.equal(w.events[0].caminho, P.perfil)
  assert.equal(w.events[0].caminhoRemovendo, P.removendo)
  assert.equal(w.events[1].resultado, 'confirmada')
  assert.equal(w.events[1].caminho, P.perfil)
  assert.deepEqual(w.events[1].entradasRemovidas, { arquivos: 3, diretorios: 3 })
  assert.equal(w.events[1].renomeado, true)
})

test('ponto de reparse no interior: a remoção PÁRA, sem seguir nem remover o ponto, e o resto fica preservado', async () => {
  const fsp = memFsp([...tree(), [`${P.perfil}\\Default\\sub\\j`, 'link'], [`${P.perfil}\\zzz.txt`, 'file']])
  const w = fakeWriter()
  const r = await run(fsp, { writer: w })
  assert.equal(r.estado, 'falha')
  assert.equal(r.detalhe.motivo, 'ponto-de-reparse')
  assert.ok(r.detalhe.entradaRecusada.toLowerCase().endsWith('\\sub\\j'))
  assert.equal(fsp.nodes.has(`${P.removendo}\\Default\\sub\\j`.toLowerCase()), true, 'o ponto não foi removido')
  assert.equal(fsp.calls.filter((c) => c[0] === 'readdir' && c[1].toLowerCase().endsWith('\\j')).length, 0, 'nenhuma listagem através do ponto')
  assert.equal(w.events.at(-1).resultado, 'falha')
  assert.equal(fsp.nodes.has(`${P.removendo}\\zzz.txt`.toLowerCase()), true, 'o que vinha depois não foi apagado')
})

test('o perfil trocado por um ponto de reparse antes da renomeação é recusado depois dela (identidade e tipo)', async () => {
  const fsp = memFsp(tree())
  fsp.nodes.get(P.perfil.toLowerCase()).type = 'link'
  const r = await run(fsp, { identidade: { dev: 1n, ino: 999n } })
  assert.equal(r.detalhe.motivo, 'ponto-de-reparse')
  const fsp2 = memFsp(tree())
  const r2 = await run(fsp2, { identidade: { dev: 1n, ino: 999999n } })
  assert.equal(r2.detalhe.motivo, 'identidade-diferente')
  assert.equal(fsp2.calls.some((c) => c[0] === 'unlink' || c[0] === 'rmdir'), false, 'nada foi removido')
})

test('troca do diretório pai por outro entre uma operação e a seguinte é detectada pela reconferência de identidade', async () => {
  const fsp = memFsp(tree())
  let swapped = false
  fsp.lstat = ((orig) => async (p) => {
    const st = await orig(p)
    // depois da primeira listagem de Default, outro diretório toma o seu lugar (novo ino)
    if (!swapped && fsp.calls.some((c) => c[0] === 'readdir' && c[1].toLowerCase().endsWith('\\default')) && p.toLowerCase().endsWith('\\default')) {
      swapped = true
      fsp.nodes.get(p.toLowerCase())
      const n = [...fsp.nodes.values()].find((v) => v.path.toLowerCase().endsWith('.removendo\\default'))
      n.ino += 1000n
      return { ...st, ino: n.ino }
    }
    return st
  })(fsp.lstat)
  const r = await run(fsp)
  assert.equal(r.estado, 'falha')
  assert.equal(r.detalhe.motivo, 'identidade-do-pai-mudou')
})

test('uma entrada que escapa do diretório de remoção é recusada pela contenção, antes de qualquer operação sobre ela', async () => {
  const fsp = memFsp(tree())
  const rd = fsp.readdir
  fsp.readdir = async (p) => (String(p).toLowerCase().endsWith('.removendo') ? ['..\\..\\fora'] : rd(p))
  const w = fakeWriter()
  const r = await run(fsp, { writer: w })
  assert.equal(r.estado, 'falha')
  assert.equal(w.events.at(-1).motivo, 'fora-do-diretorio-de-remocao')
  assert.equal(fsp.calls.some(([op, p]) => op !== 'readdir' && /fora/i.test(String(p))), false, 'nada foi emitido sobre a entrada fora do diretório')
})

test('entrada de tipo inesperado interrompe a remoção', async () => {
  const fsp = memFsp([...tree(), [`${P.perfil}\\estranho`, 'device']])
  const r = await run(fsp)
  assert.equal(r.detalhe.motivo, 'tipo-inesperado')
})

test('erro de sistema de arquivos (EBUSY na renomeação, EPERM no unlink): falha, perfil preservado, um evento de resultado, sem nova tentativa', async () => {
  const fsp = memFsp(tree(), { rename: async () => { throw Object.assign(new Error('ocupado'), { code: 'EBUSY', syscall: 'rename' }) } })
  const w = fakeWriter()
  const r = await run(fsp, { writer: w })
  assert.equal(r.estado, 'falha')
  assert.deepEqual([r.detalhe.motivo, r.detalhe.codigo, r.detalhe.syscall], ['erro-de-sistema-de-arquivos', 'EBUSY', 'rename'])
  assert.equal(fsp.calls.filter((c) => c[0] === 'rename').length, 1, 'uma única tentativa')
  assert.equal(fsp.nodes.has(P.perfil.toLowerCase()), true)
  assert.equal(w.events.at(-1).renomeado, false)
  const fsp2 = memFsp(tree(), { unlink: async () => { throw Object.assign(new Error('negado'), { code: 'EPERM', syscall: 'unlink' }) } })
  const r2 = await run(fsp2)
  assert.equal(r2.detalhe.codigo, 'EPERM')
  assert.equal(fsp2.calls.filter((c) => c[0] === 'unlink').length, 1, 'parou na primeira falha')
})

test('expiração: o cancelamento é marcado no vencimento, nenhuma operação nova é emitida e a pendente é contabilizada como tardia', async () => {
  let release
  const gate = new Promise((r) => (release = r))
  let hung = 0
  const fsp = memFsp(tree(), { unlink: async () => { hung += 1; await gate } })
  const w = fakeWriter()
  const t0 = Date.now()
  let hookCalls = 0
  const r = await run(fsp, { writer: w, limitMs: 40, hooks: { antes: () => { hookCalls += 1 } } })
  const hookAntes = hookCalls
  assert.ok(Date.now() - t0 < 1000)
  assert.equal(r.estado, 'expirada')
  assert.equal(w.events.at(-1).resultado, 'expirada')
  const antes = fsp.calls.length
  release()
  await sleep(30)
  assert.equal(hung, 1, 'só havia uma operação em andamento')
  assert.equal(hookCalls, hookAntes, 'o gancho (a emissão) não é chamado depois do vencimento')
  assert.equal(fsp.calls.length, antes, 'depois do vencimento nenhuma operação nova foi emitida')
  assert.equal(fsp.nodes.has(P.removendo.toLowerCase()), true, 'o diretório ainda existe: expirada não é encerramento confirmado')
  assert.equal(w.events.filter((e) => e.subtipo === 'perfil-remocao-resultado').length, 1, 'o resultado tardio não grava outra linha')
})

test('expiração durante o gancho antes de uma operação: a operação não é emitida', async () => {
  const fsp = memFsp(tree())
  const r = await run(fsp, { limitMs: 30, hooks: { antes: async (op) => { if (op === 'readdir') await sleep(80) } } })
  assert.equal(r.estado, 'expirada')
  await sleep(100)
  assert.equal(fsp.calls.filter((c) => c[0] === 'readdir').length, 0)
})

test('confirmação por lstat: a ausência confirma; a presença é falha; erro ou expiração do lstat é indeterminada', async () => {
  const mk = (lstatBehavior) => {
    const fsp = memFsp(tree())
    let after = false
    const orig = fsp.rmdir
    fsp.rmdir = async (p) => { await orig(p); if (p.toLowerCase() === P.removendo.toLowerCase()) after = true }
    const l = fsp.lstat
    fsp.lstat = async (p, o) => (after && p.toLowerCase() === P.removendo.toLowerCase() ? lstatBehavior(p) : l(p, o))
    return fsp
  }
  const presente = await run(mk(async () => ({ isDirectory: () => true })))
  assert.equal(presente.estado, 'falha')
  assert.equal(presente.detalhe.motivo, 'o-diretorio-ainda-existe')
  const erro = await run(mk(async () => { throw Object.assign(new Error('x'), { code: 'EIO' }) }))
  assert.equal(erro.estado, 'indeterminada')
  assert.equal(erro.detalhe.motivo, 'lstat-falhou')
  const lento = await run(mk(() => new Promise(() => {})), { lstatLimitMs: 30 })
  assert.equal(lento.estado, 'indeterminada')
  assert.equal(lento.detalhe.motivo, 'lstat-expirou')
})

test('falha ao gravar o resultado: ação "falha-de-persistencia" com o estado da remoção (a medição será interrompida, sem manifesto)', async () => {
  const fsp = memFsp(tree())
  const r = await run(fsp, { writer: fakeWriter([2]) })
  assert.deepEqual([r.acao, r.evento, r.estado, r.removido], ['falha-de-persistencia', 'resultado', 'confirmada', true])
  assert.equal(r.falha.error.code, 'EIO')
})

test('createProfile real: cria, guarda dev/ino, recusa o nome repetido e o prefixo longo', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'r27-prf-'))
  try {
    const a = await createProfile({ base: dir, id: 'm1', nome: 'E001' })
    if (!a.ok) {
      assert.equal(a.etapa, 'validacao', 'em %TEMP% o prefixo pode passar de 120; a etapa tem de ser a validação')
      return
    }
    assert.equal(typeof a.identidade.ino, 'bigint')
    assert.deepEqual(Object.keys(idText(a.identidade)), ['dev', 'ino'])
    assert.equal(existsSync(a.perfil), true)
    const b = await createProfile({ base: dir, id: 'm1', nome: 'E001' })
    assert.equal(b.ok, false)
    assert.equal(b.error.code, 'EEXIST')
    assert.equal((await createProfile({ base: dir, id: 'x'.repeat(33), nome: 'E1' })).etapa, 'validacao')
    const l = await listProfiles({ base: dir })
    assert.deepEqual(l.perfis.map((p) => [p.id, p.nome, p.removendo]), [['m1', 'E001', false]])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('listProfiles e profileStateFromEvents: preservado, indeterminada (iniciada sem resultado) e o resultado final', async () => {
  const fsp = memFsp([[`${BASE}\\m1\\perfis`, 'dir'], [`${BASE}\\m2\\perfis`, 'dir'], [`${BASE}\\m1\\perfis\\E001`, 'dir'], [`${BASE}\\m1\\perfis\\E002.removendo`, 'dir'], [`${BASE}\\m2\\perfis\\E001`, 'dir']])
  fsp.readdir = async (p) => (p.toLowerCase() === BASE.toLowerCase() ? ['m1', 'm2', 'arquivo'] : fsp.nodes.has(p.toLowerCase()) ? [...fsp.nodes.values()].filter((n) => win32.dirname(n.path).toLowerCase() === p.toLowerCase()).map((n) => win32.basename(n.path)) : Promise.reject(Object.assign(new Error('x'), { code: 'ENOENT' })))
  const l = await listProfiles({ fsp, base: BASE })
  assert.deepEqual(l.perfis.map((p) => `${p.id}/${p.nome}/${p.removendo}`).sort(), ['m1/E001/false', 'm1/E002/true', 'm2/E001/false'])
  assert.equal((await listProfiles({ fsp: { readdir: async () => { throw new Error('x') } }, base: BASE })).ok, false)
  const ev = [{ subtipo: 'perfil-remocao-iniciada', execucao: 'E2' }, { subtipo: 'perfil-remocao-iniciada', execucao: 'E3' }, { subtipo: 'perfil-remocao-resultado', execucao: 'E3', resultado: 'confirmada' }]
  assert.deepEqual(profileStateFromEvents(ev, 'E1'), { estado: 'preservado' })
  assert.deepEqual(profileStateFromEvents(ev, 'E2'), { estado: 'indeterminada', motivo: 'iniciada-sem-resultado' })
  assert.deepEqual(profileStateFromEvents(ev, 'E3'), { estado: 'confirmada' })
})

// ---------------------------------------------------------------- guardas do diretório-base
const okPorts = { isDirectory: async () => true, fileSystemOf: async () => 'NTFS', freeBytes: async () => 5 * 1024 ** 3 }
test('checkBase: cada requisito da Dec-194 (1) e da Dec-195 (1) falha sozinho', async () => {
  const bom = await checkBase({ base: BASE, env: {}, repoRoots: ['C:\\dev\\nexlabs-knowledge'], ports: okPorts })
  assert.deepEqual(bom, { ok: true, falhas: [] })
  const reqs = async (o) => (await checkBase({ base: BASE, env: {}, repoRoots: [], ports: okPorts, ...o })).falhas.map((f) => f.requisito)
  assert.deepEqual(await reqs({ base: undefined }), ['caminho-absoluto'])
  assert.deepEqual(await reqs({ base: 'relativo' }), ['caminho-absoluto'])
  assert.deepEqual(await reqs({ base: '\\\\srv\\share\\m' }), ['volume-local'])
  assert.deepEqual(await reqs({ repoRoots: ['C:\\'] }), ['fora-do-repositorio-e-dos-backups'])
  assert.deepEqual(await reqs({ base: 'C:\\dev\\backup-x\\m', repoRoots: ['C:\\dev\\backup-x'] }), ['fora-do-repositorio-e-dos-backups'])
  assert.deepEqual(await reqs({ base: 'C:\\Users\\u\\OneDrive\\m', env: { OneDrive: 'C:\\Users\\u\\OneDrive' } }), ['fora-de-pasta-sincronizada', 'fora-de-pasta-sincronizada'].slice(0, 2))
  assert.deepEqual(await reqs({ env: { OneDriveCommercial: BASE } }), ['fora-de-pasta-sincronizada'])
  assert.deepEqual(await reqs({ ports: { ...okPorts, isDirectory: async () => false } }), ['diretorio-existente'])
  assert.deepEqual(await reqs({ ports: { ...okPorts, fileSystemOf: async () => 'FAT32' } }), ['volume-ntfs'])
  assert.deepEqual(await reqs({ ports: { ...okPorts, fileSystemOf: async () => null } }), ['volume-ntfs'])
  assert.deepEqual(await reqs({ ports: { ...okPorts, freeBytes: async () => MIN_FREE_BYTES - 1 } }), ['espaco-livre'])
  assert.deepEqual(await reqs({ ports: { ...okPorts, freeBytes: async () => MIN_FREE_BYTES } }), [])
  assert.deepEqual(await reqs({ ports: { ...okPorts, freeBytes: async () => { throw Object.assign(new Error('x'), { code: 'EIO' }) } } }), ['espaco-livre'])
})

test('generateIdentifier: até 32 caracteres, sem repetição (V4)', () => {
  const now = new Date('2026-12-22T10:11:12Z')
  const id = generateIdentifier({ now, random: () => 'abc123' })
  assert.equal(id, 'm20261222T101112Z-abc123')
  assert.ok(id.length <= 32)
  const seen = new Set([id])
  const outro = generateIdentifier({ now, random: (() => { let i = 0; return () => ['abc123', 'abc123', 'def456'][i++] })(), exists: (x) => seen.has(x) })
  assert.equal(outro, 'm20261222T101112Z-def456')
  assert.throws(() => generateIdentifier({ now, random: () => 'abc123', exists: () => true }), /V4/)
})
