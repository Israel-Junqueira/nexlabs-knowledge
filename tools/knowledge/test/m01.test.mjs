// A3.2 — Extração do M01 para knowledge/: contagens, restrições aprovadas e completude
// (cada campo do M01 da fotografia de referência está preservado no catálogo). Não é o adaptador da A3.3.
// A3.4 (4.1b.2) — A referência é a fotografia (read-reference.mjs), não o código antigo. Contagens e
// restrições valem para o que a migração do M01 gerou; outros módulos e entidades não as invalidam.
// Regras de comparação e provas inversas P1/P2: plano da A3.4, seções 17.3 e 17.9.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'
import { test } from 'node:test'
import { loadTree } from '../src/load.mjs'
import { buildKnowledge, readKnowledgeTexts, verifyM01 } from '../migration/extract-m01.mjs'
import { readReference } from '../migration/read-reference.mjs'
import { BASE, REPO, run } from './helpers.mjs'

const KNOWLEDGE = join(REPO, 'knowledge')
const EXTRACT = join(REPO, 'tools/knowledge/migration/extract-m01.mjs')
const K = loadTree(KNOWLEDGE)
const M = 'modules/m01-infra-global'
const cls = JSON.parse(readFileSync(join(REPO, 'tools/knowledge/migration/m01-classification.json'), 'utf8'))
const reference = readReference()
const files = buildKnowledge(reference, cls)

// o que a migração do M01 gerou
const genEntityIds = new Set(Object.entries(files).filter(([p]) => p.startsWith('entities/')).map(([, v]) => v.id))
const genRelationIds = new Set(files['relations/catalog.json'].relations.map((r) => r.id))

const entities = Object.entries(K).filter(([p]) => p.startsWith('entities/')).map(([, v]) => v).filter((e) => genEntityIds.has(e.id))
const active = entities.filter((e) => e.presence === 'active')
const sketches = entities.filter((e) => e.presence === 'sketch')
const apps = K[`${M}/appearances.json`].appearances
const topics = K[`${M}/topics.json`].topics
const mod = K[`${M}/module.json`]
const edges = K[`${M}/relations.json`].relations
const catalog = K['relations/catalog.json'].relations.filter((r) => genRelationIds.has(r.id))
const legacyMap = K[`${M}/legacy-ids.json`].entries
const contents = Object.entries(K).filter(([p]) => p.startsWith(`${M}/content/`)).map(([, v]) => v)

test('catálogo extraído é válido, sem erro e sem pendência de homônimos', () => {
  const r = run(K)
  assert.deepEqual([...r.errors, ...r.pending], [])
})

test('extração determinística e catálogo íntegro: módulo byte a byte, entidades e compartilhados por inclusão', () => {
  assert.equal(JSON.stringify(buildKnowledge(readReference(), cls)), JSON.stringify(files))
  const paths = Object.keys(files)
  assert.equal(paths.length, 175)
  assert.equal(paths.filter((p) => p.startsWith(`${M}/`)).length, 100)
  assert.equal(paths.filter((p) => p.startsWith('entities/')).length, 70)
  assert.deepEqual(paths.filter((p) => !p.startsWith(`${M}/`) && !p.startsWith('entities/')).sort(), ['decisions/homonyms.json', 'ids-ledger.json', 'relations/catalog.json', 'sources.json', 'universes.json'])
  assert.deepEqual(verifyM01(files, readKnowledgeTexts(KNOWLEDGE), cls), [])
})

test('contagens aprovadas: 65 entidades, 24 tópicos, 6 estruturas, 5 sketches', () => {
  assert.equal(genEntityIds.size, 70)
  assert.equal(active.length, 65)
  assert.equal(apps.length, 65)
  assert.equal(topics.length, 24)
  assert.equal(mod.structure.length, 6)
  assert.deepEqual(mod.structure.map((s) => s.kind), ['root', 'group', 'group', 'group', 'group', 'group'])
  assert.deepEqual(sketches.map((s) => s.id).sort(), ['aws:application-load-balancer', 'aws:dynamodb', 'aws:ebs', 'aws:network-load-balancer', 'aws:rds'])
})

