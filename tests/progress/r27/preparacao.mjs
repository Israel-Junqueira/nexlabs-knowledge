// 5.1b, etapa 8c, bloco (d): PREPARAÇÃO e VERIFICAÇÃO dos três motores, antes de qualquer execução oficial (Dec-190, Dec-196 (4), Anexo C,
// Dec-193 (2) e (3), Dec-153 a Dec-155, Dec-189 (4)).
//
// Ordem (Dec-196 (4)): Chromium, Firefox, WebKit, um de cada vez, nunca em paralelo.
//  (a) INSTALAÇÃO (Dec-190), com o resultado de cada motor em `evento-medicao` (`instalacao-motor`) depois do encerramento do instalador:
//      - a EXPIRAÇÃO (600 000 ms) interrompe a preparação, os motores não tentados ficam "instalação não tentada", a causa é incerta e
//        NENHUMA verificação ocorre (Dec-190 (3));
//      - a falha que não seja expiração, com a saída do instalador CONFIRMADA, é registrada e as instalações seguintes continuam;
//      - a falha cujo encerramento do instalador NÃO possa ser confirmado (nenhum `exit` observado, ou a árvore não encerrada) é tratada como
//        a expiração; em nenhum caso a medição começa com instalador ativo ou em estado indeterminado;
//  (b) VERIFICAÇÃO (Anexo C: VM-1 a VM-5) de todos os motores instalados, na ordem, sem que a falha de um impeça a dos seguintes, EXCETO se a
//      limpeza da verificação (VM-5) não for confirmada: a preparação pára na hora (Dec-155: não se continua em ambiente contaminado);
//  (c) CONCLUSÃO: qualquer falha, indeterminação ou propriedade ausente impede a medição inteira ("não iniciada", BLQ-5 existente, causa
//      `preparacao`, código 40), com o indício I-b (Dec-193 (2)) avaliado sobre todos os resultados obtidos, sem classificação automática.
// A verificação não realiza operações de armazenamento do navegador nem usa os 31 textos, e não gera classes nem bloqueios de medição.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createTerminator, runAux, verifyCleanup, createCleanup } from './encerramento.mjs'
import { Execution } from './controlador.mjs'
import { createProfile, idText, removeProfile } from './perfis.mjs'

export const PREPARACAO_VERSAO = 1
export const ENGINES = Object.freeze(['chromium', 'firefox', 'webkit'])
export const INSTALL_LIMIT_MS = 600000 // Dec-190 (1)
export const INSTALL_EXIT_WAIT_MS = 10000 // Dec-190 (2)
const MAX_OUT = 64 * 1024
const tail = (s) => String(s).slice(-2000)
const msg = (e) => String(e?.message ?? e)

// ------------------------------------------------------------------------------------------------ instalação
/**
 * O instalador (Dec-190 (2)): processo filho do controlador, executado a partir do Playwright do projeto (`cliPath`), sem `npx` e com a
 * entrada padrão fechada. No vencimento, encerra a árvore pelo PID (Dec-189) e espera o `exit` por até 10 000 ms.
 * `install(engine)` nunca lança: devolve `{ resultado, ... }` com `resultado` em `instalado`, `falha`, `expirada` ou `encerramento-nao-confirmado`.
 */
