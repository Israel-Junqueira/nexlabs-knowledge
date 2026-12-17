import type { ProgressModule } from './types.ts'

/**
 * Montagem do `ProgressModule` a partir do catálogo (A3.5, 5.1b, etapa 1; P4, Dec-18).
 *
 * Função pura: recebe o catálogo já carregado (`{ caminho: JSON }`, o mesmo formato do adaptador da A3.3) e a
 * chave do módulo, e devolve o que `buildMaps`, `load` e `globalSummary` esperam. Não lê disco nem rede, não
 * cita namespace, universo nem módulo (P6) e não altera o adaptador, que continua a fonte dos nós exibidos.
 *
 * - `legacy`: as entradas do `legacy-ids.json` só quando o módulo tem `legacyId`; `null` nos demais (P4, Dec-18).
 * - `items`: os itens exibidos, com a mesma origem dos nós do adaptador (estrutura, tópicos e aparições):
 *   `displayId` é a chave antiga quando o módulo tem `legacyId` e o próprio sujeito nos demais (P4).
 * - `kind`: `structure` e `topic` pelo arquivo de origem; `entity` ou `sketch` pela presença da entidade.
 *
 * Dado inconsistente interrompe a montagem (nunca devolve um módulo incompleto), como o adaptador.
 */
export type ProgressCatalog = Record<string, unknown>

export class ProgressModuleError extends Error {}

const fail = (msg: string): never => {
  throw new ProgressModuleError(msg)
}

interface ModuleFile {
  key: string
  legacyId?: string
  structure: { id: string }[]
}
interface EntityFile {
  id: string
  presence?: string
}

type Item = ProgressModule['items'][number]

export function progressModule(catalog: ProgressCatalog, key: string): ProgressModule {
  const read = <T>(path: string): T | undefined => catalog[path] as T | undefined

  const modPath = Object.keys(catalog).find((p) => /^modules\/[^/]+\/module\.json$/.test(p) && read<ModuleFile>(p)?.key === key)
  if (modPath === undefined) return fail(`módulo "${key}" não encontrado`)
  const dir = modPath.slice(0, -'module.json'.length)
  const mod = read<ModuleFile>(modPath) ?? fail(`arquivo ausente: ${modPath}`)

  const legacy: { legacyKey: string; target: string }[] | null = mod.legacyId
    ? (read<{ entries: { legacyKey: string; target: string }[] }>(`${dir}legacy-ids.json`)?.entries ?? fail(`módulo legado "${key}" sem legacy-ids.json`)).map(
        (e) => ({ legacyKey: e.legacyKey, target: e.target }),
      )
    : null
  const bySubject = new Map<string, string>()
  for (const e of legacy ?? []) if (!bySubject.has(e.target)) bySubject.set(e.target, e.legacyKey)

  const presence = new Map<string, string | undefined>()
  for (const p of Object.keys(catalog)) {
    if (!p.startsWith('entities/')) continue
    const e = read<EntityFile>(p) ?? fail(`arquivo ausente: ${p}`)
    presence.set(e.id, e.presence)
  }

  const items: Item[] = []
  const seen = new Set<string>()
  const add = (subject: string, kind: Item['kind']) => {
    if (seen.has(subject)) fail(`item repetido no módulo "${key}": ${subject}`)
    seen.add(subject)
    const displayId = bySubject.get(subject) ?? (mod.legacyId ? fail(`"${subject}" sem chave antiga no módulo legado "${key}"`) : subject)
    items.push({ displayId, subject, kind })
  }
  for (const s of mod.structure) add(s.id, 'structure')
  for (const t of read<{ topics: { id: string }[] }>(`${dir}topics.json`)?.topics ?? []) add(t.id, 'topic')
  for (const a of read<{ appearances: { entity: string }[] }>(`${dir}appearances.json`)?.appearances ?? []) {
    if (!presence.has(a.entity)) fail(`entidade "${a.entity}" não existe no catálogo`)
    add(a.entity, presence.get(a.entity) === 'sketch' ? 'sketch' : 'entity')
  }

  return { key: mod.key, legacy, items }
}

/** Os módulos disponíveis na aplicação, na ordem das chaves recebidas. */
export function progressModules(catalog: ProgressCatalog, keys: readonly string[]): ProgressModule[] {
  return keys.map((k) => progressModule(catalog, k))
}
