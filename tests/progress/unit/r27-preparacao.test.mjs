// 5.1b, etapa 8c, bloco (d): preparação e verificação dos três motores (Dec-190, Dec-196 (4), Anexo C, Dec-193 (2)).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ENGINES, INSTALL_LIMIT_MS, INSTALL_EXIT_WAIT_MS, createInstaller, createVerifier, evaluateIb, resolvePlaywrightCli, runPreparation } from '../r27/preparacao.mjs'
import { profilePaths } from '../r27/perfis.mjs'

const R27 = join(dirname(fileURLToPath(import.meta.url)), '..', 'r27')

/** Escritor simulado: guarda as linhas e pode falhar numa chamada escolhida. */
function fakeWriter(failAt = null) {
  const lines = []
  return {
    lines,
    async append(tipo, dados) {
      if (failAt !== null && lines.length + 1 === failAt) return { ok: false, falha: { tipo: 'erro', codigo: 'EIO' } }
      lines.push({ tipo, dados: structuredClone(dados) })
      return { ok: true }
    },
  }
}
const sub = (w, s) => w.lines.filter((l) => l.tipo === 'evento-medicao' && l.dados.subtipo === s)
/** Instalador simulado: um resultado por motor. */
const inst = (por) => ({ calls: [], async install(m) { this.calls.push(m); return { motor: m, ...por[m] } } })
const OKI = { resultado: 'instalado', encerramentoConfirmado: true, codigo: 0 }
const verif = (por) => ({
  calls: [],
  async verify(m) {
    this.calls.push(m)
    return { motor: m, etapas: {}, pids: {}, perfil: null, ...(por[m] ?? { resultado: 'sucesso', limpeza: 'confirmada' }) }
  },
})

test('constantes: expiração de 600 000 ms e espera de 10 000 ms pelo exit (Dec-190)', () => {
  assert.deepEqual(ENGINES, ['chromium', 'firefox', 'webkit'])
  assert.equal(INSTALL_LIMIT_MS, 600000)
  assert.equal(INSTALL_EXIT_WAIT_MS, 10000)
})

test('tudo certo: três instalações, três verificações, uma linha de resultado; aprovada', async () => {
  const w = fakeWriter()
  const i = inst({ chromium: OKI, firefox: OKI, webkit: OKI })
  const v = verif({})
  const r = await runPreparation({ installer: i, verifier: v, writer: w })
  assert.equal(r.status, 'aprovada')
  assert.deepEqual(i.calls, ['chromium', 'firefox', 'webkit'], 'um por vez, na ordem')
  assert.deepEqual(v.calls, ['chromium', 'firefox', 'webkit'])
  assert.equal(sub(w, 'instalacao-motor').length, 3)
  const fim = sub(w, 'preparacao-resultado')
  assert.equal(fim.length, 1)
  assert.deepEqual([fim[0].dados.status, fim[0].dados.causa], ['aprovada', null])
  assert.deepEqual(r.apresentarAoIsrael, [])
})

test('expiração da instalação: interrompe, os demais ficam "instalação não tentada", sem verificação nem perfil; causa incerta', async () => {
  const w = fakeWriter()
  const i = inst({ chromium: OKI, firefox: { resultado: 'expirada', encerramentoConfirmado: true }, webkit: OKI })
  const v = verif({})
  const r = await runPreparation({ installer: i, verifier: v, writer: w })
  assert.deepEqual(i.calls, ['chromium', 'firefox'])
  assert.equal(v.calls.length, 0, 'nenhuma verificação depois de uma expiração (Dec-190 (3))')
  assert.equal(r.motores[2].instalacao.resultado, 'instalacao-nao-tentada')
  assert.equal(r.status, 'reprovada')
  assert.equal(r.causa, 'preparacao')
  assert.ok(r.apresentarAoIsrael.includes('instalacao-de-causa-incerta:firefox'))
  assert.equal(sub(w, 'instalacao-motor').length, 2, 'só as instalações tentadas têm linha')
  assert.equal(sub(w, 'preparacao-resultado')[0].dados.motores[2].instalacao, 'instalacao-nao-tentada')
})