test('sketches sem aparição, sem conteúdo e sem chave de progresso', () => {
  const sketchIds = cls.sketches.map((s) => s.id)
  assert.equal(sketchIds.length, 5)
  for (const id of sketchIds) {
    assert.ok(!apps.some((a) => a.entity === id), `${id} aparece no M01`)
    assert.ok(!contents.some((c) => c.subject === id), `${id} tem conteúdo`)
    assert.ok(!legacyMap.some((e) => e.target === id), `${id} recebeu chave antiga (progresso)`)
  }
})

test('36 arestas: 15 ref, 7 locais com represents, 14 só locais; 24 relações no catálogo, todas proposed', () => {
  assert.equal(edges.length, 36)
  assert.equal(edges.filter((e) => e.ref).length, 15)
  assert.equal(edges.filter((e) => !e.ref && e.represents).length, 7)
  assert.equal(edges.filter((e) => !e.ref && !e.represents).length, 14)
  assert.equal(genRelationIds.size, 24)
  assert.equal(catalog.length, 24)
  assert.ok(catalog.every((r) => r.validation === 'proposed'))
  assert.equal(catalog.filter((r) => r.verb === 'serves-as').length, 3)
  assert.equal(catalog.filter((r) => r.verb === 'points-to').length, 3)
})

test('#13 representa só o uso da rede global; o encaminhamento ao endpoint fica só no catálogo', () => {
  const e13 = edges[12]
  assert.equal(e13.id, 'aws:global-accelerator>routes>aws:global-network')
  assert.deepEqual(e13.represents, ['aws:global-accelerator>uses>aws:global-network'])
  assert.ok(catalog.some((r) => r.id === 'aws:global-accelerator>routes>aws:global-accelerator-endpoint'))
  assert.ok(!edges.some((e) => e.ref === 'aws:global-accelerator>routes>aws:global-accelerator-endpoint' || e.represents?.includes('aws:global-accelerator>routes>aws:global-accelerator-endpoint')))
})

test('pendências de correção visual registradas e nenhuma aresta validated', () => {
  const withIssue = edges.filter((e) => e.presentationIssue).map((e) => edges.indexOf(e) + 1)
  assert.deepEqual(withIssue, [13, 14, 15, 16, 17, 18, 19, 22, 28, 29])
  assert.ok(edges.every((e) => e.ref || e.validation === 'proposed'))
})

test('nada validated, nenhuma afirmação, só a fonte do material original (no que a migração do M01 produziu)', () => {
  assert.equal(entities.length, 70)
  for (const e of entities) assert.equal(e.validation, 'proposed', e.id)
  for (const c of contents) assert.equal(c.validation, 'proposed', c.subject)
  assert.ok(!Object.keys(files).some((p) => p.startsWith('claims/')), 'a migração não produz afirmações')
  assert.deepEqual(files['sources.json'].sources.map((s) => s.kind), ['study-material'])
  const genSources = new Set(files['sources.json'].sources.map((s) => s.id))
  assert.deepEqual(K['sources.json'].sources.filter((s) => genSources.has(s.id)).map((s) => s.kind), ['study-material'])
})

test('Fundamentos recebe só conceitos e padrões independentes de fornecedor', () => {
  const fu = active.filter((e) => e.primaryUniverse === 'nx:universe/fundamentos')
  assert.equal(fu.length, 12)
  assert.ok(fu.every((e) => /^(concept|std):/.test(e.id)))
})

test('relatedEntities só no tópico edge-cache e sem aresta extra', () => {
  assert.deepEqual(topics.filter((t) => t.relatedEntities).map((t) => [t.id, t.relatedEntities]), [['m01/edge-cache', ['concept:cache-na-borda']]])
  assert.ok(!edges.some((e) => [e.source, e.target].includes('m01/edge-cache')))
})

test('as 95 chaves antigas estão no mapa, um para um, e cada uma tem destino de progresso', () => {
  assert.equal(legacyMap.length, 95)
  assert.equal(new Set(legacyMap.map((e) => e.target)).size, 95)
  assert.deepEqual(legacyMap.map((e) => e.legacyKey), reference.nodes.map((n) => n.id))
  const progressKeys = legacyMap.map((e) => `${e.target}@m01`)
  assert.equal(new Set(progressKeys).size, 95)
  assert.equal(legacyMap.filter((e) => e.class === 'entity').length, 65)
})

