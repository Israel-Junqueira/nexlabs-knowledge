// 5.1b, etapa 7: os limites de tempo do controlador e do worker da R27 (Dec-121, Dec-149 a Dec-152, Dec-156, Dec-158,
// Dec-160, Dec-170, Dec-174). Valores fixos e versionados; só o autoteste do limitador (R24) injeta tempos curtos.
//
// Dois relógios distintos, que não se misturam:
//  - o timeout do PLAYWRIGHT: a opção `timeout: 30000` passada explicitamente a `launchPersistentContext`, `page.goto` e
//    `page.reload` (Dec-121); quem o mede é a biblioteca, e o estouro volta como um erro `TimeoutError` do Playwright;
//  - o limite de VIDA do worker: medido pelo controlador, contado da emissão do comando, para cada operação (Dec-158).
//    Para as três chamadas acima é de 40 000 ms (os 30 000 ms do Playwright mais 10 000 ms de margem); o estouro é o
//    veredito "limite de vida do worker excedido", e a execução é abandonada.
// `newPage()`, `page.route()` e `pages()` não têm opção de timeout do Playwright (Dec-170): só o limite de vida, de 30 000 ms cada.
export const LIMITS_VERSION = 1
export const PLAYWRIGHT_TIMEOUT_MS = 30000
/** As operações que recebem `timeout: PLAYWRIGHT_TIMEOUT_MS` explícito (Dec-121). */
export const PLAYWRIGHT_TIMEOUT_OPS = Object.freeze(['launch', 'goto', 'reload'])
/** Limite de vida do worker por operação, em ms, contado da emissão do comando (Dec-158); `handshake` conta da criação do processo. */
export const LIFE_LIMITS = Object.freeze({
  handshake: 30000,
  launch: 40000,
  goto: 40000,
  reload: 40000,
  newPage: 30000,
  route: 30000,
  pages: 30000,
  setItem: 30000,
  length: 30000,
  key: 30000,
  getItem: 30000,
  close: 30000,
})
/** Os comandos que o worker aceita (todos, menos o handshake). */
export const OPS = Object.freeze(Object.keys(LIFE_LIMITS).filter((k) => k !== 'handshake'))

export function limitFor(op, limits = LIFE_LIMITS) {
  const v = limits[op]
  if (!Number.isFinite(v) || v <= 0) throw new RangeError(`operação sem limite de vida: ${String(op)}`)
  return v
}

/**
 * Limites da limpeza (etapa 8): item (5) do protocolo, Dec-154 e Dec-168. Contagens (esclarecimentos operacionais, plano 14.51):
 *  - `exit`: espera pelo `exit` do worker, da EMISSÃO do comando de encerramento; o `taskkill` corre dentro desta mesma janela;
 *  - `verificacao`: janela própria da consulta de processos, da emissão da consulta, e só depois de a espera pelo `exit` terminar;
 *  - `identidade`: janela própria da captura da identidade do worker (PID e data de criação), depois do handshake e antes do `launch`,
 *    fora das janelas `exit` e `verificacao` (que não mudam).
 */
export const CLEANUP_LIMITS = Object.freeze({ exit: 10000, verificacao: 10000, identidade: 10000 })
