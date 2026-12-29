/**
 * Registro de módulos, orientado a dados (Missão 134.1). O conteúdo vem do catálogo canônico (knowledge/) pelo
 * adaptador (A3.4); quais módulos abrem vem de published.ts. Dado inconsistente interrompe o carregamento.
 */
import { buildRegistry } from './modules-core'
import { catalog, moduleKeys } from './sources'

export type { KIndex, ModuleEntry, Universe } from './modules-core'
export const registry = buildRegistry(catalog, moduleKeys)

/** Os módulos disponibilizados, para o progresso v2 (A3.5). */
export const progressModuleList = registry.modules.map((m) => m.progress)
