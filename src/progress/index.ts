/**
 * Progresso v2 (A3.5, 5.1a): funções puras, com o armazenamento e o horário recebidos como parâmetro.
 * A ligação ao app, a interface e o adaptador para `window.localStorage` ficam na 5.1b (Dec-90).
 */
export { classifyV1, classifyV2, isValidEnvelope, LIMIT, KEY_V1, KEY_V2, PREFIX_BACKUP, PREFIX_CORRUPT, PREFIX_HELD, PREFIX_HELD_V1E } from './classify.ts'
export { encodeHeldName } from './held-name.ts'
export { buildMaps, convert } from './convert.ts'
export { canonical, contentId } from './json.ts'
export { migrate, reconcile, readV1 } from './reconcile.ts'
export { progressModule, progressModules, ProgressModuleError } from './modules.ts'
export type { ProgressCatalog } from './modules.ts'
export { dismiss, load, setStatus } from './session.ts'
export type { Op, Session, Mode } from './session.ts'
export { NOTICE_ORDER, TEXTS, visibleNotices } from './notices.ts'
export type { VisibleNotice } from './notices.ts'
export { counter, displayToEntry, entryKeyOf, globalSummary, moduleView } from './view.ts'
export type { GlobalSummary } from './view.ts'
export type * from './types.ts'