export function createInstaller({ cliPath, nodePath = process.execPath, limitMs = INSTALL_LIMIT_MS, exitWaitMs = INSTALL_EXIT_WAIT_MS, spawnFn = spawn, terminate = createTerminator().terminate, extraArgs = [] }) {
  return {
    install(engine) {
      return new Promise((resolve) => {
        const t0 = performance.now()
        let child
        let out = ''
        let err = ''
        let exit = null
        let settled = false
        let phase = 'running' // running | expiring | failing
        const base = () => ({ motor: engine, ms: Math.round(performance.now() - t0), saida: { stdout: tail(out), stderr: tail(err) } })
        const done = (r) => {
          if (settled) return
          settled = true
          clearTimeout(limitTimer)
          clearTimeout(waitTimer)
          resolve({ ...base(), ...r })
        }
        let limitTimer
        let waitTimer
        const killTree = async (why) => {
          phase = why
          let tk = null
          try {
            tk = await terminate({ pid: child.pid, run: `instalador-${engine}`, reason: why })
          } catch (e) {
            tk = { status: 'erro', erro: { message: msg(e) } }
          }
          waitTimer = setTimeout(() => done({ resultado: why === 'expiring' ? 'expirada' : 'encerramento-nao-confirmado', encerramentoConfirmado: false, taskkill: tk, motivo: 'sem-exit-em-10000-ms' }), exitWaitMs)
          return tk
        }
        try {
          child = spawnFn(nodePath, [cliPath, 'install', ...extraArgs, engine], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
        } catch (e) {
          return done({ resultado: 'falha', encerramentoConfirmado: true, motivo: 'falha-ao-iniciar', erro: { message: msg(e) } })
        }
        child.stdout?.on('data', (d) => {
          if (out.length < MAX_OUT) out += String(d)
        })
        child.stderr?.on('data', (d) => {
          if (err.length < MAX_OUT) err += String(d)
        })
        child.on('error', (e) => {
          if (!child.pid) return done({ resultado: 'falha', encerramentoConfirmado: true, motivo: 'falha-ao-iniciar', erro: { message: msg(e) } })
          if (phase === 'running') killTree('failing').catch(() => {}) // erro depois de iniciado: o encerramento precisa ser confirmado
        })
        child.on('exit', (code, signal) => {
          exit = { code, signal }
          if (phase === 'expiring') return done({ resultado: 'expirada', encerramentoConfirmado: true, codigo: code, sinal: signal })
          if (phase === 'failing') return done({ resultado: 'falha', encerramentoConfirmado: true, codigo: code, sinal: signal, motivo: 'erro-do-instalador' })
          if (code === 0) return done({ resultado: 'instalado', encerramentoConfirmado: true, codigo: 0 })
          return done({ resultado: 'falha', encerramentoConfirmado: true, codigo: code, sinal: signal, motivo: 'codigo-de-saida' })
        })
        limitTimer = setTimeout(() => {
          if (exit === null && phase === 'running') killTree('expiring').catch(() => {})
        }, limitMs)
      })
    },
  }
}

/**
 * O caminho do `cli.js` do Playwright do projeto (sem `npx`). Lança se o Playwright não puder ser resolvido.
 * Etapa 9: o `package.json` do Playwright 1.63.0 NÃO exporta `./cli.js` (`exports`), então `resolve('playwright/cli.js')` lança
 * `ERR_PACKAGE_PATH_NOT_EXPORTED`; resolve-se o `./package.json` (exportado) e o arquivo do `bin` declarado por ele.
 */
export async function resolvePlaywrightCli(specifier = 'playwright/package.json') {
  const { createRequire } = await import('node:module')
  const { readFileSync } = await import('node:fs')
  const { dirname, join } = await import('node:path')
  const pkgPath = createRequire(import.meta.url).resolve(specifier)
  const bin = JSON.parse(readFileSync(pkgPath, 'utf8')).bin
  const rel = typeof bin === 'string' ? bin : bin?.playwright
  if (typeof rel !== 'string') throw new Error('playwright: o package.json não declara o bin "playwright"')
  return join(dirname(pkgPath), rel)
}

// ------------------------------------------------------------------------------------------------ verificação de um motor (Anexo C)
const ok = (o) => o?.status === 'ok'
const classifyStepFailure = (o) => {
  // Anexo C: "erro do Playwright ou saída do worker: falha do motor"; limite de vida excedido: indeterminado; exceção do próprio teste: E.
  if (o.status === 'error' && o.error?.origin === 'playwright') return 'falha-do-motor'
  if (o.status === 'worker-exit' || o.status === 'engine-end') return 'falha-do-motor'
  if (o.status === 'life-limit') return 'indeterminado'
  if (o.status === 'ambiguous-load') return 'indeterminado'
  if (o.status === 'test-error' || (o.status === 'error' && o.error?.origin === 'test')) return 'erro-do-proprio-teste'
  return 'indeterminado'
}

/**
 * O verificador real/simulado: usa `Execution` (worker real, driver injetável), `createCleanup` e `verifyCleanup`. Cada chamada grava
 * `inicio-verificacao` (antes de criar o worker) e `verificacao-motor` (depois da limpeza) e remove o perfil conforme a Dec-195.
 * @param {{ base: string, id: string, driverPath: string, executableInfo: (engine: string) => Promise<{ exists: boolean, path?: string, revision?: string }>,
 *   run?: Function, createExecution?: Function, limits?: object, cleanupLimits?: object, vm4Run?: Function, removeFn?: Function, fsp?: object, workerPath?: string }} cfg
 */
export function createVerifier(cfg) {
  const { base, id, driverPath, executableInfo, run = runAux, limits, cleanupLimits, vm4Run = run, removeFn = removeProfile, fsp, workerPath } = cfg
  return {
    /** Remove o perfil de uma verificação (Dec-195): só com a limpeza confirmada e a linha `verificacao-motor` confirmada. */
    async removeProfileOf(v, { writer, nome, linhaConfirmada }) {
      if (!v?._prof) return { acao: 'preservado', motivo: 'sem-perfil' }
      return removeFn({ writer, fsp, paths: v._prof.paths, identidade: v._prof.identidade, nome, limpeza: v.limpeza, linhaConfirmada })
    },
    async verify(engine, { writer, nome }) {
      const etapas = { 'VM-1': null, 'VM-2': null, 'VM-3': null, 'VM-4': null, 'VM-5': null }
      const out = { motor: engine, perfil: null, resultado: null, etapas, limpeza: 'nao-aplicavel', falha: null, pids: {} } // sem worker, não há o que limpar
      // VM-1: o caminho do executável existe
      let info
      try {
        info = await executableInfo(engine)
      } catch (e) {
        etapas['VM-1'] = { ok: false, motivo: 'resolucao-do-playwright-falhou', erro: msg(e) }
        out.resultado = 'indeterminado'
        out.falha = { operacao: 'VM-1', falha: 'resolucao-do-playwright' }
        return await finish(out, null)
      }
      etapas['VM-1'] = { ok: info.exists === true, caminho: info.path ?? null, revisao: info.revision ?? null }
      if (info.exists !== true) {
        out.resultado = 'falha-do-motor'
        out.falha = { operacao: 'VM-1', falha: 'executavel-ausente' }
        return await finish(out, null)
      }
      const prof = await createProfile({ fsp, base, id, nome })
      if (!prof.ok) {
        out.resultado = 'indeterminado'
        out.falha = { operacao: 'perfil', falha: prof.etapa, mensagem: msg(prof.error) }
        return await finish(out, null)
      }
      out.perfil = prof.perfil
      Object.defineProperty(out, '_prof', { value: { paths: prof, identidade: prof.identidade }, enumerable: false })
      out.limpeza = 'informacao-ausente' // com o perfil criado a limpeza passa a ser exigida
      const ini = await writer.append('inicio-verificacao', { motor: engine, nome, perfil: prof.perfil, identidade: idText(prof.identidade) })
      if (!ini.ok) return { ...out, resultado: 'falha-de-persistencia', falhaDePersistencia: { fase: 'inicio-verificacao', falha: ini.falha } }

      const limpeza = createCleanup({ run, ...(cleanupLimits ? { limits: cleanupLimits } : {}) })
      const exec = (cfg.createExecution ?? ((o) => new Execution(o)))({ run: `vm-${engine}`, engine, driverPath, terminate: limpeza.terminate, ...(limits ? { limits } : {}), ...(workerPath ? { workerPath } : {}) })
      let rec = null
      try {
        const hs = await exec.start()
        out.pids.worker = exec.pid ?? null
        if (hs.status !== 'ok') {
          out.resultado = classifyStepFailure(hs)
          out.falha = { operacao: 'handshake', falha: hs.status }
          etapas['VM-2'] = { ok: false, passo: 'handshake', status: hs.status }
        } else {
          await limpeza.captureIdentity({ exec }).catch(() => {})
          const step = async (op, args) => {
            const o = await exec.command(op, args)
            return o
          }
          // VM-2: ciclo controlado com perfil exclusivo
          let o = await step('launch', { profileDir: prof.perfil })
          const passos = { launch: o.status }
          if (ok(o)) {
            etapas['VM-3'] = { watching: o.result?.watching ?? null, disponibilidade: o.result?.watching?.disconnected === true ? 'disponivel' : 'nao-oferecido', crash: 'disponivel', nota: 'registro da disponibilidade (Dec-185); nao comprova o comportamento real' }
            o = await step('newPage')
            passos.newPage = o.status
          }
          if (ok(o)) {
            o = await step('pages')
            passos.pages = o.status
            if (ok(o) && !(o.result?.includesNew === true)) {
              out.resultado = 'falha-do-motor'
              out.falha = { operacao: 'pages', falha: 'pages-nao-contem-a-pagina' }
            }
          }
          if (ok(o) && out.resultado === null) {
            // VM-4: ao menos um processo com o diretório do perfil entre o lançamento e o fechamento (consulta que exclui a si mesma)
            const q = await verifyCleanup({ profileDir: prof.perfil, worker: null, registry: limpeza.registry, run: vm4Run })
            etapas['VM-4'] = { status: q.status, processos: (q.remanescentes ?? []).filter((r) => r.motivos.includes('perfil')).map((r) => ({ pid: r.pid, ppid: r.ppid, name: r.name })) }
            etapas['VM-4'].ok = etapas['VM-4'].processos.length > 0
            if (q.status !== 'remanescentes' && q.status !== 'sem-remanescentes') etapas['VM-4'].ok = null // consulta incompleta/erro
            o = await step('close')
            passos.close = o.status
          }
          etapas['VM-2'] = { ok: ok(o) && out.resultado === null, passos }
          if (!ok(o) && out.resultado === null) {
            out.resultado = classifyStepFailure(o)
            out.falha = { operacao: Object.keys(passos).at(-1), falha: o.status, nome: o.error?.name ?? null }
          }
        }
      } catch (e) {
        out.resultado = 'erro-do-proprio-teste'
        out.falha = { operacao: 'verificacao', falha: 'excecao-no-codigo-do-teste', mensagem: msg(e) }
      } finally {
        // a limpeza é obrigatória e nunca depende do que aconteceu antes (Dec-154)
        rec = await runFinalize(limpeza, exec, prof.perfil)
      }
      out.limpeza = rec.estado
      out.pids.auxiliares = limpeza.registry.map((a) => a.pid)
      etapas['VM-5'] = { ok: rec.estado === 'confirmada', estado: rec.estado, motivos: rec.motivos }
      if (out.resultado === null) {
        if (rec.estado !== 'confirmada') out.resultado = 'indeterminado'
        else if (etapas['VM-4'] === null || etapas['VM-4'].ok === null) out.resultado = 'indeterminado'
        else if (etapas['VM-4'].ok === false) out.resultado = 'propriedade-ausente'
        else out.resultado = 'sucesso'
      } else if (rec.estado !== 'confirmada') out.falha = { ...out.falha, limpezaNaoConfirmada: true }
      return await finish(out, { limpeza, exec, prof, nome })
    },
  }

  async function finish(out, ctx) {
    return out
  }
  async function runFinalize(limpeza, exec, perfil) {
    try {
      await exec.finish({ exitLimitMs: (cleanupLimits ?? {}).exit ?? 10000 })
      const f = await limpeza.finalize({ exec, profileDir: perfil })
      return { estado: f.veredito.situacao === 'confirmada' ? 'confirmada' : 'nao-confirmada', motivos: f.veredito.motivos ?? [], completo: f }
    } catch (e) {
      return { estado: 'nao-confirmada', motivos: ['limpeza-falhou-ao-executar'], erro: msg(e) }
    }
  }
}

// ------------------------------------------------------------------------------------------------ orquestração da preparação
/** I-b (Dec-193 (2)): a mesma falha, na mesma operação, em dois ou mais motores; apresentada, sem classificação automática. */
export function evaluateIb(falhas) {
  const por = new Map()
  for (const f of falhas) {
    const k = `${f.operacao}|${f.falha}`
    if (!por.has(k)) por.set(k, { indicio: 'I-b', operacao: f.operacao, falha: f.falha, motores: new Set() })
    por.get(k).motores.add(f.motor)
  }
  return [...por.values()].filter((x) => x.motores.size >= 2).map((x) => ({ ...x, motores: [...x.motores].sort(), situacao: 'presente' }))
}

/**
 * Executa a preparação (Dec-196 (4)). Nunca lança por falha de E/S. Devolve:
 * `{ status: 'aprovada'|'reprovada'|'erro-do-teste'|'falha-de-persistencia', motores, indicios, apresentarAoIsrael, causa, falha? }`.
 * @param {{ engines?: string[], installer: { install: Function }, verifier: { verify: Function }, writer: { append: Function } }} o
 */
export async function runPreparation({ engines = ENGINES, installer, verifier, writer }) {
  const motores = engines.map((motor) => ({ motor, instalacao: null, verificacao: null }))
  const falhas = []
  const apresentar = []
  const persist = async (subtipo, dados) => {
    const r = await writer.append('evento-medicao', { subtipo, ...dados })
    return r.ok ? null : r.falha
  }
  let interrompidaNaInstalacao = false
  for (const m of motores) {
    if (interrompidaNaInstalacao) {
      m.instalacao = { resultado: 'instalacao-nao-tentada' }
      continue
    }
    let r
    try {
      r = await installer.install(m.motor)
    } catch (e) {
      r = { resultado: 'encerramento-nao-confirmado', encerramentoConfirmado: false, motivo: 'excecao-no-instalador', erro: { message: msg(e) } }
    }
    m.instalacao = r
    const falha = await persist('instalacao-motor', { motor: m.motor, resultado: r.resultado, encerramentoConfirmado: r.encerramentoConfirmado ?? null, codigo: r.codigo ?? null, motivo: r.motivo ?? null, ms: r.ms ?? null })
    if (falha) return { status: 'falha-de-persistencia', motores, indicios: [], apresentarAoIsrael: apresentar, causa: 'persistencia', falha: { fase: 'instalacao-motor', falha } }
    if (r.resultado === 'expirada' || r.resultado === 'encerramento-nao-confirmado') {
      interrompidaNaInstalacao = true // Dec-190 (3): causa incerta; os não tentados ficam "instalação não tentada"
      apresentar.push(`instalacao-de-causa-incerta:${m.motor}`)
    } else if (r.resultado === 'falha') falhas.push({ motor: m.motor, operacao: 'instalacao', falha: `codigo-${r.codigo ?? 'nulo'}` })
  }

  let paradaPorLimpeza = false
  let erroDoTeste = false
  if (!interrompidaNaInstalacao) {
    for (const m of motores) {
      if (m.instalacao.resultado !== 'instalado') {
        m.verificacao = { resultado: 'nao-verificado', motivo: 'instalacao-falhou' }
        continue
      }
      if (paradaPorLimpeza || erroDoTeste) {
        m.verificacao = { resultado: 'verificacao-nao-realizada', motivo: erroDoTeste ? 'erro-do-proprio-teste-anterior' : 'limpeza-anterior-nao-confirmada' }
        continue
      }
      let v
      try {
        v = await verifier.verify(m.motor, { writer, nome: `V-${m.motor}` })
      } catch (e) {
        v = { motor: m.motor, resultado: 'erro-do-proprio-teste', limpeza: 'informacao-ausente', falha: { operacao: 'verificacao', falha: 'excecao-no-codigo-do-teste', mensagem: msg(e) }, etapas: {} }
      }
      m.verificacao = v
      if (v.resultado === 'falha-de-persistencia') return { status: 'falha-de-persistencia', motores, indicios: [], apresentarAoIsrael: apresentar, causa: 'persistencia', falha: v.falhaDePersistencia }
      const lin = await writer.append('verificacao-motor', { motor: m.motor, resultado: v.resultado, etapas: v.etapas, limpeza: v.limpeza, falha: v.falha ?? null, perfil: v.perfil ?? null, pids: v.pids ?? {} })
      if (!lin.ok) return { status: 'falha-de-persistencia', motores, indicios: [], apresentarAoIsrael: apresentar, causa: 'persistencia', falha: { fase: 'verificacao-motor', falha: lin.falha } }
      // o perfil só é removido com a limpeza confirmada e a linha confirmada (Dec-195 (3))
      if (v.perfil && typeof verifier.removeProfileOf === 'function') {
        const rm = await verifier.removeProfileOf(v, { writer, nome: `V-${m.motor}`, linhaConfirmada: true })
        if (rm?.acao === 'falha-de-persistencia') return { status: 'falha-de-persistencia', motores, indicios: [], apresentarAoIsrael: apresentar, causa: 'persistencia', falha: { fase: 'perfil-remocao', falha: rm.falha, evento: rm.evento } }
        m.verificacao.remocaoDoPerfil = rm
      }
      if (v.resultado === 'erro-do-proprio-teste') erroDoTeste = true
      if (v.resultado !== 'sucesso') {
        falhas.push({ motor: m.motor, operacao: v.falha?.operacao ?? 'verificacao', falha: v.falha?.falha ?? v.resultado })
        apresentar.push(`verificacao:${m.motor}:${v.resultado}`)
      }
      if (v.limpeza !== 'confirmada' && v.limpeza !== 'nao-aplicavel') {
        paradaPorLimpeza = true // Dec-155: não se continua em ambiente potencialmente contaminado
        apresentar.push(`limpeza-da-verificacao-nao-confirmada:${m.motor}`)
      }
    }
  } else for (const m of motores) m.verificacao ??= { resultado: 'nao-verificado', motivo: 'preparacao-interrompida-na-instalacao' }

  const indicios = evaluateIb(falhas)
  const aprovada = !interrompidaNaInstalacao && motores.every((m) => m.verificacao?.resultado === 'sucesso')
  const status = erroDoTeste ? 'erro-do-teste' : aprovada ? 'aprovada' : 'reprovada'
  const resumo = motores.map((m) => ({ motor: m.motor, instalacao: m.instalacao?.resultado ?? null, verificacao: m.verificacao?.resultado ?? null }))
  const fim = await persist('preparacao-resultado', { status, motores: resumo, indiciosIb: indicios, causa: status === 'aprovada' ? null : 'preparacao' })
  if (fim) return { status: 'falha-de-persistencia', motores, indicios, apresentarAoIsrael: apresentar, causa: 'persistencia', falha: { fase: 'preparacao-resultado', falha: fim } }
  return { status, motores, indicios, apresentarAoIsrael: apresentar, causa: status === 'aprovada' ? null : 'preparacao', interrompidaNaInstalacao }
}

/** O `executableInfo` real: resolve o executável do motor no Playwright do projeto (VM-1). */
export async function realExecutableInfo(engine, specifier = 'playwright') {
  const mod = await import(specifier)
  const pw = mod.default ?? mod
  const type = pw[engine]
  if (!type) return { exists: false }
  const path = type.executablePath()
  return { exists: typeof path === 'string' && existsSync(path), path }
}
