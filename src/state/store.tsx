import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, type Dispatch, type ReactNode } from 'react'
import type { ModuleEntry } from '../content/registry'
import type { NoticeType, VisibleNotice } from '../progress'
import { useModule } from './module'
import { applyMastery, closeNotice, progressNotices, progressView } from './progress-session'

export type Mastery = 'new' | 'learning' | 'mastered'

export interface NavState {
  expanded: Set<string>
  selected: string | null
  hovered: string | null
  hiddenGroups: Set<string>
  history: (string | null)[]
  edgeInfo: { ids: string[]; x: number; y: number } | null
  diagram: string | null
  palette: boolean
  showContrasts: boolean
  /** Incrementa quando a câmera deve se mover. */
  camera: { tick: number; mode: 'focus' | 'fit' }
  progress: Record<string, Mastery>
  /** Avisos do progresso v2 visíveis agora (P23), na ordem da P23. */
  notices: VisibleNotice[]
}

type Action =
  | { type: 'select'; id: string | null; fromHistory?: boolean }
  | { type: 'hover'; id: string | null }
  | { type: 'toggleExpand'; id: string }
  | { type: 'expandAll' }
  | { type: 'collapseAll' }
  | { type: 'back' }
  | { type: 'toggleGroup'; id: string }
  | { type: 'edgeInfo'; info: NavState['edgeInfo'] }
  | { type: 'diagram'; key: string | null }
  | { type: 'palette'; open: boolean }
  | { type: 'contrasts'; on: boolean }
  | { type: 'fit' }
  | { type: 'mastery'; id: string; value: Mastery }
  /** Fecha um tipo de aviso com as identidades visíveis dele (Dec-16); aplicado na sessão pelo provedor. */
  | { type: 'dismissNotice'; noticeType: NoticeType; ids: string[] }
  /** Interna: o progresso mudou na sessão (o `mastery` e o `dismissNotice` são aplicados pelo provedor antes do reducer). */
  | { type: 'progress'; progress: Record<string, Mastery>; notices: VisibleNotice[] }

const cam = (s: NavState, mode: 'focus' | 'fit' = 'focus') => ({ tick: s.camera.tick + 1, mode })

function makeReducer({ module: activeModule, index }: ModuleEntry) {
  const ROOT = activeModule.rootId
  const hasChildren = (id: string) => (index.children.get(id)?.length ?? 0) > 0
  return function reduce(s: NavState, a: Action): NavState {
    switch (a.type) {
      case 'select': {
        if (a.id === null) return { ...s, selected: null, edgeInfo: null, camera: cam(s, 'fit') }
        const expanded = new Set(s.expanded)
        for (const anc of index.ancestors(a.id)) expanded.add(anc)
        if (hasChildren(a.id)) expanded.add(a.id)
        // revela os parceiros de relação (ex.: CloudFront → Edge Locations, S3) para as conexões aparecerem
        for (const r of index.relationsOf(a.id)) {
          if (r.verb === 'contrast') continue
          const other = r.source === a.id ? r.target : r.source
          for (const anc of index.ancestors(other)) expanded.add(anc)
        }
        const hiddenGroups = new Set(s.hiddenGroups)
        const g = index.groupOf.get(a.id)
        if (g) hiddenGroups.delete(g.id)
        const history = a.fromHistory || s.selected === a.id ? s.history : [...s.history, s.selected].slice(-40)
        return { ...s, selected: a.id, expanded, hiddenGroups, history, edgeInfo: null, diagram: null, camera: cam(s) }
      }
      case 'hover':
        return s.hovered === a.id ? s : { ...s, hovered: a.id }
      case 'toggleExpand': {
        const expanded = new Set(s.expanded)
        if (expanded.has(a.id)) {
          // recolhe o nó e toda a sub-árvore
          const stack = [a.id]
          while (stack.length) {
            const cur = stack.pop()!
            expanded.delete(cur)
            stack.push(...(index.children.get(cur) ?? []))
          }
          const selectedInside = s.selected && index.ancestors(s.selected).includes(a.id)
          return { ...s, expanded, selected: selectedInside ? a.id : s.selected, camera: cam(s) }
        }
        expanded.add(a.id)
        return { ...s, expanded, selected: a.id, camera: cam(s) }
      }
      case 'expandAll': {
        const expanded = new Set<string>()
        for (const n of activeModule.nodes) if (n.kind !== 'concept' && n.kind !== 'detail' && hasChildren(n.id)) expanded.add(n.id)
        return { ...s, expanded, camera: cam(s, 'fit') }
      }
      case 'collapseAll':
        return { ...s, expanded: new Set([ROOT]), selected: null, edgeInfo: null, camera: cam(s, 'fit') }
      case 'back': {
        const history = [...s.history]
        let prev = history.pop()
        if (prev === undefined) {
          // sem histórico: sobe um nível na hierarquia
          const parent = s.selected ? index.byId.get(s.selected)?.parent : undefined
          prev = parent && parent !== ROOT ? parent : null
        }
        if (prev === null) return { ...s, history, selected: null, edgeInfo: null, camera: cam(s, 'fit') }
        return reduce({ ...s, history }, { type: 'select', id: prev, fromHistory: true })
      }
      case 'toggleGroup': {
        const hiddenGroups = new Set(s.hiddenGroups)
        if (hiddenGroups.has(a.id)) hiddenGroups.delete(a.id)
        else hiddenGroups.add(a.id)
        const selHidden = s.selected && index.groupOf.get(s.selected)?.id === a.id && hiddenGroups.has(a.id)
        return { ...s, hiddenGroups, selected: selHidden ? null : s.selected, camera: cam(s, 'fit') }
      }
      case 'edgeInfo':
        return { ...s, edgeInfo: a.info }
      case 'diagram':
        return { ...s, diagram: a.key }
      case 'palette':
        return { ...s, palette: a.open }
      case 'contrasts':
        return { ...s, showContrasts: a.on }
      case 'fit':
        return { ...s, camera: cam(s, 'fit') }
      case 'mastery':
      case 'dismissNotice':
        return s // aplicados na sessão do progresso pelo provedor; a visão e os avisos chegam por `progress`
      case 'progress':
        return { ...s, progress: a.progress, notices: a.notices }
    }
  }
}

