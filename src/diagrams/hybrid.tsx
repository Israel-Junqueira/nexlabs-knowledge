import { C, DNode, Diagram, Flow, L, Pill, Q, Zone } from './kit'

/** Outposts dentro do datacenter do cliente: Service Link e Local Gateway. */
export function OutpostsDiagram() {
  return (
    <Diagram h={320} label="AWS Outposts no datacenter do cliente">
      <Zone x={12} y={24} w={326} h={274} label="Datacenter da empresa" color={C.muted} icon="corporate-dc" fill={0.04} />
      <DNode x={234} y={118} icon="outposts-rack" size={52} label="Outposts Rack" sub="hardware da AWS" tone={C.orange} highlight />
      <DNode x={74} y={118} icon="servers" size={40} label="Rede local" sub="servidores, usuários" tone={C.ink} />
      <DNode x={154} y={222} icon="gateway" size={32} label="Local Gateway" labelPos="bottom" tone={C.orange} />
      <Flow d={Q(234, 184, 230, 222, 172, 222)} color={C.orange} dur={1.4} particles={1} />
      <Flow d={Q(136, 222, 76, 222, 74, 178)} color={C.orange} dur={1.4} particles={1} delay={0.7} />
      <text x={175} y={286} textAnchor="middle" fontSize={10} fill={C.muted}>cliente: espaço · energia · refrigeração · segurança</text>

      <Zone x={410} y={60} w={138} h={180} label="Região AWS" color={C.teal} fill={0.04} />
      <DNode x={479} y={148} icon="region" size={44} sub="serviços AWS" tone={C.teal} />
      <Flow d={Q(262, 112, 360, 90, 456, 140)} color={C.teal} dur={2} particles={3} width={2.4} />
      <Pill x={360} y={86} text="Service Link" color={C.teal} />
    </Diagram>
  )
}

/** Wavelength: celular 5G → ERB → transporte → Wavelength Zone → região. */
export function WavelengthDiagram() {
  return (
    <Diagram h={320} label="Caminho físico do AWS Wavelength em uma rede 5G">
      <Zone x={86} y={22} w={312} h={270} label="Rede da operadora 5G" color={C.pink} fill={0.03} dashed />
      <DNode x={40} y={168} icon="phone" size={34} label="Celular 5G" sub="Barra Bonita" tone={C.ink} />
      {[78, 168, 258].map((y, i) => (
        <DNode key={y} x={140} y={y} icon="antenna" size={i === 1 ? 36 : 28} label={i === 1 ? 'Antena (ERB)' : undefined} tone={i === 1 ? C.pink : C.muted} />
      ))}
      <Flow d={L(58, 168, 118, 168)} color={C.pink} dur={0.7} particles={2} />
      <DNode x={240} y={168} icon="fiber" size={34} label="Transporte" sub="fibra ou rádio" tone={C.sky} />
      <Flow d={L(158, 168, 218, 168)} color={C.sky} dur={0.8} particles={1} />
      <Flow d={Q(156, 84, 200, 110, 222, 148)} color={C.muted} flow={false} opacity={0.45} />
      <Flow d={Q(156, 252, 200, 226, 222, 188)} color={C.muted} flow={false} opacity={0.45} />

      <Zone x={286} y={92} w={100} h={150} label="Wavelength" color={C.orange} fill={0.07} />
      <DNode x={336} y={146} icon="ec2" size={30} label="EC2" tone={C.orange} />
      <DNode x={336} y={204} icon="ebs" size={26} tone={C.green} />
      <text x={336} y={234} textAnchor="middle" fontSize={9.5} fill={C.muted}>EBS</text>
      <Flow d={L(262, 166, 318, 150)} color={C.orange} dur={0.8} particles={2} />

      <Zone x={420} y={72} w={130} h={190} label="Região principal" color={C.teal} fill={0.04} />
      <DNode x={485} y={130} icon="rds" size={32} label="RDS" tone={C.sky} />
      <DNode x={485} y={208} icon="dynamodb" size={32} label="DynamoDB" tone={C.sky} />
      <Flow d={Q(352, 140, 400, 120, 466, 130)} color={C.teal} dur={1.8} particles={1} dashed />
      <text x={20} y={310} fontSize={10.5} fill={C.muted}>A AWS fica em pontos estratégicos da operadora — não em todas as antenas.</text>
    </Diagram>
  )
}