test('completude: todo campo de cada nó do M01 está preservado', () => {
  const target = new Map(legacyMap.map((e) => [e.legacyKey, e]))
  const ent = new Map(active.map((e) => [e.id, e]))
  for (const n of reference.nodes) {
    const t = target.get(n.id)
    const parent = n.parent ? target.get(n.parent).target : undefined
    let got
    if (t.class === 'structure') {
      const s = mod.structure.find((x) => x.id === t.target)
      got = { label: s.label, kind: s.kind, parent: s.parent, icon: s.icon, summary: s.summary }
    } else if (t.class === 'topic') {
      const x = topics.find((y) => y.id === t.target)
      got = { label: x.label, kind: x.nodeKind, parent: x.parent, icon: x.icon, summary: x.summary, mono: x.mono, needsDepth: x.needsDepth, lab: x.lab }
    } else {
      const a = apps.find((y) => y.entity === t.target)
      const e = ent.get(t.target)
      got = { label: a.display.label ?? e.name, kind: a.display.nodeKind, parent: a.parent, icon: a.display.icon ?? e.icon, summary: a.display.summary ?? e.summary, mono: a.display.mono, needsDepth: a.display.needsDepth, lab: a.lab }
    }
    const want = { label: n.label, kind: n.kind, parent, icon: n.icon, summary: n.summary, mono: n.mono, needsDepth: n.needsDepth, lab: n.lab }
    for (const k of Object.keys(want)) if (want[k] === undefined) delete want[k]
    for (const k of Object.keys(got)) if (got[k] === undefined) delete got[k]
    assert.deepEqual(got, want, n.id)
  }
})

test('completude: grupos, módulo e conteúdo de ensino preservados', () => {
  for (const g of reference.groups) {
    const s = mod.structure.find((x) => x.legacyKey === g.id)
    assert.deepEqual({ label: s.label, short: s.short, color: s.color, icon: s.icon }, { label: g.label, short: g.short, color: g.color, icon: g.icon })
  }
  assert.deepEqual(mod.structure.filter((s) => s.kind === 'group').map((s) => s.legacyKey), reference.groups.map((g) => g.id))
  assert.equal(mod.legacyId, reference.module.id)
  assert.deepEqual({ title: mod.title, tagline: mod.tagline, area: mod.area }, { title: reference.module.title, tagline: reference.module.tagline, area: reference.module.area })
  assert.equal(mod.structure.find((s) => s.id === mod.root).legacyKey, reference.module.rootId)
  const target = new Map(legacyMap.map((e) => [e.legacyKey, e.target]))
  for (const [key, c] of Object.entries(reference.content)) {
    const x = contents.find((y) => y.subject === target.get(key))
    const { module: _m, subject: _s, validation: _v, ...rest } = x
    assert.deepEqual(rest, c, key)
  }
})

test('completude: as 36 arestas do M01 mostram exatamente o que mostram hoje', () => {
  const target = new Map(legacyMap.map((e) => [e.legacyKey, e.target]))
  const cat = new Map(catalog.map((r) => [r.id, r]))
  reference.relations.forEach((r, i) => {
    const e = edges[i].ref ? cat.get(edges[i].ref) : edges[i]
    const got = { source: e.source, target: e.target, verb: e.verb, label: e.label, explain: e.explain, flow: e.flow ?? false }
    const want = { source: target.get(r.source), target: target.get(r.target), verb: r.verb, label: r.label, explain: r.explain, flow: r.flow ?? false }
    assert.deepEqual(got, want, `aresta #${i + 1}`)
  })
})

// ---------------------------------------------------------------------------------------------
// Provas inversas (plano, seção 17.3), sempre sobre cópias em memória dos textos do catálogo.

const TEXTS = readKnowledgeTexts(KNOWLEDGE)
const json = (v) => `${JSON.stringify(v, null, 2)}\n`
const verify = (t) => verifyM01(files, t, cls)
/** Cópia dos textos com o arquivo p alterado por fn (recebe o JSON e o modifica). */
const edit = (t, p, fn) => {
  const v = JSON.parse(t[p])
  fn(v)
  return { ...t, [p]: json(v) }
}
const genPath = (pred) => Object.keys(files).find((p) => pred(p, files[p]))
const expectProblem = (problems, re) => assert.ok(problems.some((x) => re.test(x)), `esperado ${re}; obtido: ${JSON.stringify(problems)}`)

