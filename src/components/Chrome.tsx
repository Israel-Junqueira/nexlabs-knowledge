import { useReactFlow } from '@xyflow/react'
import { Command } from 'cmdk'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft, ChevronRight, Eye, EyeOff, Focus, Layers, Maximize2, Minimize2, Minus, Orbit, Plus, Search, Sparkles, X,
} from 'lucide-react'
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { DIAGRAMS } from '../diagrams'
import { VERB_STYLE } from '../graph/edges'
import { PANEL_W } from '../graph/KnowledgeGraph'
import { KIcon, isTile } from '../icons'
import { useModule } from '../state/module'
import { useNav } from '../state/store'
import { UniverseSwitcher } from './UniverseSwitcher'

const LEVEL_NAME: Record<string, string> = { root: 'Módulo', group: 'Grupo', service: 'Tecnologia', concept: 'Conceito', detail: 'Detalhamento' }

/** Exemplos de busca por área; as demais áreas usam o texto genérico. */
const SEARCH_HINT: Record<string, string> = { aws: 'Buscar: Route 53, Anycast, OAC, 5G…' }

/** Marca NEXLABS: núcleo com órbita. */
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <defs>
        <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7DD3FC" />
          <stop offset="1" stopColor="#A78BFA" />
        </linearGradient>
      </defs>
      <ellipse cx="16" cy="16" rx="14" ry="6.5" fill="none" stroke="url(#lg)" strokeWidth="1.4" transform="rotate(-28 16 16)" opacity=".8" />
      <circle cx="16" cy="16" r="5" fill="url(#lg)" />
      <circle cx="27.2" cy="9.6" r="2" fill="#7DD3FC" />
      <circle cx="5" cy="22.4" r="1.4" fill="#A78BFA" />
    </svg>
  )
}

// ── Barra lateral ──────────────────────────────────────────────────────
export function Sidebar() {
  const { activeModule } = useModule()
  const { state, dispatch } = useNav()
  const total = activeModule.nodes.length
  const mastered = Object.values(state.progress).filter((v) => v === 'mastered').length
  const learning = Object.values(state.progress).filter((v) => v === 'learning').length
  const pct = mastered / total
  const isUniverse = !state.selected
  const isModule = Boolean(state.selected)
  return (
    <nav className="rail" aria-label="Navegação principal">
      <div className="rail-logo" title="NEXLABS KNOWLEDGE">
        <Logo />
      </div>
      <button className={`rail-btn ${isUniverse ? 'on' : ''}`} data-tip="Universo" onClick={() => dispatch({ type: 'collapseAll' })}>
        <Orbit size={19} />
      </button>
      <button className={`rail-btn ${isModule ? 'on' : ''}`} data-tip={`${activeModule.area.id.toUpperCase()} · ${activeModule.title}`} onClick={() => dispatch({ type: 'select', id: activeModule.rootId })}>
        <KIcon icon={activeModule.area.icon} size={22} />
      </button>
      <button className="rail-btn" data-tip="Buscar  ⌘K" onClick={() => dispatch({ type: 'palette', open: true })}>
        <Search size={18} />
      </button>
      <UniverseSwitcher />
      <div className="rail-spacer" />
      <div className="rail-progress" data-tip={`${mastered} dominados · ${learning} estudando`} aria-label={`${mastered} de ${total} conceitos dominados`}>
        <svg width="34" height="34" viewBox="0 0 34 34">
          <circle cx="17" cy="17" r="14" fill="none" stroke="rgba(148,163,184,.18)" strokeWidth="3" />
          <circle cx="17" cy="17" r="14" fill="none" stroke="#4ADE80" strokeWidth="3" strokeLinecap="round"
            strokeDasharray={`${pct * 88} 88`} transform="rotate(-90 17 17)" />
        </svg>
        <span>{mastered}</span>
      </div>
    </nav>
  )
}

