import {
  Background, BackgroundVariant, MiniMap, ReactFlow, useReactFlow, type Edge, type Node, type NodeChange,
} from '@xyflow/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { KRelation } from '../domain/types'
import { useModule } from '../state/module'
import { useNav } from '../state/store'
import { edgeTypes, type RelEdgeData, type TreeEdgeData } from './edges'
import { radialLayout } from './layout'
import { nodeTypes, type Emphasis, type KNodeData } from './nodes'
import { useTween } from './useTween'

const ROOT_COLOR = '#7DD3FC'
export const PANEL_W = 440

const typeOf = (kind: string) => (kind === 'detail' ? 'concept' : kind === 'group' ? 'cluster' : kind)
const MAX_ZOOM: Record<string, number> = { root: 0.85, group: 0.95, service: 1.1, concept: 1.25, detail: 1.35 }

export function KnowledgeGraph() {
  const { state, dispatch } = useNav()
  const { activeModule, index } = useModule()
  const ROOT = activeModule.rootId
  const rf = useReactFlow()
  const wrap = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  // Nós controlados: guardamos as medidas para o React Flow não "perder" o tamanho (e o nodeOrigin) a cada render.
  const sizes = useRef(new Map<string, { width: number; height: number }>())
  const [sizeTick, setSizeTick] = useState(0)
  const onNodesChange = useCallback((changes: NodeChange[]) => {
    let changed = false
    for (const c of changes) {
      if (c.type === 'dimensions' && c.dimensions) {
        const prev = sizes.current.get(c.id)
        if (!prev || prev.width !== c.dimensions.width || prev.height !== c.dimensions.height) {
          sizes.current.set(c.id, c.dimensions)
          changed = true
        }
      }
    }
    if (changed) setSizeTick((t) => t + 1)
  }, [])

  // ── Visibilidade e layout ───────────────────────────────────────────
  const visibleChildren = useCallback(
    (id: string) =>
      state.expanded.has(id)
        ? (index.children.get(id) ?? []).filter((c) => !state.hiddenGroups.has(c))
        : [],
    [state.expanded, state.hiddenGroups, index],
  )
  const target = useMemo(() => radialLayout(ROOT, visibleChildren), [ROOT, visibleChildren])
  const parentOf = useCallback((id: string) => index.byId.get(id)?.parent, [])
  const pos = useTween(target, parentOf)

  /** Representante visível de um nó (ele mesmo ou o ancestral visível mais próximo). */
  const rep = useCallback(
    (id: string): string | undefined => {
      let cur: string | undefined = id
      while (cur && !target.has(cur)) cur = index.byId.get(cur)?.parent
      return cur === ROOT && id !== ROOT ? undefined : cur
    },
    [target],
  )

  const focus = state.hovered ?? state.selected
  const hoverMode = Boolean(state.hovered)

  // ── Relações visíveis (com agregação quando um lado está recolhido) ──
  const relEdges = useMemo(() => {
    const map = new Map<string, { s: string; t: string; rels: KRelation[]; aggregated: boolean }>()
    for (const r of activeModule.relations) {
      const s = rep(r.source)
      const t = rep(r.target)
      if (!s || !t || s === t) continue
      const aggregated = s !== r.source || t !== r.target
      if (r.verb === 'contrast') {
        if (aggregated || !state.showContrasts) continue
        if (focus !== r.source && focus !== r.target) continue
      }
      const key = aggregated ? `agg:${[s, t].sort().join('~')}` : `rel:${r.id}`
      const e = map.get(key)
      if (e) e.rels.push(r)
      else map.set(key, { s, t, rels: [r], aggregated })
    }
    return map
  }, [rep, focus, state.showContrasts])

  // ── Conjunto relacionado ao foco ───────────────────────────────────
  const related = useMemo(() => {
    const set = new Set<string>()
    if (!focus || !target.has(focus)) return set
    set.add(focus)
    for (const a of index.ancestors(focus)) set.add(a)
    for (const c of visibleChildren(focus)) set.add(c)
    for (const e of relEdges.values()) {
      if (e.s === focus) set.add(e.t)
      if (e.t === focus) set.add(e.s)
    }
    return set
  }, [focus, target, visibleChildren, relEdges])

  const emphasisOf = useCallback(
    (id: string): Emphasis => {
      if (!focus || !target.has(focus)) return 'normal'
      if (id === focus) return 'focus'
      if (related.has(id)) return 'related'
      return hoverMode ? 'dim' : 'soft'
    },
    [focus, related, hoverMode, target],
  )

  // ── Dados dos nós (estáveis entre quadros da animação) ─────────────
  const dataMap = useMemo(() => {
    const m = new Map<string, KNodeData>()
    for (const id of target.keys()) {
      const k = index.byId.get(id)!
      const g = index.groupOf.get(id)
      const kids = index.children.get(id) ?? []
      m.set(id, {
        k,
        color: g?.color ?? ROOT_COLOR,
        emphasis: emphasisOf(id),
        selected: state.selected === id,
        hovered: state.hovered === id,
        expanded: state.expanded.has(id),
        childCount: kids.length,
        mastery: state.progress[id],
        groupLabel: g?.short,
        groupIcons: k.kind === 'group' ? kids.map((c) => index.byId.get(c)!.icon).slice(0, 5) : undefined,
      })
    }
    return m
  }, [target, emphasisOf, state.selected, state.hovered, state.expanded, state.progress])

  // ── Decoração: anéis e nebulosas ───────────────────────────────────
  const radii = useMemo(() => {
    const byDepth = new Map<number, number[]>()
    for (const p of target.values()) {
      if (!p.depth) continue
      const arr = byDepth.get(p.depth) ?? []
      arr.push(Math.hypot(p.x, p.y))
      byDepth.set(p.depth, arr)
    }
    return [...byDepth.values()].map((a) => Math.round(a.reduce((s, v) => s + v, 0) / a.length))
  }, [target])

  const nodes: Node[] = useMemo(() => {
    const out: Node[] = [
      { id: '__rings', type: 'rings', position: { x: 0, y: 0 }, data: { radii }, measured: sizes.current.get('__rings'), selectable: false, draggable: false, focusable: false, zIndex: -2, className: 'deco' },
    ]
    for (const g of activeModule.groups) {
      if (!target.has(g.id)) continue
      const members = [...target.keys()].filter((id) => index.groupOf.get(id)?.id === g.id)
      const pts = members.map((id) => pos.get(id)!).filter(Boolean)
      if (!pts.length) continue
      const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length
      const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length
      const r = Math.max(190, ...pts.map((p) => Math.hypot(p.x - cx, p.y - cy) + 150))
      out.push({ id: `__nebula-${g.id}`, type: 'nebula', position: { x: cx, y: cy }, data: { color: g.color, r }, measured: sizes.current.get(`__nebula-${g.id}`), selectable: false, draggable: false, focusable: false, zIndex: -1, className: 'deco' })
    }
    for (const [id, p] of pos) {
      const data = dataMap.get(id)
      if (!data) continue
      out.push({
        id,
        type: typeOf(data.k.kind),
        position: p,
        data,
        measured: sizes.current.get(id),
        draggable: false,
        zIndex: data.hovered ? 1000 : data.selected ? 900 : 10 - (target.get(id)?.depth ?? 0),
      })
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos, dataMap, radii, target, sizeTick])

  // ── Arestas ─────────────────────────────────────────────────────────
  const edges: Edge[] = useMemo(() => {
    const out: Edge[] = []
    for (const id of target.keys()) {
      const parent = index.byId.get(id)?.parent
      if (!parent || !target.has(parent)) continue
      const color = index.groupOf.get(id)?.color ?? ROOT_COLOR
      let emphasis: Emphasis = 'normal'
      if (focus && target.has(focus)) {
        if (id === focus || parent === focus) emphasis = 'focus'
        else if (related.has(id) && related.has(parent)) emphasis = 'related'
        else emphasis = hoverMode ? 'dim' : 'soft'
      }
      out.push({ id: `t:${parent}>${id}`, source: parent, target: id, type: 'tree', data: { color, emphasis } satisfies TreeEdgeData, selectable: false, focusable: false })
    }
    for (const [key, e] of relEdges) {
      const active = Boolean(focus && (e.s === focus || e.t === focus))
      out.push({
        id: key,
        source: e.s,
        target: e.t,
        type: 'relation',
        zIndex: active ? 5 : 0,
        data: { rels: e.rels, aggregated: e.aggregated, active, dim: Boolean(focus && hoverMode && !active), soft: Boolean(focus && !hoverMode && !active) || (!focus && target.size > 40) } satisfies RelEdgeData,
      })
    }
    return out
  }, [target, relEdges, focus, related, hoverMode])

  // ── Câmera ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!ready || !wrap.current) return
    const W = wrap.current.clientWidth
    const H = wrap.current.clientHeight
    const panel = state.selected ? Math.min(PANEL_W, W * 0.5) : 0
    const ids =
      state.camera.mode === 'fit' || !state.selected
        ? [...target.keys()]
        : (() => {
            const s = state.selected!
            const kids = visibleChildren(s)
            const parent = index.byId.get(s)?.parent
            const base = kids.length ? [s, ...kids] : [s, ...(parent && target.has(parent) && parent !== ROOT ? [parent] : [])]
            // tecnologias: enquadra também os parceiros de relação
            if (index.byId.get(s)?.kind === 'service')
              for (const r of index.relationsOf(s)) if (r.verb !== 'contrast') base.push(r.source === s ? r.target : r.source)
            return base
          })()
    const pts = ids.map((id) => target.get(id)).filter(Boolean) as { x: number; y: number }[]
    if (!pts.length) return
    const pad = 130
    const minX = Math.min(...pts.map((p) => p.x)) - pad
    const maxX = Math.max(...pts.map((p) => p.x)) + pad
    const minY = Math.min(...pts.map((p) => p.y)) - pad
    const maxY = Math.max(...pts.map((p) => p.y)) + pad
    const availW = W - panel - 40
    const kind = state.selected ? index.byId.get(state.selected)!.kind : 'root'
    const cap = state.camera.mode === 'fit' || !state.selected ? 1 : MAX_ZOOM[kind]
    const zoom = Math.max(0.28, Math.min(cap, availW / (maxX - minX), (H - 40) / (maxY - minY)))
    const cx = (minX + maxX) / 2 + panel / 2 / zoom
    const cy = (minY + maxY) / 2
    rf.setCenter(cx, cy, { zoom, duration: state.camera.tick === 0 ? 0 : 900 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.camera.tick, ready])

  return (
    <div ref={wrap} className="graph-wrap">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodeOrigin={[0.5, 0.5]}
        onInit={() => setReady(true)}
        onNodesChange={onNodesChange}
        minZoom={0.15}
        maxZoom={2.4}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        zoomOnDoubleClick={false}
        proOptions={{ hideAttribution: true }}
        onNodeClick={(_, n) => {
          if (n.id.startsWith('__')) return
          dispatch({ type: 'select', id: n.id })
        }}
        onNodeMouseEnter={(_, n) => !n.id.startsWith('__') && dispatch({ type: 'hover', id: n.id })}
        onNodeMouseLeave={() => dispatch({ type: 'hover', id: null })}
        onEdgeClick={(e, edge) => {
          const d = edge.data as RelEdgeData | undefined
          if (d?.rels) dispatch({ type: 'edgeInfo', info: { ids: d.rels.map((r) => r.id), x: e.clientX, y: e.clientY } })
        }}
        onPaneClick={() => dispatch({ type: 'edgeInfo', info: null })}
      >
        <Background variant={BackgroundVariant.Dots} gap={34} size={1.1} color="rgba(148,163,184,.14)" />
        {!state.selected && (
        <MiniMap
          pannable
          zoomable
          className="minimap"
          nodeColor={(n) => (n.id.startsWith('__') ? 'transparent' : ((n.data as KNodeData).color ?? '#7DD3FC'))}
          nodeStrokeWidth={0}
          nodeBorderRadius={20}
          maskColor="rgba(4,8,18,.72)"
          bgColor="#09111F"
        />
        )}
      </ReactFlow>
    </div>
  )
}