test('falha de instalação com saída confirmada: registra e continua; a verificação dos instalados ocorre, o falho é "não verificado"', async () => {
  const w = fakeWriter()
  const i = inst({ chromium: { resultado: 'falha', encerramentoConfirmado: true, codigo: 1 }, firefox: OKI, webkit: OKI })
  const v = verif({})
  const r = await runPreparation({ installer: i, verifier: v, writer: w })
  assert.deepEqual(i.calls, ['chromium', 'firefox', 'webkit'])
  assert.deepEqual(v.calls, ['firefox', 'webkit'])
  assert.equal(r.motores[0].verificacao.resultado, 'nao-verificado')
  assert.equal(r.status, 'reprovada')
})

test('falha cujo encerramento do instalador não se confirma é tratada como expiração (BLQ-5 "não iniciada, causa incerta")', async () => {
  const w = fakeWriter()
  const i = inst({ chromium: { resultado: 'encerramento-nao-confirmado', encerramentoConfirmado: false }, firefox: OKI, webkit: OKI })
  const v = verif({})
  const r = await runPreparation({ installer: i, verifier: v, writer: w })
  assert.deepEqual(i.calls, ['chromium'])
  assert.equal(v.calls.length, 0)
  assert.equal(sub(w, 'instalacao-motor')[0].dados.resultado, 'encerramento-nao-confirmado')
  assert.equal(r.status, 'reprovada')
  assert.equal(r.interrompidaNaInstalacao, true)
})

test('uma falha de verificação não impede a verificação dos seguintes; a conclusão é reprovada e avalia o I-b', async () => {
  const w = fakeWriter()
  const f = { resultado: 'falha-do-motor', limpeza: 'confirmada', falha: { operacao: 'launch', falha: 'error' } }
  const v = verif({ chromium: f, firefox: f })
  const r = await runPreparation({ installer: inst({ chromium: OKI, firefox: OKI, webkit: OKI }), verifier: v, writer: w })
  assert.deepEqual(v.calls, ['chromium', 'firefox', 'webkit'])
  assert.equal(r.status, 'reprovada')
  assert.equal(r.indicios.length, 1)
  assert.deepEqual([r.indicios[0].indicio, r.indicios[0].motores], ['I-b', ['chromium', 'firefox']])
  assert.equal(sub(w, 'preparacao-resultado')[0].dados.indiciosIb.length, 1, 'o indício vai ao registro, sem classificação')
  assert.equal(w.lines.filter((l) => l.tipo === 'verificacao-motor').length, 3)
})

test('limpeza da verificação não confirmada interrompe na hora (Dec-155); os restantes ficam "verificação não realizada"', async () => {
  const w = fakeWriter()
  const v = verif({ firefox: { resultado: 'indeterminado', limpeza: 'nao-confirmada', falha: { operacao: 'VM-5', falha: 'limpeza' } } })
  const r = await runPreparation({ installer: inst({ chromium: OKI, firefox: OKI, webkit: OKI }), verifier: v, writer: w })
  assert.deepEqual(v.calls, ['chromium', 'firefox'])
  assert.deepEqual(r.motores[2].verificacao, { resultado: 'verificacao-nao-realizada', motivo: 'limpeza-anterior-nao-confirmada' })
  assert.equal(r.status, 'reprovada')
  assert.ok(r.apresentarAoIsrael.includes('limpeza-da-verificacao-nao-confirmada:firefox'))
  const sem = verif({ firefox: { resultado: 'indeterminado', limpeza: 'informacao-ausente' } })
  const r2 = await runPreparation({ installer: inst({ chromium: OKI, firefox: OKI, webkit: OKI }), verifier: sem, writer: fakeWriter() })
  assert.equal(r2.motores[2].verificacao.resultado, 'verificacao-nao-realizada', 'limpeza sem informação também interrompe')
})

