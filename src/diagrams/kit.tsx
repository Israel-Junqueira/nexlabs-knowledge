/**
 * Mini-kit para diagramas técnicos animados em SVG.
 * Coordenadas no viewBox (largura padrão 560). Ícones oficiais via <image>.
 */
import { useId, type ReactNode } from 'react'
import { KIcon, isTile, officialUrl } from '../icons'

export const C = {
  teal: '#2DD4BF',
  violet: '#A78BFA',
  orange: '#FB923C',
  pink: '#F472B6',
  sky: '#7DD3FC',
  amber: '#FBBF24',
  red: '#F87171',
  green: '#4ADE80',
  muted: '#7F90AD',
  line: 'rgba(148,163,184,.35)',
  ink: '#DCE6F5',
}

export function Diagram({ h = 300, children, label }: { h?: number; children: ReactNode; label: string }) {
  return (
    <svg viewBox={`0 0 560 ${h}`} className="block h-auto w-full" role="img" aria-label={label}>
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M0 1 L9 5 L0 9 z" fill="context-stroke" />
        </marker>
        <filter id="soft-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {children}
    </svg>
  )
}

/** Nó do diagrama centrado em (x, y). */
export function DNode({
  x, y, icon, label, sub, size = 40, tone = C.sky, labelPos = 'bottom', highlight,
}: {
  x: number; y: number; icon: string; label?: string; sub?: string; size?: number; tone?: string
  labelPos?: 'bottom' | 'top' | 'right' | 'left'; highlight?: boolean
}) {
  const url = officialUrl(icon)
  const tile = isTile(icon)
  const half = size / 2
  const lx = labelPos === 'right' ? x + half + 10 : labelPos === 'left' ? x - half - 10 : x
  const ly = labelPos === 'top' ? y - half - 12 : labelPos === 'bottom' ? y + half + 15 : y + 4
  const anchor = labelPos === 'right' ? 'start' : labelPos === 'left' ? 'end' : 'middle'
  return (
    <g>
      {highlight && <circle cx={x} cy={y} r={half + 10} fill={tone} opacity={0.12} filter="url(#soft-glow)" />}
      {tile && url ? (
        <g>
          <rect x={x - half - 1} y={y - half - 1} width={size + 2} height={size + 2} rx={size * 0.2} fill="none" stroke={tone} strokeOpacity={0.35} />
          <clipPath id={`clip-${x}-${y}`}>
            <rect x={x - half} y={y - half} width={size} height={size} rx={size * 0.18} />
          </clipPath>
          <image href={url} x={x - half} y={y - half} width={size} height={size} clipPath={`url(#clip-${x}-${y})`} />
        </g>
      ) : (
        <g>
          <circle cx={x} cy={y} r={half + 4} fill="#0E1830" stroke={tone} strokeOpacity={0.55} />
          {url ? (
            <image href={url} x={x - half * 0.68} y={y - half * 0.68} width={size * 0.68} height={size * 0.68} />
          ) : (
            <g transform={`translate(${x - half * 0.6} ${y - half * 0.6})`} style={{ color: tone }}>
              <KIcon icon={icon} size={size * 0.6} color={tone} />
            </g>
          )}
        </g>
      )}
      {label && (
        <text x={lx} y={ly} textAnchor={anchor} fontSize={11.5} fontWeight={600} fill={C.ink}>
          {label}
        </text>
      )}
      {sub && (
        <text x={lx} y={labelPos === 'top' ? ly - 13 : ly + 13} textAnchor={anchor} fontSize={10} fill={C.muted}>
          {sub}
        </text>
      )}
    </g>
  )
}

/** Contêiner (Region, AZ, datacenter, rede da operadora…). */
export function Zone({
  x, y, w, h, label, color = C.teal, dashed, icon, fill = 0.05,
}: { x: number; y: number; w: number; h: number; label?: string; color?: string; dashed?: boolean; icon?: string; fill?: number }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={12} fill={color} fillOpacity={fill} stroke={color} strokeOpacity={0.55}
        strokeDasharray={dashed ? '5 4' : undefined} />
      {icon && (
        <g transform={`translate(${x + 10} ${y + 8})`}>
          <KIcon icon={icon} size={16} color={color} />
        </g>
      )}
      {label && (
        <text x={x + (icon ? 32 : 12)} y={y + 20} fontSize={11} fontWeight={600} fill={color} letterSpacing={0.2}>
          {label}
        </text>
      )}
    </g>
  )
}

/** Conexão com partículas de tráfego. */
export function Flow({
  d, color = C.sky, flow = true, dur = 2.6, dashed, width = 1.6, particles = 2, arrow, opacity = 0.75, reverse, delay = 0,
}: {
  d: string; color?: string; flow?: boolean; dur?: number; dashed?: boolean | string; width?: number; particles?: number
  arrow?: boolean; opacity?: number; reverse?: boolean; delay?: number
}) {
  const id = 'p' + useId().replace(/[^a-zA-Z0-9_-]/g, '')
  return (
    <g>
      <path id={id} d={d} fill="none" stroke={color} strokeOpacity={opacity} strokeWidth={width}
        strokeDasharray={typeof dashed === 'string' ? dashed : dashed ? '4 4' : undefined} markerEnd={arrow ? 'url(#arrow)' : undefined}
        strokeLinecap="round" />
      {flow &&
        Array.from({ length: particles }).map((_, i) => (
          <circle key={i} r={2.6} fill={color} filter="url(#soft-glow)" opacity={0}>
            <set attributeName="opacity" to="1" begin={`${delay + (i * dur) / particles}s`} />
            <animateMotion dur={`${dur}s`} repeatCount="indefinite" begin={`${delay + (i * dur) / particles}s`}
              keyPoints={reverse ? '1;0' : '0;1'} keyTimes="0;1" calcMode="linear">
              <mpath href={`#${id}`} />
            </animateMotion>
          </circle>
        ))}
    </g>
  )
}

/** Pílula de rótulo. */
export function Pill({ x, y, text, color = C.sky, mono }: { x: number; y: number; text: string; color?: string; mono?: boolean }) {
  const w = text.length * (mono ? 6.4 : 5.9) + 16
  return (
    <g>
      <rect x={x - w / 2} y={y - 10} width={w} height={20} rx={10} fill="#0A1222" stroke={color} strokeOpacity={0.5} />
      <text x={x} y={y + 3.6} textAnchor="middle" fontSize={10} fontWeight={600} fill={color}
        fontFamily={mono ? 'Geist Mono, ui-monospace, monospace' : undefined}>
        {text}
      </text>
    </g>
  )
}

/** Número de passo. */
export function Step({ x, y, n, color = C.sky }: { x: number; y: number; n: number; color?: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r={9} fill="#0A1222" stroke={color} />
      <text x={x} y={y + 3.5} textAnchor="middle" fontSize={10} fontWeight={700} fill={color}>
        {n}
      </text>
    </g>
  )
}

export const L = (x1: number, y1: number, x2: number, y2: number) => `M${x1} ${y1} L${x2} ${y2}`
export const Q = (x1: number, y1: number, cx: number, cy: number, x2: number, y2: number) => `M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}`
