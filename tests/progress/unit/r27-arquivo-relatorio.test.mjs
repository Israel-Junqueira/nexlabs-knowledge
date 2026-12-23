// 5.1b, etapa 8c, bloco (e): finalização do relatório por `link` (Dec-194 (6); Anexo B, parte B).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { promises as fsp } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { finalizeReport, withLimit, regeneratedName, LINK_LIMIT_MS, UNLINK_LIMIT_MS, STAT_LIMIT_MS, ESTADOS } from '../r27/arquivo-relatorio.mjs'

const tmp = () => mkdtempSync(join(tmpdir(), 'r27r-'))
const sha = (s) => createHash('sha256').update(s).digest('hex')
const run = async (fn) => {
  const d = tmp()
  try { return await fn(d) } finally { rmSync(d, { recursive: true, force: true }) }
}
const opts = (d, o = {}) => ({ dir: d, id: 'm1', finalName: 'relatorio.m1.json', content: '{"a":1}\n', random: () => 'abc', ...o })

test('limites e estados aprovados', () => {
  assert.deepEqual([LINK_LIMIT_MS, UNLINK_LIMIT_MS, STAT_LIMIT_MS], [30000, 30000, 10000])
  assert.equal(ESTADOS.length, 5)
})

test('caminho feliz (disco real): gravado e verificado; o temporário some; o final tem o conteúdo e o hash esperados', async () => {
  await run(async (d) => {
    const r = await finalizeReport(opts(d))
    assert.equal(r.estado, 'gravado-e-verificado', JSON.stringify(r))
    assert.deepEqual(readdirSync(d), ['relatorio.m1.json'])
    assert.equal(readFileSync(join(d, 'relatorio.m1.json'), 'utf8'), '{"a":1}\n')
    assert.equal(r.sha256Esperado, sha('{"a":1}\n'))
    assert.equal(r.temporario, 'removido')
    assert.equal(r.link, 'resolvido')
  })
})

test('nunca sobrescreve: destino existente → "nao-gravado", o existente fica intacto e o temporário é preservado como evidência', async () => {
  await run(async (d) => {
    writeFileSync(join(d, 'relatorio.m1.json'), 'ORIGINAL')
    const r = await finalizeReport(opts(d))
    assert.deepEqual([r.estado, r.motivo, r.rotulo], ['nao-gravado', 'destino-ja-existe', 'nao-e-relatorio'])
    assert.equal(readFileSync(join(d, 'relatorio.m1.json'), 'utf8'), 'ORIGINAL')
    assert.equal(existsSync(join(d, 'relatorio.m1.abc.tmp')), true)
  })
})

test('nome inválido (com separador, ou terminado em .tmp) é recusado sem criar nada', async () => {
  await run(async (d) => {
    for (const n of ['a/b.json', 'a\\b.json', 'x.tmp']) assert.equal((await finalizeReport(opts(d, { finalName: n }))).estado, 'nao-gravado')
    assert.deepEqual(readdirSync(d), [])
  })
})

test('volume que não é NTFS ou verificação que falha: nada é criado', async () => {
  await run(async (d) => {
    assert.equal((await finalizeReport(opts(d, { ntfsCheck: async () => false }))).motivo, 'volume-nao-ntfs-ou-indeterminado')
    assert.equal((await finalizeReport(opts(d, { ntfsCheck: async () => { throw new Error('x') } }))).estado, 'nao-gravado')
    assert.deepEqual(readdirSync(d), [])
  })
})

/** fsp com sobreposições por operação (as outras são as reais). */
const wrap = (over) => new Proxy(fsp, { get: (t, k) => (k in over ? over[k] : t[k]) })

test('o `link` com erro: não gravado, temporário preservado, uma única tentativa', async () => {
  await run(async (d) => {
    let n = 0
    const r = await finalizeReport(opts(d, { fsp: wrap({ link: async () => { n++; const e = new Error('sem permissão'); e.code = 'EPERM'; throw e } }) }))
    assert.deepEqual([r.estado, r.motivo, n], ['nao-gravado', 'link-nao-efetivado', 1])
    assert.equal(r.ocorrencias[0].codigo, 'EPERM')
    assert.equal(r.rotulo, 'nao-e-relatorio')
    assert.equal(existsSync(join(d, 'relatorio.m1.json')), false)
  })
})

test('o `link` expirado e que se efetiva depois, observado no vencimento: gravado com ocorrência', async () => {
  await run(async (d) => {
    const lento = async (a, b) => { await fsp.link(a, b); await new Promise((r) => setTimeout(r, 120)) }
    const r = await finalizeReport(opts(d, { linkLimitMs: 40, fsp: wrap({ link: lento }) }))
    assert.equal(r.link, 'efetivado-depois-do-prazo')
    assert.ok(r.ocorrencias.some((o) => o.tipo === 'link-expirado'))
    assert.ok(r.ocorrencias.some((o) => o.tipo === 'link-efetivado-fora-do-prazo-e-observado'))
    assert.equal(r.estado, 'gravado-e-verificado')
  })
})

