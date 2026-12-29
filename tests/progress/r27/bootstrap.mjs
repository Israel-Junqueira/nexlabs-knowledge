// 5.1b, etapa 8c, bloco (f): o BOOTSTRAP do controlador (Dec-194 (7)): importações dinâmicas em `try/catch`.
//  (a) falha de carga de módulo do PRÓPRIO teste: erro inequívoco (Dec-193 (1)), código 50;
//  (b) falha de resolução ou importação do Playwright por instalação ou ambiente: caso ambíguo (Dec-193 (3)), "não iniciada", código 40,
//      com decisão do Israel; a distinção é pelo código do erro e pelo módulo de origem, NUNCA pela mensagem (Dec-193 (4)), e vale (b)
//      quando a distinção não é possível;
//  (c) falha do próprio bootstrap antes de conseguir classificar: escreve `BOOTSTRAP_FALHA` no stderr, NÃO informa código e sai com 1.
// Depois da medição, o controlador envia UMA mensagem, uma única vez, e espera o `ack` por T1; sai 0 se o ack conferiu, 97 se não.
import { FASE_MODULO, FASE_PLAYWRIGHT, classifyLoadFailure } from './carga.mjs'
import { T1_MS, SAIDA_ACK_NAO_CONFIRMADO, codeMessage } from './codigos.mjs'

export const BOOTSTRAP_VERSAO = 1

/** O código de saída da falha de carga (a, b) com a classificação estrutural. */
export function classifyBootstrapLoad(e, fase) {
  const c = classifyLoadFailure(e, fase)
  return { ...c, codigoEfetivo: c.classe === 'teste' ? 50 : 40 }
}

/**
 * Carrega o módulo da medição e o Playwright. Nunca lança: devolve `{ ok: true, main }` ou `{ ok: false, codigoEfetivo, classificacao }`
 * (a ou b) ou `{ ok: false, bootstrapFalhou: true }` (c).
 */
export async function loadMeasurement({ importMain, checkPlaywright }) {
  let main
  try {
    main = await importMain()
  } catch (e) {
    try {
      return { ok: false, ...classifyBootstrapLoad(e, FASE_MODULO), classificacao: classifyBootstrapLoad(e, FASE_MODULO) }
    } catch (e2) {
      return { ok: false, bootstrapFalhou: true, erro: String(e2?.message ?? e2) }
    }
  }
  try {
    await checkPlaywright()
  } catch (e) {
    try {
      return { ok: false, ...classifyBootstrapLoad(e, FASE_PLAYWRIGHT), classificacao: classifyBootstrapLoad(e, FASE_PLAYWRIGHT) }
    } catch (e2) {
      return { ok: false, bootstrapFalhou: true, erro: String(e2?.message ?? e2) }
    }
  }
  return { ok: true, main }
}

/**
 * O ato final do controlador: envia a mensagem de código UMA vez (sem reenvio) e espera o `ack` por T1. O retorno do envio só indica
 * entrega ao canal. Devolve `{ saida: 0|97, ackConfirmado, motivo }`.
 * @param {{ send: Function, onMessage: (cb: Function) => void, offMessage?: Function, nonce: string, codigoEfetivo: number, t1Ms?: number }} o
 */
export function sendCodeAndAwaitAck({ send, onMessage, offMessage, nonce, codigoEfetivo, t1Ms = T1_MS }) {
  return new Promise((resolve) => {
    let timer
    let done = false
    const end = (r) => {
      if (done) return
      done = true
      clearTimeout(timer)
      try {
        offMessage?.(handler)
      } catch {
        /* nada a fazer */
      }
      resolve(r)
    }
    const handler = (m) => {
      if (m && typeof m === 'object' && m.tipo === 'ack' && m.nonce === nonce && m.codigoEfetivo === codigoEfetivo) end({ saida: 0, ackConfirmado: true, motivo: 'ack-conferido' })
    }
    onMessage(handler)
    timer = setTimeout(() => end({ saida: SAIDA_ACK_NAO_CONFIRMADO, ackConfirmado: false, motivo: 't1-esgotado' }), t1Ms)
    try {
      send(codeMessage(nonce, codigoEfetivo), (err) => {
        if (err) end({ saida: SAIDA_ACK_NAO_CONFIRMADO, ackConfirmado: false, motivo: `envio-com-erro:${String(err.message)}` })
      })
    } catch (e) {
      end({ saida: SAIDA_ACK_NAO_CONFIRMADO, ackConfirmado: false, motivo: `envio-com-excecao:${String(e?.message ?? e)}` })
    }
  })
}

/** O resumo do controlador: informa o código e se o `ack` foi confirmado; NUNCA declara um código de saída (o oficial é o do lançador). */
export const controllerSummary = ({ codigoInformado, ackConfirmado }) => `RESUMO_DO_CONTROLADOR codigoInformado=${codigoInformado} ack=${ackConfirmado === null ? 'pendente' : ackConfirmado ? 'confirmado' : 'nao-confirmado'}\n`
