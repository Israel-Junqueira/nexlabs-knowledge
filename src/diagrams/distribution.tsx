import { useEffect, useState } from 'react'
import { C, DNode, Diagram, Flow, L, Pill, Q, Step, Zone } from './kit'

/** Resolução DNS com Route 53. */
export function DnsDiagram() {
  return (
    <Diagram h={290} label="Resolução DNS com Route 53">
      <DNode x={56} y={130} icon="laptop" size={38} label="Usuário" sub="app.empresa.com.br" tone={C.ink} />
      <DNode x={208} y={130} icon="dns" size={38} label="Resolver DNS" tone={C.sky} />
      <DNode x={350} y={130} icon="route53" size={44} label="Route 53" sub="Hosted Zone" tone={C.violet} highlight />
      <Flow d={L(82, 124, 184, 124)} color={C.sky} dur={1.4} particles={1} />
      <Flow d={L(232, 124, 324, 124)} color={C.sky} dur={1.4} particles={1} delay={0.6} />
      <Flow d={Q(326, 148, 200, 216, 80, 154)} color={C.violet} dur={2.2} particles={1} delay={1.2} />
      <Step x={133} y={108} n={1} />
      <Step x={278} y={108} n={2} />
      <Pill x={210} y={190} text="3 · responde IP ou Alias" color={C.violet} />
      <Zone x={430} y={34} w={116} h={222} label="Destinos" color={C.green} dashed fill={0.03} />
      <DNode x={488} y={84} icon="cloudfront" size={32} label="CloudFront" tone={C.violet} />
      <DNode x={488} y={150} icon="elb" size={32} label="Load Balancer" tone={C.violet} />
      <DNode x={488} y={216} icon="s3" size={32} label="Bucket S3" tone={C.green} />
      <Flow d={Q(70, 168, 260, 330, 466, 220)} color={C.green} dur={2.6} particles={1} delay={2} opacity={0.5} />
      <Step x={262} y={262} n={4} color={C.green} />
    </Diagram>
  )
}

/** Laboratório: delegação de aws.nexlabs.com.br do Cloudflare para o Route 53. */
export function DelegationDiagram() {
  return (
    <Diagram h={320} label="Delegação do subdomínio aws.nexlabs.com.br para o Route 53">
      <Zone x={12} y={40} w={170} h={200} label="Cloudflare · nexlabs.com.br" color={C.amber} fill={0.04} />
      <DNode x={97} y={100} icon="dns" size={36} tone={C.amber} />
      <Pill x={97} y={156} text="aws  NS  ns-…awsdns…" color={C.amber} mono />
      <text x={97} y={186} textAnchor="middle" fontSize={10} fill={C.muted}>4 servidores NS</text>
      <text x={97} y={200} textAnchor="middle" fontSize={10} fill={C.muted}>copiados do Route 53</text>

      <Zone x={208} y={40} w={186} h={200} label="Route 53 · Public Hosted Zone" color={C.violet} fill={0.05} />
      <DNode x={301} y={98} icon="r53-hosted-zone" size={40} tone={C.violet} highlight />
      <Pill x={301} y={148} text="aws.nexlabs.com.br" color={C.violet} mono />
      <Pill x={262} y={186} text="A" color={C.sky} mono />
      <Pill x={318} y={186} text="Alias" color={C.sky} mono />
      <text x={301} y={220} textAnchor="middle" fontSize={10} fill={C.muted}>registros criados no lab</text>

      <DNode x={482} y={140} icon="s3" size={42} label="Bucket S3" sub="site estático" tone={C.green} />
      <Flow d={L(182, 120, 208, 120)} color={C.amber} dur={0.8} particles={1} width={2} />
      <Pill x={196} y={262} text="delegação: a autoridade do subdomínio passa para o Route 53" color={C.amber} />
      <Flow d={Q(340, 186, 420, 186, 458, 152)} color={C.green} dur={1.6} />
      <Flow d={Q(30, 290, 300, 300, 482, 186)} color={C.muted} dur={3.2} dashed particles={1} opacity={0.45} />
      <text x={30} y={312} fontSize={10} fill={C.muted}>visitante → aws.nexlabs.com.br → site no S3</text>
    </Diagram>
  )
}

