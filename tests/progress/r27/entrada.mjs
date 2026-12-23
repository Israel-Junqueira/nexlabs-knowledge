// 5.1b, etapa 8c, bloco (f) e (g): a ENTRADA do controlador (executada pelo lançador) e o modo `inspecionar`.
// NA 8c a inspeção REAL de processos do Windows NÃO existe (Dec-196 (5), D4: é verificação da etapa 9): a porta real `listProcesses` falha de
// propósito, e por isso esta entrada, executada de verdade, NUNCA inicia uma medição (a falha da inspeção impede o início, Dec-153; código 40).
// O código de entrada é só a cola: tudo o que decide está nos módulos testados. NÃO é a medição oficial e não deve ser disparada na etapa 8c.
import { fileURLToPath, pathToFileURL } from 'node:url'
import { randomBytes } from 'node:crypto'
import { inspect } from './inspecao.mjs'
import { loadMeasurement, sendCodeAndAwaitAck, controllerSummary } from './bootstrap.mjs'
import { realPorts } from './guardas.mjs'

export const ENTRADA_VERSAO = 1

/** A porta real (etapa 9): ainda não implementada. Falhar aqui é o comportamento correto da 8c. */
export const realInspectionPorts = Object.freeze({
  async listProcesses() {
    throw new Error('inspeção real de processos não implementada na etapa 8c (é a verificação da etapa 9)')
  },
  async pidAlive() {
    return false
  },
})

export function parseArgs(argv) {
  const o = { modo: 'medir', base: null, autorizacaoSha256: null, engines: null }
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i]
    if (a === '--modo') o.modo = argv[++i]
    else if (a === '--base') o.base = argv[++i]
    else if (a === '--autorizacao-sha256') o.autorizacaoSha256 = argv[++i]
    else if (a === '--motores') o.engines = String(argv[++i]).split(',')
    else return { erro: `argumento desconhecido: ${a}` }
  }
  if (!['medir', 'inspecionar'].includes(o.modo)) return { erro: `modo desconhecido: ${o.modo}` }
  if (typeof o.base !== 'string' || o.base === '') return { erro: 'o diretório-base é obrigatório (--base), sem valor padrão' }
  return o
}

/** Modo `inspecionar`: só leitura, sem criar arquivos, fora do processo da medição (Dec-194 (10), passo 1). */
export async function runInspectMode({ base, ports = realInspectionPorts, out = (s) => process.stdout.write(s), ...rest }) {
  const r = await inspect({ base, ports, excluidos: [process.pid, process.ppid], ...rest })
  out(`${JSON.stringify({ modo: 'inspecionar', ...r }, null, 2)}\n`)
  return r
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.erro) {
    process.stderr.write(`BOOTSTRAP_FALHA ${args.erro}\n`)
    process.exit(1)
  }
  if (args.modo === 'inspecionar') {
    const r = await runInspectMode({ base: args.base })
    process.exit(r.ok ? 0 : 1)
  }
  const nonce = randomBytes(16).toString('hex')
  const carregado = await loadMeasurement({ importMain: () => import('./medicao.mjs'), checkPlaywright: async () => {} })
  let codigo
  let ocorrenciasPosteriores = []
  if (!carregado.ok) {
    if (carregado.bootstrapFalhou) {
      process.stderr.write(`BOOTSTRAP_FALHA ${carregado.erro}\n`)
      process.exit(1)
    }
    codigo = carregado.codigoEfetivo
  } else {
    const t0 = Date.now()
    let r
    try {
      r = await carregado.main.executeMeasurement({
      base: args.base,
      header: { commit: null, versaoDoTeste: ENTRADA_VERSAO, plataforma: process.platform, controlador: { pid: process.pid, criadoEm: null }, iniciadoEmMs: t0 },
      ports: { guardas: realPorts, inspecao: realInspectionPorts },
      driverPath: fileURLToPath(new URL('./driver-playwright.mjs', import.meta.url)),
      engines: args.engines ?? undefined,
      autorizacao: args.autorizacaoSha256 ? { sha256: args.autorizacaoSha256 } : null,
      repoRoots: [],
      })
    } catch {
      r = { codigoEfetivo: 50 } // exceção no código do teste: erro do próprio teste (Dec-192/193 (1); Anexo B, A14)
    }
    codigo = r.codigoEfetivo
    ocorrenciasPosteriores = Array.isArray(r.stderr) ? r.stderr : []
  }
  for (const linha of ocorrenciasPosteriores) process.stderr.write(linha) // Dec-194 (6m): síncrona, depois do fechamento; nada é reaberto
  process.stderr.write(controllerSummary({ codigoInformado: codigo, ackConfirmado: null }))
  const fim = await sendCodeAndAwaitAck({ send: (m, cb) => process.send(m, cb), onMessage: (h) => process.on('message', h), offMessage: (h) => process.off('message', h), nonce, codigoEfetivo: codigo })
  process.exit(fim.saida)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
