/**
 * Módulos disponibilizados no build publicado. É a única porta: o proposal-apply grava em knowledge/ e não em src/,
 * então um módulo aplicado não abre na aplicação enquanto a chave não for acrescentada aqui.
 *
 * Só acrescente um segundo módulo depois de a A3.5 estar concluída e aprovada (progresso por módulo).
 */
export const PUBLISHED_MODULES: readonly string[] = ['m01']