/** Visão do grupo híbrido/edge: três lugares onde a AWS pode estar. */
export function HybridEdgeDiagram() {
  return (
    <Diagram h={270} label="Outposts, Wavelength e Local Zones lado a lado">
      {[
        { x: 10, t: 'Outposts', s: 'no datacenter do cliente', c: C.orange },
        { x: 193, t: 'Wavelength', s: 'na rede 5G da operadora', c: C.pink },
        { x: 376, t: 'Local Zones', s: 'perto de centros urbanos', c: C.sky },
      ].map((p) => (
        <g key={p.t}>
          <rect x={p.x} y={10} width={174} height={250} rx={14} fill="#0B1528" stroke={p.c} strokeOpacity={0.4} />
          <text x={p.x + 87} y={228} textAnchor="middle" fontSize={12.5} fontWeight={700} fill={C.ink}>{p.t}</text>
          <text x={p.x + 87} y={244} textAnchor="middle" fontSize={10} fill={C.muted}>{p.s}</text>
        </g>
      ))}
      {/* Outposts */}
      <Zone x={26} y={84} w={108} h={110} color={C.muted} fill={0.05} />
      <DNode x={80} y={140} icon="outposts" size={40} tone={C.orange} />
      <DNode x={150} y={44} icon="region" size={24} tone={C.teal} />
      <Flow d={Q(100, 124, 140, 100, 150, 60)} color={C.teal} dur={1.6} particles={2} />
      {/* Wavelength */}
      <DNode x={226} y={150} icon="phone" size={28} tone={C.ink} />
      <DNode x={280} y={110} icon="antenna" size={28} tone={C.pink} />
      <DNode x={330} y={62} icon="wavelength" size={36} tone={C.orange} />
      <Flow d={L(240, 140, 266, 120)} color={C.pink} dur={0.6} particles={1} />
      <Flow d={L(294, 98, 314, 80)} color={C.pink} dur={0.6} particles={1} delay={0.3} />
      {/* Local Zones */}
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={398 + i * 18} y={170 - [36, 56, 44, 64][i]} width={14} height={[36, 56, 44, 64][i]} rx={2} fill="#13223F" stroke={C.sky} strokeOpacity={0.4} />
      ))}
      <DNode x={500} y={120} icon="local-zones" size={34} tone={C.orange} />
      <DNode x={526} y={40} icon="region" size={22} tone={C.teal} />
      <Flow d={L(470, 140, 484, 128)} color={C.sky} dur={0.5} particles={1} />
      <Flow d={L(506, 100, 522, 56)} color={C.teal} dashed dur={1.6} particles={1} />
    </Diagram>
  )
}

type ConnKind = 's2s' | 'dx' | 'client-vpn'

