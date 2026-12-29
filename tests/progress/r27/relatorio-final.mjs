// 5.1b, etapa 8c, bloco (e): o RELATÓRIO FINAL da medição. Compõe, por módulo novo, o B3 (`buildReport`, NÃO alterado) com o que só a 8c
// conhece: o estado geral (Dec-138, Dec-139, Dec-161), o BLQ-5 de nível da medição (Dec-146, Dec-148, Dec-180, Dec-194 (4)), a dimensão
// "persistência dos registros" (Dec-194 (6)), o campo `apresentarAoIsrael` (Dec-196 (7)) e as limitações declaradas.
// Função pura, sem E/S. O relatório NUNCA se apresenta como aprovação; "completa" exige a persistência confirmada.
import { buildReport } from './relatorio.mjs'
import { computeBlocks } from './resultados.mjs'
import { toMedicao } from './orquestrador.mjs'
import { sha256Hex } from './persistencia.mjs'

export const RELATORIO_FINAL_VERSAO = 1

/**
 * Os bloqueios que as execuções NÃO PERSISTIDAS acionariam (Dec-194 (4)): apresentados expressamente como "não persistidos", sem descarte e
 * sem entrar nas contagens de confirmados. Cada execução é calculada à parte pelo B3 (`computeBlocks`, NÃO alterado), sem a consolidação do
 * motor; só as ocorrências da própria execução (BLQ-6 e o BLQ-5 do motor dependem do conjunto confirmado e ficam fora).
 */
export function bloqueiosNaoPersistidos(naoPersistidas) {
  const porId = new Map()
  const lacunas = []
  for (const n of naoPersistidas ?? []) {
    const medicao = { motores: [{ motor: n.motor, unidades: [{ texto: n.texto, tamanho: n.tamanho, execucoes: [{ numero: n.numero, eventos: n.eventos }] }] }] }
    const b = computeBlocks(medicao, [])
    for (const bl of b.bloqueios) {
      for (const o of bl.ocorrencias ?? []) {
        if (!porId.has(bl.id)) porId.set(bl.id, [])
        porId.get(bl.id).push({ ...o, persistencia: 'nao-persistido' })
      }
    }
    for (const l of b.lacunas) lacunas.push({ ...l, persistencia: 'nao-persistido' })
  }
  return { bloqueios: [...porId.entries()].sort(([a], [c]) => a.localeCompare(c)).map(([id, ocorrencias]) => ({ id, acionado: true, persistencia: 'nao-persistido', ocorrencias })), lacunas }
}

export const LIMITES_DECLARADOS = Object.freeze([
  'a confirmação de uma linha não garante durabilidade física (queda de energia, cache do dispositivo, antivírus) nem a criação durável do diretório (Dec-194 (2), Dec-189)',
  'mensagens em trânsito no instante do fechamento do canal, ou posteriores a ele, podem não ser observáveis nem contabilizadas (Dec-194 (2))',
  'a cadeia de hashes não detecta truncamento exatamente no limite de uma linha nem a remoção conjunta do manifesto e da cauda, e não prova autoria (Dec-194 (9))',
  'a remoção de perfis tem janela mínima não eliminável entre a verificação e a operação por caminho; a semântica da renomeação no Windows é esperada, e comprovada apenas pelos testes reais citados (Dec-195)',
  'pontos de reparse que o Node não distingue por `lstat` (além de symlink e junção) são verificação operacional futura',
  'o comportamento real dos motores, do sistema de arquivos e do Windows permanece como verificação operacional futura (seção 14.49)',
  'a propriedade da linha de comando (VM-4) ausente torna o motor invisível à inspeção de processos remanescentes (Dec-189 (4), Dec-194 (10))',
])

/**
 * @param {{ resultado: object, persistencia: { estado: 'confirmada'|'nao-confirmada'|'nao-verificada', motivos?: string[] }, identificacao?: object,
 *   arquivo?: object|null }} o `resultado` é o de `runMeasurement`.
 */