test('P1 módulo: estrutura alterada (inclusive só espaços) falha, indicando o arquivo', () => {
  expectProblem(verify(edit(TEXTS, `${M}/module.json`, (v) => { v.structure[0].label += ' (alterado)' })), /module\.json: difere byte a byte/)
  const spaced = { ...TEXTS, [`${M}/module.json`]: TEXTS[`${M}/module.json`].replace('\n', '\n ') }
  assert.deepEqual(JSON.parse(spaced[`${M}/module.json`]), JSON.parse(TEXTS[`${M}/module.json`]), 'mesmo conteúdo, bytes diferentes')
  expectProblem(verify(spaced), /module\.json: difere byte a byte/)
})

test('P1 módulo: aparição alterada falha', () => {
  expectProblem(verify(edit(TEXTS, `${M}/appearances.json`, (v) => { v.appearances[0].order += 100 })), /appearances\.json: difere byte a byte/)
})

test('P1 módulo: conteúdo alterado falha', () => {
  const p = genPath((x) => x.startsWith(`${M}/content/`))
  expectProblem(verify(edit(TEXTS, p, (v) => { v.validation = 'validated' })), new RegExp(`${p.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}: difere byte a byte`))
})

test('P1 módulo: aresta alterada falha', () => {
  expectProblem(verify(edit(TEXTS, `${M}/relations.json`, (v) => {
    const local = v.relations.find((e) => !e.ref)
    local.flow = !local.flow
  })), /relations\.json: difere byte a byte/)
})

test('P1 módulo: arquivo a mais ou a menos no módulo falha', () => {
  const p = genPath((x) => x.startsWith(`${M}/content/`))
  const { [p]: _gone, ...without } = TEXTS
  expectProblem(verify(without), /arquivo do módulo M01 ausente/)
  expectProblem(verify({ ...TEXTS, [`${M}/content/extra.json`]: '{}\n' }), /arquivo a mais no módulo M01/)
})