function ConnRow({ kind, y }: { kind: ConnKind; y: number }) {
  if (kind === 's2s')
    return (
      <g>
        <text x={14} y={y - 40} fontSize={11} fontWeight={700} fill={C.violet}>SITE-TO-SITE VPN · rede ↔ rede</text>
        <DNode x={44} y={y} icon="building" size={32} label="Empresa" tone={C.ink} />
        <DNode x={124} y={y} icon="customer-gateway" size={28} label="Gateway" tone={C.violet} />
        <DNode x={280} y={y} icon="internet" size={34} label="Internet" tone={C.muted} />
        <rect x={142} y={y - 9} width={256} height={18} rx={9} fill={C.violet} fillOpacity={0.08} stroke={C.violet} strokeOpacity={0.6} />
        <Flow d={L(146, y, 394, y)} color={C.violet} dur={1.6} particles={3} width={1} opacity={0.2} />
        <Pill x={210} y={y - 24} text="túnel IPsec" color={C.violet} />
        <DNode x={424} y={y} icon="vpn-gateway" size={28} label="VPN" tone={C.violet} />
        <DNode x={512} y={y} icon="vpc" size={34} label="VPC" tone={C.violet} />
        <Flow d={L(62, y, 108, y)} color={C.violet} flow={false} />
        <Flow d={L(440, y, 493, y)} color={C.violet} flow={false} />
      </g>
    )
  if (kind === 'dx')
    return (
      <g>
        <text x={14} y={y - 40} fontSize={11} fontWeight={700} fill={C.violet}>DIRECT CONNECT · conexão dedicada</text>
        <DNode x={44} y={y} icon="building" size={32} label="Empresa" tone={C.ink} />
        <DNode x={300} y={y} icon="direct-connect" size={36} label="Direct Connect" tone={C.violet} highlight />
        <DNode x={512} y={y} icon="vpc" size={34} label="AWS" tone={C.violet} />
        <Flow d={L(64, y, 280, y)} color={C.violet} dur={1.2} particles={3} width={4} />
        <Flow d={L(320, y, 493, y)} color={C.violet} dur={1.2} particles={3} width={4} delay={0.4} />
        <Pill x={170} y={y - 24} text="link dedicado · previsível" color={C.violet} />
        <text x={410} y={y + 30} textAnchor="middle" fontSize={10} fill={C.muted}>não é "VPN mais rápida"</text>
      </g>
    )
  return (
    <g>
      <text x={14} y={y - 40} fontSize={11} fontWeight={700} fill={C.violet}>CLIENT VPN · usuário ↔ rede</text>
      <DNode x={44} y={y} icon="laptop" size={32} label="Notebook" sub="em casa" tone={C.ink} />
      <DNode x={200} y={y} icon="internet" size={30} label="Internet" tone={C.muted} />
      <rect x={66} y={y - 7} width={232} height={14} rx={7} fill={C.violet} fillOpacity={0.08} stroke={C.violet} strokeOpacity={0.5} />
      <Flow d={L(68, y, 296, y)} color={C.violet} dur={1.4} particles={2} width={1} opacity={0.2} />
      <DNode x={318} y={y} icon="client-vpn" size={34} label="Client VPN" tone={C.violet} highlight />
      <Zone x={392} y={y - 40} w={156} h={80} label="Recursos privados" color={C.violet} fill={0.04} dashed />
      <DNode x={438} y={y + 10} icon="ec2" size={26} tone={C.orange} />
      <DNode x={500} y={y + 10} icon="database" size={26} tone={C.sky} />
      <Flow d={L(338, y, 420, y + 8)} color={C.violet} dur={1} particles={1} />
    </g>
  )
}

export const S2sDiagram = () => (
  <Diagram h={130} label="Site-to-Site VPN">
    <ConnRow kind="s2s" y={74} />
  </Diagram>
)
export const DxDiagram = () => (
  <Diagram h={130} label="Direct Connect">
    <ConnRow kind="dx" y={74} />
  </Diagram>
)
export const ClientVpnDiagram = () => (
  <Diagram h={140} label="Client VPN">
    <ConnRow kind="client-vpn" y={74} />
  </Diagram>
)
export const HybridConnDiagram = () => (
  <Diagram h={390} label="Comparação entre Site-to-Site VPN, Direct Connect e Client VPN">
    <ConnRow kind="s2s" y={74} />
    <line x1={14} x2={546} y1={128} y2={128} stroke={C.line} strokeDasharray="2 5" />
    <ConnRow kind="dx" y={196} />
    <line x1={14} x2={546} y1={250} y2={250} stroke={C.line} strokeDasharray="2 5" />
    <ConnRow kind="client-vpn" y={318} />
  </Diagram>
)

