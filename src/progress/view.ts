import { entryKey } from './convert.ts'
import { own } from './json.ts'
import type { JsonObject, Mastery, MasteryOrNew, ProgressModule } from './types.ts'

/**
 * Tradução entre id exibido e sujeito (P4): com `legacyId`, pelo `legacy-ids.json`; sem `legacyId`, o id
 * exibido já é o sujeito. Devolve id exibido → `sujeito@módulo` só para itens exibidos.
 */
export function displayToEntry(module: ProgressModule): Map<string, string> {
  // Limitação latente (M-5 da auditoria): com duas chaves antigas para o mesmo sujeito, vale a última do mapa,
  // não o id exibido. Não ocorre hoje: o mapa do único módulo com `legacyId` é um para um.
  const m = new Map<string, string>()
  if (module.legacy) {
    const bySubject = new Map(module.legacy.map((e) => [e.target, e.legacyKey]))
    for (const it of module.items) {
      const display = bySubject.get(it.subject) ?? it.displayId
      m.set(display, entryKey(it.subject, module.key))
    }
  } else for (const it of module.items) m.set(it.displayId, entryKey(it.subject, module.key))
  return m
}

/** Visão do módulo ativo (P5): id exibido → status, só `learning` ou `mastered` dos itens exibidos. */
export function moduleView(entries: JsonObject, module: ProgressModule): Record<string, Mastery> {
  const out: Record<string, Mastery> = Object.create(null)
  for (const [display, ek] of displayToEntry(module)) {
    const v = own(entries, ek) ? entries[ek] : undefined
    if (v === 'learning' || v === 'mastered') Object.defineProperty(out, display, { value: v, enumerable: true, writable: true, configurable: true })
  }
  return out
}

/** Contador: itens exibidos com `learning` ou `mastered` (P5). */
export function counter(entries: JsonObject, module: ProgressModule): number {
  return Object.keys(moduleView(entries, module)).length
}

/** Chave `sujeito@módulo` de um id exibido, para a operação de status. */
export function entryKeyOf(module: ProgressModule, displayId: string): string | null {
  return displayToEntry(module).get(displayId) ?? null
}

export interface GlobalSummary {
  new: string[]
  learning: string[]
  mastered: string[]
}

/**
 * Resumo global de uma entidade (P3, M5): calculado, nunca gravado; só entidades e só os módulos da aplicação
 * em que a entidade aparece; módulo sem registro conta como `new`. Tópico, estrutura ou sketch: vazio.
 */
export function globalSummary(entries: JsonObject, modules: readonly ProgressModule[], subject: string): GlobalSummary {
  const out: GlobalSummary = { new: [], learning: [], mastered: [] }
  for (const m of modules) {
    const item = m.items.find((i) => i.subject === subject)
    if (!item || item.kind !== 'entity') continue
    const ek = entryKey(subject, m.key)
    const v: MasteryOrNew = own(entries, ek) && (entries[ek] === 'learning' || entries[ek] === 'mastered') ? (entries[ek] as Mastery) : 'new'
    out[v].push(m.key)
  }
  return out
}