// ── Barra superior ─────────────────────────────────────────────────────
export function TopBar() {
  const { activeModule, index } = useModule()
  const { state, dispatch } = useNav()
  const sel = state.selected ? index.byId.get(state.selected) : undefined
  const path = sel ? [...index.ancestors(sel.id), sel.id].filter((x) => x !== activeModule.rootId) : []
  const canBack = Boolean(state.selected) || state.history.length > 0
  type Crumb = { key: string; label: string; go: () => void; icon?: ReactNode; current?: boolean; title?: string; color?: string }
  const all: Crumb[] = [
    { key: 'u', label: 'Universo', icon: <Sparkles size={13} />, go: () => dispatch({ type: 'collapseAll' }) },
    { key: 'a', label: activeModule.area.label, icon: <KIcon icon={activeModule.area.icon} size={15} />, go: () => dispatch({ type: 'select', id: null }) },
    { key: 'm', label: activeModule.title, current: state.selected === activeModule.rootId, go: () => dispatch({ type: 'select', id: activeModule.rootId }) },
    ...path.map((id) => ({
      key: id,
      label: index.byId.get(id)!.label,
      current: id === state.selected,
      color: index.groupOf.get(id)?.color,
      go: () => dispatch({ type: 'select', id }),
    })),
  ]
  // trilhas longas: Universo › … › dois últimos níveis
  const crumbs: Crumb[] =
    all.length > 4
      ? [all[0], { key: 'more', label: '…', title: all.slice(1, -2).map((c) => c.label).join(' › '), go: all[all.length - 3].go }, ...all.slice(-2)]
      : all
  return (
    <header className="topbar">
      <button className="icon-btn" disabled={!canBack} onClick={() => dispatch({ type: 'back' })} aria-label="Voltar ao nível anterior" title="Voltar (Esc)">
        <ArrowLeft size={16} />
      </button>
      <ol className="crumbs" aria-label="Trilha">
        {crumbs.map((c, i) => (
          <li key={c.key}>
            {i > 0 && <ChevronRight size={13} className="sep" />}
            <button className={c.current ? 'current' : ''} onClick={c.go} title={c.title} style={{ '--c': c.color } as CSSProperties}>
              {c.icon}
              {c.label}
            </button>
          </li>
        ))}
      </ol>
      {sel && <span className="level-chip">{LEVEL_NAME[sel.kind]}</span>}
      <div className="topbar-spacer" />
      <button className="search-btn" onClick={() => dispatch({ type: 'palette', open: true })}>
        <Search size={14} />
        <span>Buscar tecnologia ou conceito</span>
        <kbd>⌘K</kbd>
      </button>
      <div className="tool-group" role="toolbar" aria-label="Visualização">
        <button className="tool" onClick={() => dispatch({ type: 'expandAll' })} title="Expandir todas as tecnologias">
          <Maximize2 size={14} /> Expandir
        </button>
        <button className="tool" onClick={() => dispatch({ type: 'collapseAll' })} title="Recolher para a visão geral">
          <Minimize2 size={14} /> Recolher
        </button>
        <button className={`tool ${state.showContrasts ? 'on' : ''}`} onClick={() => dispatch({ type: 'contrasts', on: !state.showContrasts })}
          title="Mostrar 'não confundir' ao focar um serviço">
          <span className="neq-ico">≠</span> Contrastes
        </button>
      </div>
    </header>
  )
}

// ── Controles de zoom ──────────────────────────────────────────────────
export function ZoomControls() {
  const rf = useReactFlow()
  const { state, dispatch } = useNav()
  return (
    <div className={`zoom-ctl ${state.selected ? "with-panel" : ""}`} style={{ right: state.selected ? PANEL_W + 24 : 16 }}>
      <button onClick={() => rf.zoomIn({ duration: 250 })} aria-label="Aproximar"><Plus size={15} /></button>
      <button onClick={() => rf.zoomOut({ duration: 250 })} aria-label="Afastar"><Minus size={15} /></button>
      <button onClick={() => dispatch({ type: 'fit' })} aria-label="Centralizar mapa" title="Centralizar"><Focus size={15} /></button>
    </div>
  )
}

