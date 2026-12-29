import { BaseEdge, EdgeLabelRenderer, type EdgeProps } from '@xyflow/react'
import { memo, type CSSProperties } from 'react'
import type { KRelation, RelationVerb } from '../domain/types'
import { useDispatch } from '../state/store'
import type { Emphasis } from './nodes'

export const VERB_STYLE: Record<RelationVerb, { color: string; dash?: string; name: string }> = {
  contains: { color: '#5EEAD4', name: 'contém' },
  uses: { color: '#7DD3FC', name: 'utiliza' },
  connects: { color: '#7DD3FC', name: 'conecta' },
  routes: { color: '#A5B4FC', name: 'encaminha' },
  origin: { color: '#86EFAC', name: 'origem' },
  accelerates: { color: '#86EFAC', name: 'acelera' },
  'runs-in': { color: '#FDBA74', name: 'executa' },
  manages: { color: '#F9A8D4', name: 'gerencia' },
  protects: { color: '#FCD34D', name: 'protege' },
  'part-of': { color: '#5EEAD4', dash: '2 6', name: 'faz parte' },
  alternative: { color: '#C4B5FD', dash: '6 5', name: 'alternativa' },
  contrast: { color: '#FBBF24', dash: '3 5', name: 'não confundir' },
  'serves-as': { color: '#67E8F9', name: 'serve como' },
  'points-to': { color: '#A5B4FC', dash: '10 4', name: 'aponta para' },
  'evolved-from': { color: '#D8B4FE', dash: '8 4', name: 'evoluiu de' },
}

export interface TreeEdgeData extends Record<string, unknown> {
  color: string
  emphasis: Emphasis
}

export const TreeEdge = memo(({ id, sourceX, sourceY, targetX, targetY, data }: EdgeProps) => {
  const d = data as TreeEdgeData
  const op = d.emphasis === 'focus' ? 0.85 : d.emphasis === 'related' ? 0.6 : d.emphasis === 'dim' ? 0.06 : d.emphasis === 'soft' ? 0.16 : 0.32
  return (
    <BaseEdge
      id={id}
      path={`M${sourceX} ${sourceY} L${targetX} ${targetY}`}
      style={{ stroke: d.color, strokeOpacity: op, strokeWidth: d.emphasis === 'focus' ? 1.8 : 1.15, transition: 'stroke-opacity .35s' }}
    />
  )
})

export interface RelEdgeData extends Record<string, unknown> {
  rels: KRelation[]
  aggregated: boolean
  active: boolean
  dim: boolean
  soft: boolean
}

export const RelationEdge = memo(({ id, sourceX, sourceY, targetX, targetY, data }: EdgeProps) => {
  const d = data as RelEdgeData
  const dispatch = useDispatch()
  const first = d.rels[0]
  const style = VERB_STYLE[d.aggregated ? 'connects' : first.verb]
  const dx = targetX - sourceX
  const dy = targetY - sourceY
  const len = Math.hypot(dx, dy) || 1
  const bend = Math.min(160, len * 0.22) * (first.verb === 'contrast' ? -1 : 1)
  const cx = (sourceX + targetX) / 2 + (-dy / len) * bend
  const cy = (sourceY + targetY) / 2 + (dx / len) * bend
  const path = `M${sourceX} ${sourceY} Q${cx} ${cy} ${targetX} ${targetY}`
  const mx = 0.25 * sourceX + 0.5 * cx + 0.25 * targetX
  const my = 0.25 * sourceY + 0.5 * cy + 0.25 * targetY
  const flow = d.rels.some((r) => r.flow)
  const op = d.active ? 0.95 : d.dim ? 0.05 : d.soft ? 0.12 : d.aggregated ? 0.28 : 0.4
  const label = d.aggregated ? `${d.rels.length} ${d.rels.length > 1 ? 'relações' : 'relação'}` : first.label
  const dur = Math.max(1.6, len / 220)

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        interactionWidth={18}
        style={{
          stroke: style.color,
          strokeOpacity: op,
          strokeWidth: d.active ? 2 : d.aggregated ? 1.2 + Math.min(d.rels.length, 4) * 0.35 : 1.3,
          strokeDasharray: style.dash ?? (d.aggregated ? '1 5' : undefined),
          transition: 'stroke-opacity .35s',
          cursor: 'pointer',
        }}
      />
      {flow && d.active && (
        <g pointerEvents="none">
          {[0, 1, 2].map((i) => (
            <circle key={i} r={3} fill={style.color} className="flow-dot">
              <animateMotion dur={`${dur}s`} begin={`${(i * dur) / 3}s`} repeatCount="indefinite" path={path} />
            </circle>
          ))}
        </g>
      )}
      {flow && !d.active && !d.dim && !d.soft && !d.aggregated && (
        <path d={path} fill="none" stroke={style.color} strokeOpacity={0.5} strokeWidth={1.4} className="edge-dash-flow" pointerEvents="none" />
      )}
      {d.active && (
        <EdgeLabelRenderer>
          <button
            className="edge-label nodrag nopan"
            style={{ transform: `translate(-50%,-50%) translate(${mx}px,${my}px)`, '--c': style.color } as CSSProperties}
            onClick={(e) => dispatch({ type: 'edgeInfo', info: { ids: d.rels.map((r) => r.id), x: e.clientX, y: e.clientY } })}
          >
            {label}
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  )
})

export const edgeTypes = { tree: TreeEdge, relation: RelationEdge }
