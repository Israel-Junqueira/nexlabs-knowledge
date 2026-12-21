// 5.1b, etapa 7: classificação ESTRUTURAL da falha de carga do worker (Dec-193, itens (1), (3) e (4)).
//
// O worker carrega o driver em três fases, cada uma num ponto de chamada próprio:
//  - fase A, `modulo-do-teste`: `import(<módulo do driver>)`. É só código do próprio teste: NÃO resolve nem importa o Playwright,
//    direta ou indiretamente (o driver real só carrega o Playwright dentro de `loadEngine`, fase B);
//  - fase B, `playwright`: `loadEngine(motor)`, o ÚNICO lugar que resolve e importa o Playwright. O que falha na chamada de
//    `import()` do Playwright é relançado com a marca estrutural `playwrightLoadError`;
//  - fase C, `criacao-do-driver`: `createDriver` e `beforeHello`, código do próprio teste.
//
// A classificação nunca olha a MENSAGEM do erro (Dec-193 (4)): usa a fase (o ponto de chamada que falhou), o `code` e, quando o
// Node o informa, a `url` do módulo que faltou. O mesmo `code` (`ERR_MODULE_NOT_FOUND`) ocorre para um módulo do projeto e
// para o pacote do Playwright; só a origem os separa.
//   classe 'teste'  : falha de carga de módulo do próprio teste, erro inequívoco (Dec-193 (1));
//   classe 'ambigua': falha de resolução ou importação do Playwright, por instalação ou ambiente (Dec-193 (3)), e também toda
//                     falha cuja origem estrutural não se possa estabelecer (a Dec-193 manda tratá-la como ambígua).
// Nenhuma das duas decide invalidação, "não iniciada" ou bloqueio: isso é da etapa 8b.
export const FASE_MODULO = 'modulo-do-teste'
export const FASE_PLAYWRIGHT = 'playwright'
export const FASE_DRIVER = 'criacao-do-driver'
export const MARCA = 'r27Origem'
export const ORIGEM_PLAYWRIGHT = 'importacao-do-playwright'

/** O erro de `import('playwright')`, relançado com a marca estrutural. A mensagem do erro original é só evidência. */
export function playwrightLoadError(cause) {
  const e = new Error('falha ao resolver ou importar o Playwright')
  e.name = 'PlaywrightLoadError'
  e[MARCA] = ORIGEM_PLAYWRIGHT
  e.code = cause?.code
  e.causaNome = cause?.name
  e.url = cause?.url
  e.causaMensagem = String(cause?.message ?? cause)
  return e
}

/** O texto do erro, só como evidência (nunca decide a classe); não lança exceção nem com um erro de formato estranho. */
const safeText = (e) => {
  try {
    return String(e?.message ?? e)
  } catch {
    return ''
  }
}

const safeDecode = (s) => {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

/** Uma URL de arquivo local do projeto (e não de uma dependência instalada em `node_modules`). */
const ownFileUrl = (url) => typeof url === 'string' && url.startsWith('file:') && !/\/node_modules\//i.test(safeDecode(url))

/**
 * @param {unknown} e o erro lançado pela fase
 * @param {string} fase `FASE_*`
 * @returns {{ fase: string, classe: 'teste' | 'ambigua', origem: string, code: string | null, name: string | null, url: string | null, message: string, causaNome?: string, causaMensagem?: string }}
 */
export function classifyLoadFailure(e, fase) {
  const info = {
    fase,
    classe: 'ambigua',
    origem: 'indeterminada',
    code: typeof e?.code === 'string' ? e.code : null,
    name: typeof e?.name === 'string' ? e.name : null,
    url: typeof e?.url === 'string' ? e.url : null,
    message: safeText(e),
  }
  if (typeof e?.causaNome === 'string') info.causaNome = e.causaNome
  if (typeof e?.causaMensagem === 'string') info.causaMensagem = e.causaMensagem
  if (fase === FASE_PLAYWRIGHT) {
    // só o que falhou na própria chamada de `import()` do Playwright leva a marca; o resto da `loadEngine` é código do teste
    if (e?.[MARCA] === ORIGEM_PLAYWRIGHT) return { ...info, classe: 'ambigua', origem: 'playwright' }
    return { ...info, classe: 'teste', origem: 'proprio' }
  }
  if (fase === FASE_MODULO) {
    if (info.code === null) return { ...info, classe: 'teste', origem: 'proprio' } // SyntaxError, exceção ao avaliar o módulo do teste
    if (info.code === 'ERR_MODULE_NOT_FOUND' && ownFileUrl(e.url)) return { ...info, classe: 'teste', origem: 'proprio' }
    return info // pacote ausente, ou código sem origem de arquivo do projeto: a origem estrutural não se estabelece
  }
  if (fase === FASE_DRIVER) return { ...info, classe: 'teste', origem: 'proprio' }
  return info
}