/** As 7 políticas de roteamento como mini-ilustrações. */
export function RoutingDiagram() {
  const cell = (i: number) => ({ x: 8 + (i % 4) * 138, y: i < 4 ? 8 : 150 })
  const P = [
    { t: 'Simple', s: 'um destino' },
    { t: 'Weighted', s: 'pesos' },
    { t: 'Latency', s: 'menor latência' },
    { t: 'Failover', s: 'saúde define' },
    { t: 'Geolocation', s: 'local do usuário' },
    { t: 'Geoproximity', s: 'proximidade + ajuste' },
    { t: 'Multivalue', s: 'vários valores' },
  ]
  return (
    <Diagram h={290} label="Sete políticas de roteamento do Route 53">
      {P.map((p, i) => {
        const { x, y } = cell(i)
        const cx = x + 66
        return (
          <g key={p.t}>
            <rect x={x} y={y} width={130} height={132} rx={12} fill="#0B1528" stroke={C.line} />
            <text x={cx} y={y + 112} textAnchor="middle" fontSize={11.5} fontWeight={700} fill={C.ink}>{p.t}</text>
            <text x={cx} y={y + 125} textAnchor="middle" fontSize={9.5} fill={C.muted}>{p.s}</text>
            <circle cx={x + 22} cy={y + 50} r={8} fill={C.violet} />
            {i === 0 && <Flow d={L(x + 32, y + 50, x + 100, y + 50)} color={C.violet} dur={1.2} particles={1} />}
            {i === 0 && <rect x={x + 102} y={y + 40} width={16} height={20} rx={3} fill="none" stroke={C.green} />}
            {i === 1 && (
              <>
                <Flow d={Q(x + 32, y + 50, x + 70, y + 26, x + 102, y + 28)} color={C.violet} dur={1.1} particles={2} width={3} />
                <Flow d={Q(x + 32, y + 50, x + 70, y + 74, x + 102, y + 72)} color={C.violet} dur={1.6} particles={1} width={1} />
                <text x={x + 112} y={y + 32} fontSize={10} fill={C.ink}>70</text>
                <text x={x + 112} y={y + 76} fontSize={10} fill={C.muted}>30</text>
              </>
            )}
            {i === 2 && (
              <>
                <Flow d={L(x + 32, y + 50, x + 74, y + 30)} color={C.green} dur={0.7} particles={1} width={2.4} />
                <Flow d={Q(x + 32, y + 50, x + 80, y + 90, x + 112, y + 74)} color={C.muted} flow={false} dashed />
                <circle cx={x + 82} cy={y + 26} r={6} fill="none" stroke={C.green} />
                <circle cx={x + 118} cy={y + 72} r={6} fill="none" stroke={C.muted} />
              </>
            )}
            {i === 3 && (
              <>
                <Flow d={L(x + 32, y + 50, x + 96, y + 28)} color={C.red} flow={false} dashed opacity={0.6} />
                <text x={x + 102} y={y + 32} fontSize={12} fill={C.red}>✕</text>
                <Flow d={L(x + 32, y + 50, x + 96, y + 74)} color={C.green} dur={1} particles={1} />
                <rect x={x + 100} y={y + 64} width={16} height={20} rx={3} fill="none" stroke={C.green} />
              </>
            )}
            {i === 4 && (
              <>
                <path d={`M${x + 84} ${y + 34}c-8 0-14 6-14 13 0 10 14 22 14 22s14-12 14-22c0-7-6-13-14-13z`} fill="none" stroke={C.sky} />
                <circle cx={x + 84} cy={y + 47} r={4} fill={C.sky} />
                <Flow d={L(x + 32, y + 50, x + 68, y + 50)} color={C.sky} dur={1} particles={1} />
              </>
            )}
            {i === 5 && (
              <>
                {[12, 22, 32].map((r) => <circle key={r} cx={x + 90} cy={y + 50} r={r} fill="none" stroke={C.sky} strokeOpacity={0.6 - r / 80} />)}
                <circle cx={x + 90} cy={y + 50} r={4} fill={C.sky} />
                <Flow d={L(x + 32, y + 50, x + 76, y + 50)} color={C.sky} dur={1} particles={1} />
              </>
            )}
            {i === 6 && (
              <>
                {[26, 50, 74].map((yy) => (
                  <g key={yy}>
                    <Flow d={L(x + 32, y + 50, x + 92, y + yy)} color={C.violet} dur={1.2} particles={1} opacity={0.5} />
                    <rect x={x + 94} y={y + yy - 8} width={14} height={16} rx={3} fill="none" stroke={C.green} />
                    <text x={x + 114} y={y + yy + 4} fontSize={9} fill={C.green}>✓</text>
                  </g>
                ))}
              </>
            )}
          </g>
        )
      })}
      <g transform="translate(422 158)">
        <rect width={130} height={124} rx={12} fill="none" stroke={C.line} strokeDasharray="3 4" />
        <circle cx={22} cy={30} r={8} fill={C.violet} />
        <text x={36} y={34} fontSize={10} fill={C.muted}>consulta DNS</text>
        <rect x={15} y={52} width={14} height={16} rx={3} fill="none" stroke={C.green} />
        <text x={36} y={64} fontSize={10} fill={C.muted}>destino</text>
        <text x={15} y={96} fontSize={10} fill={C.muted}>✓ saudável</text>
        <text x={15} y={110} fontSize={10} fill={C.muted}>✕ falhou</text>
      </g>
    </Diagram>
  )
}

