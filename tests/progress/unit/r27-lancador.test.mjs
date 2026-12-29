// 5.1b, etapa 8c, bloco (f): códigos de saída (Anexo D), lançador, protocolo e `ack`, bootstrap (Dec-194 (7)).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EventEmitter } from 'node:events'
import { PRECEDENCIA, CODIGOS_VALIDOS, T1_MS, T2_MS, decideExitCode, validateCodeMessage, launcherExitCode, officialLine, codeMessage, ackMessage } from '../r27/codigos.mjs'
import { runLauncher } from '../r27/lancador.mjs'
import { classifyBootstrapLoad, loadMeasurement, sendCodeAndAwaitAck, controllerSummary } from '../r27/bootstrap.mjs'
import { playwrightLoadError } from '../r27/carga.mjs'

const F = (o = {}) => ({ erroDoTeste: false, naoIniciada: false, relatorio: 'gravado-e-verificado', persistenciaConfirmada: true, completa: true, ...o })

test('constantes: T1 e T2 de 5 000 ms; códigos 0, 10, 20, 30, 40, 50; precedência 50, 40, 30, 20, 10, 0', () => {
  assert.deepEqual([T1_MS, T2_MS], [5000, 5000])
  assert.deepEqual(CODIGOS_VALIDOS, [0, 10, 20, 30, 40, 50])
  assert.deepEqual(PRECEDENCIA, [50, 40, 30, 20, 10, 0])
})

test('Anexo D: cada condição sozinha dá o seu código; o 0 só com tudo em ordem', () => {
  assert.equal(decideExitCode(F()).codigoEfetivo, 0)
  assert.equal(decideExitCode(F({ completa: false })).codigoEfetivo, 10)
  assert.equal(decideExitCode(F({ persistenciaConfirmada: false })).codigoEfetivo, 20)
  for (const rel of ['divergente', 'indeterminado', 'nao-gravado', 'gravado-identidade-comprovada-conteudo-nao-verificado', 'nao-tentado']) assert.equal(decideExitCode(F({ relatorio: rel })).codigoEfetivo, 30, rel)
  assert.equal(decideExitCode(F({ naoIniciada: true })).codigoEfetivo, 40)
  assert.equal(decideExitCode(F({ erroDoTeste: true })).codigoEfetivo, 50)
})

test('Anexo D: com várias condições vale a primeira da precedência e as demais constam', () => {
  const r = decideExitCode(F({ erroDoTeste: true, naoIniciada: true, relatorio: 'nao-gravado', persistenciaConfirmada: false, completa: false }))
  assert.equal(r.codigoEfetivo, 50)
  assert.deepEqual(r.condicoes, ['erro-do-proprio-teste', 'nao-iniciada', 'relatorio-nao-gravado', 'persistencia-nao-confirmada', 'concluida-ou-interrompida-pela-propria-medicao'])
  assert.equal(decideExitCode(F({ naoIniciada: true, relatorio: 'nao-gravado' })).codigoEfetivo, 40)
  assert.equal(decideExitCode(F({ relatorio: 'divergente', persistenciaConfirmada: false })).codigoEfetivo, 30)
  assert.equal(decideExitCode(F({ persistenciaConfirmada: false, completa: false })).codigoEfetivo, 20)
  assert.equal(decideExitCode(F({ completa: true, persistenciaConfirmada: false })).codigoEfetivo, 20, 'completa sem persistência confirmada não é 0')
})

test('mensagem de código: só a versão 1, tipo "codigo", nonce não vazio e código em {0,10,20,30,40,50}', () => {
  assert.equal(validateCodeMessage(codeMessage('n', 10)).ok, true)
  for (const m of [null, [], 'x', { ...codeMessage('n', 10), versao: 2 }, { ...codeMessage('n', 10), tipo: 'ack' }, codeMessage('', 10), codeMessage(7, 10), codeMessage('n', 97), codeMessage('n', 1), codeMessage('n', '10'), codeMessage('n', 60)]) assert.equal(validateCodeMessage(m).ok, false, JSON.stringify(m))
  assert.deepEqual(ackMessage('n', 0), { tipo: 'ack', nonce: 'n', codigoEfetivo: 0 })
})

