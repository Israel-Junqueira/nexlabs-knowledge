import {
  Activity, ArrowRightLeft, AtSign, BrainCircuit, Building2, Car, Coins, DatabaseZap, DoorOpen, Gamepad2, GitFork,
  Glasses, HardDriveDownload, Info, Layers, LayoutGrid, Link2, ListTree, LocateFixed, LifeBuoy, MapPin, MoveRight,
  Network, Plug, PlugZap, Route, Rows3, Scale, ShieldCheck, ShieldHalf, Snowflake, Sparkles, Tag, Timer, Video, Zap,
  type LucideIcon,
} from 'lucide-react'
import type { ComponentType, SVGProps } from 'react'
import {
  AntennaGlyph, AnycastGlyph, AzGlyph, DatacenterGlyph, DistributionGlyph, EdgeHybridGlyph, FiberGlyph,
  GlobeOrbitGlyph, HybridConnGlyph, PopGlyph, SubmarineGlyph, TunnelGlyph,
} from './custom'

/** Ícones oficiais (AWS Architecture Icons — pacote aws-icons, versão 01/30/2026). */
const awsFiles = import.meta.glob('../assets/aws/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
export const AWS: Record<string, string> = {}
for (const [path, url] of Object.entries(awsFiles)) AWS[path.split('/').pop()!.replace('.svg', '')] = url

/** Apelidos semânticos → ícones gerais oficiais da AWS (recoloridos p/ fundo escuro). */
const AWS_ALIAS: Record<string, string> = {
  laptop: 'gen-client', servers: 'gen-servers', server: 'gen-server', internet: 'gen-internet',
  user: 'gen-user', users: 'gen-users', phone: 'gen-mobileclient', building: 'gen-officebuilding',
  database: 'gen-database', lock: 'gen-sslpadlock', firewall: 'gen-firewall', app: 'gen-genericapplication',
}

type Glyph = ComponentType<SVGProps<SVGSVGElement> & { size?: number }>
const CUSTOM: Record<string, Glyph> = {
  az: AzGlyph, datacenter: DatacenterGlyph, pop: PopGlyph, submarine: SubmarineGlyph, anycast: AnycastGlyph,
  tunnel: TunnelGlyph, fiber: FiberGlyph, antenna: AntennaGlyph, globe: GlobeOrbitGlyph,
  distribution: DistributionGlyph, edge: EdgeHybridGlyph, hybrid: HybridConnGlyph,
}

const LUCIDE: Record<string, LucideIcon> = {
  layers: Layers, tag: Tag, pin: MapPin, isolation: ShieldHalf, dr: LifeBuoy, network: Network, dns: AtSign,
  delegate: GitFork, record: Rows3, 'pol-simple': MoveRight, 'pol-weighted': Scale, 'pol-latency': Timer,
  'pol-failover': ArrowRightLeft, 'pol-geolocation': MapPin, 'pol-geoproximity': LocateFixed,
  'pol-multivalue': ListTree, pulse: Activity, cache: DatabaseZap, origin: HardDriveDownload, info: Info,
  coin: Coins, link: Link2, gateway: DoorOpen, sparkle: Sparkles, port: PlugZap, fleet: LayoutGrid,
  latency: Zap, shield: ShieldCheck, route: Route, power: Plug, cool: Snowflake, car: Car, city: Building2,
  vr: Glasses, game: Gamepad2, video: Video, ml: BrainCircuit,
}

/** Ícones de serviço/grupo: já trazem o quadrado colorido oficial. */
const TILE = new Set([
  'route53', 'cloudfront', 's3', 'global-accelerator', 'outposts', 'outposts-rack', 'outposts-servers', 'wavelength',
  'local-zones', 'ec2', 'elb', 'direct-connect', 'site-to-site-vpn', 'client-vpn', 'systems-manager', 'acm', 'vpc',
  'ebs', 'region', 'aws-cloud', 'corporate-dc', 'rds', 'dynamodb',
])
export const isTile = (icon: string) => TILE.has(icon)

export function isOfficial(icon: string) {
  return Boolean(AWS[icon] || AWS[AWS_ALIAS[icon]])
}

/** Ícone oficial com fundo colorido (serviços: o próprio SVG já tem o quadrado AWS). */
export function officialUrl(icon: string) {
  return AWS[icon] ?? AWS[AWS_ALIAS[icon]]
}

export function KIcon({ icon, size = 20, className, color }: { icon: string; size?: number; className?: string; color?: string }) {
  const url = officialUrl(icon)
  if (url) return <img src={url} width={size} height={size} alt="" draggable={false} className={className} style={{ display: 'block' }} />
  const C = CUSTOM[icon]
  if (C) return <C size={size} className={className} style={{ color }} />
  const L = LUCIDE[icon] ?? Info
  return <L size={size} strokeWidth={1.6} className={className} style={{ color }} />
}
