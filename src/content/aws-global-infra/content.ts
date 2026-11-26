import type { KContent } from '../../domain/types'

/**
 * Conteúdo de aprofundamento por nó. Fonte: "Resumo de estudos — Infraestrutura Global da AWS".
 * Textos curtos de propósito: o diagrama explica, o texto só ancora.
 */
export const content: Record<string, KContent> = {
  'infra-global': {
    essence: 'A AWS distribui infraestrutura física pelo mundo para aproximar aplicações dos usuários.',
    purpose: [
      { icon: 'latency', text: 'Menor latência' },
      { icon: 'shield', text: 'Maior disponibilidade' },
      { icon: 'dr', text: 'Recuperação em falhas' },
    ],
    diagram: 'global-network',
    review: [
      'A AWS fornece a infraestrutura física — você configura serviços e arquiteturas para aproveitá-la.',
      'Domine 6 diferenças: Region × AZ, Edge × AZ, CloudFront × Global Accelerator, Route 53 × CloudFront, Outposts × Wavelength, VPN × Direct Connect.',
    ],
  },

  // ── Grupo 1 ──
  'g-fisica': {
    essence: 'A base física: regiões com zonas isoladas, pontos de presença na borda e a rede global entre eles.',
    diagram: 'region-az',
  },
  regions: {
    essence: 'Localização geográfica onde a AWS mantém datacenters — independente das outras regiões.',
    purpose: [
      { icon: 'pin', text: 'Hospedar perto dos usuários' },
      { icon: 'dr', text: 'Disaster Recovery entre regiões' },
    ],
    diagram: 'region-az',
    table: [
      { key: 'us-east-1', value: 'Norte da Virgínia, EUA', icon: 'pin' },
      { key: 'sa-east-1', value: 'São Paulo, Brasil', icon: 'pin' },
      { key: 'eu-west-1', value: 'Irlanda', icon: 'pin' },
    ],
    review: [
      'Uma região inteira pode apresentar problemas: manter recursos em outra região ajuda a manter a aplicação no ar.',
      'Finalidade: hospedar infraestrutura AWS em uma região geográfica.',
    ],
  },
  'region-codes': {
    essence: 'Cada região é identificada por um código — ele aparece no console, na CLI e nos endpoints.',
    table: [
      { key: 'us-east-1', value: 'Norte da Virgínia, EUA', icon: 'pin' },
      { key: 'sa-east-1', value: 'São Paulo, Brasil', icon: 'pin' },
      { key: 'eu-west-1', value: 'Irlanda', icon: 'pin' },
    ],
    review: ['O certificado ACM usado pelo CloudFront precisa estar em us-east-1.'],
  },
  'us-east-1': { essence: 'Norte da Virgínia, Estados Unidos.', review: ['Região exigida para certificados ACM usados no CloudFront.'] },
  'sa-east-1': { essence: 'São Paulo, Brasil.' },
  'eu-west-1': { essence: 'Irlanda.' },
  'region-independence': {
    essence: 'Cada região é uma área geográfica independente das outras.',
    diagram: 'region-az',
  },
  'disaster-recovery': {
    essence: 'Ter estrutura em outra região permite recuperar a aplicação se uma região inteira falhar.',
    steps: ['Aplicação principal em São Paulo', 'Estrutura também em outra região', 'Região principal com problema → a outra mantém a aplicação disponível'],
    diagram: 'region-az',
  },

  azs: {
    essence: 'Um ou mais datacenters com infraestrutura independente, dentro de uma região.',
    purpose: [
      { icon: 'isolation', text: 'Isolar falhas' },
      { icon: 'shield', text: 'Aumentar disponibilidade' },
    ],
    steps: [
      'Uma região possui múltiplas AZs',
      'AZs são isoladas para reduzir o impacto de falhas',
      'Conectadas por rede de alta capacidade e baixa latência',
      'Se uma AZ falha, outra continua atendendo',
    ],
    diagram: 'region-az',
    review: [
      'Exemplo clássico: 2 instâncias EC2 em AZs diferentes atrás de um Load Balancer.',
      'Finalidade: isolamento e disponibilidade DENTRO de uma região.',
    ],
  },
  'az-datacenters': { essence: 'Uma AZ é composta por um ou mais datacenters com infraestrutura independente.', diagram: 'region-az' },
  'az-isolation': { essence: 'As AZs são isoladas para que uma falha não derrube as outras.', diagram: 'region-az' },
  'az-network': { essence: 'As AZs são conectadas por uma rede de alta capacidade e baixa latência.', diagram: 'region-az' },
  'multi-az': {
    essence: 'Distribuir a aplicação entre AZs: duas EC2 em AZs diferentes atrás de um Load Balancer.',
    diagram: 'region-az',
    steps: ['Usuário acessa o Load Balancer', 'Tráfego vai para EC2 na AZ A e na AZ B', 'AZ A falha → AZ B continua atendendo'],
  },

  pops: {
    essence: 'Pontos da infraestrutura global da AWS distribuídos em diversas localidades.',
    purpose: [{ icon: 'latency', text: 'Entrada na AWS perto do usuário' }],
    diagram: 'edge',
    review: ['O Global Accelerator recebe o tráfego em pontos de presença próximos aos usuários.'],
  },
  'edge-locations': {
    essence: 'Locais usados por serviços como o CloudFront para aproximar conteúdos dos usuários.',
    purpose: [{ icon: 'cache', text: 'Conteúdo em cache perto do usuário' }, { icon: 'latency', text: 'Menor distância, menor latência' }],
    steps: ['Site hospedado em São Paulo', 'Usuário acessa de Portugal', 'Sem cache: busca na origem', 'Com CloudFront: entrega da Edge Location mais próxima'],
    diagram: 'edge',
    review: ['A grande ideia: reduzir a distância que os dados precisam percorrer.', 'Edge Location ≠ AZ: borda aproxima conteúdo; AZ dá isolamento dentro da região.'],
  },
  'edge-cache': { essence: 'Conteúdo armazenado perto do usuário reduz a distância que os dados percorrem.', diagram: 'edge' },

  'global-network': {
    essence: 'Redes privadas globais e cabos submarinos interligam regiões e pontos de presença.',
    diagram: 'global-network',
    faq: [{
      q: 'O tráfego passa por cabos da AWS desde o computador do usuário?',
      a: 'Não necessariamente. O trecho inicial pode passar por redes de terceiros. Depois de entrar na AWS, segue pela rede global privada.',
    }],
  },
  'private-backbone': { essence: 'Depois que o tráfego entra na infraestrutura AWS, pode seguir pela rede global privada e otimizada.', diagram: 'global-network' },
  'submarine-cables': {
    essence: 'Fazem parte da rede global que interliga os continentes.',
    diagram: 'global-network',
    depthNote: 'O resumo cita cabos submarinos como parte da infraestrutura, sem detalhar rotas ou funcionamento.',
  },
  'third-party-path': {
    essence: 'Do computador do usuário até a AWS, o primeiro trecho pode passar por redes de terceiros.',
    diagram: 'global-network',
  },

  // ── Grupo 2 ──
  'g-distribuicao': {
    essence: 'Quatro serviços que usam a borda AWS — cada um com uma finalidade diferente.',
    table: [
      { key: 'Route 53', value: 'DNS e roteamento de tráfego', icon: 'route53' },
      { key: 'CloudFront', value: 'CDN e cache de conteúdo', icon: 'cloudfront' },
      { key: 'S3 Transfer Acceleration', value: 'Acelerar transferências para o S3', icon: 's3' },
      { key: 'Global Accelerator', value: 'Melhorar o caminho de rede até aplicações', icon: 'global-accelerator' },
    ],
    diagram: 'distribution',
  },
  route53: {
    essence: 'O serviço de DNS da AWS: traduz nomes de domínio em destinos acessíveis.',
    purpose: [{ icon: 'dns', text: 'Resolver nomes' }, { icon: 'route', text: 'Direcionar usuários' }],
    steps: ['Usuário digita app.empresa.com.br', 'Resolver consulta o Route 53', 'Hosted Zone responde com IP ou Alias', 'Usuário chega ao destino'],
    diagram: 'dns',
    practice: {
      status: 'done',
      title: 'Domínio nexlabs.com.br no Route 53',
      items: [
        'Hosted Zone pública para aws.nexlabs.com.br',
        'Delegação DNS com registros NS no Cloudflare',
        'Registros A e Alias',
        'Domínio associado a bucket S3 de hospedagem estática',
      ],
    },
    review: ['Route 53 ≠ CloudFront: um resolve nomes, o outro entrega conteúdo com cache.', 'Pode apontar para CloudFront e Global Accelerator via Alias.'],
  },
  dns: {
    essence: 'Tradução de nomes em destinos que os computadores conseguem acessar.',
    steps: ['app.empresa.com.br', '→ consulta DNS', '→ endereço IP da aplicação'],
    diagram: 'dns',
  },
  'hosted-zones': {
    essence: 'Contêiner dos registros DNS de um domínio dentro do Route 53.',
    diagram: 'delegation',
    practice: { status: 'done', title: 'Hosted Zone pública aws.nexlabs.com.br', items: ['Criada no Route 53', 'Delegada pelo Cloudflare via NS'] },
    officialNote: 'Definição de "contêiner de registros" complementada pela documentação oficial do Route 53.',
  },
  'public-hosted-zone': {
    essence: 'Zona pública do Route 53 que responde na internet pelo subdomínio aws.nexlabs.com.br.',
    diagram: 'delegation',
    steps: ['nexlabs.com.br é gerenciado no Cloudflare', 'Route 53 cria a zona aws.nexlabs.com.br', 'Cloudflare delega o subdomínio com registros NS', 'Registros A/Alias apontam para o bucket S3'],
    practice: {
      status: 'done',
      title: 'Lab · Hosted Zone pública',
      items: ['Zona pública aws.nexlabs.com.br criada', 'NS do Route 53 cadastrados no Cloudflare', 'Registros A e Alias', 'Bucket S3 de hospedagem estática associado'],
    },
  },
  'dns-delegation': {
    essence: 'Registros NS no Cloudflare passam a autoridade do subdomínio para o Route 53.',
    diagram: 'delegation',
    steps: ['Copiar os 4 servidores NS da Hosted Zone', 'Criar registros NS para "aws" no Cloudflare', 'Consultas a *.aws.nexlabs.com.br passam a ser respondidas pelo Route 53'],
    practice: { status: 'done', title: 'Lab · Delegação via Cloudflare', items: ['Registros NS criados no Cloudflare para aws.nexlabs.com.br'] },
    officialNote: 'A quantidade de 4 name servers por Hosted Zone vem da documentação oficial do Route 53.',
  },
  'dns-records': {
    essence: 'Cada registro diz para onde um nome aponta.',
    table: [
      { key: 'A', value: 'Associa um nome a um IPv4', icon: 'record' },
      { key: 'AAAA', value: 'Associa um nome a um IPv6', icon: 'record' },
      { key: 'CNAME', value: 'Aponta um nome para outro nome', icon: 'record' },
      { key: 'Alias', value: 'Aponta para recursos AWS (CloudFront, Load Balancers…)', icon: 'record' },
    ],
    practice: { status: 'done', title: 'Registros A e Alias criados', items: ['Registros na zona aws.nexlabs.com.br'] },
    review: ['Registro A tradicional = IPv4. Alias = recurso AWS, sem informar IP manualmente.'],
  },
  'rec-a': { essence: 'Associa um nome a um endereço IPv4.' },
  'rec-aaaa': { essence: 'Associa um nome a um endereço IPv6.' },
  'rec-cname': { essence: 'Aponta um nome para outro nome.' },
  'rec-alias': {
    essence: 'Aponta para recursos AWS — CloudFront, Load Balancers, Global Accelerator — sem informar IP.',
    practice: { status: 'done', title: 'Alias para o bucket S3 do site estático', items: ['Criado na zona aws.nexlabs.com.br'] },
  },
  'routing-policies': {
    essence: 'Regras que decidem qual resposta o Route 53 devolve para cada consulta.',
    diagram: 'routing',
    table: [
      { key: 'Simple', value: 'Um destino', icon: 'pol-simple' },
      { key: 'Weighted', value: 'Distribui conforme pesos', icon: 'pol-weighted' },
      { key: 'Latency-based', value: 'Menor latência estimada', icon: 'pol-latency' },
      { key: 'Failover', value: 'Principal ou secundário conforme a saúde', icon: 'pol-failover' },
      { key: 'Geolocation', value: 'Localização geográfica do usuário', icon: 'pol-geolocation' },
      { key: 'Geoproximity', value: 'Proximidade + ajustes de direcionamento', icon: 'pol-geoproximity' },
      { key: 'Multivalue Answer', value: 'Múltiplos valores, com health checks', icon: 'pol-multivalue' },
    ],
  },
  'pol-simple': { essence: 'Roteamento simples para um destino.', diagram: 'routing' },
  'pol-weighted': { essence: 'Distribui tráfego conforme pesos definidos.', diagram: 'routing' },
  'pol-latency': { essence: 'Direciona considerando a menor latência estimada.', diagram: 'routing' },
  'pol-failover': { essence: 'Direciona para o destino principal ou secundário conforme a saúde.', diagram: 'routing' },
  'pol-geolocation': { essence: 'Considera a localização geográfica do usuário.', diagram: 'routing' },
  'pol-geoproximity': { essence: 'Considera proximidade geográfica e ajustes de direcionamento.', diagram: 'routing' },
  'pol-multivalue': { essence: 'Retorna múltiplos valores, podendo considerar health checks.', diagram: 'routing' },
  'health-checks': {
    essence: 'Verificações de saúde usadas pelas políticas Failover e Multivalue Answer.',
    depthNote: 'O resumo cita health checks apenas dentro das políticas de roteamento — vale aprofundar tipos e configuração.',
  },

  cloudfront: {
    essence: 'A CDN da AWS: distribui conteúdo por pontos de presença no mundo, com cache.',
    purpose: [{ icon: 'latency', text: 'Menor latência na entrega' }, { icon: 'origin', text: 'Menos requisições na origem' }],
    steps: [
      'Usuário acessa o endereço do CloudFront',
      'Requisição vai para uma Edge Location adequada',
      'Em cache? Entrega direto da borda',
      'Não está? Busca na origem e pode guardar em cache',
    ],
    diagram: 'cloudfront',
    practice: {
      status: 'studied',
      title: 'Estudos: CloudFront + S3',
      items: ['CloudFront com S3', 'HTTPS com certificado ACM em us-east-1', 'S3 Website Endpoint × REST Endpoint', 'OAC para acesso privado ao bucket'],
    },
    review: ['CloudFront ≠ Global Accelerator: CDN com cache × IPs Anycast sem cache.', 'CloudFront ≠ S3 Transfer Acceleration: entrega × upload.'],
  },
  'cf-cache': { essence: 'Hit: a borda entrega. Miss: a borda busca na origem e pode guardar.', diagram: 'cloudfront' },
  'cf-origins': {
    essence: 'Origem é de onde o CloudFront busca o conteúdo quando não está em cache — por exemplo, um bucket S3.',
    diagram: 'cloudfront',
  },
  's3-website-endpoint': {
    essence: 'Endpoint de hospedagem de site estático do S3.',
    depthNote: 'O resumo registra que a diferença entre Website e REST Endpoint foi discutida, mas não detalha os pontos.',
  },
  's3-rest-endpoint': {
    essence: 'Endpoint de API do S3 — usado como origem privada com OAC.',
    depthNote: 'O resumo registra que a diferença entre Website e REST Endpoint foi discutida, mas não detalha os pontos.',
    officialNote: 'Pela documentação oficial, OAC funciona com o endpoint REST do bucket (não com o Website Endpoint).',
  },
  'cf-https': {
    essence: 'HTTPS no CloudFront com certificado do ACM — que precisa estar em us-east-1.',
    diagram: 'cloudfront',
    review: ['Pegadinha clássica: certificado para CloudFront = região us-east-1.'],
  },
  'cf-oac': {
    essence: 'Origin Access Control deixa o bucket S3 privado e acessível apenas pelo CloudFront.',
    diagram: 'cloudfront',
  },

  's3-ta': {
    essence: 'Recurso do S3 que acelera transferências de arquivos para um bucket.',
    steps: ['Usuário no Brasil envia arquivo', 'Upload entra num ponto próximo da AWS', 'Rede global AWS transporta até a região', 'Arquivo chega ao bucket nos EUA'],
    diagram: 's3ta',
    review: ['CloudFront: entrega de conteúdo com cache. S3 TA: transferências PARA o S3. Não são a mesma coisa.'],
  },
  's3ta-edge-entry': { essence: 'Em vez de ir direto até o bucket, o arquivo entra num ponto próximo da AWS.', diagram: 's3ta' },
  's3ta-backbone': { essence: 'A rede global da AWS leva os dados até a região de destino.', diagram: 's3ta' },

  'global-accelerator': {
    essence: 'Dois IPv4 estáticos Anycast como entrada, e a rede global AWS até seus endpoints.',
    purpose: [{ icon: 'anycast', text: 'IPs fixos de entrada' }, { icon: 'route', text: 'Caminho de rede melhor' }],
    steps: [
      'Aplicação em uma EC2 (ou ALB/NLB)',
      'Usuário acessa um dos IPs estáticos',
      'Tráfego chega a um PoP próximo',
      'Rede global AWS encaminha',
      'Chega ao endpoint configurado',
    ],
    diagram: 'ga',
    faq: [
      { q: 'Hospeda minha aplicação?', a: 'Não. Ele apenas recebe e encaminha o tráfego.' },
      { q: 'Por que dois IPs?', a: 'Redundância nos pontos de entrada — não significa dois servidores nem aplicação redundante.' },
      { q: 'O Route 53 pode apontar para ele?', a: 'Sim, usando Alias.' },
      { q: 'E se o IP público da EC2 mudar?', a: 'O acelerador mantém seus próprios IPs estáticos e encaminha para o endpoint.' },
    ],
    review: ['IPv4 público é escasso — a AWS cobra por endereços IPv4 públicos.'],
    practice: { status: 'studied', title: 'Experimentos com Global Accelerator', items: ['Citado no resumo como experimento — passos não registrados'] },
  },
  'ga-anycast': { essence: 'Dois endereços IPv4 estáticos Anycast — redundância na entrada.', diagram: 'ga' },
  'ga-pop-entry': { essence: 'O tráfego entra na AWS no ponto de presença próximo ao usuário.', diagram: 'ga' },
  'ga-endpoints': { essence: 'Destinos configurados: EC2, ALB ou NLB.', diagram: 'ga' },
  'ga-not-hosting': { essence: 'O Global Accelerator não hospeda a aplicação: só recebe e encaminha.', diagram: 'ga' },
  'ga-ipv4-cost': { essence: 'IPv4 público é um recurso escasso e a AWS cobra por endereços IPv4 públicos.' },

  // ── Grupo 3 ──
  'g-hibrida': {
    essence: 'Três formas de levar a AWS para fora da região: datacenter do cliente, rede 5G e centros urbanos.',
    table: [
      { key: 'Outposts', value: 'AWS no datacenter do cliente', icon: 'outposts' },
      { key: 'Wavelength', value: 'AWS na borda das redes 5G', icon: 'wavelength' },
      { key: 'Local Zones', value: 'AWS perto de grandes centros urbanos', icon: 'local-zones' },
    ],
    diagram: 'hybrid-edge',
  },
  outposts: {
    essence: 'A AWS leva equipamento físico próprio para dentro do datacenter do cliente.',
    purpose: [{ icon: 'building', text: 'Serviços AWS rodando localmente' }],
    steps: ['Equipamento AWS instalado no datacenter da empresa', 'Service Link conecta à região AWS', 'Local Gateway conecta à rede local'],
    diagram: 'outposts',
    faq: [{ q: 'Posso transformar qualquer servidor Dell ou HP em Outposts?', a: 'Não. O hardware é fornecido e gerenciado pela AWS.' }],
    review: ['Outposts ≠ Wavelength: datacenter do cliente × rede 5G da operadora.', 'Cliente cuida de espaço, energia, refrigeração e segurança física.'],
  },
  'op-hardware': { essence: 'Hardware fornecido e gerenciado pela AWS — não é possível usar servidores próprios.', diagram: 'outposts' },
  'op-service-link': { essence: 'Conexão entre o Outposts e a região AWS principal.', diagram: 'outposts' },
  'op-local-gateway': { essence: 'Permite a comunicação entre os recursos do Outposts e a rede local da empresa.', diagram: 'outposts' },
  'op-responsibility': {
    essence: 'A AWS gerencia a infraestrutura; o cliente cuida do ambiente físico.',
    purpose: [{ icon: 'building', text: 'Espaço' }, { icon: 'power', text: 'Energia' }, { icon: 'cool', text: 'Refrigeração' }, { icon: 'shield', text: 'Segurança' }],
  },
  'op-formats': {
    essence: 'Existem diferentes formatos, como Outposts Rack e Outposts Server.',
    depthNote: 'O resumo cita os formatos, mas não detalha diferenças entre eles.',
  },

  wavelength: {
    essence: 'A AWS leva infraestrutura para dentro da rede das operadoras, na borda do 5G.',
    purpose: [{ icon: 'latency', text: 'Latência mínima para usuários 5G' }],
    steps: ['Celular 5G (ex.: Vivo, em Barra Bonita)', 'Antena da operadora (ERB)', 'Rede de transporte: fibra ou rádio', 'Wavelength Zone: EC2 + EBS', 'Região AWS principal: RDS, DynamoDB'],
    diagram: 'wavelength',
    faq: [
      { q: 'A AWS instala servidores em todas as antenas?', a: 'Não. Em pontos estratégicos da rede da operadora.' },
      { q: 'A AWS precisa ser dona das torres?', a: 'Não. A operadora disponibiliza a infraestrutura; a AWS instala e opera a computação.' },
      { q: 'O tráfego pula de antena em antena?', a: 'Não necessariamente. As antenas ligam-se à rede de transporte, que encaminha ao destino.' },
      { q: 'Como a AWS ganha dinheiro?', a: 'Cobrando o consumo de computação, armazenamento e serviços. A operadora também monetiza.' },
    ],
    useCases: [
      { icon: 'car', text: 'Carros conectados' },
      { icon: 'city', text: 'Cidades inteligentes' },
      { icon: 'vr', text: 'Realidade aumentada e virtual' },
      { icon: 'game', text: 'Jogos em tempo real' },
      { icon: 'video', text: 'Vídeo interativo' },
      { icon: 'ml', text: 'Diagnóstico assistido por ML' },
    ],
  },
  'wl-5g': { essence: 'O celular se conecta à antena (ERB) da operadora.', diagram: 'wavelength' },
  'wl-transport': { essence: 'As antenas se ligam à rede de transporte (fibra ou rádio), que encaminha o tráfego.', diagram: 'wavelength' },
  'wl-zone': { essence: 'Infraestrutura AWS em datacenter ou instalação estratégica da operadora, com EC2 e EBS.', diagram: 'wavelength' },
  'wl-parent-region': { essence: 'A região AWS principal oferece serviços compatíveis, como RDS e DynamoDB.', diagram: 'wavelength' },
  'wl-use-cases': {
    essence: 'Aplicações que precisam de latência extremamente baixa em redes 5G.',
    useCases: [
      { icon: 'car', text: 'Carros conectados' },
      { icon: 'city', text: 'Cidades inteligentes' },
      { icon: 'vr', text: 'AR / VR' },
      { icon: 'game', text: 'Jogos em tempo real' },
      { icon: 'video', text: 'Vídeo interativo' },
      { icon: 'ml', text: 'Diagnóstico com ML' },
    ],
  },
  'local-zones': {
    essence: 'Infraestrutura AWS localizada próxima a grandes centros urbanos.',
    diagram: 'local-zones',
    depthNote: 'O resumo lista Local Zones na infraestrutura de borda, mas não explica funcionamento nem casos de uso.',
    officialNote: 'Pela documentação oficial, uma Local Zone é uma extensão de uma Region, mais perto de grandes centros populacionais.',
  },

  // ── Grupo 4 ──
  'g-conectividade': {
    essence: 'Conectar redes, pessoas e servidores locais à AWS — e gerenciar esses servidores.',
    table: [
      { key: 'Site-to-Site VPN', value: 'Rede da empresa ↔ AWS por VPN', icon: 'site-to-site-vpn' },
      { key: 'Direct Connect', value: 'Conexão dedicada empresa ↔ AWS', icon: 'direct-connect' },
      { key: 'Client VPN', value: 'Usuários individuais ↔ rede', icon: 'client-vpn' },
      { key: 'Systems Manager', value: 'Gerenciar servidores e recursos', icon: 'systems-manager' },
    ],
    diagram: 'hybrid-conn',
    review: ['Gerenciar servidores (Systems Manager) ≠ conectar redes (VPN, Direct Connect).'],
  },
  's2s-vpn': {
    essence: 'Conecta a rede local da empresa a uma VPC com túneis IPsec pela internet.',
    steps: ['Empresa', 'Internet', 'Túnel IPsec', 'VPC AWS'],
    diagram: 's2s',
    review: ['Site-to-Site VPN ≠ Direct Connect: internet + IPsec × conexão dedicada.'],
  },
  's2s-ipsec': { essence: 'Túneis IPsec protegem o tráfego entre as redes pela internet.', diagram: 's2s' },
  's2s-net-to-net': { essence: 'É uma forma de estabelecer comunicação entre redes inteiras.', diagram: 's2s' },
  'direct-connect': {
    essence: 'Conexão de rede dedicada entre a infraestrutura da empresa e a AWS.',
    purpose: [{ icon: 'fiber', text: 'Conectividade dedicada' }, { icon: 'latency', text: 'Previsível e em maior escala' }],
    diagram: 'dx',
    review: ['Não é simplesmente uma VPN mais rápida.'],
  },
  'dx-dedicated': { essence: 'Indicado quando é preciso conectividade dedicada, previsível e de maior escala.', diagram: 'dx' },
  'dx-not-vpn': { essence: 'Direct Connect não é "uma VPN mais rápida": é uma conexão dedicada, não um túnel pela internet.', diagram: 'hybrid-conn' },
  'client-vpn': {
    essence: 'Usuários individuais conectam seus computadores à rede AWS por VPN.',
    steps: ['Notebook do usuário remoto', 'Conexão VPN', 'Recursos privados na AWS'],
    diagram: 'client-vpn',
  },
  'cvpn-remote': { essence: 'Útil para funcionários que precisam acessar recursos privados remotamente.', diagram: 'client-vpn' },
  'systems-manager': {
    essence: 'Gerencia EC2 e servidores locais registrados como Managed Nodes.',
    purpose: [{ icon: 'servers', text: 'Gerenciar servidores' }, { icon: 'port', text: 'Acesso sem expor portas' }],
    steps: ['Administrador', 'Session Manager', 'Managed Node (EC2 ou servidor local)'],
    diagram: 'ssm',
    table: [
      { key: 'Session Manager', value: 'Terminal remoto e túneis', icon: 'ssm-session' },
      { key: 'Run Command', value: 'Comandos remotos', icon: 'ssm-run' },
      { key: 'Patch Manager', value: 'Atualizações', icon: 'ssm-patch' },
      { key: 'Inventory', value: 'Informações do servidor', icon: 'ssm-inventory' },
      { key: 'Fleet Manager', value: 'Gerenciar pelo navegador', icon: 'fleet' },
      { key: 'Port Forwarding', value: 'Túnel para uma porta', icon: 'port' },
    ],
    review: ['Systems Manager gerencia servidores — não é uma forma de conectar redes.'],
  },
  'ssm-managed-nodes': { essence: 'Servidores EC2 e locais registrados no Systems Manager.', diagram: 'ssm' },
  'ssm-session-manager': { essence: 'Abre sessões de acesso a nós gerenciados — e túneis de port forwarding.', diagram: 'ssm' },
  'ssm-port-forwarding': {
    essence: 'Túnel do Session Manager até uma porta remota, sem expô-la à internet.',
    diagram: 'oracle',
    steps: [
      'Notebook: AWS CLI + Session Manager Plugin',
      'IAM autentica e autoriza; sessão criptografada',
      'SSM Agent no Windows Server recebe o túnel',
      'DBeaver → localhost:11521 → Oracle 192.168.1.50:1521',
    ],
    table: [
      { key: 'localhost:11521', value: '→ Oracle 192.168.1.50:1521 (DBeaver)', icon: 'database' },
      { key: 'localhost:13389', value: '→ Windows Server 192.168.1.50:3389 (RDP)', icon: 'servers' },
    ],
    review: ['Nenhuma porta de entrada aberta na internet: o SSM Agent inicia a comunicação.'],
  },
  'ssm-run-command': { essence: 'Executar comandos remotamente — ex.: um PowerShell no Windows Server, sem abrir RDP.', diagram: 'ssm' },
  'ssm-patch-manager': { essence: 'Aplicar atualizações nos nós gerenciados.', diagram: 'ssm' },
  'ssm-inventory': { essence: 'Consultar informações dos servidores gerenciados.', diagram: 'ssm' },
  'ssm-fleet-manager': { essence: 'Gerenciar o servidor pelo navegador, no console AWS.', diagram: 'ssm' },
  'oracle-scenario': {
    essence: 'Oracle em Windows Server; 1 a 3 devs com DBeaver precisam acessar de casa.',
    diagram: 'oracle',
    table: [
      { key: 'Opção 1', value: 'VPN do firewall da própria empresa', icon: 'firewall' },
      { key: 'Opção 2', value: 'AWS Client VPN + Site-to-Site VPN', icon: 'client-vpn' },
      { key: 'Opção 3', value: 'Systems Manager com Port Forwarding', icon: 'ssm-session' },
    ],
    steps: ['Dev em casa conecta a VPN', 'Firewall da empresa autoriza o acesso', 'DBeaver alcança o IP privado do Oracle (porta 1521)', 'O banco nunca fica exposto à internet'],
    practice: {
      status: 'studied',
      title: 'Cenário discutido (arquivo conhecimento-aws.md)',
      items: [
        'Recomendação: verificar primeiro se o firewall da empresa oferece VPN de acesso remoto',
        'Alternativa de laboratório: Systems Manager com túnel (port forwarding)',
        'Pendente: identificar o equipamento de internet e se há IP público fixo',
      ],
    },
    faq: [
      { q: 'VPN da empresa × Systems Manager — acesso a outros recursos?', a: 'VPN: sim, conforme regras. SSM: somente o que for encaminhado.' },
      { q: 'Precisa de agente no servidor?', a: 'VPN: não necessariamente. SSM: sim, o SSM Agent.' },
      { q: 'Dá para administrar o servidor depois?', a: 'Com SSM: PowerShell remoto (Session Manager), comandos (Run Command), Inventory, Patch Manager e Fleet Manager.' },
    ],
  },

  // ── Serviços conectados ──
  'g-apoio': { essence: 'Serviços AWS que aparecem nas arquiteturas deste módulo — ainda sem módulo próprio.' },
  s3: {
    essence: 'Armazenamento de objetos — no módulo, aparece como site estático e como origem do CloudFront.',
    practice: { status: 'done', title: 'Bucket de hospedagem estática', items: ['Associado ao domínio via Route 53'] },
  },
  acm: { essence: 'Emite certificados SSL/TLS. Para CloudFront, o certificado deve estar em us-east-1.' },
  ec2: { essence: 'Servidores virtuais — endpoint do Global Accelerator, Multi-AZ, Wavelength Zone.' },
  elb: { essence: 'Distribui tráfego entre instâncias em AZs diferentes. ALB e NLB podem ser endpoints do Global Accelerator.' },
  vpc: { essence: 'Rede privada na AWS — destino das conexões VPN e Direct Connect.' },
}
