// 5.1b, etapa 8c, bloco (g): inspeção SÓ LEITURA, com dublê da porta de processos (a inspeção real é da etapa 9).
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CATEGORIAS, categorizeProcesses, perfilComEstado, incoerencias, perfisParaApresentar, checkAuthorization, checkReinspection, inspect, inspectionSha256, readMeasurements } from '../r27/inspecao.mjs'
import { createWriter } from '../r27/persistencia.mjs'
import { buildRunConfig, inspectionArgs, listProcessesReal, parseArgs, pidAliveReal, readCommit, runInspectMode } from '../r27/entrada.mjs'

async function medicaoAnterior(base, id, { perfil, controlador = null, manifesto = false } = {}) {
  const dir = join(base, id)
  mkdirSync(dir)
  const w = createWriter({ path: join(dir, 'registros.jsonl') })
  await w.open()
  await w.append('cabecalho', { id, iniciadoEmMs: 1000, controlador })
  if (perfil) await w.append('inicio-execucao', { perfil })
  if (manifesto) await w.append('manifesto', (await import('../r27/persistencia.mjs')).buildManifestData({ confirmedLines: w.confirmed, estado: 'interrompida', causa: 'x' }))
  await w.close()
  return dir
}
const com = async (fn) => {
  const base = mkdtempSync(join(tmpdir(), 'r27i-'))
  try { return await fn(base) } finally { rmSync(base, { recursive: true, force: true }) }
}
const proc = (o) => ({ pid: 100, ppid: 1, name: 'chrome.exe', exe: 'C:\\x\\chrome.exe', cmd: null, created: 2000, ...o })

test('categorias: associação comprovada, não comprovada e não verificável; um navegador por si só não é candidato', async () => {
  assert.deepEqual(CATEGORIAS, ['associacao-comprovada', 'associacao-nao-comprovada', 'nao-verificavel'])
  await com(async (base) => {
    const perfil = join(base, 'm0', 'perfis', 'p1')
    await medicaoAnterior(base, 'm0', { perfil })
    const lida = await readMeasurements({ base })
    const cat = (p, extra = {}) => categorizeProcesses({ processos: p, medicoes: lida.medicoes, base, ...extra })
    // perfil registrado, com fronteira de caminho e criação POSTERIOR ao cabeçalho → comprovada
    assert.equal(cat([proc({ cmd: `chrome.exe --user-data-dir=${perfil}`, created: 2000 })])[0].categoria, 'associacao-comprovada')
    // perfil registrado mas criado ANTES do cabeçalho → não comprovada
    assert.equal(cat([proc({ cmd: `chrome.exe ${perfil}`, created: 500 })])[0].categoria, 'associacao-nao-comprovada')
    // dentro do diretório-base, sem perfil registrado → não comprovada
    assert.equal(cat([proc({ cmd: `x.exe ${base}\\qualquer\\coisa` })])[0].categoria, 'associacao-nao-comprovada')
    // sem fronteira de caminho (p10 não é p1): não é o perfil registrado; só candidato por estar dentro do diretório-base, nunca comprovada
    const p10 = cat([proc({ cmd: `chrome.exe ${perfil}0` })])
    assert.deepEqual([p10[0].categoria, p10[0].perfil], ['associacao-nao-comprovada', null])
    assert.deepEqual(cat([proc({ cmd: `chrome.exe C:\\fora\\${perfil.split('\\').pop()}0` })]), [])
    // fronteira do diretório-base: um irmão com o mesmo prefixo não é candidato (Dec-194 (10))
    assert.deepEqual(cat([proc({ cmd: `x.exe ${base}2\\qualquer` })]), [])
    assert.deepEqual(cat([proc({ cmd: `x.exe z${base}\\qualquer` })]), [], 'sem fronteira antes da base também não é candidato')
    assert.equal(cat([proc({ cmd: `x.exe "${base}"` })])[0].categoria, 'associacao-nao-comprovada')
    // chrome/firefox comuns, sem relação com a base: NÃO são candidatos
    assert.deepEqual(cat([proc({ cmd: 'chrome.exe --type=renderer' }), proc({ pid: 101, name: 'firefox.exe', cmd: 'firefox.exe' })]), [])
    // linha de comando ilegível e executável sob o diretório dos navegadores do projeto → não verificável
    const nv = cat([proc({ cmd: null, exe: 'C:\\pw\\browsers\\chromium-1\\chrome.exe' })], { playwrightBrowsersDir: 'C:\\pw\\browsers' })
    assert.equal(nv[0].categoria, 'nao-verificavel')
    assert.deepEqual(cat([proc({ cmd: null, exe: 'C:\\outro\\chrome.exe' })], { playwrightBrowsersDir: 'C:\\pw\\browsers' }), [])
    // exclusões: o próprio processo, o lançador, o controlador e a consulta
    assert.deepEqual(cat([proc({ pid: 7, cmd: `x ${perfil}` })], { excluidos: [7] }), [])
    // PID de controlador de um cabeçalho que ainda existe com a mesma hora de início
    const c = cat([proc({ pid: 55, name: 'node.exe', cmd: 'node x', created: 3000 })], { pidsDeControlador: [{ pid: 55, created: 3000, medicao: 'm0' }] })
    assert.equal(c[0].justificativa[0], 'controlador-de-cabecalho:m0')
    assert.equal(cat([proc({ pid: 55, name: 'node.exe', cmd: 'node x', created: 3001 })], { pidsDeControlador: [{ pid: 55, created: 3000, medicao: 'm0' }] }).length, 0, 'hora de início diferente: PID reutilizado')
  })
})