const initial = ({ module, progress }: ModuleEntry): NavState => ({
  expanded: new Set([module.rootId]),
  selected: null,
  hovered: null,
  hiddenGroups: new Set(),
  history: [],
  edgeInfo: null,
  diagram: null,
  palette: false,
  showContrasts: true,
  camera: { tick: 0, mode: 'fit' },
  progress: progressView(progress),
  notices: progressNotices(),
})

const Ctx = createContext<{ state: NavState; dispatch: Dispatch<Action> } | null>(null)
const DispatchCtx = createContext<Dispatch<Action>>(() => {})

export function NavProvider({ children }: { children: ReactNode }) {
  const { entry } = useModule()
  const { index, progress: progressModule } = entry
  // o provedor é remontado a cada troca de módulo (App), então `entry` não muda durante a vida dele
  const reducer = useMemo(() => makeReducer(entry), [entry])
  const [state, baseDispatch] = useReducer(reducer, entry, initial)

  // Progresso v2 (A3.5): `mastery` e `dismissNotice` são operações da sessão, com efeito de gravação, e por isso
  // rodam aqui, uma vez por clique, e não no reducer (que o React pode repetir). O estado recebe a visão e os avisos.
  const dispatch = useCallback<Dispatch<Action>>(
    (a) => {
      if (a.type === 'mastery') {
        if (applyMastery(progressModule, a.id, a.value)) baseDispatch({ type: 'progress', progress: progressView(progressModule), notices: progressNotices() })
      } else if (a.type === 'dismissNotice') {
        if (closeNotice(a.noticeType, a.ids)) baseDispatch({ type: 'progress', progress: progressView(progressModule), notices: progressNotices() })
      } else baseDispatch(a)
    },
    [baseDispatch, progressModule],
  )

  // Link profundo: #id-do-no
  useEffect(() => {
    const fromHash = () => {
      const id = decodeURIComponent(location.hash.slice(1))
      if (id && index.byId.has(id)) dispatch({ type: 'select', id })
    }
    fromHash()
    window.addEventListener('hashchange', fromHash)
    return () => window.removeEventListener('hashchange', fromHash)
  }, [])
  useEffect(() => {
    const want = state.selected ? `#${state.selected}` : ' '
    if ((location.hash || ' ') !== want) {
      try {
        history.replaceState(null, '', state.selected ? `#${state.selected}` : location.pathname + location.search)
      } catch {
        /* ambientes sandbox podem recusar */
      }
    }
  }, [state.selected])

  const value = useMemo(() => ({ state, dispatch }), [state])
  return (
    <DispatchCtx.Provider value={dispatch}>
      <Ctx.Provider value={value}>{children}</Ctx.Provider>
    </DispatchCtx.Provider>
  )
}

export function useNav() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useNav fora do NavProvider')
  return v
}

/** Só o dispatch (estável) — evita re-render dos nós a cada mudança de estado. */
export const useDispatch = () => useContext(DispatchCtx)