export function buildFinalReport({ resultado, persistencia, identificacao = {}, arquivo = null }) {
  const medicao = toMedicao(resultado)
  const b3 = buildReport(medicao)
  const f = resultado.fatos
  const motores = b3.medicao
  const persistida = persistencia?.estado === 'confirmada'
  const completa = persistida && resultado.estado === 'concluida' && motores.motoresMedidosComSucesso.length === medicao.motores.length && medicao.motores.length > 0
  const bloqueiosDeEnsaio = b3.bloqueios.filter((b) => b.acionado === true)
  const naoPersistidos = bloqueiosNaoPersistidos(f.naoPersistidas)

  // BLQ-5 de nível da medição: um da incompletude (com a causa) e, à parte, o da limpeza não confirmada (Dec-180); a persistência vai na incompletude
  const blq5 = []
  const incompleta = f.falhaDePersistencia !== null || resultado.estado !== 'concluida' || motores.motoresIncompletos.length > 0 || motores.motoresNaoMedidosComSucesso.length > 0 || motores.motoresIndeterminados.length > 0
  const causasDaIncompletude = []
  if (resultado.estado === 'nao-iniciada') causasDaIncompletude.push(resultado.causa)
  if (resultado.estado === 'interrompida') causasDaIncompletude.push(resultado.causa)
  for (const i of f.interrupcoes) causasDaIncompletude.push(...i.causas)
  if (f.falhaDePersistencia) causasDaIncompletude.push('persistencia')
  if (incompleta) blq5.push({ id: 'BLQ-5', causa: 'incompletude', causas: [...new Set(causasDaIncompletude)], persistencia: f.falhaDePersistencia ?? null, apresentadoAoIsrael: true })
  const limpezaNaoConfirmada = f.interrupcoes.some((i) => i.causas.includes('limpeza-nao-confirmada')) || f.interrupcoes.some((i) => i.causas.includes('limpeza-sem-informacao'))
  if (limpezaNaoConfirmada) blq5.push({ id: 'BLQ-5', causa: 'limpeza-nao-confirmada', encerramentoExigeAvaliacaoExplicitaDoIsrael: true })
  if (resultado.estado === 'nao-iniciada' && resultado.causa === 'preparacao') blq5.push({ id: 'BLQ-5', causa: 'medicao-nao-iniciada', detalhe: 'preparacao' })

  // S1: a falha de fechamento do arquivo de registros é falha operacional independente da persistência (Dec-194 (5)); não altera `persistida` nem `completa`,
  // mas fica pendente de avaliação e impede o estado geral "sem bloqueio aberto" (Dec-138)
  const fechamentoFalhou = f.fechamentoDoWriter?.ok === false
  const semBloqueio = !fechamentoFalhou && completa && persistida && bloqueiosDeEnsaio.length === 0 && blq5.length === 0 && f.apresentarAoIsrael.length === 0 && b3.lacunas.length === 0 && f.naoPersistidas.length === 0
  const estadoGeral = semBloqueio ? 'sem-bloqueio-aberto-aguardando-avaliacao-formal' : 'bloqueada'

  // D8: o que precisa ser apresentado ao Israel
  const apresentar = []
  const add = (tipo, detalhe) => apresentar.push({ tipo, detalhe })
  for (const m of f.marcas) add('indeterminacao', m)
  for (const p of f.perfisPreservados) add('perfil-preservado', p)
  for (const l of f.limpezas) if (l.estado === 'informacao-ausente') add('limpeza-sem-informacao', l)
  for (const x of f.apresentarAoIsrael) add('apresentar', x)
  for (const i of resultado.preparacao?.indicios ?? []) add('indicio-I-b', i)
  for (const i of b3.indiciosDec193?.indicios ?? []) add('indicio-Dec-193', i)
  for (const m of resultado.preparacao?.motores ?? []) if (m.verificacao?.resultado === 'propriedade-ausente') add('propriedade-ausente', { motor: m.motor, falha: m.verificacao.falha })
  for (const l of b3.lacunas) add('lacuna-do-B2', l)
  if (f.falhaDePersistencia) add('falha-de-persistencia', f.falhaDePersistencia)
  for (const n of f.naoPersistidas) add('registro-nao-persistido', { motor: n.motor, texto: n.texto, tamanho: n.tamanho, numero: n.numero, linhaTipo: n.linhaTipo })
  if (f.fechamentoDoWriter && f.fechamentoDoWriter.ok === false) add('fechamento-do-arquivo-de-registros-falhou', f.fechamentoDoWriter)
  if (f.erroDoTeste) add('erro-do-proprio-teste', f.erroDoTeste)

  const corpo = {
    versao: RELATORIO_FINAL_VERSAO,
    escopo: 'etapa-8c',
    identificacao,
    estadoOperacional: resultado.estado, // concluída não significa medida com sucesso, completa nem aprovada (Dec-139, Dec-161)
    causa: resultado.causa ?? null,
    estadoGeral,
    completa,
    aprovada: false, // nunca automática (Dec-138)
    persistenciaDosRegistros: {
      estado: persistida ? 'confirmada' : 'nao-confirmada',
      detalhe: persistencia ?? null,
      manifesto: resultado.manifesto?.ok ? resultado.manifesto.dados : null,
      falha: f.falhaDePersistencia ?? null, // dado puro, com a classificação do Anexo B (classe, regra, causa) e o detalhe do erro (code, errno, syscall)
      registrosNaoPersistidos: f.naoPersistidas.map((n) => ({ motor: n.motor, texto: n.texto, tamanho: n.tamanho, numero: n.numero, linhaTipo: n.linhaTipo, classe: n.classe, concluida: n.concluida, limpeza: n.limpeza, eventos: n.eventos })),
      fechamentoDoEscritor: f.fechamentoDoWriter ?? null,
    },
    bloqueiosNaoPersistidos: naoPersistidos.bloqueios, // acionariam, mas a execução não foi persistida: fora das contagens de confirmados (Dec-194 (4))
    lacunasNaoPersistidas: naoPersistidos.lacunas,
    medicao: motores,
    motores: b3.motores,
    bloqueios: b3.bloqueios,
    blq5DaMedicao: blq5,
    indiciosDec193: b3.indiciosDec193,
    lacunas: b3.lacunas,
    preparacao: resultado.preparacao ? { status: resultado.preparacao.status, motores: (resultado.preparacao.motores ?? []).map((m) => ({ motor: m.motor, instalacao: m.instalacao?.resultado ?? null, verificacao: m.verificacao?.resultado ?? null })), indiciosIb: resultado.preparacao.indicios ?? [] } : null,
    execucao: { interrupcoes: f.interrupcoes, perfisPreservados: f.perfisPreservados, remocoesDePerfil: f.removals, limpezasNoFinally: f.limpezas, descartesPosteriores: f.descartesPosteriores.map((d) => ({ motor: d.motor, texto: d.texto, tamanho: d.tamanho, numero: d.numero, total: d.descartes.total, canal: d.canal, erroAoFechar: d.erroAoFechar })) },
    apresentarAoIsrael: apresentar,
    arquivoDoRelatorio: arquivo,
    limitesDeclarados: [...LIMITES_DECLARADOS],
    naoCalculadoNaEtapa8c: ['autorizacoes', 'invalidacoes', 'classificacao-e-estado-de-avaliacao-dos-bloqueios', 'inspecao-real-de-processos-e-execucao-oficial-(etapa-9)'],
  }
  return structuredClone(corpo)
}

/** A serialização canônica e o seu SHA-256 (o conteúdo gravado e a verificação por releitura). */
export function serializeReport(corpo) {
  const texto = JSON.stringify(corpo, (k, v) => (typeof v === 'bigint' ? v.toString() : v), 2) + '\n'
  return { texto, sha256: sha256Hex(Buffer.from(texto, 'utf8')) }
}

/** Dimensão "persistência": compara o disco relido com a memória (Dec-194 (5)). */
export function persistenceDimension({ diskText, memoryLines, verify }) {
  if (typeof diskText !== 'string') return { estado: 'nao-verificada', motivos: ['releitura-impossivel'] }
  const v = verify(diskText, memoryLines)
  return { estado: v.confirmada ? 'confirmada' : 'nao-confirmada', motivos: v.motivos }
}