test('P1 módulo: comparação estrita de bytes, sem normalização (CRLF, BOM e UTF-8 inválido são detectados)', () => {
  const p = `${M}/module.json`
  const original = TEXTS[p]
  assert.ok(!original.includes('\r'), 'o catálogo está em LF (.gitattributes)')
  for (const f of Object.values(files)) assert.ok(!json(f).includes('\uFFFD'), 'a extração não contém U+FFFD')
  const variants = {
    'arquivo inteiro em CRLF': original.replace(/\n/g, '\r\n'),
    'CRLF só na primeira linha': original.replace('\n', '\r\n'),
    'quebra de linha final em CRLF': `${original.slice(0, -1)}\r\n`,
    'BOM no início': `\uFEFF${original}`,
    'byte UTF-8 inválido': Buffer.concat([Buffer.from(original, 'utf8'), Buffer.from([0xff])]).toString('utf8'),
  }
  // o BOM precisa ser exatamente os três bytes EF BB BF antes do conteúdo original
  assert.deepEqual([...Buffer.from(variants['BOM no início'], 'utf8').subarray(0, 3)], [0xef, 0xbb, 0xbf])
  assert.equal(variants['BOM no início'].slice(1), original)
  for (const [name, text] of Object.entries(variants)) {
    const problems = verify({ ...TEXTS, [p]: text })
    assert.ok(problems.some((x) => /module\.json: difere byte a byte/.test(x)), `${name} não foi detectado: ${JSON.stringify(problems)}`)
  }
  // caminho real de leitura: arquivos gravados numa cópia temporária e lidos por readKnowledgeTexts
  const dir = mkdtempSync(join(tmpdir(), 'm01-bytes-'))
  try {
    cpSync(KNOWLEDGE, dir, { recursive: true })
    const target = join(dir, M, 'module.json')
    for (const bytes of [Buffer.from(variants['arquivo inteiro em CRLF'], 'utf8'), Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(original, 'utf8')]), Buffer.concat([Buffer.from(original, 'utf8'), Buffer.from([0xff])])]) {
      writeFileSync(target, bytes)
      expectProblem(verify(readKnowledgeTexts(dir)), /module\.json: difere byte a byte/)
    }
    writeFileSync(target, original)
    assert.deepEqual(verify(readKnowledgeTexts(dir)), [], 'a cópia restaurada volta a ficar íntegra')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('P1 entidade: campo gerado alterado falha', () => {
  const p = genPath((x) => x.startsWith('entities/'))
  expectProblem(verify(edit(TEXTS, p, (v) => { v.name += ' (alterado)' })), /campo gerado alterado \(name\)/)
})

test('P1 entidade: campo gerado removido falha', () => {
  const p = genPath((x, v) => x.startsWith('entities/') && v.summary)
  expectProblem(verify(edit(TEXTS, p, (v) => { delete v.summary })), /campo gerado ausente \(summary\)/)
})

test('P1 entidade: arquivo gerado ausente falha', () => {
  const p = genPath((x) => x.startsWith('entities/'))
  const { [p]: _gone, ...without } = TEXTS
  expectProblem(verify(without), /entidade gerada ausente/)
})

test('P1 entidade: id gerado em mais de um arquivo falha', () => {
  const p = genPath((x) => x.startsWith('entities/'))
  expectProblem(verify({ ...TEXTS, 'entities/outro-universo/copia.json': TEXTS[p] }), /em mais de um arquivo de entidade/)
})

test('P1 listas: item gerado ausente falha (catálogo de relações, universos, ids emitidos)', () => {
  expectProblem(verify(edit(TEXTS, 'relations/catalog.json', (v) => { v.relations.shift() })), /relations\/catalog\.json → relations: item gerado ausente/)
  expectProblem(verify(edit(TEXTS, 'universes.json', (v) => { v.universes.pop() })), /universes\.json → universes: item gerado ausente/)
  expectProblem(verify(edit(TEXTS, 'ids-ledger.json', (v) => { v.issued.splice(10, 1) })), /ids-ledger\.json → issued: item gerado ausente/)
})

test('P1 listas: item gerado duplicado falha', () => {
  expectProblem(verify(edit(TEXTS, 'sources.json', (v) => { v.sources.push(structuredClone(v.sources[0])) })), /sources\.json → sources: item gerado duplicado/)
  expectProblem(verify(edit(TEXTS, 'ids-ledger.json', (v) => { v.issued.push(structuredClone(v.issued[0])) })), /issued: item gerado duplicado/)
  expectProblem(verify(edit(TEXTS, 'decisions/homonyms.json', (v) => { v.decisions.push({ ...v.decisions[0], pair: [...v.decisions[0].pair].reverse() }) })), /decisions: item gerado duplicado/)
})

test('P1 listas: item gerado alterado falha', () => {
  expectProblem(verify(edit(TEXTS, 'universes.json', (v) => { v.universes[0].name += ' (alterado)' })), /universes: item gerado alterado/)
  expectProblem(verify(edit(TEXTS, 'decisions/homonyms.json', (v) => { v.decisions[0].reason += ' (alterado)' })), /decisions: item gerado alterado/)
  expectProblem(verify(edit(TEXTS, 'ids-ledger.json', (v) => { v.issued[0].issuedOn = '2030-01-01' })), /issued: item gerado alterado/)
  expectProblem(verify(edit(TEXTS, 'relations/catalog.json', (v) => { v.relations[0].validation = 'validated' })), /relations: item gerado alterado/)
})

test('P1 listas: id emitido pela migração na lista retired falha', () => {
  expectProblem(verify(edit(TEXTS, 'ids-ledger.json', (v) => {
    const i = v.issued[0]
    v.retired.push({ id: i.id, type: i.type, retiredOn: '2030-01-01', reason: 'teste' })
  })), /retired: id emitido pela migração aposentado/)
})

test('P1 listas das entidades: item de mentionedIn ou de acronyms alterado ou removido falha', () => {
  const sk = genPath((x, v) => x.startsWith('entities/') && v.mentionedIn)
  expectProblem(verify(edit(TEXTS, sk, (v) => { v.mentionedIn[0].note += ' (alterado)' })), /mentionedIn: item gerado ausente/)
  const ac = genPath((x, v) => x.startsWith('entities/') && v.acronyms)
  expectProblem(verify(edit(TEXTS, ac, (v) => { v.acronyms.pop() })), /acronyms: item gerado ausente/)
})

test('P2: entidades e módulo fictícios acrescentados (fixture d01, fora da AWS) não fazem a verificação falhar', () => {
  const fixture = readKnowledgeTexts(BASE)
  const extra = Object.fromEntries(Object.entries(fixture).filter(([p]) => (p.startsWith('modules/') || p.startsWith('entities/')) && !(p in TEXTS)))
  assert.ok(Object.keys(extra).some((p) => p.startsWith('modules/d01-')))
  assert.ok(Object.keys(extra).some((p) => p.startsWith('entities/')))
  assert.deepEqual(verify({ ...TEXTS, ...extra }), [])
})

test('P2: acréscimos legítimos em listas compartilhadas e nas listas e campos de entidades geradas não fazem falhar', () => {
  let t = TEXTS
  t = edit(t, 'universes.json', (v) => { v.universes.push({ id: 'nx:universe/teste', name: 'Teste', description: 'x', status: 'em-formacao', color: '#000000', icon: 'x' }) })
  t = edit(t, 'sources.json', (v) => { v.sources.push({ id: 'src:teste', title: 'Teste', kind: 'study-material', reference: 'x' }) })
  t = edit(t, 'relations/catalog.json', (v) => { v.relations.push({ id: 'x:a>uses>x:b', source: 'x:a', target: 'x:b', verb: 'uses', label: 'usa', explain: 'x', validation: 'proposed' }) })
  t = edit(t, 'ids-ledger.json', (v) => {
    v.issued.push({ id: 'x:a', type: 'entity', issuedOn: '2030-01-01' })
    v.retired.push({ id: 'x:antigo', type: 'entity', retiredOn: '2030-01-01', reason: 'teste' })
  })
  t = edit(t, 'decisions/homonyms.json', (v) => { v.decisions.push({ pair: ['x:a', 'x:b'], decision: 'distinct', reason: 'teste', decidedOn: '2030-01-01' }) })
  const sk = genPath((x, v) => x.startsWith('entities/') && v.mentionedIn)
  t = edit(t, sk, (v) => { v.mentionedIn.push({ module: 'd01', note: 'citado por outro módulo' }) })
  const sec = genPath((x, v) => x.startsWith('entities/') && v.secondaryUniverses)
  t = edit(t, sec, (v) => { v.secondaryUniverses.push('nx:universe/teste') })
  const plain = genPath((x, v) => x.startsWith('entities/') && !v.secondaryUniverses && !v.qualifier)
  t = edit(t, plain, (v) => { v.secondaryUniverses = ['nx:universe/teste']; v.qualifier = 'campo acrescentado' })
  assert.deepEqual(verify(t), [])
})

test('P2: par de homônimos em ordem invertida e listas em outra ordem não fazem falhar', () => {
  let t = edit(TEXTS, 'decisions/homonyms.json', (v) => { v.decisions[0].pair.reverse() })
  t = edit(t, 'relations/catalog.json', (v) => { v.relations.reverse() })
  t = edit(t, 'universes.json', (v) => { v.universes.reverse() })
  t = edit(t, 'ids-ledger.json', (v) => { v.issued.reverse() })
  const ac = genPath((x, v) => x.startsWith('entities/') && v.acronyms?.length > 1) ?? genPath((x, v) => x.startsWith('entities/') && v.acronyms)
  t = edit(t, ac, (v) => { v.acronyms.reverse() })
  assert.deepEqual(verify(t), [])
})

// ---------------------------------------------------------------------------------------------
// Extrator só verifica (B15) e ferramentas migradas sem o leitor antigo

/** SHA-256 de todos os arquivos de uma pasta (inclui schema/, vocab/, README e .gitkeep). */
function snapshotDir(root) {
  const out = {}
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name)
      if (statSync(full).isDirectory()) walk(full)
      else out[relative(root, full).split(sep).join('/')] = createHash('sha256').update(readFileSync(full)).digest('hex')
    }
  }
  walk(root)
  return out
}