test('propriedade ausente (VM-4) reprova sem perfil de execução; o erro do próprio teste na verificação interrompe os restantes', async () => {
  const r = await runPreparation({ installer: inst({ chromium: OKI, firefox: OKI, webkit: OKI }), verifier: verif({ webkit: { resultado: 'propriedade-ausente', limpeza: 'confirmada', falha: { operacao: 'VM-4', falha: 'sem-processo' } } }), writer: fakeWriter() })
  assert.equal(r.status, 'reprovada')
  const r2 = await runPreparation({ installer: inst({ chromium: OKI, firefox: OKI, webkit: OKI }), verifier: verif({ chromium: { resultado: 'erro-do-proprio-teste', limpeza: 'confirmada' } }), writer: fakeWriter() })
  assert.equal(r2.status, 'erro-do-teste')
  assert.equal(r2.motores[1].verificacao.resultado, 'verificacao-nao-realizada')
})

test('a falha ao gravar qualquer linha interrompe a preparação com "falha-de-persistencia"', async () => {
  for (const n of [1, 2, 4, 7]) {
    const w = fakeWriter(n)
    const r = await runPreparation({ installer: inst({ chromium: OKI, firefox: OKI, webkit: OKI }), verifier: verif({}), writer: w })
    assert.equal(r.status, 'falha-de-persistencia', `linha ${n}`)
    assert.equal(r.causa, 'persistencia')
  }
})

test('exceção do instalador ou do verificador vira resultado, nunca escapa', async () => {
  const i = { async install() { throw new Error('boom') } }
  const r = await runPreparation({ installer: i, verifier: verif({}), writer: fakeWriter() })
  assert.equal(r.status, 'reprovada')
  assert.equal(r.motores[0].instalacao.resultado, 'encerramento-nao-confirmado')
  const vx = { async verify() { throw new Error('x') } }
  const r2 = await runPreparation({ installer: inst({ chromium: OKI, firefox: OKI, webkit: OKI }), verifier: vx, writer: fakeWriter() })
  assert.equal(r2.status, 'erro-do-teste')
})

test('I-b: mesma operação e mesma falha em dois motores; operação diferente não é I-b', () => {
  assert.equal(evaluateIb([{ motor: 'a', operacao: 'launch', falha: 'x' }, { motor: 'b', operacao: 'launch', falha: 'x' }]).length, 1)
  assert.equal(evaluateIb([{ motor: 'a', operacao: 'launch', falha: 'x' }, { motor: 'b', operacao: 'pages', falha: 'x' }]).length, 0)
  assert.equal(evaluateIb([{ motor: 'a', operacao: 'launch', falha: 'x' }, { motor: 'a', operacao: 'launch', falha: 'x' }]).length, 0)
})

// ----------------------------------------------------------------------------- o instalador (processo filho simulado)
function fakeSpawn(script) {
  const calls = []
  const fn = (cmd, args, opts) => {
    const c = new EventEmitter()
    c.pid = 5000 + calls.length
    c.stdout = new EventEmitter()
    c.stderr = new EventEmitter()
    calls.push({ cmd, args, opts, child: c })
    queueMicrotask(() => script(c, calls.length))
    return c
  }
  fn.calls = calls
  return fn
}

test('instalador: node + cli do Playwright, sem npx, entrada fechada; código 0 é "instalado"', async () => {
  const sp = fakeSpawn((c) => setTimeout(() => c.emit('exit', 0, null), 5))
  const r = await createInstaller({ cliPath: 'C:\\cli.js', nodePath: 'C:\\node.exe', spawnFn: sp }).install('firefox')
  assert.equal(r.resultado, 'instalado')
  assert.deepEqual(sp.calls[0].args, ['C:\\cli.js', 'install', 'firefox'])
  assert.equal(sp.calls[0].cmd, 'C:\\node.exe')
  assert.deepEqual(sp.calls[0].opts.stdio.slice(0, 1), ['ignore'])
  const f = await createInstaller({ cliPath: 'x', spawnFn: fakeSpawn((c) => c.emit('exit', 1, null)) }).install('webkit')
  assert.deepEqual([f.resultado, f.encerramentoConfirmado, f.codigo], ['falha', true, 1])
})

