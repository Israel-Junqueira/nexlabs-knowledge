// 5.1b, etapa 8b, bloco B3: o MODELO do relatório da medição (protocolo, seção 13, "Relatório da medição"), só com o que se calcula dos
// registros: execução, texto, motor, bloqueios e consolidação. Função pura (Dec-191): dado puro, serializável, sem texto formatado, sem E/S
// e sem persistência (a gravação dos registros e do relatório é da etapa 8c, Dec-194).
//
// FICAM DE FORA, por serem da 8c: o estado geral da medição (concluída, interrompida, invalidada), as autorizações do Israel, as
// invalidações, o commit e as versões do ambiente, a classificação e o estado de avaliação de cada bloqueio. O modelo declara isso em
// `naoCalculadoNaEtapa8b`, para ninguém ler a ausência como "nada ocorreu".
import { classifyExecution } from './classes.mjs'
import { LONG_SIZES } from './textos.mjs'
import { TEXTO_LONGO, computeResults } from './resultados.mjs'

export const RELATORIO_VERSAO = 1
const um = (x, tipo) => x.eventos.eventos.find((e) => e.tipo === tipo) ?? null
const todos = (x, tipo) => x.eventos.eventos.filter((e) => e.tipo === tipo)

/** Uma execução, com cada item do relatório separado (protocolo: lista do "Relatório da medição"). */
function linhaDaExecucao(x) {
  const c = classifyExecution(x.eventos)
  const obs = x.eventos.observacoes ?? {}
  const g = um(x, 'gravacao')
  const naoFeita = (passo) => (obs.naoFeitas ?? []).find((n) => n.passo === passo) ?? null
  const leituras = {}
  for (const k of ['L1', 'L2', 'L3']) {
    const l = x.eventos.eventos.find((e) => e.tipo === 'leitura' && e.leitura === k)
    leituras[k] = l
      ? { observada: true, completa: l.completa, nomeExatoPresente: l.nomeExatoPresente, nomesAlterados: l.nomesAlterados, naoTextuais: l.naoTextuais, valor: l.valor, excecao: l.excecao, interrompidaPor: l.interrompidaPor }
      : { observada: false, naoFeita: naoFeita(k) }
  }
  const reab = um(x, 'resultado-da-reabertura')
  const tempoEsgotado = g?.resultado === 'excecao' && g.excecao.tempoEsgotado === true
  return {
    numero: x.numero,
    modo: x.eventos.modo,
    classe: { classe: c.classe, nome: c.nome, situacao: c.situacao, regra: c.regra, motivo: c.motivo },
    concluida: c.concluida,
    gravacao: g
      ? {
          resultado: g.resultado,
          excecao: g.excecao,
          // indicação inequívoca (protocolo): a gravação expirada não foi confirmada, e a execução concluída não confirma armazenamento
          gravacaoNaoConfirmada: tempoEsgotado,
          execucaoConcluidaNaoConfirmaArmazenamento: tempoEsgotado,
        }
      : null,
    leituras,
    nomesDivergentes: todos(x, 'nome-divergente'),
    ausenciasSilenciosas: todos(x, 'ausencia-silenciosa'),
    excecoesDeLeitura: todos(x, 'excecao-de-leitura'),
    enumeracoesAnomalas: todos(x, 'enumeracao-anomala'),
    recarga: obs.recarga ?? null,
    reabertura: reab ?? { naoFeita: naoFeita('reopen') ?? naoFeita('closeBeforeReopen') },
    fechamentoFinal: obs.fechamentoFinal ?? null,
    encerramentoInesperado: um(x, 'encerramento-inesperado'),
    falhaAoIniciar: um(x, 'falha-ao-iniciar-motor'),
    saidaDoWorkerNoHandshake: um(x, 'saida-do-worker-no-handshake'),
    casoAmbiguoDeCarga: um(x, 'caso-ambiguo-de-carga'),
    falhaOperacionalDoPlaywright: um(x, 'falha-operacional-do-playwright'),
    erroDoProprioTeste: um(x, 'erro-do-proprio-teste'),
    operacaoAbandonada: obs.operacaoAbandonada ?? null,
    leiturasEPassosNaoFeitos: obs.naoFeitas ?? [],
    resultadosTardiosDescartados: obs.descartes ?? { total: 0, porMotivo: {} },
    sinaisNaoContados: obs.sinaisNaoContados ?? [],
    encerramentoDoWorker: obs.encerramentoDoWorker ?? null,
    limpeza: obs.limpeza ?? { estado: 'informacao-ausente', motivos: [] },
  }
}

