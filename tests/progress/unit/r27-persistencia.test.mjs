// 5.1b, etapa 8c, bloco (a): persistência dos registros brutos (Dec-194 itens (1) a (5) e (9); Anexo B, parte A). A E/S é simulada por
// `fsApi` (injeção de falhas) e, nos testes de arquivo, é o sistema de arquivos real em diretórios temporários criados dentro de cada teste.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  EXTERNAL_CODES, LINE_LIMIT_MS, TIPOS, ZERO_HASH, analyzeRecords, buildManifestData, canonical, classifyWriteFailure, consolidatedSha256, createWriter, encodeLine,
  measurementState, sha256Hex, verifyManifest, verifyPersistence,
} from '../r27/persistencia.mjs'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const withTmp = async (fn) => {
  const dir = mkdtempSync(join(tmpdir(), 'r27-per-'))
  try {
    return await fn(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  }
}
/** fsApi simulado: grava num buffer em memória; cada operação pode ser reprogramada. */
function memFs(over = {}) {
  const chunks = []
  const calls = { open: 0, write: 0, sync: 0, close: 0 }
  return {
    chunks,
    calls,
    api: {
      open: async () => {
        calls.open += 1
        return { fake: true }
      },
      write: async (fh, buf, off, len) => {
        calls.write += 1
        chunks.push(Buffer.from(buf.subarray(off, off + len)))
        return { bytesWritten: len }
      },
      sync: async () => {
        calls.sync += 1
      },
      close: async () => {
        calls.close += 1
      },
      ...over,
    },
  }
}

test('canonical: chaves ordenadas, dados puros apenas', () => {
  assert.equal(canonical({ b: 1, a: [true, null, 'x'] }), '{"a":[true,null,"x"],"b":1}')
  assert.equal(canonical(-0), '0')
  for (const v of [undefined, () => 1, Symbol('x'), 1n, NaN, Infinity, new Date(0), new Map()]) assert.throws(() => canonical({ v }), /persistencia/, String(v))
  assert.equal(canonical('\ud800'), '"\\ud800"', 'surrogate isolado fica escapado')
})

test('encodeLine: hash do corpo exato, primeira linha com 64 zeros, tipo e seq validados', () => {
  const e = encodeLine({ seq: 0, tipo: 'cabecalho', anterior: ZERO_HASH, dados: { id: 'x' } })
  assert.equal(e.line, `${e.hash} ${e.body}\n`)
  assert.equal(e.hash, sha256Hex(Buffer.from(e.body, 'utf8')))
  assert.deepEqual(JSON.parse(e.body), { anterior: ZERO_HASH, dados: { id: 'x' }, seq: 0, tipo: 'cabecalho' })
  assert.throws(() => encodeLine({ seq: 0, tipo: 'qualquer', anterior: ZERO_HASH, dados: {} }), /tipo desconhecido/)
  assert.throws(() => encodeLine({ seq: -1, tipo: 'cabecalho', anterior: ZERO_HASH, dados: {} }), /seq/)
  assert.throws(() => encodeLine({ seq: 0, tipo: 'cabecalho', anterior: 'abc', dados: {} }), /anterior/)
  assert.deepEqual(TIPOS, ['cabecalho', 'inicio-execucao', 'execucao', 'inicio-verificacao', 'verificacao-motor', 'evento-medicao', 'manifesto'])
})

test('escritor real: ax, só acréscimos, cadeia e releitura iguais à memória; segunda abertura recusada', async () => {
  await withTmp(async (dir) => {
    const path = join(dir, 'registros.jsonl')
    const w = createWriter({ path })
    assert.deepEqual(await w.open(), { ok: true })
    const a = await w.append('cabecalho', { id: 'm1' })
    const b = await w.append('evento-medicao', { n: 1 })
    assert.equal(a.ok && b.ok, true)
    const man = await w.append('manifesto', buildManifestData({ confirmedLines: w.confirmed, estado: 'concluida' }))
    assert.equal(man.ok, true)
    assert.deepEqual(await w.close(), { ok: true })
    const text = readFileSync(path, 'utf8')
    assert.equal(text.split('\n').length, 4)
    assert.equal(JSON.parse(text.split('\n')[0].slice(65)).anterior, '0'.repeat(64), 'a primeira linha encadeia com 64 zeros')
    const an = analyzeRecords(text)
    assert.equal(an.cadeiaIntegra, true)
    assert.equal(an.linhas[1].dados.n, 1)
    assert.deepEqual(verifyPersistence(text, w.confirmed), { confirmada: true, motivos: [] })
    // outra criação do mesmo caminho é recusada (EEXIST) e não toca o arquivo
    const w2 = createWriter({ path })
    const r = await w2.open()
    assert.equal(r.ok, false)
    assert.equal(r.falha.error.code, 'EEXIST')
    assert.equal(readFileSync(path, 'utf8'), text, 'o arquivo existente não foi alterado')
    // V3: o mesmo escritor não cria duas vezes
    assert.equal((await w.open()).falha.invariante, 'V3')
  })
})

test('escrita parcial: o laço continua até esgotar o buffer e só então sincroniza', async () => {
  const m = memFs({
    write: async (fh, buf, off, len) => {
      m.calls.write += 1
      const n = Math.min(len, 7)
      m.chunks.push(Buffer.from(buf.subarray(off, off + n)))
      return { bytesWritten: n }
    },
  })
  const w = createWriter({ path: 'x', fsApi: m.api })
  await w.open()
  const r = await w.append('cabecalho', { texto: 'a'.repeat(100) })
  assert.equal(r.ok, true)
  assert.ok(m.calls.write > 10, 'várias escritas parciais')
  assert.equal(m.calls.sync, 1, 'um único fsync, depois da escrita integral')
  assert.equal(Buffer.concat(m.chunks).toString('utf8'), `${w.confirmed[0].hash} ${w.confirmed[0].body}\n`)
})

test('erro na escrita: nenhuma nova tentativa no mesmo descritor, nenhuma outra linha, linha mantida "não persistida", descritor abandonado', async () => {
  const err = Object.assign(new Error('sem espaço'), { code: 'ENOSPC', syscall: 'write', errno: -28 })
  const m = memFs({
    write: async () => {
      m.calls.write += 1
      throw err
    },
  })
  const w = createWriter({ path: 'x', fsApi: m.api })
  await w.open()
  assert.equal((await w.append('cabecalho', { a: 1 })).ok, false)
  assert.equal(m.calls.write, 1, 'uma tentativa só')
  assert.equal(w.failed.tipo, 'erro')
  assert.equal(w.confirmed.length, 0)
  assert.equal(w.naoPersistido.tipo, 'cabecalho', 'a linha fica na memória, marcada como não persistida')
  const again = await w.append('manifesto', {})
  assert.equal(again.ok, false)
  assert.equal(again.falha.tipo, 'sem-tentativa')
  assert.equal(m.calls.write, 1, 'o manifesto não tenta escrever')
  assert.deepEqual(await w.close(), { ok: true, abandonado: true })
  assert.equal(m.calls.close, 0, 'o close() do descritor abandonado não é chamado nem aguardado')
})

test('erro no fsync: a linha não é confirmada, mesmo com a escrita feita', async () => {
  const m = memFs({
    sync: async () => {
      throw Object.assign(new Error('E/S'), { code: 'EIO', syscall: 'fsync' })
    },
  })
  const w = createWriter({ path: 'x', fsApi: m.api })
  await w.open()
  const r = await w.append('cabecalho', {})
  assert.equal(r.ok, false)
  assert.equal(w.confirmed.length, 0)
  assert.equal(m.chunks.length, 1, 'a escrita chegou ao buffer, mas não confirma')
})

test('escrita de 0 byte com pedido maior que 0 é falha (não laço infinito)', async () => {
  const m = memFs({ write: async () => ({ bytesWritten: 0 }) })
  const w = createWriter({ path: 'x', fsApi: m.api })
  await w.open()
  const r = await w.append('cabecalho', {})
  assert.equal(r.ok, false)
  assert.equal(r.falha.error.code, 'R27_ZERO_BYTES')
  assert.equal(classifyWriteFailure({ fase: 'N', falha: r.falha }).regra, 'A12b')
})

test('expiração do limite por linha: o resultado tardio é descartado, contabilizado e nunca confirma; sem nova linha', async () => {
  let release
  const gate = new Promise((r) => (release = r))
  const m = memFs({
    sync: async () => {
      await gate // o fsync só termina depois do vencimento
    },
  })
  const w = createWriter({ path: 'x', fsApi: m.api, limitMs: 30 })
  await w.open()
  const r = await w.append('cabecalho', {})
  assert.equal(r.ok, false)
  assert.equal(r.falha.tipo, 'expiracao')
  assert.equal(r.falha.limiteMs, 30)
  release()
  await sleep(20)
  assert.equal(w.tardios, 1, 'o resultado tardio foi contabilizado')
  assert.equal(w.confirmed.length, 0, 'e nunca confirma')
  assert.equal((await w.append('manifesto', {})).falha.tipo, 'sem-tentativa')
  assert.equal(LINE_LIMIT_MS, 30000)
})

test('V1 e V2: append sem descritor ou com dados que não são puros é falha do teste, sem chamar a E/S', async () => {
  const m = memFs()
  const w = createWriter({ path: 'x', fsApi: m.api })
  const r1 = await w.append('cabecalho', {})
  assert.equal(r1.falha.invariante, 'V1')
  const w2 = createWriter({ path: 'x', fsApi: m.api })
  await w2.open()
  const r2 = await w2.append('cabecalho', { f: () => 1 })
  assert.equal(r2.falha.tipo, 'teste')
  assert.equal(classifyWriteFailure({ fase: 'P', falha: r2.falha }).classe, 'E')
  assert.equal(m.calls.write, 0)
})

test('classifyWriteFailure: cada regra do Anexo B, parte A, com a classe e o código de saída certos', () => {
  const erro = (code, extra = {}) => ({ tipo: 'erro', operacao: 'append', error: Object.assign(new Error('x'), { code }, extra) })
  const c = (fase, falha, contexto) => classifyWriteFailure({ fase, falha, contexto })
  const eq = (r, classe, regra, saida) => {
    assert.equal(r.classe, classe, regra)
    assert.equal(r.regra, regra)
    assert.equal(r.codigoSaida, saida, regra)
  }
  eq(c('P', erro('EIO', { syscall: 'write' }), { idRepetido: true }), 'E', 'A1', 50)
  eq(c('N', { ...erro('EEXIST', { syscall: 'open' }), operacao: 'open' }, { criacaoAnterior: true }), 'E', 'A2', 50)
  eq(c('N', { ...erro('EEXIST', { syscall: 'open' }), operacao: 'open' }, { diagnostico: 'entrada-de-outra-medicao' }), 'N', 'A3', 40)
  assert.equal(c('N', { ...erro('EEXIST', { syscall: 'open' }), operacao: 'open' }, { diagnostico: 'entrada-de-outra-medicao' }).causa, 'preexistente-ou-colisao-externa')
  const a4 = c('N', { ...erro('EEXIST', { syscall: 'open' }), operacao: 'open' }, { diagnostico: 'falho' })
  eq(a4, 'N', 'A4', 40)
  assert.equal(a4.indeterminada, true)
  eq(c('P', erro('EIO', { syscall: 'write' }), { guardas: 'violada' }), 'N', 'A5', 40)
  eq(c('P', erro('EIO', { syscall: 'write' }), { guardas: 'reinspecao-divergente' }), 'N', 'A5b', 40)
  eq(c('P', erro('ENOENT', { syscall: 'write' }), { guardasRevalidadas: true, diretorioBaseSumiu: true }), 'P', 'A6', 20)
  assert.equal(c('P', erro('ENOENT', { syscall: 'write' }), { guardasRevalidadas: true, diretorioBaseSumiu: true }).causa, 'externa-demonstrada')
  eq(c('P', erro('ENOENT', { syscall: 'write' }), { diretorioBaseSumiu: true }), 'P', 'A6b', 20)
  assert.deepEqual([...EXTERNAL_CODES], ['EACCES', 'EPERM', 'EROFS', 'EBUSY', 'ENOSPC', 'EDQUOT', 'EIO'], 'só estes sete códigos são causa externa identificada')
  for (const code of EXTERNAL_CODES) eq(c('P', erro(code, { syscall: 'write' })), 'P', 'A7', 20)
  assert.equal(c('P', erro('EDQUOT', { syscall: 'write' })).causa, 'externa-identificada')
  assert.equal(c('N', erro('ENOSPC', { syscall: 'write' })).codigoSaida, 40, 'a fase N dá o código 40')
  assert.equal(c('P', erro('ENOSPC', { syscall: 'write' })).causa, 'externa-identificada')
  eq(c('P', erro('EXYZ', { syscall: 'write' })), 'P', 'A8', 20)
  eq(c('P', { tipo: 'invariante', invariante: 'V2' }), 'E', 'A9', 50)
  for (const code of ['ERR_INVALID_ARG_TYPE', 'ERR_INVALID_ARG_VALUE', 'ERR_OUT_OF_RANGE']) {
    eq(c('P', erro(code)), 'E', 'A10', 50)
    eq(c('P', erro(code, { syscall: 'write' })), 'P', 'A11', 20)
  }
  eq(c('P', erro('ERR_OUTRO')), 'P', 'A11', 20)
  eq(c('P', erro('R27_ZERO_BYTES', { pedido: 0 })), 'E', 'A12a', 50)
  eq(c('P', erro('R27_ZERO_BYTES', { pedido: 5 })), 'P', 'A12b', 20)
  const a13 = c('P', { tipo: 'expiracao', operacao: 'append', limiteMs: 30000 })
  eq(a13, 'P', 'A13', 20)
  assert.equal(a13.indeterminada, true)
  eq(c('N', { tipo: 'expiracao', operacao: 'append', limiteMs: 30000 }), 'N', 'A13', 40)
  eq(c('P', { tipo: 'teste', error: new TypeError('x') }), 'E', 'A14', 50)
  eq(c('P', { tipo: 'erro', operacao: 'append', error: new Error('sem código nem syscall') }), 'E', 'A14', 50)
  assert.throws(() => classifyWriteFailure({ fase: 'X', falha: {} }), /fase/)
})

test('manifesto: contagem de execuções, hash e seq anteriores, estado e consolidado; sem confirmação da própria persistência', () => {
  const lines = []
  let prev = ZERO_HASH
  const add = (tipo, dados) => {
    const e = encodeLine({ seq: lines.length, tipo, anterior: prev, dados })
    lines.push({ seq: lines.length, tipo, hash: e.hash, body: e.body })
    prev = e.hash
  }
  add('cabecalho', {})
  add('execucao', { n: 1 })
  add('execucao', { n: 2 })
  const d = buildManifestData({ confirmedLines: lines, estado: 'interrompida', causa: 'limpeza-nao-confirmada' })
  assert.deepEqual(Object.keys(d).sort(), ['causa', 'consolidadoSha256', 'contagemExecucao', 'estado', 'hashAnterior', 'seqAnterior'])
  assert.equal(d.contagemExecucao, 2)
  assert.equal(d.seqAnterior, 2)
  assert.equal(d.hashAnterior, lines[2].hash)
  assert.equal(d.consolidadoSha256, consolidatedSha256(lines))
  assert.throws(() => buildManifestData({ confirmedLines: lines, estado: 'outra' }), /estado/)
  assert.notEqual(consolidatedSha256(lines), consolidatedSha256(lines.slice(1)))
})

function build(estado = 'concluida', n = 2) {
  const lines = []
  let prev = ZERO_HASH
  const add = (tipo, dados) => {
    const e = encodeLine({ seq: lines.length, tipo, anterior: prev, dados })
    lines.push({ seq: lines.length, tipo, hash: e.hash, body: e.body, line: e.line })
    prev = e.hash
  }
  add('cabecalho', { id: 'm' })
  for (let i = 0; i < n; i += 1) add('execucao', { n: i })
  if (estado) add('manifesto', buildManifestData({ confirmedLines: lines, estado, causa: estado === 'interrompida' ? 'x' : null }))
  return { lines, text: lines.map((l) => l.line).join('') }
}

test('analyzeRecords e verifyManifest: cadeia íntegra e manifesto verificado', () => {
  const { text, lines } = build()
  const a = analyzeRecords(text)
  assert.equal(a.cadeiaIntegra, true)
  assert.equal(a.integras, 4)
  assert.equal(a.temManifesto, true)
  assert.deepEqual(verifyManifest(a), { ok: true, motivos: [] })
  assert.equal(measurementState(a).estado, 'concluida-verificada')
  assert.deepEqual(verifyPersistence(text, lines), { confirmada: true, motivos: [] })
})

test('adulteração detectada: corpo alterado, remoção de linha do meio, reordenação, truncamento no meio de uma linha', () => {
  const { text, lines } = build('concluida', 3)
  const L = text.split('\n')
  // corpo alterado: o hash não confere; a linha e tudo depois dela ficam "não confiáveis"
  const alt = [...L]
  alt[2] = alt[2].replace('"n":1', '"n":9')
  const a1 = analyzeRecords(alt.join('\n'))
  assert.equal(a1.cadeiaIntegra, false)
  assert.equal(a1.linhas[2].estado, 'nao-confiavel')
  assert.equal(a1.linhas[2].motivo, 'hash-diferente')
  assert.equal(a1.linhas[3].estado, 'nao-confiavel')
  assert.equal(a1.linhas[3].motivo, 'depois-da-quebra-da-cadeia')
  // linha do meio removida: a cadeia (seq e anterior) não fecha
  const a2 = analyzeRecords([L[0], L[1], L[3], L[4], ''].join('\n'))
  assert.equal(a2.cadeiaIntegra, false)
  assert.equal(a2.linhas[2].estado, 'nao-confiavel')
  // reordenação
  const a3 = analyzeRecords([L[0], L[2], L[1], L[3], L[4], ''].join('\n'))
  assert.equal(a3.cadeiaIntegra, false)
  // truncamento no meio da última linha: "incompleta"; manifesto ausente
  const a4 = analyzeRecords(text.slice(0, text.length - 20))
  assert.equal(a4.linhas.at(-1).estado, 'incompleta')
  assert.equal(measurementState(a4).estado, 'interrompida-sem-manifesto')
  // limitação declarada: truncamento exatamente no limite de uma linha não é detectável pela cadeia (só pela ausência do manifesto)
  const a5 = analyzeRecords(L.slice(0, 3).join('\n') + '\n')
  assert.equal(a5.cadeiaIntegra, true)
  assert.equal(a5.temManifesto, false)
  assert.equal(measurementState(a5).estado, 'interrompida-sem-manifesto')
  assert.equal(measurementState(a5, { pidVivoComMesmaHora: true }).estado, 'em-andamento')
  assert.equal(verifyPersistence(alt.join('\n'), lines).confirmada, false)
})

test('measurementState: não iniciada, interrompida com causa, manifesto inconsistente e corrompida', () => {
  assert.equal(measurementState(analyzeRecords('')).estado, 'nao-iniciada')
  const int = build('interrompida')
  assert.deepEqual(measurementState(analyzeRecords(int.text)), { estado: 'interrompida-com-causa', causa: 'x' })
  // manifesto com contagem errada
  const lines = build(null).lines
  const dados = buildManifestData({ confirmedLines: lines, estado: 'concluida' })
  dados.contagemExecucao = 99
  const e = encodeLine({ seq: lines.length, tipo: 'manifesto', anterior: lines.at(-1).hash, dados })
  const ms = measurementState(analyzeRecords(lines.map((l) => l.line).join('') + e.line))
  assert.equal(ms.estado, 'manifesto-inconsistente')
  assert.ok(ms.motivos.includes('contagem'))
  // lixo
  assert.equal(measurementState(analyzeRecords('lixo\n')).estado, 'corrompida')
})

test('verifyPersistence: divergência entre a memória e o disco, depois do manifesto, é "não confirmada"', () => {
  const { text, lines } = build()
  const other = lines.map((l, i) => (i === 1 ? { ...l, hash: 'f'.repeat(64) } : l))
  const r = verifyPersistence(text, other)
  assert.equal(r.confirmada, false)
  assert.ok(r.motivos.some((m) => m.startsWith('conteudo-da-linha')))
  assert.equal(verifyPersistence(text, lines.slice(0, 3)).confirmada, false)
})