/** CloudFront: alterna entre cache HIT e MISS; ACM em us-east-1 e OAC protegendo o S3. */
export function CloudFrontDiagram() {
  const [hit, setHit] = useState(true)
  useEffect(() => {
    const t = setInterval(() => setHit((h) => !h), 4200)
    return () => clearInterval(t)
  }, [])
  return (
    <Diagram h={320} label="CloudFront com cache, certificado ACM e origem S3 privada com OAC">
      <DNode x={52} y={70} icon="route53" size={30} label="Route 53" sub="Alias" tone={C.violet} />
      <DNode x={52} y={196} icon="users" size={38} label="Usuários" tone={C.ink} />
      <Flow d={L(52, 106, 52, 168)} color={C.violet} flow={false} dashed opacity={0.5} />

      <Zone x={140} y={128} w={150} h={150} label="Edge Location" color={C.violet} fill={0.06} />
      <DNode x={215} y={190} icon="cloudfront" size={46} tone={C.violet} highlight />
      <Pill x={215} y={250} text={hit ? 'cache HIT' : 'cache MISS'} color={hit ? C.green : C.amber} />

      <DNode x={215} y={52} icon="acm" size={32} label="ACM · us-east-1" labelPos="right" tone={C.red} />
      <Flow d={L(215, 72, 215, 140)} color={C.red} flow={false} dashed opacity={0.6} />
      <text x={226} y={112} fontSize={10} fill={C.muted}>HTTPS</text>

      <DNode x={398} y={196} icon="lock" size={30} label="OAC" tone={C.amber} />
      <Zone x={446} y={128} w={104} h={150} label="Origem" color={C.green} fill={0.04} />
      <DNode x={498} y={196} icon="s3" size={42} sub="bucket privado" tone={C.green} />

      {hit ? (
        <g key="hit">
          <Flow d={Q(76, 190, 130, 170, 186, 184)} color={C.green} dur={1} particles={2} />
          <Flow d={Q(186, 202, 130, 226, 76, 206)} color={C.green} dur={1} particles={2} delay={0.5} />
        </g>
      ) : (
        <g key="miss">
          <Flow d={Q(76, 190, 130, 170, 186, 184)} color={C.amber} dur={1} particles={1} />
          <Flow d={L(244, 190, 380, 190)} color={C.amber} dur={1.3} particles={1} delay={0.5} />
          <Flow d={L(416, 190, 470, 190)} color={C.amber} dur={0.8} particles={1} delay={1} />
          <Flow d={Q(470, 206, 330, 236, 244, 206)} color={C.green} dur={1.6} particles={2} delay={1.4} />
          <Flow d={Q(186, 202, 130, 226, 76, 206)} color={C.green} dur={1} particles={1} delay={2.2} />
        </g>
      )}
      <text x={20} y={306} fontSize={10.5} fill={C.muted}>
        {hit ? 'Em cache: a Edge Location entrega direto — a origem nem é consultada.' : 'Fora do cache: busca na origem (via OAC) e pode guardar para os próximos.'}
      </text>
    </Diagram>
  )
}