test('saída do lançador: sem mensagem 1 (ou 60 se falha própria); 0 aceito só com saída normal 0 dentro de T2; diferente de zero aceito prevalece', () => {
  const ok = { saiuSozinho: true, codigo: 0, dentroDeT2: true }
  assert.equal(launcherExitCode({ aceito: null, controlador: ok }), 1)
  assert.equal(launcherExitCode({ aceito: null, controlador: ok, falhaProprioDoLancador: true }), 60)
  assert.equal(launcherExitCode({ aceito: { codigoEfetivo: 0 }, controlador: ok }), 0)
  assert.equal(launcherExitCode({ aceito: { codigoEfetivo: 0 }, controlador: { ...ok, codigo: 97 } }), 1)
  assert.equal(launcherExitCode({ aceito: { codigoEfetivo: 0 }, controlador: { ...ok, saiuSozinho: false } }), 1)
  assert.equal(launcherExitCode({ aceito: { codigoEfetivo: 0 }, controlador: { ...ok, dentroDeT2: false } }), 1)
  assert.equal(launcherExitCode({ aceito: { codigoEfetivo: 0 }, controlador: ok, falhaProprioDoLancador: true }), 60)
  for (const c of [10, 20, 30, 40, 50]) {
    assert.equal(launcherExitCode({ aceito: { codigoEfetivo: c }, controlador: { saiuSozinho: false, codigo: 97, dentroDeT2: false } }), c, 'qualquer término do controlador')
    assert.equal(launcherExitCode({ aceito: { codigoEfetivo: c }, controlador: ok, falhaProprioDoLancador: true }), c, 'a falha própria depois de aceitar não troca o código')
  }
})

test('linha RESULTADO_OFICIAL e resumo do controlador (que nunca declara código de saída)', () => {
  assert.equal(officialLine({ codigo: 0, ackEmitido: true, recebimentoConfirmado: true }), 'RESULTADO_OFICIAL codigo=0 ack=emitido recebimento=confirmado\n')
  assert.equal(officialLine({ codigo: 1, ackEmitido: false, recebimentoConfirmado: false }), 'RESULTADO_OFICIAL codigo=1 ack=nao-emitido recebimento=nao-confirmado\n')
  const s = controllerSummary({ codigoInformado: 10, ackConfirmado: null })
  assert.match(s, /codigoInformado=10 ack=pendente/)
  assert.doesNotMatch(s, /codigo de sa[ií]da/i)
})

// ----------------------------------------------------------------------------- o lançador com controladores reais (processos filhos de teste)
const sink = () => ({ txt: '', write(s) { this.txt += s } })
async function withControllers(scripts, fn) {
  const d = mkdtempSync(join(tmpdir(), 'r27l-'))
  try {
    const paths = {}
    for (const [k, v] of Object.entries(scripts)) { paths[k] = join(d, `${k}.mjs`); writeFileSync(paths[k], v) }
    return await fn(paths)
  } finally { rmSync(d, { recursive: true, force: true }) }
}
const CTRL = (codigo, { extra = '', exitCode = 0, hang = false, wait = true } = {}) => `
process.on('message', (m) => { if (m.tipo === 'ack' && m.nonce === 'N1' && m.codigoEfetivo === ${codigo}) { ${hang ? 'setInterval(() => {}, 1000)' : `process.exit(${exitCode})`} } })
process.send({ versao: 1, tipo: 'codigo', nonce: 'N1', codigoEfetivo: ${codigo} })
${extra}
${wait ? 'setTimeout(() => process.exit(97), 4000)' : ''}
`

test('lançador real: código 0 aceito, ack conferido pelo controlador, saída normal 0 → 0', async () => {
  await withControllers({ c: CTRL(0) }, async (p) => {
    const err = sink()
    const r = await runLauncher({ controllerPath: p.c, stderr: err })
    assert.equal(r.codigo, 0)
    assert.equal(r.ack, true)
    assert.match(err.txt, /RESULTADO_OFICIAL codigo=0 ack=emitido recebimento=confirmado/)
  })
})

