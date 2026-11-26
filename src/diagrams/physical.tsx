import { C, DNode, Diagram, Flow, L, Pill, Q, Zone } from './kit'

/** Região com 3 AZs, datacenters, rede entre zonas e Multi-AZ com Load Balancer. */
export function RegionAzDiagram() {
  const azs = [
    { x: 36, label: 'AZ A', ec2: true },
    { x: 207, label: 'AZ B', ec2: true },
    { x: 378, label: 'AZ C', ec2: false },
  ]
  return (
    <Diagram h={360} label="Região AWS com três zonas de disponibilidade">
      <Zone x={14} y={10} w={532} h={340} label="Região AWS — São Paulo · sa-east-1" color={C.teal} icon="region" fill={0.03} />
      <DNode x={280} y={62} icon="elb" size={34} label="Load Balancer" labelPos="right" tone={C.violet} />
      {azs.map((a) => (
        <g key={a.label}>
          <Zone x={a.x} y={108} w={146} h={196} label={a.label} color={C.sky} dashed fill={0.04} />
          <DNode x={a.x + 40} y={160} icon="datacenter" size={26} tone={C.sky} />
          <DNode x={a.x + 40} y={216} icon="datacenter" size={26} tone={C.sky} />
          <text x={a.x + 40} y={252} textAnchor="middle" fontSize={9.5} fill={C.muted}>datacenters</text>
          {a.ec2 ? (
            <DNode x={a.x + 106} y={196} icon="ec2" size={32} label="EC2" tone={C.orange} />
          ) : (
            <text x={a.x + 106} y={200} textAnchor="middle" fontSize={9.5} fill={C.muted}>sem instância</text>
          )}
        </g>
      ))}
      <Flow d={Q(264, 66, 150, 92, 142, 178)} color={C.violet} dur={2.2} />
      <Flow d={Q(296, 72, 310, 120, 313, 178)} color={C.violet} dur={2.2} delay={0.4} />
      {/* rede de baixa latência entre AZs */}
      <Flow d="M109 304 V322 H451 V304" color={C.teal} dur={3.4} particles={3} />
      <Flow d={L(280, 304, 280, 322)} color={C.teal} flow={false} />
      <Pill x={280} y={334} text="rede de alta capacidade e baixa latência" color={C.teal} />
    </Diagram>
  )
}

/** Sem cache × com Edge Location. */
export function EdgeDiagram() {
  return (
    <Diagram h={300} label="Comparação entre acesso direto à origem e entrega pela edge location">
      <text x={20} y={28} fontSize={11} fontWeight={700} fill={C.muted}>SEM CACHE</text>
      <DNode x={60} y={78} icon="user" size={34} label="Usuário" sub="Portugal" tone={C.ink} />
      <DNode x={490} y={78} icon="s3" size={38} label="Origem" sub="São Paulo" tone={C.green} />
      <Flow d={Q(84, 78, 280, 20, 466, 78)} color={C.muted} dur={4.2} dashed />
      <Pill x={280} y={64} text="cruza o oceano a cada requisição" color={C.muted} />

      <line x1={20} x2={540} y1={150} y2={150} stroke={C.line} strokeDasharray="2 5" />
      <text x={20} y={178} fontSize={11} fontWeight={700} fill={C.violet}>COM CLOUDFRONT</text>
      <DNode x={60} y={226} icon="user" size={34} label="Usuário" sub="Portugal" tone={C.ink} />
      <DNode x={200} y={226} icon="edge-location" size={38} label="Edge Location" sub="perto do usuário" tone={C.violet} highlight />
      <DNode x={490} y={226} icon="s3" size={38} label="Origem" sub="São Paulo" tone={C.green} />
      <Flow d={L(84, 226, 176, 226)} color={C.violet} dur={0.9} particles={2} />
      <Flow d={Q(224, 226, 350, 180, 466, 226)} color={C.muted} dur={4} dashed="2 5" particles={1} opacity={0.4} />
      <Pill x={130} y={200} text="curto" color={C.violet} />
      <Pill x={352} y={186} text="só quando não está em cache" color={C.muted} />
    </Diagram>
  )
}