/**
 * O modelo do relatório de uma medição.
 * @param medicao a mesma entrada de `computeResults` (motores, unidades, execuções com os eventos do B1)
 */
export function buildReport(medicao) {
  const r = computeResults(medicao)
  const blq = r.bloqueios
  const motores = medicao.motores.map((m, i) => {
    const res = r.motores[i]
    const textos = m.unidades.map((u, j) => {
      const un = res.unidades[j]
      const aciona = (b) => [...new Set(b.ocorrencias.filter((o) => o.motor === m.motor && o.texto === u.texto && o.tamanho === u.tamanho).map((o) => o.numero))].sort((a, b2) => a - b2)
      return {
        texto: u.texto,
        tamanho: u.tamanho,
        // classe final, ou "não medido" com o motivo (protocolo)
        classeFinal: un.classeFinal,
        medicaoConcluida: un.medicaoConcluida,
        falhaPersistente: un.falhaPersistente,
        fatos: { cotaObservada: un.cotaObservada, tamanhoEfetivamenteMedido: un.tamanhoEfetivamenteMedido, gravacaoNaoConfirmada: un.gravacaoNaoConfirmada },
        bloqueiosAcionados: blq.filter((b) => b.id !== 'BLQ-6').map((b) => ({ id: b.id, execucoes: aciona(b) })).filter((b) => b.execucoes.length > 0),
        execucoes: u.execucoes.map((x) => linhaDaExecucao(x)),
      }
    })
    const medidos = new Set(m.unidades.filter((u) => u.texto === TEXTO_LONGO).map((u) => u.tamanho))
    const interrompido = res.consolidacao.resultado === 'incompleto'
    return {
      motor: m.motor,
      consolidacao: {
        resultado: res.consolidacao.resultado,
        motivos: res.consolidacao.motivos,
        // a interrupção é decidida e executada pela 8c; aqui só os fatos que a exigem e a que foi informada
        interrupcao: res.consolidacao.condicoesDeInterrupcao,
        textosETamanhosNaoMedidos: res.consolidacao.textosNaoMedidos,
        execucoesComLimpezaNaoConfirmada: res.consolidacao.execucoesComLimpezaNaoConfirmada ?? [],
        execucoesSemInformacaoDeLimpeza: res.consolidacao.execucoesSemInformacaoDeLimpeza ?? [],
      },
      sequenciaTextoLongo: {
        exigidos: res.sequenciaTextoLongo.exigidos,
        situacao: res.sequenciaTextoLongo.situacao,
        limitacaoDeCapacidade: res.sequenciaTextoLongo.limitacaoDeCapacidade,
        // tamanhos sem execução: "não medido", com o motivo; não contam como falha de cota (Dec-118)
        tamanhosNaoMedidos: LONG_SIZES.filter((t) => !medidos.has(t)).map((t) => ({ tamanho: t, motivo: interrompido ? 'interrupcao-da-medicao-do-motor' : 'sem-execucao-informada', contaComoFalhaDeCota: false })),
      },
      textos,
    }
  })
  // a saída não guarda referência a objetos da entrada (eventos, observações)
  return structuredClone({
    versao: RELATORIO_VERSAO,
    escopo: 'etapa-8b',
    motores,
    // a medição inteira: quais motores terminaram bem, quais ficaram incompletos ou indeterminados (Dec-114, Dec-115)
    medicao: {
      motoresMedidosComSucesso: motores.filter((m) => m.consolidacao.resultado === 'medido-com-sucesso').map((m) => m.motor),
      motoresIncompletos: motores.filter((m) => m.consolidacao.resultado === 'incompleto').map((m) => m.motor),
      motoresNaoMedidosComSucesso: motores.filter((m) => m.consolidacao.resultado === 'nao-medido-com-sucesso').map((m) => m.motor),
      motoresIndeterminados: motores.filter((m) => m.consolidacao.resultado === 'indeterminado').map((m) => m.motor),
    },
    bloqueios: blq,
    indiciosDec193: r.indicios,
    lacunas: r.lacunas,
    naoCalculadoNaEtapa8b: ['estado-geral-da-medicao', 'autorizacoes', 'invalidacoes', 'commit-e-versoes-do-ambiente', 'classificacao-e-estado-de-avaliacao-dos-bloqueios', 'persistencia'],
  })
}