test('instalador: expiração encerra a árvore pelo PID e espera o exit; com exit é "expirada" confirmada, sem exit é "expirada" não confirmada', async () => {
  const kills = []
  const term = async (o) => { kills.push(o.pid); return { status: 'ok' } }
  const sp = fakeSpawn((c) => {
    c.on('kill-tree', () => c.emit('exit', 1, null))
  })
  const terminate = async (o) => { kills.push(o.pid); sp.calls[0].child.emit('exit', null, null); return { status: 'ok' } }
  const r = await createInstaller({ cliPath: 'x', spawnFn: sp, limitMs: 30, exitWaitMs: 200, terminate }).install('chromium')
  assert.deepEqual([r.resultado, r.encerramentoConfirmado], ['expirada', true])
  assert.deepEqual(kills, [5000])
  const sp2 = fakeSpawn(() => {})
  const r2 = await createInstaller({ cliPath: 'x', spawnFn: sp2, limitMs: 20, exitWaitMs: 40, terminate: term }).install('chromium')
  assert.deepEqual([r2.resultado, r2.encerramentoConfirmado], ['expirada', false])
})

test('instalador: falha ao iniciar é falha com saída confirmada (nada foi iniciado); erro depois de iniciado exige confirmar o encerramento', async () => {
  const r = await createInstaller({ cliPath: 'x', spawnFn: () => { throw new Error('ENOENT') } }).install('chromium')
  assert.deepEqual([r.resultado, r.encerramentoConfirmado, r.motivo], ['falha', true, 'falha-ao-iniciar'])
  const sp = fakeSpawn((c) => c.emit('error', new Error('pipe')))
  const terminate = async () => ({ status: 'ok' })
  const r2 = await createInstaller({ cliPath: 'x', spawnFn: sp, terminate, exitWaitMs: 30 }).install('chromium')
  assert.deepEqual([r2.resultado, r2.encerramentoConfirmado], ['encerramento-nao-confirmado', false])
})

