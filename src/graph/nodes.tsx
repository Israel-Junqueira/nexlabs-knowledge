import { Handle, Position, type NodeProps } from '@xyflow/react'
import { AnimatePresence, motion } from 'framer-motion'
import { FlaskConical, Minus, Plus } from 'lucide-react'
import { memo, type CSSProperties, type MouseEvent } from 'react'
import type { KNode } from '../domain/types'
import { KIcon, isTile } from '../icons'
import { useDispatch, type Mastery } from '../state/store'
import { useModule } from '../state/module'

export type Emphasis = 'focus' | 'related' | 'normal' | 'soft' | 'dim'

export interface KNodeData extends Record<string, unknown> {
  k: KNode
  color: string
  emphasis: Emphasis
  selected: boolean
  hovered: boolean
  expanded: boolean
  childCount: number
  mastery?: Mastery
  groupIcons?: string[]
  groupLabel?: string
}

const KIND_LABEL: Record<KNode['kind'], string> = {
  root: 'Módulo',
  group: 'Grupo',
  service: 'Tecnologia',
  concept: 'Conceito',
  detail: 'Detalhamento',
}

/** Handle invisível no centro: as arestas ligam centro a centro. */
const CenterHandles = () => (
  <>
    <Handle type="source" position={Position.Top} className="center-handle" isConnectable={false} />
    <Handle type="target" position={Position.Top} className="center-handle" isConnectable={false} />
  </>
)

const emphasisStyle = (e: Emphasis): CSSProperties => ({
  opacity: e === 'dim' ? 0.18 : e === 'soft' ? 0.55 : 1,
  filter: e === 'dim' ? 'saturate(.4)' : undefined,
  transition: 'opacity .35s ease, filter .35s ease',
})

function ExpandBadge({ d }: { d: KNodeData }) {
  const dispatch = useDispatch()
  if (!d.childCount) return null
  const onClick = (e: MouseEvent) => {
    e.stopPropagation()
    dispatch({ type: 'toggleExpand', id: d.k.id })
  }
  return (
    <button
      className="expand-badge nodrag nopan"
      style={{ '--c': d.color } as CSSProperties}
      onClick={onClick}
      aria-label={d.expanded ? `Recolher ${d.k.label}` : `Expandir ${d.k.label}`}
      title={d.expanded ? 'Recolher' : `Expandir ${d.childCount} conceitos`}
    >
      {d.expanded ? <Minus size={11} strokeWidth={2.5} /> : (
        <>
          <Plus size={10} strokeWidth={2.5} />
          <span>{d.childCount}</span>
        </>
      )}
    </button>
  )
}