/** Rede global: regiões, cabos submarinos, PoPs e o primeiro trecho por redes de terceiros. */
export function GlobalNetworkDiagram() {
  const pops = [
    [110, 150], [300, 150], [452, 128], [338, 238], [196, 60],
  ]
  return (
    <Diagram h={310} label="Rede global AWS com regiões, cabos submarinos e pontos de presença">
      {/* oceano */}
      {[40, 80, 120, 160, 200, 240, 280].map((y) => (
        <path key={y} d={`M0 ${y} q20 -6 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0`}
          fill="none" stroke="#1D3A5C" strokeOpacity={0.35} />
      ))}
      {/* cabos submarinos */}
      <Flow d={Q(170, 100, 280, 40, 400, 96)} color={C.teal} dur={3.2} width={2.2} />
      <Flow d={Q(170, 100, 160, 170, 220, 216)} color={C.teal} dur={3} width={2.2} />
      <Flow d={Q(220, 216, 340, 190, 400, 96)} color={C.teal} dur={3.6} width={2.2} />
      <Pill x={286} y={52} text="cabos submarinos" color={C.teal} />
      {pops.map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r={11} fill={C.violet} opacity={0.12} />
          <circle cx={x} cy={y} r={4} fill={C.violet} />
        </g>
      ))}
      <DNode x={170} y={100} icon="region" size={32} label="us-east-1" tone={C.teal} labelPos="left" />
      <DNode x={400} y={96} icon="region" size={32} label="eu-west-1" tone={C.teal} labelPos="right" />
      <DNode x={220} y={216} icon="region" size={32} label="sa-east-1" tone={C.teal} labelPos="left" />
      {/* usuário → PoP (terceiros) → backbone */}
      <DNode x={498} y={248} icon="user" size={30} label="Usuário" tone={C.ink} />
      <Flow d={Q(484, 238, 480, 170, 460, 134)} color={C.muted} dashed dur={2.4} particles={1} />
      <Flow d={L(452, 128, 414, 106)} color={C.violet} dur={1} particles={1} delay={1.2} />
      <Pill x={430} y={196} text="redes de terceiros" color={C.muted} />
      <g transform="translate(20 268)">
        <circle cx={6} cy={6} r={4} fill={C.violet} />
        <text x={16} y={10} fontSize={10} fill={C.muted}>Ponto de presença</text>
        <line x1={120} x2={146} y1={6} y2={6} stroke={C.teal} strokeWidth={2.2} />
        <text x={152} y={10} fontSize={10} fill={C.muted}>Rede privada AWS</text>
      </g>
    </Diagram>
  )
}

/** Local Zones: infraestrutura perto do centro urbano, ligada à região. */
export function LocalZonesDiagram() {
  const city = [
    [30, 60], [52, 90], [78, 70], [100, 110], [126, 80], [150, 96],
  ]
  return (
    <Diagram h={280} label="Local Zone próxima a um centro urbano">
      <g transform="translate(20 90)">
        {city.map(([x, h], i) => (
          <rect key={i} x={x - 14} y={120 - h} width={20} height={h} rx={2} fill="#13223F" stroke={C.sky} strokeOpacity={0.35} />
        ))}
        <line x1={0} x2={180} y1={120} y2={120} stroke={C.line} />
        <text x={90} y={140} textAnchor="middle" fontSize={11} fontWeight={600} fill={C.ink}>Grande centro urbano</text>
      </g>
      <DNode x={110} y={58} icon="users" size={30} label="Usuários" tone={C.ink} labelPos="right" />
      <DNode x={290} y={150} icon="local-zones" size={44} label="Local Zone" sub="perto da cidade" tone={C.orange} highlight />
      <DNode x={490} y={150} icon="region" size={40} label="Região AWS" sub="mais distante" tone={C.teal} />
      <Flow d={Q(130, 70, 240, 80, 268, 132)} color={C.orange} dur={1.1} />
      <Flow d={L(316, 150, 466, 150)} color={C.teal} dur={3} dashed />
      <Pill x={392} y={132} text="extensão da região" color={C.teal} />
    </Diagram>
  )
}