test('lançador real: código 10 aceito → 10, mesmo que o controlador saia com 97 (ack não confirmado)', async () => {
  await withControllers({ c: `process.send({ versao: 1, tipo: 'codigo', nonce: 'N1', codigoEfetivo: 10 }); setTimeout(() => process.exit(97), 100)` }, async (p) => {
    const err = sink()
    const r = await runLauncher({ controllerPath: p.c, stderr: err })
    assert.equal(r.codigo, 10)
    assert.match(err.txt, /codigo=10 ack=emitido recebimento=nao-confirmado/)
  })
})

test('lançador real: controlador sem mensagem aceita → 1; primeira inválida → nenhuma é aceita, mesmo a válida seguinte → 1', async () => {
  await withControllers({
    mudo: `process.exit(0)`,
    inval: `process.send({ versao: 2, tipo: 'codigo', nonce: 'N', codigoEfetivo: 0 }); process.send({ versao: 1, tipo: 'codigo', nonce: 'N', codigoEfetivo: 0 }); setTimeout(() => process.exit(0), 200)`,
  }, async (p) => {
    const e1 = sink()
    assert.equal((await runLauncher({ controllerPath: p.mudo, stderr: e1 })).codigo, 1)
    const e2 = sink()
    const r2 = await runLauncher({ controllerPath: p.inval, stderr: e2 })
    assert.equal(r2.codigo, 1)
    assert.equal(r2.aceito, null)
    assert.equal(r2.violacoes.length, 2)
    assert.match(e2.txt, /VIOLACAO_DE_PROTOCOLO/)
  })
})

test('lançador real: a segunda mensagem é violação ignorada; vale a primeira', async () => {
  await withControllers({ c: `process.on('message', () => setTimeout(() => process.exit(0), 100)); process.send({ versao: 1, tipo: 'codigo', nonce: 'N1', codigoEfetivo: 20 }); process.send({ versao: 1, tipo: 'codigo', nonce: 'N1', codigoEfetivo: 0 }); setTimeout(() => process.exit(97), 3000)` }, async (p) => {
    const r = await runLauncher({ controllerPath: p.c, stderr: sink() })
    assert.equal(r.codigo, 20)
    assert.equal(r.violacoes.length, 1)
  })
})

test('lançador real: depois do ack o controlador que não termina em T2 é encerrado pela referência do filho; 0 aceito vira 1; nonzero fica', async () => {
  await withControllers({ zero: CTRL(0, { hang: true, wait: false }), vinte: CTRL(20, { hang: true, wait: false }) }, async (p) => {
    const e1 = sink()
    const r1 = await runLauncher({ controllerPath: p.zero, t2Ms: 300, stderr: e1 })
    assert.equal(r1.codigo, 1)
    assert.equal(r1.saidaDoControlador.encerradoPorT2, true)
    assert.match(e1.txt, /recebimento=nao-confirmado/)
    const r2 = await runLauncher({ controllerPath: p.vinte, t2Ms: 300, stderr: sink() })
    assert.equal(r2.codigo, 20)
  })
})

test('lançador: falha ao iniciar o controlador é falha própria (60); o lançador não destaca o filho e usa IPC', async () => {
  const err = sink()
  const r = await runLauncher({ controllerPath: 'x', spawnFn: () => { throw new Error('EACCES') }, stderr: err })
  assert.equal(r.codigo, 60)
  assert.match(err.txt, /LANCADOR_FALHA/)
  let opts
  const fake = new EventEmitter()
  fake.pid = 1
  fake.kill = () => true
  await Promise.all([runLauncher({ controllerPath: 'x', spawnFn: (c, a, o) => { opts = o; queueMicrotask(() => fake.emit('exit', 0, null)); return fake }, stderr: sink() })])
  assert.equal(opts.detached, false)
  assert.equal(opts.stdio[3], 'ipc')
})