test('B15: extract:m01 verifica sem criar, alterar ou remover nenhum arquivo de knowledge/', () => {
  const before = snapshotDir(KNOWLEDGE)
  const out = spawnSync(process.execPath, [EXTRACT], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  assert.equal(out.status, 0, out.stderr)
  assert.match(out.stdout, /íntegro/)
  assert.deepEqual(snapshotDir(KNOWLEDGE), before)
})

/** Importações estáticas de um arquivo: [{ names, from }]; recusa import dinâmico e require. */
function importsOf(file) {
  const code = readFileSync(file, 'utf8').replace(/^\s*\/\/.*$/gm, '')
  assert.ok(!/\bimport\s*\(/.test(code), `${file}: import dinâmico não é permitido`)
  assert.ok(!/\brequire\s*\(/.test(code), `${file}: require não é permitido`)
  const all = [...code.matchAll(/^import\s+(.*?)\s+from\s+'([^']+)'/gms)].map((m) => ({ clause: m[1], from: m[2] }))
  assert.equal(all.length, (code.match(/^import\b/gm) ?? []).length, `${file}: toda importação precisa ter a forma "import ... from '...'"`)
  return all.map(({ clause, from }) => {
    const named = /^\{([^}]*)\}$/.exec(clause.trim())
    assert.ok(named, `${file}: só importações nomeadas ({ ... }) são permitidas, encontrado "${clause}" de ${from}`)
    return { from, names: named[1].split(',').map((s) => s.trim()).filter(Boolean).sort() }
  })
}

test('B15: extrator e leitor só importam APIs de leitura (lista exata de node:fs e dos módulos)', () => {
  const writers = /write|append|rm|unlink|rename|copy|cp|truncate|mkdir|mkdtemp|symlink|link|chmod|chown|utimes|open|createWriteStream|promises/i
  const expected = {
    [EXTRACT]: { 'node:fs': ['readFileSync', 'readdirSync', 'statSync'], 'node:path': ['dirname', 'join', 'relative', 'resolve', 'sep'], 'node:url': ['fileURLToPath'], './read-reference.mjs': ['readReference'] },
    [join(REPO, 'tools/knowledge/migration/read-reference.mjs')]: { 'node:fs': ['readFileSync'], 'node:path': ['dirname', 'join', 'resolve'], 'node:url': ['fileURLToPath'] },
  }
  for (const [file, want] of Object.entries(expected)) {
    const got = Object.fromEntries(importsOf(file).map((i) => [i.from, i.names]))
    assert.deepEqual(got, Object.fromEntries(Object.entries(want).map(([k, v]) => [k, [...v].sort()])), `${file}: importações fora da lista permitida`)
    for (const name of got['node:fs']) assert.ok(!writers.test(name), `${file}: ${name} pode gravar, truncar ou excluir`)
    assert.ok(!Object.keys(got).some((m) => /^(node:)?(fs\/promises|child_process|worker_threads|http|https|net)$/.test(m)), `${file}: módulo não permitido`)
  }
})

test('B15: arquivo do M01 divergente faz extract:m01 falhar indicando o arquivo, sem gravar nada', () => {
  const dir = mkdtempSync(join(tmpdir(), 'extract-m01-'))
  try {
    cpSync(KNOWLEDGE, dir, { recursive: true })
    const p = join(dir, M, 'module.json')
    writeFileSync(p, readFileSync(p, 'utf8').replace('"legacyExpectedCount": 95', '"legacyExpectedCount": 94'))
    const before = snapshotDir(dir)
    const out = spawnSync(process.execPath, [EXTRACT, '--knowledge', dir], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    assert.equal(out.status, 1)
    assert.match(out.stderr, /modules\/m01-infra-global\/module\.json: difere byte a byte/)
    assert.deepEqual(snapshotDir(dir), before)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('ferramentas migradas não dependem do leitor antigo: extrator e este teste leem só a fotografia e o catálogo', () => {
  const legacyRef = /read-legacy|loadLegacyM01|src\/content/
  // extrator: o arquivo inteiro, sem comentários
  assert.ok(!legacyRef.test(readFileSync(EXTRACT, 'utf8').replace(/^\/\/.*$/gm, '')), 'extract-m01.mjs referencia o código antigo')
  // este teste: só as importações (o próprio padrão acima aparece no corpo)
  const imports = readFileSync(join(REPO, 'tools/knowledge/test/m01.test.mjs'), 'utf8').split('\n').filter((l) => l.startsWith('import '))
  assert.ok(imports.length > 0 && !imports.some((l) => legacyRef.test(l)), 'm01.test.mjs importa o código antigo')
  const [major, minor] = process.versions.node.split('.').map(Number)
  const flag = major > 23 || (major === 23 && minor >= 5) ? '--permission' : '--experimental-permission'
  const allow = [join(REPO, 'tools/knowledge'), KNOWLEDGE].map((p) => `--allow-fs-read=${p}`)
  const out = spawnSync(process.execPath, [flag, ...allow, '--no-warnings', EXTRACT], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  assert.equal(out.status, 0, out.stderr)
  assert.match(out.stdout, /íntegro/)
})
