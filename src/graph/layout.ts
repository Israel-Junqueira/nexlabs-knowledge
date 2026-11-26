export interface Placed {
  x: number
  y: number
  depth: number
  angle: number
}

/** Raio de cada anel (profundidade) e espaço mínimo de arco por folha. */
const RING = [0, 330, 610, 850, 1060, 1240]
const ARC = [0, 260, 150, 132, 116, 108]

/**
 * Layout radial "galáxia": o nó raiz no centro e cada nível num anel.
 * O ângulo de cada sub-árvore é proporcional ao espaço que suas folhas visíveis exigem,
 * então os ramos expandidos ganham espaço e os demais se acomodam.
 */
export function radialLayout(rootId: string, visibleChildren: (id: string) => string[]): Map<string, Placed> {
  let scale = 1
  const out = new Map<string, Placed>()

  for (let attempt = 0; attempt < 6; attempt++) {
    const radius = (d: number) => (d <= 1 ? RING[d] : RING[1] + (RING[Math.min(d, 5)] - RING[1]) * scale)
    const req = new Map<string, number>()
    const need = (id: string, d: number): number => {
      const kids = visibleChildren(id)
      const own = d === 0 ? 0 : ARC[Math.min(d, 5)] / radius(d)
      const sum = kids.reduce((s, k) => s + need(k, d + 1), 0)
      const v = Math.max(own, sum)
      req.set(id, v)
      return v
    }
    const total = need(rootId, 0)
    if (total > Math.PI * 2 * 0.98 && attempt < 5) {
      scale *= (total / (Math.PI * 2)) * 1.04
      continue
    }

    out.clear()
    out.set(rootId, { x: 0, y: 0, depth: 0, angle: 0 })
    const groups = visibleChildren(rootId)
    const slack = Math.max(0, Math.PI * 2 - total)
    // Grupos começam no topo-esquerdo e giram no sentido horário.
    let a = -Math.PI * 0.82
    for (const g of groups) {
      const span = (req.get(g) ?? 0) + slack / groups.length
      place(g, a, a + span, 1)
      a += span
    }

    function place(id: string, a0: number, a1: number, d: number, stagger = 0) {
      const mid = (a0 + a1) / 2
      const r = radius(d) + stagger
      out.set(id, { x: Math.cos(mid) * r, y: Math.sin(mid) * r, depth: d, angle: mid })
      const kids = visibleChildren(id)
      if (!kids.length) return
      const sum = kids.reduce((s, k) => s + (req.get(k) ?? 0), 0)
      // filhos agrupados em torno do pai, sem exceder a fatia disponível
      const width = Math.min(a1 - a0, Math.max(sum, sum * 1.35))
      let c = mid - width / 2
      // folhas vizinhas alternam o raio (efeito "leque") para os rótulos não colidirem
      const leaves = d + 1 >= 3 && kids.length > 2
      kids.forEach((k, i) => {
        const w = ((req.get(k) ?? 0) / sum) * width
        const isLeaf = visibleChildren(k).length === 0
        place(k, c, c + w, d + 1, leaves && isLeaf && i % 2 ? 64 : 0)
        c += w
      })
    }
    break
  }
  return out
}