// ── Legenda + filtros por grupo ────────────────────────────────────────
export function Legend() {
  const { activeModule, index } = useModule()
  const { state, dispatch } = useNav()
  const [open, setOpen] = useState(true)
  // recolhe a legenda quando o usuário começa a explorar (libera o mapa)
  const exploring = Boolean(state.selected)
  useEffect(() => {
    if (exploring) setOpen(false)
  }, [exploring])
  return (
    <div className={`legend ${open ? '' : 'closed'}`}>
      <button className="legend-head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <Layers size={14} /> Grupos e conexões
        <ChevronRight size={14} className="legend-caret" />
      </button>
      {open && (
        <>
          <div className="legend-groups">
            {activeModule.groups.map((g) => {
              const hidden = state.hiddenGroups.has(g.id)
              const count = (index.children.get(g.id) ?? []).length
              return (
                <button key={g.id} className={`gchip ${hidden ? 'off' : ''}`} style={{ '--c': g.color } as CSSProperties}
                  onClick={() => dispatch({ type: 'toggleGroup', id: g.id })} title={hidden ? 'Mostrar grupo' : 'Ocultar grupo'}>
                  <span className="gdot" />
                  <span className="gname">{g.short}</span>
                  <span className="gcount">{count}</span>
                  {hidden ? <EyeOff size={12} /> : <Eye size={12} className="geye" />}
                </button>
              )
            })}
          </div>
          <div className="legend-lines">
            <div><svg width="30" height="8"><line x1="0" y1="4" x2="30" y2="4" stroke="#94A3B8" strokeOpacity=".6" /></svg>hierarquia</div>
            <div><svg width="30" height="8"><path d="M0 6 Q15 -2 30 6" fill="none" stroke={VERB_STYLE.uses.color} strokeWidth="1.6" /></svg>relação</div>
            <div><svg width="30" height="8"><line x1="0" y1="4" x2="30" y2="4" stroke={VERB_STYLE.uses.color} strokeDasharray="1 5" strokeWidth="2" /></svg>relações agrupadas</div>
            <div><svg width="30" height="8"><line x1="0" y1="4" x2="30" y2="4" stroke={VERB_STYLE.contrast.color} strokeDasharray="3 5" strokeWidth="1.6" /></svg>não confundir</div>
            <div className="legend-marks">
              <span className="mark lab done" /> lab realizado
              <span className="mark lab studied" /> estudado
              <span className="mark depth">!</span> aprofundar
            </div>
          </div>
        </>
      )}
    </div>
  )
}

// ── Popover de conexão ────────────────────────────────────────────────
export function EdgePopover() {
  const { activeModule, index } = useModule()
  const { state, dispatch } = useNav()
  const info = state.edgeInfo
  const rels = useMemo(() => (info ? activeModule.relations.filter((r) => info.ids.includes(r.id)) : []), [info, activeModule])
  if (!info) return null
  const x = Math.min(info.x + 12, window.innerWidth - 380)
  const y = Math.min(info.y + 12, window.innerHeight - 60 - rels.length * 110)
  return (
    <motion.div className="edge-pop" style={{ left: x, top: Math.max(70, y) }} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} role="dialog" aria-label="Relação">
      <button className="icon-btn edge-pop-x" onClick={() => dispatch({ type: 'edgeInfo', info: null })} aria-label="Fechar">
        <X size={14} />
      </button>
      {rels.map((r) => {
        const s = index.byId.get(r.source)!
        const t = index.byId.get(r.target)!
        const vs = VERB_STYLE[r.verb]
        return (
          <div key={r.id} className="edge-rel">
            <div className="edge-rel-line">
              <button onClick={() => dispatch({ type: 'select', id: s.id })}>
                <KIcon icon={s.icon} size={isTile(s.icon) ? 22 : 16} color={index.groupOf.get(s.id)?.color} /> {s.label}
              </button>
              <span className="edge-verb" style={{ color: vs.color, borderColor: vs.color }}>{r.label}</span>
              <button onClick={() => dispatch({ type: 'select', id: t.id })}>
                <KIcon icon={t.icon} size={isTile(t.icon) ? 22 : 16} color={index.groupOf.get(t.id)?.color} /> {t.label}
              </button>
            </div>
            <p>{r.explain}</p>
          </div>
        )
      })}
    </motion.div>
  )
}