/** S3 Transfer Acceleration: upload direto × entrada pela borda. */
export function S3TaDiagram() {
  return (
    <Diagram h={300} label="Upload para o S3 com e sem Transfer Acceleration">
      <text x={20} y={26} fontSize={11} fontWeight={700} fill={C.muted}>UPLOAD DIRETO</text>
      <DNode x={60} y={76} icon="laptop" size={34} label="Usuário" sub="Brasil" tone={C.ink} />
      <DNode x={490} y={76} icon="s3" size={38} label="Bucket" sub="EUA" tone={C.green} />
      <Flow d="M84 76 q40 -26 80 0 t80 0 t80 0 t80 0 t62 0" color={C.muted} dashed dur={4.4} />
      <Pill x={280} y={42} text="internet pública todo o caminho" color={C.muted} />

      <line x1={20} x2={540} y1={146} y2={146} stroke={C.line} strokeDasharray="2 5" />
      <text x={20} y={172} fontSize={11} fontWeight={700} fill={C.green}>COM S3 TRANSFER ACCELERATION</text>
      <DNode x={60} y={222} icon="laptop" size={34} label="Usuário" sub="Brasil" tone={C.ink} />
      <DNode x={178} y={222} icon="edge-location" size={38} label="Ponto de entrada" sub="próximo" tone={C.violet} highlight />
      <DNode x={490} y={222} icon="s3" size={38} label="Bucket" sub="EUA" tone={C.green} />
      <Flow d={L(84, 222, 154, 222)} color={C.violet} dur={0.8} particles={1} />
      <Flow d={L(202, 222, 466, 222)} color={C.teal} dur={1.6} particles={3} width={2.6} />
      <Pill x={334} y={200} text="rede global AWS" color={C.teal} />
      <text x={20} y={290} fontSize={10.5} fill={C.muted}>Acelera transferências PARA o S3. O CloudFront acelera a ENTREGA com cache.</text>
    </Diagram>
  )
}

/** Global Accelerator: IPs Anycast → PoP → rede global → endpoints. */
export function GlobalAcceleratorDiagram() {
  return (
    <Diagram h={330} label="Fluxo do AWS Global Accelerator">
      <DNode x={44} y={96} icon="user" size={30} label="Usuário" sub="Brasil" tone={C.ink} />
      <DNode x={44} y={232} icon="user" size={30} label="Usuário" sub="Europa" tone={C.ink} />
      <DNode x={176} y={40} icon="route53" size={28} label="Route 53 · Alias" labelPos="right" tone={C.violet} />
      <Pill x={176} y={142} text="IP estático 1" color={C.sky} mono />
      <Pill x={176} y={186} text="IP estático 2" color={C.sky} mono />
      <text x={176} y={214} textAnchor="middle" fontSize={9.5} fill={C.muted}>Anycast · redundância</text>
      <DNode x={176} y={96} icon="pop" size={26} tone={C.violet} />
      <DNode x={176} y={258} icon="pop" size={26} label="PoP próximo" tone={C.violet} />
      <Flow d={L(62, 96, 160, 96)} color={C.muted} dashed dur={1.2} particles={1} />
      <Flow d={L(62, 232, 160, 252)} color={C.muted} dashed dur={1.2} particles={1} delay={0.4} />
      <text x={110} y={86} textAnchor="middle" fontSize={9} fill={C.muted}>terceiros</text>

      <DNode x={290} y={170} icon="global-accelerator" size={44} label="Global Accelerator" tone={C.teal} highlight />
      <Flow d={Q(192, 96, 250, 110, 270, 148)} color={C.teal} dur={1.3} particles={1} />
      <Flow d={Q(192, 258, 250, 240, 270, 192)} color={C.teal} dur={1.3} particles={1} delay={0.6} />

      <Zone x={380} y={50} w={168} h={250} label="Região AWS" color={C.teal} icon="region" fill={0.03} />
      <DNode x={420} y={110} icon="alb" size={34} label="ALB" tone={C.violet} />
      <DNode x={420} y={196} icon="nlb" size={34} label="NLB" tone={C.violet} />
      <DNode x={500} y={150} icon="ec2" size={34} label="EC2" tone={C.orange} />
      <Flow d={Q(314, 170, 360, 120, 400, 112)} color={C.teal} dur={1.5} particles={2} width={2.2} />
      <Flow d={Q(314, 170, 360, 196, 400, 196)} color={C.teal} dur={1.5} particles={1} width={2.2} delay={0.5} />
      <Flow d={L(438, 118, 482, 144)} color={C.orange} dur={1} particles={1} />
      <text x={464} y={270} textAnchor="middle" fontSize={10} fill={C.muted}>endpoints configurados</text>
      <text x={20} y={318} fontSize={10.5} fill={C.muted}>Não hospeda nada: recebe nos IPs fixos e encaminha pela rede global AWS. Sem cache.</text>
    </Diagram>
  )
}