test('inspeção: só leitura (não cria nada), lista medições, estados, temporários de relatório e perfis; SHA-256 estável', async () => {
  await com(async (base) => {
    const perfil = join(base, 'm1', 'perfis', 'p1')
    mkdirSync(join(base, 'm1', 'perfis', 'p1'), { recursive: true })
    mkdirSync(join(base, 'm1', 'perfis', 'p2.removendo'), { recursive: true })
    const dir = await medicaoAnterior(base, 'm1', { perfil, manifesto: true }).catch(async () => null)
    // o diretório m1 já existe pelo mkdir acima: cria os registros diretamente
    const w = createWriter({ path: join(base, 'm1', 'registros.jsonl') })
    await w.open(); await w.append('cabecalho', { id: 'm1', iniciadoEmMs: 1000 }); await w.append('inicio-execucao', { perfil }); await w.close()
    writeFileSync(join(base, 'm1', 'relatorio.m1.abc.tmp'), 'x')
    const antes = JSON.stringify(readdirSync(base)) + readdirSync(join(base, 'm1')).join()
    const a = await inspect({ base, ports: { listProcesses: async () => [] } })
    const b = await inspect({ base, ports: { listProcesses: async () => [] } })
    assert.equal(JSON.stringify(readdirSync(base)) + readdirSync(join(base, 'm1')).join(), antes, 'só leitura')
    assert.equal(a.ok, true)
    assert.equal(a.medicoes[0].estado, 'interrompida-sem-manifesto')
    assert.deepEqual(a.medicoes[0].temporariosDeRelatorio, ['relatorio.m1.abc.tmp'])
    assert.equal(a.medicoes[0].perfisNoDisco.length, 2)
    assert.equal(a.sha256, b.sha256)
    assert.equal(a.sha256, inspectionSha256([]))
    assert.equal(a.vazio, true)
  })
})

test('falha ou expiração da própria inspeção impede o início (Dec-153); diretório-base ilegível também', async () => {
  await com(async (base) => {
    const f = await inspect({ base, ports: { listProcesses: async () => { throw new Error('expirou') } } })
    assert.deepEqual([f.ok, f.impedeInicio, f.motivo], [false, true, 'falha-na-consulta-de-processos'])
    const l = await inspect({ base, ports: { listProcesses: async () => 'não é lista' } })
    assert.equal(l.ok, false)
    const x = await inspect({ base: join(base, 'nao-existe'), ports: { listProcesses: async () => [] } })
    assert.deepEqual([x.ok, x.motivo], [false, 'diretorio-base-ilegivel'])
  })
})

const consultaOk = (processos, extra = {}) => async () => ({ status: 'exit', code: 0, stdout: JSON.stringify({ versao: 1, completo: true, consultaPid: 99, processos, ...extra }) })
const P = (o) => ({ pid: 1, ppid: 0, name: 'a.exe', exe: 'C:\\a.exe', cmd: 'a.exe', created: 5, ...o })

