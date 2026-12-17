import { activeProgressModule, progressModuleList } from '../content/registry'
import { dismiss, entryKeyOf, load, moduleView, setStatus, visibleNotices } from '../progress'
import type { JsonObject, MasteryOrNew, NoticeType, VisibleNotice } from '../progress'
import { webStorage } from './web-storage'

/**
 * Sessão do progresso v2 (A3.5, 5.1b, etapa 3). A carga (P11) acontece uma vez por abertura da página, na
 * importação deste módulo e antes do primeiro render: é a única leitura e a única gravação de carga. O `Date` fica
 * aqui, fora de `src/progress/`, que recebe o horário como parâmetro (R4). A v1 nunca é gravada (R3, Q4).
 */
export const progressSession = load(webStorage(), progressModuleList, new Date().toISOString())

/** Visão do módulo ativo (P5): id exibido → `learning` ou `mastered`, com a fila de operações pendentes aplicada. */
export function progressView(): Record<string, 'learning' | 'mastered'> {
  return moduleView((progressSession.env.entries ?? {}) as JsonObject, activeProgressModule)
}

/** Ação `mastery` como operação de status (P5, P10). Devolve se a operação foi aceita. Id desconhecido: nada muda. */
export function applyMastery(id: string, value: MasteryOrNew): boolean {
  const entryKey = entryKeyOf(activeProgressModule, id)
  return entryKey !== null && setStatus(progressSession, entryKey, value, new Date().toISOString())
}

/** Avisos visíveis agora (P23): um por tipo, na ordem da P23, calculados pela lógica pura a partir da sessão. */
export const progressNotices = (): VisibleNotice[] => visibleNotices(progressSession)

/**
 * Fecha um tipo de aviso com as identidades visíveis dele (Dec-16): operação da P10, que a sessão registra na v2
 * ou só na sessão, conforme o tipo. Devolve se o fechamento foi aceito.
 */
export function closeNotice(type: NoticeType, ids: readonly string[]): boolean {
  return dismiss(progressSession, type, ids, new Date().toISOString())
}