/** Visão do grupo: o que cada serviço de distribuição faz. */
export function DistributionDiagram() {
  const rows = [
    { icon: 'route53', name: 'Route 53', what: 'nome → destino', tone: C.violet, flow: 'dns' },
    { icon: 'cloudfront', name: 'CloudFront', what: 'entrega com cache', tone: C.violet, flow: 'cdn' },
    { icon: 's3', name: 'S3 Transfer Accel.', what: 'upload acelerado', tone: C.green, flow: 'up' },
    { icon: 'global-accelerator', name: 'Global Accelerator', what: 'IPs fixos + rede AWS', tone: C.teal, flow: 'ga' },
  ]
  return (
    <Diagram h={320} label="Finalidade de cada serviço de distribuição">
      {rows.map((r, i) => {
        const y = 40 + i * 76
        return (
          <g key={r.name}>
            <DNode x={36} y={y} icon={r.icon} size={34} tone={r.tone} />
            <text x={66} y={y - 2} fontSize={12} fontWeight={700} fill={C.ink}>{r.name}</text>
            <text x={66} y={y + 13} fontSize={10.5} fill={C.muted}>{r.what}</text>
            <DNode x={248} y={y} icon="user" size={24} tone={C.ink} />
            {r.flow === 'dns' && (
              <>
                <Flow d={L(264, y, 380, y)} color={r.tone} dur={1.2} particles={1} />
                <Pill x={420} y={y} text="IP / Alias" color={r.tone} mono />
                <Flow d={Q(380, y + 12, 320, y + 26, 264, y + 8)} color={r.tone} dur={1.2} particles={1} delay={0.6} opacity={0.4} />
              </>
            )}
            {r.flow === 'cdn' && (
              <>
                <DNode x={350} y={y} icon="edge-location" size={26} tone={C.violet} />
                <DNode x={500} y={y} icon="s3" size={26} tone={C.green} />
                <Flow d={L(334, y, 264, y)} color={C.green} dur={0.8} particles={2} />
                <Flow d={L(484, y, 366, y)} color={C.muted} dashed dur={2} particles={1} opacity={0.4} />
              </>
            )}
            {r.flow === 'up' && (
              <>
                <DNode x={330} y={y} icon="edge-location" size={26} tone={C.violet} />
                <DNode x={500} y={y} icon="s3" size={26} tone={C.green} />
                <Flow d={L(264, y, 314, y)} color={C.violet} dur={0.7} particles={1} />
                <Flow d={L(346, y, 484, y)} color={C.teal} dur={1.4} particles={2} width={2.2} />
              </>
            )}
            {r.flow === 'ga' && (
              <>
                <Pill x={320} y={y} text="2 × Anycast" color={C.sky} mono />
                <DNode x={500} y={y} icon="alb" size={26} tone={C.violet} />
                <Flow d={L(264, y, 280, y)} color={C.muted} flow={false} />
                <Flow d={L(362, y, 484, y)} color={C.teal} dur={1.3} particles={2} width={2.2} />
              </>
            )}
          </g>
        )
      })}
    </Diagram>
  )
}