/** Systems Manager: administrador → Session Manager → nós gerenciados. */
export function SsmDiagram() {
  return (
    <Diagram h={320} label="AWS Systems Manager gerenciando EC2 e servidores locais">
      <DNode x={50} y={150} icon="user" size={36} label="Administrador" tone={C.ink} />
      <DNode x={214} y={150} icon="systems-manager" size={48} label="Systems Manager" tone={C.pink} highlight />
      <Flow d={L(72, 150, 186, 150)} color={C.pink} dur={1.2} particles={1} />
      {[
        ['ssm-session', 'Session'], ['ssm-run', 'Run Cmd'], ['ssm-patch', 'Patch'], ['ssm-inventory', 'Inventory'],
      ].map(([icon, t], i) => (
        <g key={t}>
          <DNode x={150 + i * 44} y={248} icon={icon} size={22} tone={C.pink} />
          <text x={150 + i * 44} y={280} textAnchor="middle" fontSize={9} fill={C.muted}>{t}</text>
        </g>
      ))}
      <Zone x={346} y={22} w={202} h={112} label="AWS" color={C.orange} fill={0.03} />
      <DNode x={446} y={84} icon="ec2" size={36} label="EC2" sub="Managed Node" labelPos="right" tone={C.orange} />
      <Zone x={346} y={166} w={202} h={112} label="Datacenter local" color={C.muted} fill={0.03} />
      <DNode x={446} y={226} icon="server" size={36} label="Servidor" sub="Managed Node" labelPos="right" tone={C.ink} />
      <Flow d={Q(240, 136, 330, 84, 424, 84)} color={C.pink} dur={1.6} particles={2} />
      <Flow d={Q(240, 164, 330, 226, 424, 226)} color={C.pink} dur={1.6} particles={2} delay={0.5} />
      <text x={280} y={310} textAnchor="middle" fontSize={10.5} fill={C.muted}>gerencia servidores — não conecta redes</text>
    </Diagram>
  )
}

/** Cenário Oracle: DBeaver → túnel SSM → Oracle 1521, sem porta aberta na internet. */
export function OracleDiagram() {
  return (
    <Diagram h={330} label="Acesso ao Oracle via port forwarding do Session Manager">
      <Zone x={10} y={30} w={150} h={210} label="Casa do dev" color={C.sky} fill={0.04} />
      <DNode x={85} y={100} icon="laptop" size={38} label="DBeaver" tone={C.ink} />
      <Pill x={85} y={160} text="localhost:11521" color={C.sky} mono />
      <text x={85} y={196} textAnchor="middle" fontSize={9.5} fill={C.muted}>AWS CLI +</text>
      <text x={85} y={209} textAnchor="middle" fontSize={9.5} fill={C.muted}>Session Manager Plugin</text>

      <DNode x={280} y={90} icon="ssm-session" size={40} label="Session Manager" sub="IAM · sessão criptografada" tone={C.pink} highlight />

      <Zone x={380} y={30} w={170} h={210} label="Empresa" color={C.muted} icon="building" fill={0.04} />
      <DNode x={430} y={104} icon="server" size={34} label="Windows" sub="SSM Agent" tone={C.ink} />
      <DNode x={506} y={104} icon="database" size={34} label="Oracle" sub=":1521" tone={C.sky} />
      <Pill x={465} y={196} text="192.168.1.50" color={C.muted} mono />

      <Flow d={Q(110, 90, 190, 60, 254, 84)} color={C.pink} dur={1.4} particles={2} />
      <Flow d={Q(404, 94, 350, 60, 306, 84)} color={C.pink} dur={1.4} particles={1} delay={0.3} />
      <text x={355} y={58} textAnchor="middle" fontSize={9} fill={C.muted}>agente conecta</text>
      <Flow d={L(448, 104, 488, 104)} color={C.sky} dur={0.8} particles={1} />

      <DNode x={280} y={276} icon="internet" size={30} label="Internet" tone={C.muted} />
      <Flow d={Q(298, 276, 420, 280, 452, 246)} color={C.red} flow={false} dashed opacity={0.6} />
      <text x={449} y={252} fontSize={15} fontWeight={700} fill={C.red}>✕</text>
      <text x={468} y={266} fontSize={10} fill={C.red}>porta 1521 fechada</text>
      <text x={468} y={279} fontSize={10} fill={C.red}>para a internet</text>
    </Diagram>
  )
}
