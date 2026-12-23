// 5.1b, etapa 8c, bloco (f): o LANCADOR mínimo (Dec-194 (7)). Inicia o controlador como filho direto, NÃO destacado, com canal IPC; recebe e
// valida o código efetivo; impõe a tolerância T2; encerra SOMENTE o controlador, pela referência do filho que criou (nunca por busca nem por
// PID numérico, e nunca com `/T`); sai com o código. NÃO escreve arquivos, não lê registros, não inspeciona processos e não interpreta a medição.
// A única escrita é no `stderr` (síncrona), com a linha `RESULTADO_OFICIAL` e as violações de protocolo.
import { spawn } from 'node:child_process'
import { T2_MS, ackMessage, launcherExitCode, officialLine, validateCodeMessage } from './codigos.mjs'

export const LANCADOR_VERSAO = 1

/**
 * @param {{ controllerPath: string, args?: string[], nodePath?: string, t2Ms?: number, spawnFn?: Function, stderr?: { write: Function }, env?: object }} o
 * @returns {Promise<{ codigo: number, aceito: object|null, ack: boolean, saidaDoControlador: object, violacoes: object[] }>}
 */
export function runLauncher({ controllerPath, args = [], nodePath = process.execPath, t2Ms = T2_MS, spawnFn = spawn, stderr = process.stderr, env = process.env }) {
  return new Promise((resolve) => {
    const violacoes = []
    let aceito = null
    let primeiraInvalida = false
    let ackEnviado = false
    let ackAt = null
    let t2 = null
    let encerradoPorT2 = false
    let falhaProprio = false
    let done = false
    let child
    const log = (s) => {
      try {
        stderr.write(s)
      } catch {
        /* o lançador não tem outro canal */
      }
    }
    const finish = (saida) => {
      if (done) return
      done = true
      clearTimeout(t2)
      const dentroDeT2 = ackAt !== null && !encerradoPorT2
      const codigo = launcherExitCode({ aceito, controlador: { saiuSozinho: !encerradoPorT2 && saida.sinal === null, codigo: saida.codigo, dentroDeT2 }, falhaProprioDoLancador: falhaProprio })
      log(officialLine({ codigo, ackEmitido: ackEnviado, recebimentoConfirmado: aceito !== null && saida.codigo === 0 && dentroDeT2 && saida.sinal === null }))
      resolve({ codigo, aceito, ack: ackEnviado, saidaDoControlador: { ...saida, encerradoPorT2 }, violacoes })
    }
    try {
      child = spawnFn(nodePath, [controllerPath, ...args], { stdio: ['inherit', 'inherit', 'inherit', 'ipc'], detached: false, env, windowsHide: true })
    } catch (e) {
      falhaProprio = true
      log(`LANCADOR_FALHA ao iniciar o controlador: ${String(e?.message ?? e)}\n`)
      return finish({ codigo: null, sinal: null })
    }
    child.on('error', (e) => {
      if (!child.pid) {
        falhaProprio = true
        log(`LANCADOR_FALHA ao iniciar o controlador: ${String(e?.message ?? e)}\n`)
        finish({ codigo: null, sinal: null })
      }
    })
    child.on('message', (m) => {
      if (aceito !== null || primeiraInvalida) {
        violacoes.push({ motivo: 'mensagem-depois-da-primeira' })
        log(`LANCADOR_VIOLACAO_DE_PROTOCOLO mensagem posterior ignorada\n`)
        return
      }
      const v = validateCodeMessage(m)
      if (!v.ok) {
        primeiraInvalida = true // a primeira é inválida: nenhuma será aceita
        violacoes.push({ motivo: `primeira-invalida:${v.motivo}` })
        log(`LANCADOR_VIOLACAO_DE_PROTOCOLO primeira mensagem invalida (${v.motivo})\n`)
        return
      }
      aceito = { codigoEfetivo: m.codigoEfetivo, nonce: m.nonce }
      try {
        child.send(ackMessage(m.nonce, m.codigoEfetivo), (err) => {
          if (err) {
            falhaProprio = true
            log(`LANCADOR_FALHA ao enviar o ack: ${String(err.message)}\n`)
          }
        })
        ackEnviado = true
      } catch (e) {
        falhaProprio = true
        log(`LANCADOR_FALHA ao enviar o ack: ${String(e?.message ?? e)}\n`)
      }
      ackAt = performance.now()
      t2 = setTimeout(() => {
        encerradoPorT2 = true
        try {
          child.kill() // só o controlador, pela referência do filho; nunca por busca nem por PID numérico
        } catch (e) {
          falhaProprio = true
          log(`LANCADOR_FALHA ao encerrar o controlador: ${String(e?.message ?? e)}\n`)
        }
      }, t2Ms)
    })
    child.on('exit', (codigo, sinal) => finish({ codigo, sinal }))
  })
}
