import type { KRelation } from '../../domain/types'

const r = (
  source: string,
  verb: KRelation['verb'],
  target: string,
  label: string,
  explain: string,
  flow = false,
): KRelation => ({ id: `${source}__${verb}__${target}`, source, target, verb, label, explain, flow })

/**
 * Relações tecnicamente justificadas pelo resumo (seções 1–15).
 * Relações de contraste ("não confundir") vêm da seção 15.
 */
export const relations: KRelation[] = [
  // Infraestrutura física
  r('regions', 'contains', 'azs', 'contém',
    'Uma Region possui múltiplas Availability Zones. Cada AZ é composta por um ou mais datacenters.'),
  r('elb', 'connects', 'azs', 'distribui entre',
    'Duas instâncias EC2 em AZs diferentes atrás de um Load Balancer: se uma AZ falhar, a outra continua atendendo.', true),
  r('edge-locations', 'part-of', 'global-network', 'borda da',
    'Edge Locations fazem parte da infraestrutura de borda da AWS, distribuída globalmente.'),
  r('pops', 'part-of', 'global-network', 'entrada da',
    'Points of Presence são pontos da infraestrutura global AWS distribuídos em diversas localidades.'),

  // Distribuição e acesso global
  r('cloudfront', 'uses', 'edge-locations', 'distribui via',
    'O CloudFront direciona a requisição para uma Edge Location adequada e pode entregar o conteúdo a partir do cache.', true),
  r('cloudfront', 'origin', 's3', 'origem',
    'O CloudFront pode usar um bucket S3 como origem: em cache miss, busca o conteúdo no bucket.', true),
  r('cf-oac', 'protects', 's3', 'acesso privado',
    'Com Origin Access Control o bucket S3 fica privado e só o CloudFront consegue ler os objetos.'),
  r('cf-https', 'uses', 'acm', 'certificado',
    'O HTTPS do CloudFront usa um certificado do ACM, que precisa estar na região us-east-1.'),
  r('s3-ta', 'uses', 'edge-locations', 'entra pela borda',
    'O upload entra num ponto próximo da infraestrutura AWS em vez de ir direto até o bucket.', true),
  r('s3-ta', 'accelerates', 's3', 'acelera uploads',
    'S3 Transfer Acceleration acelera transferências de arquivos PARA um bucket S3.', true),
  r('s3ta-backbone', 'uses', 'global-network', 'transporte',
    'A AWS usa sua rede global para transportar os dados até a região de destino.', true),
  r('global-accelerator', 'uses', 'pops', 'entrada do tráfego',
    'O Global Accelerator recebe o tráfego dos usuários em pontos de presença próximos.', true),
  r('global-accelerator', 'routes', 'global-network', 'encaminha pela',
    'Depois da entrada, o tráfego segue pela rede global otimizada da AWS até o endpoint.', true),
  r('ga-endpoints', 'routes', 'ec2', 'endpoint',
    'Uma instância EC2 pode ser endpoint do acelerador. Se o IP público dela mudar, os IPs do acelerador continuam os mesmos.', true),
  r('ga-endpoints', 'routes', 'elb', 'endpoint',
    'ALB e NLB podem ser endpoints do Global Accelerator.', true),
  r('route53', 'routes', 'cloudfront', 'Alias',
    'Um registro Alias no Route 53 pode apontar o domínio para uma distribuição CloudFront sem informar IP.'),
  r('route53', 'routes', 'global-accelerator', 'Alias',
    'O domínio pode apontar para o acelerador usando um registro Alias.'),
  r('rec-alias', 'routes', 's3', 'site estático',
    'No laboratório, o domínio foi associado a um bucket S3 de hospedagem estática usando Alias.'),
  r('rec-alias', 'routes', 'elb', 'Load Balancer',
    'Alias aponta para determinados recursos AWS, como Load Balancers.'),

  // Híbrida e Edge
  r('op-service-link', 'connects', 'regions', 'conecta à região',
    'O Service Link conecta o Outposts à região AWS principal.', true),
  r('wl-parent-region', 'connects', 'regions', 'vinculada a',
    'A Wavelength Zone se liga a uma região AWS principal, onde ficam serviços como RDS e DynamoDB.'),
  r('wl-zone', 'runs-in', 'ec2', 'executa',
    'Na Wavelength Zone rodam recursos de computação e armazenamento, como EC2 e EBS.'),
  r('local-zones', 'part-of', 'global-network', 'infra de borda',
    'O resumo lista Local Zones como parte da infraestrutura de borda da AWS.'),

  // Conectividade híbrida
  r('s2s-vpn', 'connects', 'vpc', 'conecta rede a',
    'Conecta a rede local da empresa a uma VPC usando túneis IPsec pela internet.', true),
  r('direct-connect', 'connects', 'vpc', 'link dedicado',
    'Conexão de rede dedicada entre a infraestrutura da empresa e a AWS.', true),
  r('client-vpn', 'connects', 'vpc', 'usuário → recursos',
    'Usuários individuais conectam seus computadores à rede AWS para acessar recursos privados.', true),
  r('systems-manager', 'manages', 'ec2', 'gerencia',
    'O Systems Manager gerencia instâncias EC2 e também servidores locais registrados como Managed Nodes.'),
  r('oracle-scenario', 'alternative', 'client-vpn', 'opção 2',
    'Opção 2 do cenário Oracle: AWS Client VPN + Site-to-Site VPN.'),
  r('oracle-scenario', 'alternative', 'ssm-port-forwarding', 'opção 3',
    'Opção 3: Systems Manager com Port Forwarding — túnel até a porta 1521 sem expô-la à internet.'),

  // Contrastes para a certificação (seção 15)
  r('regions', 'contrast', 'azs', '≠',
    'Region = área geográfica independente. AZ = datacenters isolados DENTRO da região.'),
  r('edge-locations', 'contrast', 'azs', '≠',
    'Edge Location aproxima conteúdo dos usuários. AZ dá isolamento e disponibilidade dentro de uma região.'),
  r('cloudfront', 'contrast', 'global-accelerator', '≠',
    'CloudFront = CDN com cache de conteúdo. Global Accelerator = IPs estáticos Anycast e caminho de rede melhor, sem cache.'),
  r('route53', 'contrast', 'cloudfront', '≠',
    'Route 53 resolve nomes (DNS) e direciona usuários. CloudFront entrega o conteúdo com cache.'),
  r('cloudfront', 'contrast', 's3-ta', '≠',
    'CloudFront acelera a ENTREGA de conteúdo com cache. S3 Transfer Acceleration acelera transferências PARA o S3.'),
  r('outposts', 'contrast', 'wavelength', '≠',
    'Outposts = AWS dentro do datacenter do cliente. Wavelength = AWS dentro da rede 5G da operadora.'),
  r('s2s-vpn', 'contrast', 'direct-connect', '≠',
    'Site-to-Site VPN usa túneis IPsec pela internet. Direct Connect é uma conexão dedicada.'),
]
