// 5.1b, etapa 8c, bloco (f): os CÓDIGOS DE SAÍDA e a sua precedência (Dec-194 (7); Anexo D).
//   50 erro do próprio teste · 40 não iniciada · 30 relatório sem gravação verificada · 20 persistência não confirmada ·
//   10 concluída ou interrompida por motivo da própria medição, com persistência confirmada e relatório gravado e verificado ·
//   0 completa (Dec-138), com persistência confirmada, relatório gravado e verificado (o `ack` e o término normal são do lançador).
// Com mais de uma condição vale a primeira da lista e as demais constam do relatório. Fora da precedência: 1 e 60 (lançador); 97 (controlador).
// Funções puras, sem E/S.
export const CODIGOS_VERSAO = 1
export const CODIGOS_VALIDOS = Object.freeze([0, 10, 20, 30, 40, 50])
export const PRECEDENCIA = Object.freeze([50, 40, 30, 20, 10, 0])
export const SAIDA_ACK_NAO_CONFIRMADO = 97
export const SAIDA_LANCADOR_SEM_MENSAGEM = 1
export const SAIDA_FALHA_DO_LANCADOR = 60
export const T1_MS = 5000
export const T2_MS = 5000

const GRAVADO = new Set(['gravado-e-verificado'])

/**
 * @param {{ erroDoTeste: boolean, naoIniciada: boolean, relatorio: string, persistenciaConfirmada: boolean, completa: boolean }} f
 * `relatorio`: o estado da finalização (arquivo-relatorio.mjs) ou `nao-tentado`. Devolve o código e TODAS as condições presentes.
 */
export function decideExitCode(f) {
  const condicoes = []
  if (f.erroDoTeste === true) condicoes.push({ codigo: 50, condicao: 'erro-do-proprio-teste' })
  if (f.naoIniciada === true) condicoes.push({ codigo: 40, condicao: 'nao-iniciada' })
  if (!GRAVADO.has(f.relatorio)) condicoes.push({ codigo: 30, condicao: `relatorio-${f.relatorio}` })
  if (f.persistenciaConfirmada !== true) condicoes.push({ codigo: 20, condicao: 'persistencia-nao-confirmada' })
  condicoes.push(f.completa === true ? { codigo: 0, condicao: 'completa' } : { codigo: 10, condicao: 'concluida-ou-interrompida-pela-propria-medicao' })
  const primeira = PRECEDENCIA.map((c) => condicoes.find((x) => x.codigo === c)).find(Boolean)
  return { codigoEfetivo: primeira.codigo, condicoes: condicoes.map((c) => c.condicao), condicaoDecisiva: primeira.condicao }
}

/** A mensagem única do controlador ao lançador (Dec-194 (7)). */
export const codeMessage = (nonce, codigoEfetivo) => ({ versao: 1, tipo: 'codigo', nonce, codigoEfetivo })
export const ackMessage = (nonce, codigoEfetivo) => ({ tipo: 'ack', nonce, codigoEfetivo })

/** Válida: versão 1, tipo, `nonce` não vazio e código em 0, 10, 20, 30, 40 ou 50. */
export function validateCodeMessage(m) {
  if (m === null || typeof m !== 'object' || Array.isArray(m)) return { ok: false, motivo: 'nao-e-objeto' }
  if (m.versao !== 1) return { ok: false, motivo: 'versao' }
  if (m.tipo !== 'codigo') return { ok: false, motivo: 'tipo' }
  if (typeof m.nonce !== 'string' || m.nonce === '') return { ok: false, motivo: 'nonce' }
  if (!Number.isInteger(m.codigoEfetivo) || !CODIGOS_VALIDOS.includes(m.codigoEfetivo)) return { ok: false, motivo: 'codigo' }
  return { ok: true }
}

/**
 * A saída do lançador (Dec-194 (7)).
 * @param {{ aceito: { codigoEfetivo: number } | null, controlador: { saiuSozinho: boolean, codigo: number|null, dentroDeT2: boolean }, falhaProprioDoLancador: boolean }} s
 */
export function launcherExitCode({ aceito, controlador, falhaProprioDoLancador = false }) {
  if (aceito === null) return falhaProprioDoLancador ? SAIDA_FALHA_DO_LANCADOR : SAIDA_LANCADOR_SEM_MENSAGEM
  if (aceito.codigoEfetivo === 0) {
    if (falhaProprioDoLancador) return SAIDA_FALHA_DO_LANCADOR
    return controlador.saiuSozinho === true && controlador.codigo === 0 && controlador.dentroDeT2 === true ? 0 : SAIDA_LANCADOR_SEM_MENSAGEM
  }
  return aceito.codigoEfetivo // o código diferente de zero aceito prevalece, qualquer que seja o término do controlador
}

/** A linha `RESULTADO_OFICIAL` (a única forma do resultado oficial, junto do código de saída do lançador). */
export function officialLine({ codigo, ackEmitido, recebimentoConfirmado }) {
  return `RESULTADO_OFICIAL codigo=${codigo} ack=${ackEmitido ? 'emitido' : 'nao-emitido'} recebimento=${recebimentoConfirmado ? 'confirmado' : 'nao-confirmado'}\n`
}
