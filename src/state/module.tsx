import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { registry, type ModuleEntry } from '../content/registry'

/** Módulo ativo. A escolha fica em `?m=<chave>`; chave ausente ou não disponibilizada abre o módulo inicial. */
const initialKey = registry.modules[0].key
const find = (key: string | null) => registry.modules.find((m) => m.key === key) ?? registry.modules[0]

const Ctx = createContext<{ entry: ModuleEntry; openModule: (key: string) => void } | null>(null)

export function ModuleProvider({ children }: { children: (entry: ModuleEntry) => ReactNode }) {
  const [entry, setEntry] = useState(() => find(new URLSearchParams(location.search).get('m')))
  const openModule = useCallback((key: string) => {
    const next = find(key)
    try {
      history.replaceState(null, '', location.pathname + (next.key === initialKey ? '' : `?m=${encodeURIComponent(next.key)}`))
    } catch {
      /* ambientes sandbox podem recusar */
    }
    setEntry(next)
  }, [])
  return <Ctx.Provider value={{ entry, openModule }}>{children(entry)}</Ctx.Provider>
}

export function useModule() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useModule fora do ModuleProvider')
  const { module, index } = v.entry
  return { ...v, activeModule: module, index }
}