// ── Busca (⌘K) ─────────────────────────────────────────────────────────
export function CommandPalette() {
  const { activeModule, index } = useModule()
  const { state, dispatch } = useNav()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest?.('input, textarea')
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault()
        dispatch({ type: 'palette', open: !state.palette })
      } else if (e.key === 'Escape' && !typing) {
        if (state.diagram) dispatch({ type: 'diagram', key: null })
        else if (state.edgeInfo) dispatch({ type: 'edgeInfo', info: null })
        else if (state.selected) dispatch({ type: 'back' })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [state.palette, state.diagram, state.edgeInfo, state.selected, dispatch])

  return (
    <Command.Dialog open={state.palette} onOpenChange={(o) => dispatch({ type: 'palette', open: o })} label="Buscar conhecimento" className="cmdk"
      overlayClassName="cmdk-overlay" contentClassName="cmdk-content">
      <div className="cmdk-input-wrap">
        <Search size={16} />
        <Command.Input placeholder={SEARCH_HINT[activeModule.area.id] ?? 'Buscar neste módulo…'} autoFocus />
        <kbd>esc</kbd>
      </div>
      <Command.List>
        <Command.Empty>Nada encontrado neste universo.</Command.Empty>
        {activeModule.groups.map((g) => (
          <Command.Group key={g.id} heading={g.label}>
            {activeModule.nodes
              .filter((n) => index.groupOf.get(n.id)?.id === g.id)
              .map((n) => (
                <Command.Item key={n.id} value={`${n.label} ${n.summary} ${n.mono ?? ''}`} onSelect={() => {
                  dispatch({ type: 'palette', open: false })
                  dispatch({ type: 'select', id: n.id })
                }}>
                  <span className={`cmdk-ico ${isTile(n.icon) ? 'tile' : ''}`}>
                    <KIcon icon={n.icon} size={isTile(n.icon) ? 22 : 15} color={g.color} />
                  </span>
                  <span className="cmdk-label">{n.label}</span>
                  <span className="cmdk-sum">{n.summary}</span>
                  <span className="cmdk-kind">{LEVEL_NAME[n.kind]}</span>
                </Command.Item>
              ))}
          </Command.Group>
        ))}
      </Command.List>
    </Command.Dialog>
  )
}

// ── Diagrama ampliado ──────────────────────────────────────────────────
export function DiagramModal() {
  const { activeModule } = useModule()
  const { state, dispatch } = useNav()
  const d = state.diagram ? DIAGRAMS[state.diagram] : undefined
  const c = state.selected ? activeModule.content[state.selected] : undefined
  return (
    <AnimatePresence>
      {d && (
        <motion.div className="modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={() => dispatch({ type: 'diagram', key: null })}>
          <motion.div className="modal" role="dialog" aria-label={d.title} initial={{ scale: 0.96, y: 10 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.96, y: 10 }}
            onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2>{d.title}</h2>
              <button className="icon-btn" onClick={() => dispatch({ type: 'diagram', key: null })} aria-label="Voltar ao mapa">
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <div className="modal-diagram">
                <d.C />
              </div>
              {c?.steps && c.diagram === state.diagram && (
                <ol className="steps big">
                  {c.steps.map((s, i) => (
                    <li key={s}>
                      <span className="step-n">{i + 1}</span>
                      <span>{s}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// ── Dica inicial ───────────────────────────────────────────────────────
export function Hint() {
  const { state } = useNav()
  const [gone, setGone] = useState(false)
  useEffect(() => {
    if (state.selected || state.expanded.size > 1) setGone(true)
  }, [state.selected, state.expanded])
  return (
    <AnimatePresence>
      {!gone && (
        <motion.div className="hint" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, transition: { delay: 1.2 } }} exit={{ opacity: 0, y: 10 }}>
          <span className="hint-dot" /> Clique em um grupo para expandir · arraste para navegar · role para zoom
        </motion.div>
      )}
    </AnimatePresence>
  )
}
