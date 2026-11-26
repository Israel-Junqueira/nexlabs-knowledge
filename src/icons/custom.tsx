/**
 * Ilustrações vetoriais próprias para conceitos SEM ícone oficial AWS
 * (zonas, datacenters, cabos submarinos, anycast, túneis…). Traço = currentColor.
 */
import type { SVGProps } from 'react'

type P = SVGProps<SVGSVGElement> & { size?: number }
const base = (size = 24): SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
})

/** Availability Zone: perímetro tracejado com dois datacenters. */
export const AzGlyph = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <rect x="2.5" y="3.5" width="19" height="17" rx="3" strokeDasharray="2.6 2.2" />
    <rect x="6" y="8" width="5" height="9" rx="1" />
    <rect x="13" y="8" width="5" height="9" rx="1" />
    <path d="M7.5 10.5h2M7.5 13h2M14.5 10.5h2M14.5 13h2" />
  </svg>
)

/** Datacenter: racks com LEDs. */
export const DatacenterGlyph = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M3 20.5h18" />
    <rect x="4.5" y="4" width="6.5" height="16.5" rx="1" />
    <rect x="13" y="4" width="6.5" height="16.5" rx="1" />
    <path d="M6.5 7.5h2.5M6.5 10.5h2.5M6.5 13.5h2.5M15 7.5h2.5M15 10.5h2.5M15 13.5h2.5" />
    <circle cx="7.75" cy="17.2" r=".6" fill="currentColor" />
    <circle cx="16.25" cy="17.2" r=".6" fill="currentColor" />
  </svg>
)

/** Point of Presence: pino com ondas de entrada. */
export const PopGlyph = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <circle cx="12" cy="12" r="2.6" />
    <path d="M7.4 7.4a6.5 6.5 0 0 0 0 9.2M16.6 7.4a6.5 6.5 0 0 1 0 9.2" />
    <path d="M4.6 4.6a10.4 10.4 0 0 0 0 14.8M19.4 4.6a10.4 10.4 0 0 1 0 14.8" opacity=".55" />
  </svg>
)

/** Cabo submarino: ondas do mar com o cabo seguindo o leito. */
export const SubmarineGlyph = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M2 6c2 0 2-1.5 4-1.5S8 6 10 6s2-1.5 4-1.5S16 6 18 6s2-1.5 4-1.5" opacity=".6" />
    <path d="M2 17.5c3.5 0 4-4 8-4s4.5 4 8 4c1.5 0 2.5-.6 4-1.2" />
    <circle cx="2.6" cy="17.5" r="1.2" fill="currentColor" />
    <circle cx="21.4" cy="16.3" r="1.2" fill="currentColor" />
    <path d="M3 21h18" opacity=".4" />
  </svg>
)

/** Anycast: um IP, várias entradas. */
export const AnycastGlyph = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <circle cx="12" cy="12" r="3" />
    <circle cx="4" cy="5" r="1.6" />
    <circle cx="20" cy="5" r="1.6" />
    <circle cx="4" cy="19" r="1.6" />
    <circle cx="20" cy="19" r="1.6" />
    <path d="M5.3 6.1l4.4 3.8M18.7 6.1l-4.4 3.8M5.3 17.9l4.4-3.8M18.7 17.9l-4.4-3.8" />
  </svg>
)

/** Túnel IPsec: tubo com cadeado. */
export const TunnelGlyph = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M2 9h20M2 15h20" />
    <ellipse cx="2.8" cy="12" rx="1.2" ry="3" />
    <rect x="9.5" y="10.6" width="5" height="4" rx=".8" />
    <path d="M10.6 10.6V9.4a1.4 1.4 0 0 1 2.8 0v1.2" />
  </svg>
)

/** Fibra óptica: feixe de linhas com pulsos. */
export const FiberGlyph = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M2 8c6 0 8 4 20 4M2 12h20M2 16c6 0 8-4 20-4" />
    <circle cx="7" cy="12" r="1.1" fill="currentColor" />
    <circle cx="15" cy="12" r="1.1" fill="currentColor" />
  </svg>
)

/** Antena 5G (ERB). */
export const AntennaGlyph = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M12 9v12M8 21l4-12 4 12M9.3 16.5h5.4" />
    <circle cx="12" cy="7.5" r="1.4" />
    <path d="M8.5 4.2a5 5 0 0 0 0 6.6M15.5 4.2a5 5 0 0 1 0 6.6" />
    <path d="M6 2a8.4 8.4 0 0 0 0 11M18 2a8.4 8.4 0 0 1 0 11" opacity=".5" />
  </svg>
)

/** Hub "Infraestrutura física": globo com meridianos e órbita. */
export const GlobeOrbitGlyph = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <circle cx="12" cy="12" r="7" />
    <path d="M5 12h14M12 5c2.2 2 2.2 12 0 14M12 5c-2.2 2-2.2 12 0 14" />
    <ellipse cx="12" cy="12" rx="11" ry="4" transform="rotate(-24 12 12)" opacity=".55" />
  </svg>
)

/** Hub "Distribuição": origem irradiando para bordas. */
export const DistributionGlyph = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <circle cx="12" cy="12" r="2.8" />
    <circle cx="4" cy="6" r="1.8" />
    <circle cx="20" cy="6" r="1.8" />
    <circle cx="12" cy="21" r="1.8" />
    <path d="M9.6 10.6 5.6 7.2M14.4 10.6l4-3.4M12 14.8v4.4" />
  </svg>
)

/** Hub "Híbrida & Edge": prédio + nuvem. */
export const EdgeHybridGlyph = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M3 21V10l5-3v14M8 21h5V12" />
    <path d="M5 13h1M5 16h1M10 15h1M10 18h1" />
    <path d="M14.5 9.5a3 3 0 0 1 5.7-.8A2.4 2.4 0 1 1 20.5 13.5h-5.6a2 2 0 0 1-.4-4z" />
    <path d="M17.5 13.5V21" strokeDasharray="1.6 1.6" />
  </svg>
)

/** Hub "Conectividade": duas redes ligadas por túnel. */
export const HybridConnGlyph = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <rect x="2" y="8" width="5.5" height="8" rx="1.2" />
    <rect x="16.5" y="8" width="5.5" height="8" rx="1.2" />
    <path d="M7.5 10.5h9M7.5 13.5h9" />
    <circle cx="12" cy="12" r="1.2" fill="currentColor" />
  </svg>
)