// ----------------------------------------------------------------------------- o verificador com o worker e o driver simulados
test('verificador real com driver simulado: VM-1 a VM-5, perfil removido só depois da linha e da limpeza confirmada', async () => {
  const base = mkdtempSync(join(tmpdir(), 'r27p-'))
  const ids = { base, id: 'm1' }
  try {
    const perfilDe = (nome) => profilePaths({ ...ids, nome }).perfil
    let perfilAtual = null
    const proc = (n) => ({ pid: n, ppid: 4, name: 'chrome.exe', cmd: `chrome.exe --user-data-dir=${perfilAtual}`, created: 1 })
    const run = async (spec) => {
      const ok = { status: 'exit', code: 0, signal: null, stderr: '', truncado: false, ms: 3, encerramentoDoAuxiliar: { enviado: false, saidaObservada: false } }
      if (spec.kind === 'identidade') return { kind: 'identidade', ...ok, auxPid: 901, stdout: JSON.stringify({ versao: 1, completo: true, consultaPid: 901, processo: { pid: spec.pid, ppid: process.pid, name: 'node.exe', cmd: `node.exe "${join(R27, 'worker.mjs')}" x y z`, created: 111 } }) }
      if (spec.kind === 'taskkill') { try { process.kill(Number(spec.args[1]), 'SIGKILL') } catch {} return { kind: 'taskkill', ...ok, auxPid: 1, stdout: '' } }
      return { kind: 'consulta', ...ok, auxPid: 900, stdout: JSON.stringify({ versao: 1, completo: true, consultaPid: 900, processos: [{ pid: 7, ppid: 0, name: 'a.exe', cmd: 'a', created: 1 }, ...(spec.dentro ? [proc(8)] : [])] }) }
    }
    let fase = 'antes'
    // o VM-4 consulta com o motor vivo; a limpeza, depois do fechamento (a consulta que vê o processo só na primeira chamada)
    let consultas = 0
    const runVm = async (spec) => {
      if (spec.kind === 'consulta') {
        consultas++
        return run({ ...spec, dentro: consultas === 1 })
      }
      return run(spec)
    }
    const w = fakeWriter()
    const v = createVerifier({
      ...ids,
      driverPath: join(R27, 'driver-falso.mjs'),
      workerPath: join(R27, 'worker.mjs'),
      executableInfo: async () => ({ exists: true, path: 'C:\\x\\chrome.exe', revision: '1' }),
      run: runVm,
      vm4Run: runVm,
      cleanupLimits: { exit: 5000, verificacao: 5000, identidade: 5000 },
      limits: undefined,
    })
    const orig = v.verify
    perfilAtual = perfilDe('V-chromium')
    const out = await v.verify('chromium', { writer: w, nome: 'V-chromium' })
    assert.equal(out.etapas['VM-1'].ok, true)
    assert.equal(out.limpeza, 'confirmada', JSON.stringify(out.etapas['VM-5']))
    assert.equal(out.resultado, 'sucesso', JSON.stringify([out.falha, out.etapas]))
    assert.equal(out.etapas['VM-4'].ok, true)
    assert.equal(w.lines[0].tipo, 'inicio-verificacao', 'o início é gravado antes de criar o worker')
    assert.equal(existsSync(out.perfil), true, 'o verificador não remove o perfil sozinho')
    const rm = await v.removeProfileOf(out, { writer: w, nome: 'V-chromium', linhaConfirmada: true })
    assert.equal(rm.acao, 'tentada')
    assert.equal(existsSync(out.perfil), false)
    assert.equal(sub(w, 'perfil-remocao-iniciada').length, 1)
    assert.equal(sub(w, 'perfil-remocao-resultado')[0].dados.resultado, 'confirmada')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('verificador: o início da verificação precisa ser confirmado antes de criar o worker', async () => {
  const base = mkdtempSync(join(tmpdir(), 'r27p-'))
  try {
    let workers = 0
    const v = createVerifier({ base, id: 'm5', driverPath: join(R27, 'driver-falso.mjs'), executableInfo: async () => ({ exists: true, path: 'x' }), createExecution: () => { workers += 1; return null } })
    const w = { async append() { return { ok: false, falha: { tipo: 'erro', codigo: 'EIO' } } } }
    const o = await v.verify('chromium', { writer: w, nome: 'V-chromium' })
    assert.equal(o.resultado, 'falha-de-persistencia')
    assert.equal(o.falhaDePersistencia.fase, 'inicio-verificacao')
    assert.equal(workers, 0, 'nenhum worker sem a linha confirmada')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('verificador: executável ausente (VM-1) é falha do motor sem criar perfil; sem VM-4 a propriedade está ausente', async () => {
  const base = mkdtempSync(join(tmpdir(), 'r27p-'))
  try {
    const v = createVerifier({ base, id: 'm2', driverPath: join(R27, 'driver-falso.mjs'), executableInfo: async () => ({ exists: false }) })
    const o = await v.verify('webkit', { writer: fakeWriter(), nome: 'V-webkit' })
    assert.deepEqual([o.resultado, o.perfil, o.falha.falha, o.etapas['VM-1'].ok], ['falha-do-motor', null, 'executavel-ausente', false])
    const v2 = createVerifier({ base, id: 'm2', driverPath: join(R27, 'driver-falso.mjs'), executableInfo: async () => { throw new Error('sem playwright') } })
    const o2 = await v2.verify('webkit', { writer: fakeWriter(), nome: 'V-webkit' })
    assert.equal(o2.resultado, 'indeterminado')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('verificador: sem processo com o perfil durante o ciclo, a propriedade (VM-4) está ausente: não é falha do motor nem erro do teste', async () => {
  const base = mkdtempSync(join(tmpdir(), 'r27p-'))
  try {
    const ok = { status: 'exit', code: 0, signal: null, stderr: '', truncado: false, ms: 3, encerramentoDoAuxiliar: { enviado: false, saidaObservada: false } }
    const run = async (spec) => {
      if (spec.kind === 'identidade') return { kind: 'identidade', ...ok, auxPid: 901, stdout: JSON.stringify({ versao: 1, completo: true, consultaPid: 901, processo: { pid: spec.pid, ppid: process.pid, name: 'node.exe', cmd: `node.exe "${join(R27, 'worker.mjs')}" x y z`, created: 111 } }) }
      if (spec.kind === 'taskkill') { try { process.kill(Number(spec.args[1]), 'SIGKILL') } catch {} return { kind: 'taskkill', ...ok, auxPid: 1, stdout: '' } }
      return { kind: 'consulta', ...ok, auxPid: 900, stdout: JSON.stringify({ versao: 1, completo: true, consultaPid: 900, processos: [{ pid: 7, ppid: 0, name: 'a.exe', cmd: 'a', created: 1 }] }) }
    }
    const v = createVerifier({ base, id: 'm3', driverPath: join(R27, 'driver-falso.mjs'), workerPath: join(R27, 'worker.mjs'), executableInfo: async () => ({ exists: true, path: 'x' }), run, vm4Run: run, cleanupLimits: { exit: 5000, verificacao: 5000, identidade: 5000 } })
    const o = await v.verify('chromium', { writer: fakeWriter(), nome: 'V-chromium' })
    assert.equal(o.etapas['VM-4'].ok, false)
    assert.equal(o.limpeza, 'confirmada')
    assert.equal(o.resultado, 'propriedade-ausente', JSON.stringify(o.falha))
    // o perfil é preservado: a remoção só ocorre pelo chamador, com a linha confirmada
    assert.equal(existsSync(o.perfil), true)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('verificador: limpeza não confirmada na verificação dá "indeterminado" com a limpeza não confirmada (Dec-155)', async () => {
  const base = mkdtempSync(join(tmpdir(), 'r27p-'))
  try {
    const ok = { status: 'exit', code: 0, signal: null, stderr: '', truncado: false, ms: 3, encerramentoDoAuxiliar: { enviado: false, saidaObservada: false } }
    let consultas = 0
    const run = async (spec) => {
      if (spec.kind === 'identidade') return { kind: 'identidade', ...ok, auxPid: 901, stdout: JSON.stringify({ versao: 1, completo: true, consultaPid: 901, processo: { pid: spec.pid, ppid: process.pid, name: 'node.exe', cmd: `node.exe "${join(R27, 'worker.mjs')}" x y z`, created: 111 } }) }
      if (spec.kind === 'taskkill') { try { process.kill(Number(spec.args[1]), 'SIGKILL') } catch {} return { kind: 'taskkill', ...ok, auxPid: 1, stdout: '' } }
      consultas++
      const perfil = profilePaths({ base, id: 'm4', nome: 'V-firefox' }).perfil
      return { kind: 'consulta', ...ok, auxPid: 900, stdout: JSON.stringify({ versao: 1, completo: true, consultaPid: 900, processos: [{ pid: 8, ppid: 0, name: 'x.exe', cmd: `x.exe --user-data-dir=${perfil}`, created: 1 }] }) }
    }
    const v = createVerifier({ base, id: 'm4', driverPath: join(R27, 'driver-falso.mjs'), workerPath: join(R27, 'worker.mjs'), executableInfo: async () => ({ exists: true, path: 'x' }), run, vm4Run: run, cleanupLimits: { exit: 5000, verificacao: 5000, identidade: 5000 } })
    const o = await v.verify('firefox', { writer: fakeWriter(), nome: 'V-firefox' })
    assert.equal(o.etapas['VM-4'].ok, true)
    assert.equal(o.limpeza, 'nao-confirmada')
    assert.equal(o.resultado, 'indeterminado')
    const w = fakeWriter()
    const rm = await v.removeProfileOf(o, { writer: w, nome: 'V-firefox', linhaConfirmada: true })
    assert.equal(rm.acao, 'preservado', 'perfil preservado com a limpeza não confirmada')
    assert.equal(existsSync(o.perfil), true)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('resolvePlaywrightCli (etapa 9): resolve o cli.js REAL do Playwright do projeto, que o `exports` não exporta; sem o bin declarado, lança', async () => {
  const { existsSync } = await import('node:fs')
  const { basename } = await import('node:path')
  await assert.doesNotReject(() => resolvePlaywrightCli(), 'o Playwright do projeto é resolvido')
  const cli = await resolvePlaywrightCli()
  assert.equal(basename(cli), 'cli.js')
  assert.equal(existsSync(cli), true)
  await assert.rejects(() => resolvePlaywrightCli('playwright-que-nao-existe/package.json'))
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const d = mkdtempSync(join(tmpdir(), 'r27p-'))
  try {
    mkdirSync(join(d, 'p'))
    writeFileSync(join(d, 'p', 'package.json'), '{"name":"p"}')
    await assert.rejects(() => resolvePlaywrightCli(join(d, 'p', 'package.json')), /bin "playwright"/)
  } finally { rmSync(d, { recursive: true, force: true }) }
})
