import type { ComponentType } from 'react'
import { CloudFrontDiagram, DelegationDiagram, DistributionDiagram, DnsDiagram, GlobalAcceleratorDiagram, RoutingDiagram, S3TaDiagram } from './distribution'
import { ClientVpnDiagram, DxDiagram, HybridConnDiagram, HybridEdgeDiagram, OracleDiagram, OutpostsDiagram, S2sDiagram, SsmDiagram, WavelengthDiagram } from './hybrid'
import { EdgeDiagram, GlobalNetworkDiagram, LocalZonesDiagram, RegionAzDiagram } from './physical'

export const DIAGRAMS: Record<string, { title: string; C: ComponentType }> = {
  'region-az': { title: 'Região, Availability Zones e Multi-AZ', C: RegionAzDiagram },
  edge: { title: 'Sem cache × Edge Location', C: EdgeDiagram },
  'global-network': { title: 'Rede global AWS', C: GlobalNetworkDiagram },
  'local-zones': { title: 'Local Zones', C: LocalZonesDiagram },
  distribution: { title: 'Quatro serviços, quatro finalidades', C: DistributionDiagram },
  dns: { title: 'Resolução DNS com Route 53', C: DnsDiagram },
  delegation: { title: 'Lab · Delegação de aws.nexlabs.com.br', C: DelegationDiagram },
  routing: { title: 'Políticas de roteamento', C: RoutingDiagram },
  cloudfront: { title: 'CloudFront: cache, HTTPS e OAC', C: CloudFrontDiagram },
  s3ta: { title: 'S3 Transfer Acceleration', C: S3TaDiagram },
  ga: { title: 'Global Accelerator', C: GlobalAcceleratorDiagram },
  'hybrid-edge': { title: 'Onde a AWS pode estar', C: HybridEdgeDiagram },
  outposts: { title: 'Outposts no datacenter do cliente', C: OutpostsDiagram },
  wavelength: { title: 'Wavelength: do 5G até a AWS', C: WavelengthDiagram },
  'hybrid-conn': { title: 'VPN × Direct Connect × Client VPN', C: HybridConnDiagram },
  s2s: { title: 'Site-to-Site VPN', C: S2sDiagram },
  dx: { title: 'Direct Connect', C: DxDiagram },
  'client-vpn': { title: 'Client VPN', C: ClientVpnDiagram },
  ssm: { title: 'Systems Manager', C: SsmDiagram },
  oracle: { title: 'Cenário Oracle via Session Manager', C: OracleDiagram },
}