function Tooltip({ d }: { d: KNodeData }) {
  return (
    <AnimatePresence>
      {d.hovered && !d.selected && (
        <motion.div
          className="node-tooltip"
          initial={{ opacity: 0, y: -4, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.97 }}
          transition={{ duration: 0.16 }}
        >
          <div className="tt-kind" style={{ color: d.color }}>
            {KIND_LABEL[d.k.kind]}
            {d.groupLabel && d.k.kind !== 'group' && d.k.kind !== 'root' ? ` · ${d.groupLabel}` : ''}
          </div>
          <div className="tt-summary">{d.k.summary}</div>
          <div className="tt-hint">{d.childCount ? 'Clique para expandir e explorar' : 'Clique para ver o detalhamento'}</div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Marks({ d }: { d: KNodeData }) {
  return (
    <div className="marks">
      {d.k.lab && (
        <span className={`mark lab ${d.k.lab}`} title={d.k.lab === 'done' ? 'Laboratório realizado' : 'Estudado na prática'}>
          <FlaskConical size={10} strokeWidth={2.2} />
        </span>
      )}
      {d.k.needsDepth && <span className="mark depth" title="Precisa de aprofundamento">!</span>}
    </div>
  )
}

const pop = {
  initial: { scale: 0.3, opacity: 0 },
  animate: { scale: 1, opacity: 1 },
  transition: { type: 'spring' as const, stiffness: 260, damping: 22 },
}

export const RootNode = memo(({ data }: NodeProps) => {
  const d = data as KNodeData
  const { activeModule, entry } = useModule()
  const number = entry.key.replace(/^\D+/, '').padStart(2, '0')
  return (
    <motion.div {...pop} className={`root-node ${d.selected ? 'is-selected' : ''}`} style={emphasisStyle(d.emphasis)}>
      <CenterHandles />
      <div className="root-orbit o1" />
      <div className="root-orbit o2" />
      <div className="root-core">
        <div className="root-logo">
          <KIcon icon={activeModule.area.icon} size={44} />
        </div>
        <div className="root-title">{d.k.label}</div>
        <div className="root-cap">{`${activeModule.area.label} · Módulo ${number}`}</div>
      </div>
      <Tooltip d={d} />
    </motion.div>
  )
})

export const GroupNode = memo(({ data }: NodeProps) => {
  const d = data as KNodeData
  return (
    <motion.div {...pop} className={`group-node ${d.selected ? 'is-selected' : ''} ${d.emphasis}`}
      style={{ ...emphasisStyle(d.emphasis), '--c': d.color } as CSSProperties}>
      <CenterHandles />
      <div className="group-orb">
        <div className="group-ring" />
        <KIcon icon={d.k.icon} size={38} color={d.color} />
      </div>
      <div className="group-label">{d.k.label}</div>
      {d.groupIcons && !d.expanded && (
        <div className="group-icons">
          {d.groupIcons.map((i) => (
            <KIcon key={i} icon={i} size={18} />
          ))}
        </div>
      )}
      <ExpandBadge d={d} />
      <Tooltip d={d} />
    </motion.div>
  )
})

export const ServiceNode = memo(({ data }: NodeProps) => {
  const d = data as KNodeData
  const tile = isTile(d.k.icon)
  return (
    <motion.div {...pop} className={`service-node ${d.selected ? 'is-selected' : ''} ${d.emphasis}`}
      style={{ ...emphasisStyle(d.emphasis), '--c': d.color } as CSSProperties}>
      <CenterHandles />
      <div className={`service-tile ${tile ? '' : 'glyph'} ${d.mastery ?? ''}`}>
        <KIcon icon={d.k.icon} size={tile ? 54 : 30} color={d.color} />
        <Marks d={d} />
      </div>
      <div className="service-label">{d.k.label}</div>
      <ExpandBadge d={d} />
      <Tooltip d={d} />
    </motion.div>
  )
})

export const ConceptNode = memo(({ data }: NodeProps) => {
  const d = data as KNodeData
  const detail = d.k.kind === 'detail'
  return (
    <motion.div {...pop} className={`concept-node ${detail ? 'detail' : ''} ${d.selected ? 'is-selected' : ''} ${d.emphasis} ${d.mastery ?? ''}`}
      style={{ ...emphasisStyle(d.emphasis), '--c': d.color } as CSSProperties}>
      <CenterHandles />
      <span className={`concept-icon ${isTile(d.k.icon) ? 'tile' : ''}`}>
        <KIcon icon={d.k.icon} size={detail ? 14 : 16} color={d.color} />
      </span>
      <span className="concept-text">
        <span className="concept-label">{d.k.label}</span>
        {d.k.mono && <span className="concept-mono">{d.k.mono}</span>}
      </span>
      <Marks d={d} />
      <ExpandBadge d={d} />
      <Tooltip d={d} />
    </motion.div>
  )
})

/** Anéis orbitais concêntricos ao redor do núcleo. */
export const RingsNode = memo(({ data }: NodeProps) => {
  const { radii } = data as { radii: number[] }
  const max = Math.max(...radii, 400) + 60
  return (
    <svg width={max * 2} height={max * 2} viewBox={`${-max} ${-max} ${max * 2} ${max * 2}`} className="rings-svg">
      {radii.map((r, i) => (
        <circle key={r} r={r} fill="none" stroke="rgba(125,211,252,.10)" strokeWidth={1} strokeDasharray={i % 2 ? '2 10' : '1 6'} />
      ))}
      <circle r={120} fill="url(#core-glow)" />
      <defs>
        <radialGradient id="core-glow">
          <stop offset="0" stopColor="#3B82F6" stopOpacity=".22" />
          <stop offset="1" stopColor="#3B82F6" stopOpacity="0" />
        </radialGradient>
      </defs>
    </svg>
  )
})

/** Nebulosa de cor do grupo atrás da sua sub-árvore. */
export const NebulaNode = memo(({ data }: NodeProps) => {
  const { color, r } = data as { color: string; r: number }
  return (
    <div
      className="nebula"
      style={{ width: r * 2, height: r * 2, background: `radial-gradient(circle, ${color}22 0%, ${color}0d 40%, transparent 70%)` }}
    />
  )
})

export const nodeTypes = {
  root: RootNode,
  cluster: GroupNode,
  service: ServiceNode,
  concept: ConceptNode,
  rings: RingsNode,
  nebula: NebulaNode,
}
