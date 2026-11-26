import { useEffect, useRef, useState } from 'react'

type P = { x: number; y: number }

/**
 * Interpola posições quando o layout muda: nós existentes deslizam,
 * nós novos nascem na posição atual do ancestral mais próximo.
 */
export function useTween(targets: Map<string, P>, parentOf: (id: string) => string | undefined, ms = 700) {
  const [pos, setPos] = useState(targets)
  const cur = useRef(targets)

  useEffect(() => {
    const from = new Map<string, P>()
    for (const [id, t] of targets) {
      const c = cur.current.get(id)
      if (c) {
        from.set(id, c)
        continue
      }
      let p = parentOf(id)
      let pp: P | undefined
      while (p && !(pp = cur.current.get(p))) p = parentOf(p)
      from.set(id, pp ?? t)
    }
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const start = performance.now()
    let raf = 0
    const step = (now: number) => {
      const k = reduce ? 1 : Math.min(1, (now - start) / ms)
      const e = 1 - Math.pow(1 - k, 4)
      const m = new Map<string, P>()
      for (const [id, t] of targets) {
        const f = from.get(id)!
        m.set(id, { x: f.x + (t.x - f.x) * e, y: f.y + (t.y - f.y) * e })
      }
      cur.current = m
      setPos(m)
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targets])

  return pos
}