test('o `link` expirado e não efetivado: não gravado, com a nota para a inspeção posterior', async () => {
  await run(async (d) => {
    const r = await finalizeReport(opts(d, { linkLimitMs: 30, fsp: wrap({ link: () => new Promise(() => {}) }) }))
    assert.deepEqual([r.estado, r.motivo], ['nao-gravado', 'link-nao-efetivado-no-prazo'])
    assert.ok(r.ocorrencias.some((o) => o.tipo === 'link-pode-efetivar-depois'))
  })
})

test('identidade diferente: o final é de outro arquivo → divergente; o `unlink` não é emitido', async () => {
  await run(async (d) => {
    let unlinks = 0
    const f = wrap({
      link: async (a, b) => { writeFileSync(b, 'OUTRO CONTEUDO MAIOR') }, // cria um arquivo diferente no lugar do `link`
      unlink: async (p) => { unlinks++; return fsp.unlink(p) },
    })
    const r = await finalizeReport(opts(d, { fsp: f }))
    assert.equal(r.estado, 'divergente')
    assert.equal(r.motivo, 'identidade-nao-confere')
    assert.equal(unlinks, 0)
  })
})

test('stat do final ilegível ou expirado: indeterminado', async () => {
  await run(async (d) => {
    const f = wrap({ lstat: async (p, o) => { if (String(p).endsWith('relatorio.m1.json') && existsSync(p)) { const e = new Error('x'); e.code = 'EIO'; throw e } return fsp.lstat(p, o) } })
    const r = await finalizeReport(opts(d, { fsp: f }))
    assert.equal(r.estado, 'indeterminado')
  })
})

test('releitura impossível nas duas observações: "gravado, identidade comprovada, conteúdo não verificado" (código 30)', async () => {
  await run(async (d) => {
    const f = wrap({ readFile: async () => { const e = new Error('lock'); e.code = 'EBUSY'; throw e } })
    const r = await finalizeReport(opts(d, { fsp: f }))
    assert.equal(r.estado, 'gravado-identidade-comprovada-conteudo-nao-verificado')
    assert.deepEqual(r.detalhe, { primeira: 'lock', segunda: 'lock' })
  })
})

test('releitura impossível numa só observação: a outra confere e o estado é verificado, com a nota', async () => {
  await run(async (d) => {
    let n = 0
    const f = wrap({ readFile: async (p, o) => { if (++n === 1) { const e = new Error('lock'); throw e } return fsp.readFile(p, o) } })
    const r = await finalizeReport(opts(d, { fsp: f }))
    assert.equal(r.estado, 'gravado-e-verificado')
    assert.ok(r.nota)
  })
})

test('conteúdo diferente na releitura (final alterado depois do link): divergente', async () => {
  await run(async (d) => {
    const f = wrap({ readFile: async (p) => Buffer.from('adulterado') })
    const r = await finalizeReport(opts(d, { fsp: f }))
    assert.deepEqual([r.estado, r.motivo], ['divergente', 'conteudo-diferente'])
  })
})

test('`unlink` com falha ou expirado é ocorrência separada: o relatório continua gravado e verificado; o final nunca é removido', async () => {
  await run(async (d) => {
    const f = wrap({ unlink: async () => { const e = new Error('lock'); e.code = 'EBUSY'; throw e } })
    const r = await finalizeReport(opts(d, { fsp: f }))
    assert.equal(r.estado, 'gravado-e-verificado')
    assert.equal(r.temporario, 'presente')
    assert.ok(r.ocorrencias.some((o) => o.tipo === 'unlink-com-erro' && o.temporario === 'presente'))
    assert.equal(existsSync(join(d, 'relatorio.m1.json')), true)
  })
  await run(async (d) => {
    const r = await finalizeReport(opts(d, { unlinkLimitMs: 30, fsp: wrap({ unlink: () => new Promise(() => {}) }) }))
    assert.equal(r.estado, 'gravado-e-verificado')
    assert.ok(r.ocorrencias.some((o) => o.tipo === 'unlink-expirado'))
  })
})

test('falha ao escrever o temporário: não gravado, sem final', async () => {
  await run(async (d) => {
    const f = wrap({ open: async () => ({ write: async () => { throw new Error('disco cheio') }, sync: async () => {}, close: async () => {} }) })
    const r = await finalizeReport(opts(d, { fsp: f }))
    assert.deepEqual([r.estado, r.motivo], ['nao-gravado', 'falha-ao-escrever-o-temporario'])
  })
})

test('withLimit: resultado, erro e expiração (o resultado tardio não vale)', async () => {
  assert.deepEqual(await withLimit(async () => 7, 100), { ok: true, value: 7 })
  assert.equal((await withLimit(async () => { throw new Error('e') }, 100)).ok, false)
  const e = await withLimit(() => new Promise((r) => setTimeout(r, 80, 'tarde')), 10)
  assert.equal(e.expirou, true)
  assert.equal(e.value, undefined)
})

test('relatório regenerado: nome novo e distinto', () => {
  const a = regeneratedName('m1', () => 'aaaa')
  assert.equal(a, 'relatorio.m1.regenerado.aaaa.json')
  assert.notEqual(a, 'relatorio.m1.json')
})