// ----------------------------------------------------------------------------- bootstrap
test('bootstrap (a) e (b): módulo do próprio teste que falha é 50; Playwright que falha é 40; a origem decide, nunca a mensagem', async () => {
  const proprio = Object.assign(new Error('Cannot find module'), { code: 'ERR_MODULE_NOT_FOUND', url: 'file:///C:/dev/nexlabs-knowledge/tests/progress/r27/x.mjs' })
  assert.equal(classifyBootstrapLoad(proprio, 'modulo-do-teste').codigoEfetivo, 50)
  assert.equal(classifyBootstrapLoad(new SyntaxError('x'), 'modulo-do-teste').codigoEfetivo, 50)
  const pw = playwrightLoadError(Object.assign(new Error('Cannot find package playwright'), { code: 'ERR_MODULE_NOT_FOUND' }))
  assert.equal(classifyBootstrapLoad(pw, 'playwright').codigoEfetivo, 40)
  const semOrigem = Object.assign(new Error('Cannot find module nexlabs-knowledge'), { code: 'ERR_MODULE_NOT_FOUND' })
  assert.equal(classifyBootstrapLoad(semOrigem, 'modulo-do-teste').codigoEfetivo, 40, 'sem origem estabelecida vale (b)')
  const r1 = await loadMeasurement({ importMain: async () => { throw proprio }, checkPlaywright: async () => {} })
  assert.deepEqual([r1.ok, r1.codigoEfetivo], [false, 50])
  const r2 = await loadMeasurement({ importMain: async () => ({ run() {} }), checkPlaywright: async () => { throw pw } })
  assert.deepEqual([r2.ok, r2.codigoEfetivo], [false, 40])
  const r3 = await loadMeasurement({ importMain: async () => ({ run() {} }), checkPlaywright: async () => {} })
  assert.equal(r3.ok, true)
})

test('bootstrap (c): falha ao classificar não informa código', async () => {
  const hostil = { get code() { throw new Error('acessor') }, get url() { throw new Error('acessor') } }
  const r = await loadMeasurement({ importMain: async () => { throw hostil }, checkPlaywright: async () => {} })
  assert.deepEqual([r.ok, r.bootstrapFalhou, r.codigoEfetivo], [false, true, undefined])
})

test('envio único do código e espera do ack em T1: ack conferido → 0; sem ack → 97; ack com nonce ou código errado não vale; sem reenvio', async () => {
  const ee = new EventEmitter()
  const sent = []
  const base = { send: (m, cb) => { sent.push(m); cb?.() }, onMessage: (h) => ee.on('m', h), offMessage: (h) => ee.off('m', h), nonce: 'N', codigoEfetivo: 10, t1Ms: 80 }
  const p = sendCodeAndAwaitAck(base)
  let resolvido = false
  p.then(() => { resolvido = true })
  ee.emit('m', { tipo: 'ack', nonce: 'X', codigoEfetivo: 10 })
  await new Promise((r) => setImmediate(r))
  assert.equal(resolvido, false, 'o ack com nonce diferente não vale')
  ee.emit('m', { tipo: 'ack', nonce: 'N', codigoEfetivo: 0 })
  await new Promise((r) => setImmediate(r))
  assert.equal(resolvido, false, 'o ack com código diferente não vale')
  ee.emit('m', { tipo: 'ack', nonce: 'N', codigoEfetivo: 10 })
  assert.deepEqual(await p, { saida: 0, ackConfirmado: true, motivo: 'ack-conferido' })
  assert.equal(sent.length, 1)
  assert.equal(ee.listenerCount('m'), 0)
  const q = await sendCodeAndAwaitAck({ ...base, onMessage: () => {} })
  assert.deepEqual([q.saida, q.ackConfirmado, q.motivo], [97, false, 't1-esgotado'])
  const e = await sendCodeAndAwaitAck({ ...base, send: () => { throw new Error('canal fechado') } })
  assert.equal(e.saida, 97)
  const e2 = await sendCodeAndAwaitAck({ ...base, send: (m, cb) => cb(new Error('EPIPE')) })
  assert.equal(e2.saida, 97)
})