test('porta real (etapa 9), com a consulta injetada: devolve os campos que a inspeção usa, sem o processo da própria consulta, e falha fechada em qualquer saída não íntegra', async () => {
  const l = await listProcessesReal({ run: consultaOk([P({ pid: 7, exe: null, cmd: null, created: null }), P({ pid: 99, name: 'powershell.exe' }), P({ pid: 8 })]) })
  assert.deepEqual(l.map((p) => p.pid), [7, 8], 'o PID da própria consulta é excluído')
  assert.deepEqual(Object.keys(l[0]).sort(), ['cmd', 'created', 'exe', 'name', 'pid', 'ppid'])
  assert.deepEqual([l[0].exe, l[0].cmd, l[0].created], [null, null, null], 'campos ausentes viram null, nunca texto inventado')
  const valido = JSON.stringify({ versao: 1, completo: true, consultaPid: 99, processos: [P()] })
  for (const [run, padrao] of [
    [async () => ({ status: 'timeout', code: null, stdout: valido }), /sem saída íntegra: timeout/],
    [async () => ({ status: 'exit', code: 2, stdout: valido }), /sem saída íntegra: exit, código 2/],
    [async () => ({ status: 'exit', code: 0, stdout: 'não é json' }), /inválida: json-invalido/],
    [consultaOk([P()], { completo: false }), /inválida: incompleto/],
    [consultaOk([]), /inválida: processos-invalidos/],
  ]) {
    await assert.rejects(() => listProcessesReal({ run }), padrao, 'consulta sem saída íntegra e completa lança: a inspeção falha e impede o início (Dec-153)')
  }
  const args = inspectionArgs()
  assert.deepEqual(args.slice(0, 4), ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand'])
  const script = Buffer.from(args[4], 'base64').toString('utf16le')
  assert.match(script, /Get-CimInstance Win32_Process/)
  assert.match(script, /ExecutablePath/)
  assert.doesNotMatch(script, /Stop-Process|taskkill|Remove-|Set-|New-Item|Out-File/, 'a consulta é só de leitura')
})

test('pidAlive real: o PID precisa existir com a MESMA hora de criação do cabeçalho; sem a hora, não se afirma', async () => {
  const list = async () => [P({ pid: 10, created: 1000 })]
  assert.equal(await pidAliveReal({ pid: 10, criadoEm: 1000 }, list), true)
  assert.equal(await pidAliveReal({ pid: 10, criadoEm: 999 }, list), false, 'PID reaproveitado')
  assert.equal(await pidAliveReal({ pid: 11, criadoEm: 1000 }, list), false)
  assert.equal(await pidAliveReal({ pid: 10, criadoEm: null }, list), false)
  assert.equal(await pidAliveReal(undefined, list), false)
})

test('configuração da entrada (etapa 9), sem executar nada da medição: cabeçalho com commit e hora de criação, portas reais, id novo, raízes proibidas e autorização', async () => {
  const args = parseArgs(['--base', 'C:\\base', '--motores', 'chromium,webkit', '--autorizacao-sha256', 'ab'.repeat(32), '--raizes-proibidas', 'C:\\backup'])
  const cfg = await buildRunConfig(args, 1234, {
    list: async () => [P({ pid: 5, created: 1 }), P({ pid: 4321, created: 777 })],
    repo: () => ({ commit: 'c'.repeat(40), limpa: true, alteracoes: [] }),
    readDir: async () => ['m20261223T000000Z-aaaaaa'],
    cliPath: async () => 'C:\\cli.js',
    pid: 4321,
    now: () => new Date('2026-12-23T00:00:00Z'),
  })
  assert.equal(cfg.base, 'C:\\base')
  assert.deepEqual([cfg.header.commit, cfg.header.controlador, cfg.header.iniciadoEmMs, cfg.header.plataforma], ['c'.repeat(40), { pid: 4321, criadoEm: 777 }, 1234, process.platform])
  assert.match(cfg.ports.id, /^m20261223T000000Z-[0-9a-f]{6}$/)
  assert.notEqual(cfg.ports.id, 'm20261223T000000Z-aaaaaa', 'o identificador não repete um existente')
  assert.equal(typeof cfg.ports.installer.install, 'function')
  assert.equal(typeof cfg.ports.verifier.verify, 'function')
  assert.equal(typeof cfg.ports.inspecao.listProcesses, 'function')
  assert.equal(typeof cfg.ports.guardas.freeBytes === 'function' || typeof cfg.ports.guardas === 'object', true)
  assert.ok(cfg.repoRoots.length === 2 && cfg.repoRoots[1] === 'C:\\backup' && cfg.repoRoots[0].toLowerCase() === fileURLToPath(new URL('../../..', import.meta.url)).replace(/[\\/]$/, '').toLowerCase(), JSON.stringify(cfg.repoRoots))
  assert.equal(cfg.ports.playwrightBrowsersDir, process.env.PLAYWRIGHT_BROWSERS_PATH ?? `${process.env.LOCALAPPDATA ?? ''}\\ms-playwright`, 'a inspeção sabe onde ficam os navegadores do Playwright (processo "não verificável")')
  assert.deepEqual(cfg.engines, ['chromium', 'webkit'])
  assert.deepEqual(cfg.autorizacao, { sha256: 'ab'.repeat(32) })
  assert.match(cfg.driverPath, /driver-playwright\.mjs$/)
  // sem a hora de criação conhecida, o cabeçalho a deixa nula (e não inventa); sem o diretório legível, o id é gerado do mesmo jeito
  const sem = await buildRunConfig(parseArgs(['--base', 'C:\\base']), 1, { list: async () => { throw new Error('x') }, repo: () => ({ commit: null, commitErro: 'x', limpa: null, alteracoes: [] }), readDir: async () => { throw new Error('y') }, cliPath: async () => 'C:\\cli.js' })
  assert.equal(sem.header.controlador.criadoEm, null)
  assert.equal(sem.header.commit, null)
  assert.equal(sem.header.arvoreLimpa, false, 'sem verificação não se presume árvore limpa')
  assert.equal(sem.autorizacao, null)
  assert.equal(sem.engines, undefined)
})

test('commit do cabeçalho: lê o HEAD; sem leitura, devolve null com o motivo e nunca lança; --raizes-proibidas entra nos argumentos', () => {
  const ok = readCommit('.', () => ({ status: 0, stdout: `${'a'.repeat(40)}\n` }))
  assert.deepEqual(ok, { commit: 'a'.repeat(40) })
  assert.equal(readCommit('.', () => ({ status: 128, stdout: '' })).commit, null)
  assert.match(readCommit('.', () => ({ status: 128, stdout: '' })).commitErro, /status 128/)
  assert.equal(readCommit('.', () => { throw new Error('sem git') }).commit, null)
  assert.match(readCommit('.', () => ({ status: 0, stdout: 'não é hash' })).commitErro, /status 0/)
  assert.deepEqual(parseArgs(['--base', 'C:\\b', '--raizes-proibidas', 'C:\\x;D:\\y']).raizes, ['C:\\x', 'D:\\y'])
  assert.deepEqual(parseArgs(['--base', 'C:\\b']).raizes, [])
})

test('autorização: sem candidatos dispensa; com candidatos exige o SHA-256 igual, de uso único; a reinspeção exige conjunto vazio', async () => {
  await com(async (base) => {
    const cand = [proc({ cmd: `x ${base}\\a\\b` })]
    const atual = await inspect({ base, ports: { listProcesses: async () => cand } })
    assert.equal(atual.impedeInicio, true)
    assert.equal(checkAuthorization({ atual }).motivo, 'candidatos-sem-autorizacao')
    assert.equal(checkAuthorization({ atual, autorizacao: { sha256: 'x'.repeat(64) } }).motivo, 'divergencia-entre-a-inspecao-autorizada-e-a-atual')
    assert.equal(checkAuthorization({ atual, autorizacao: { sha256: atual.sha256 }, cabecalhosDeOutrasMedicoes: [{ autorizacao: { sha256: atual.sha256 } }] }).motivo, 'autorizacao-ja-usada-por-outra-medicao')
    assert.deepEqual(checkAuthorization({ atual, autorizacao: { sha256: atual.sha256 } }), { ok: true, motivo: 'autorizada' })
    const vazia = await inspect({ base, ports: { listProcesses: async () => [] } })
    assert.deepEqual(checkAuthorization({ atual: vazia }), { ok: true, motivo: 'sem-candidatos' })
    assert.equal(checkAuthorization({ atual: { ok: false } }).ok, false)
    assert.equal(checkReinspection(vazia).ok, true)
    assert.equal(checkReinspection(atual).motivo, 'candidatos-na-reinspecao')
    assert.equal(checkReinspection({ ok: false }).ok, false)
  })
})

test('modo `inspecionar` com dublê imprime e não cria arquivos; a entrada exige o diretório-base e recusa argumentos desconhecidos', async () => {
  await com(async (base) => {
    let saida = ''
    const r = await runInspectMode({ base, ports: { listProcesses: async () => [] }, out: (s) => (saida += s), repo: () => ({ commit: 'c'.repeat(40), limpa: true, alteracoes: [] }) })
    assert.equal(r.ok, true)
    assert.equal(JSON.parse(saida).modo, 'inspecionar')
    assert.deepEqual(readdirSync(base), [])
  })
  assert.match(parseArgs([]).erro, /obrigatório/)
  assert.match(parseArgs(['--x']).erro, /desconhecido/)
  assert.match(parseArgs(['--modo', 'z', '--base', 'C:\\x']).erro, /modo/)
  assert.deepEqual(parseArgs(['--base', 'C:\\x', '--motores', 'a,b']).engines, ['a', 'b'])
})


// ================================================================ correção da etapa 8c, P4: o estado dos perfis a partir dos eventos de remoção (Dec-195 (8), Dec-196 (7))
async function medicaoComPerfis(base, id, perfis, eventos) {
  const dir = join(base, id)
  mkdirSync(dir, { recursive: true })
  for (const p of perfis) mkdirSync(join(dir, 'perfis', p), { recursive: true })
  const w = createWriter({ path: join(dir, 'registros.jsonl') })
  await w.open()
  await w.append('cabecalho', { id, iniciadoEmMs: 1000 })
  for (const e of eventos) await w.append('evento-medicao', e)
  await w.close()
}
const ev = (subtipo, execucao, extra = {}) => ({ subtipo, execucao, caminho: `X\\${execucao}`, ...extra })

test('R27 8c P4: cada perfil no disco traz o estado do último evento de remoção; só leitura; fora do SHA-256 e sem impedir o início (Dec-195 (10))', async () => {
  await com(async (base) => {
    await medicaoComPerfis(base, 'm1', ['semEvento', 'iniciado', 'falhou', 'expirou', 'indet'], [
      ev('perfil-remocao-iniciada', 'iniciado'),
      ev('perfil-remocao-iniciada', 'falhou'), ev('perfil-remocao-resultado', 'falhou', { resultado: 'falha' }),
      ev('perfil-remocao-iniciada', 'expirou'), ev('perfil-remocao-resultado', 'expirou', { resultado: 'expirada' }),
      ev('perfil-remocao-iniciada', 'indet'), ev('perfil-remocao-resultado', 'indet', { resultado: 'indeterminada' }),
    ])
    const antes = JSON.stringify(readdirSync(join(base, 'm1'))) + JSON.stringify(readdirSync(join(base, 'm1', 'perfis')))
    const a = await inspect({ base, ports: { listProcesses: async () => [] } })
    assert.equal(JSON.stringify(readdirSync(join(base, 'm1'))) + JSON.stringify(readdirSync(join(base, 'm1', 'perfis'))), antes, 'só leitura')
    const est = Object.fromEntries(a.medicoes[0].perfisNoDisco.map((p) => [p.nome, p.estadoDaRemocao]))
    assert.deepEqual(est, { semEvento: 'preservado', iniciado: 'indeterminada', falhou: 'falha', expirou: 'expirada', indet: 'indeterminada' })
    assert.equal(a.medicoes[0].perfisNoDisco.find((p) => p.nome === 'iniciado').motivoDoEstado, 'iniciada-sem-resultado')
    const ap = Object.fromEntries(a.apresentarAoIsrael.filter((x) => x.tipo.startsWith('perfil-')).map((x) => [x.nome, x.tipo]))
    assert.deepEqual(ap, { semEvento: 'perfil-preservado', iniciado: 'perfil-indeterminada', falhou: 'perfil-falha', expirou: 'perfil-expirada', indet: 'perfil-indeterminada' })
    // perfis preservados, isoladamente, não impedem o início e não alteram o SHA-256
    assert.equal(a.impedeInicio, false)
    assert.equal(a.vazio, true)
    assert.equal(a.sha256, inspectionSha256([]))
    assert.deepEqual(checkAuthorization({ atual: a }), { ok: true, motivo: 'sem-candidatos' })
  })
})

test('R27 8c P4: incoerências entre os eventos e o disco são apresentadas (remoção confirmada com o diretório existente; iniciada sem resultado e sem diretório; diretório .removendo sem evento)', async () => {
  await com(async (base) => {
    await medicaoComPerfis(base, 'm1', ['confirmadoMasExiste'], [
      ev('perfil-remocao-iniciada', 'confirmadoMasExiste'), ev('perfil-remocao-resultado', 'confirmadoMasExiste', { resultado: 'confirmada' }),
      ev('perfil-remocao-iniciada', 'sumiu'),
      ev('perfil-remocao-iniciada', 'falhouESumiu'), ev('perfil-remocao-resultado', 'falhouESumiu', { resultado: 'falha' }),
      ev('perfil-remocao-iniciada', 'ok'), ev('perfil-remocao-resultado', 'ok', { resultado: 'confirmada' }),
    ])
    mkdirSync(join(base, 'm1', 'perfis', 'orfao.removendo'))
    const a = await inspect({ base, ports: { listProcesses: async () => [] } })
    const inc = a.medicoes[0].incoerenciasDePerfil.map((i) => `${i.nome}:${i.tipo}`).sort()
    assert.deepEqual(inc, [
      'confirmadoMasExiste:remocao-confirmada-mas-o-diretorio-existe',
      'falhouESumiu:remocao-falha-e-o-diretorio-nao-existe',
      'orfao:diretorio-removendo-sem-evento-de-remocao',
      'sumiu:remocao-iniciada-sem-resultado-e-o-diretorio-nao-existe',
    ])
    assert.equal(a.apresentarAoIsrael.filter((x) => x.tipo === 'incoerencia-de-perfil').length, 4)
    assert.ok(!inc.some((x) => x.startsWith('ok:')), 'remoção confirmada e diretório ausente é coerente')
  })
})

test('R27 8c P4: funções puras: estado do perfil, incoerências e apresentação; linhas não íntegras não contam como evento', async () => {
  assert.deepEqual(perfilComEstado({ nome: 'a', caminho: 'c' }, []), { nome: 'a', caminho: 'c', existe: true, estadoDaRemocao: 'preservado' })
  assert.equal(perfilComEstado({ nome: 'a' }, [ev('perfil-remocao-iniciada', 'a')]).estadoDaRemocao, 'indeterminada')
  assert.deepEqual(incoerencias([], []), [])
  assert.deepEqual(perfisParaApresentar([{ id: 'm', perfisNoDisco: [{ nome: 'a', caminho: 'c', estadoDaRemocao: 'confirmada' }, { nome: 'b', caminho: 'd', estadoDaRemocao: 'preservado', removendo: false }], incoerenciasDePerfil: [] }]), [{ tipo: 'perfil-preservado', medicao: 'm', nome: 'b', caminho: 'd', removendo: false }])
  await com(async (base) => {
    const dir = join(base, 'm1')
    mkdirSync(join(dir, 'perfis', 'p'), { recursive: true })
    const w = createWriter({ path: join(dir, 'registros.jsonl') })
    await w.open(); await w.append('cabecalho', { id: 'm1', iniciadoEmMs: 1000 }); await w.append('evento-medicao', ev('perfil-remocao-resultado', 'p', { resultado: 'confirmada' })); await w.close()
    // corrompe a última linha: ela deixa de ser evento confiável e o perfil volta a "preservado"
    const t = readFileSync(join(dir, 'registros.jsonl'), 'utf8').split('\n')
    t[1] = t[1].replace(/^./, (c) => (c === 'a' ? 'b' : 'a'))
    writeFileSync(join(dir, 'registros.jsonl'), t.join('\n'))
    const a = await inspect({ base, ports: { listProcesses: async () => [] } })
    assert.equal(a.medicoes[0].perfisNoDisco[0].estadoDaRemocao, 'preservado')
  })
})