test('lançador + entrada REAIS: com um diretório-base que não passa nas guardas a medição não começa: código 40, nada é criado, e o `ack` é conferido', async () => {
  // ATENÇÃO (etapa 9): a porta real de inspeção existe; com uma base válida a entrada INICIARIA a medição oficial. Por isso a base é INEXISTENTE.
  const { existsSync, mkdtempSync: mk } = await import('node:fs')
  const pai = mk(join(tmpdir(), 'r27e-'))
  const base = join(pai, 'nao-existe')
  try {
    const err = sink()
    const entrada = new URL('../r27/entrada.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
    const r = await runLauncher({ controllerPath: entrada, args: ['--base', base], stderr: err, t2Ms: 8000 })
    assert.equal(r.codigo, 40, err.txt)
    assert.match(err.txt, /RESULTADO_OFICIAL codigo=40 ack=emitido recebimento=confirmado/)
    assert.equal(existsSync(base), false, 'nada é criado')
    const sem = sink()
    const r2 = await runLauncher({ controllerPath: entrada, args: [], stderr: sem })
    assert.equal(r2.codigo, 1, 'falha do próprio bootstrap: BOOTSTRAP_FALHA, sem código informado')
  } finally { rmSync(pai, { recursive: true, force: true }) }
})

test('lançador + entrada REAIS (S1): as ocorrências posteriores devolvidas pela medição vão ao `stderr` do processo da entrada, e o código é o da medição', async () => {
  // A medição oficial NÃO é iniciada: a entrada real roda numa cópia temporária de `r27` (em `tests/output/`, não versionado) cujo `medicao.mjs` é um dublê
  // que só devolve o código e as ocorrências. A base é um diretório temporário vazio (a entrada só o lê; nada é criado nele).
  const { cpSync, mkdirSync, mkdtempSync: mk, readdirSync } = await import('node:fs')
  const raiz = new URL('../../../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
  mkdirSync(join(raiz, 'tests/output'), { recursive: true })
  const copia = mk(join(raiz, 'tests/output/r27-entrada-dubles-'))
  const base = mk(join(tmpdir(), 'r27e-base-'))
  try {
    cpSync(new URL('../r27/', import.meta.url), copia, { recursive: true })
    const ocorrencia = 'OCORRENCIA_POSTERIOR {"origem":"fechamento-do-arquivo-de-registros","detalhe":"EIO: close"}\n'
    writeFileSync(join(copia, 'medicao.mjs'), `export async function executeMeasurement() { return { codigoEfetivo: 0, stderr: [${JSON.stringify(ocorrencia)}] } }\n`)
    // o stderr do controlador é herdado pelo lançador; aqui é capturado por um `spawnFn` que só troca esse descritor por um pipe
    const { spawn } = await import('node:child_process')
    let doControlador = ''
    const spawnFn = (n, a, o) => { const c = spawn(n, a, { ...o, stdio: ['inherit', 'inherit', 'pipe', 'ipc'] }); c.stderr.on('data', (d) => { doControlador += d.toString('utf8') }); return c }
    const err = sink()
    const r = await runLauncher({ controllerPath: join(copia, 'entrada.mjs'), args: ['--base', base], stderr: err, spawnFn, t2Ms: 8000 })
    assert.equal(r.codigo, 0, err.txt + doControlador)
    assert.ok(doControlador.includes(ocorrencia), `a ocorrência posterior deve chegar ao stderr do processo da entrada: ${doControlador}`)
    assert.ok(doControlador.indexOf(ocorrencia) < doControlador.indexOf('RESUMO'), `a ocorrência vem antes do resumo do controlador: ${doControlador}`)
    assert.match(err.txt, /RESULTADO_OFICIAL codigo=0 ack=emitido recebimento=confirmado/)
    assert.deepEqual(readdirSync(base), [], 'a entrada não criou nada na base')
  } finally {
    rmSync(copia, { recursive: true, force: true })
    rmSync(base, { recursive: true, force: true })
  }
})
