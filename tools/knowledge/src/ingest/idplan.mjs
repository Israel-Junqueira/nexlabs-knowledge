// id-plan: planeja ids livres SEM gravar nada (contrato: design.md, D7). Quem registra no ledger é só o proposal-apply.
const SLUG = '[a-z0-9]+(?:-[a-z0-9]+)*'
const FORMAT = {
  entity: new RegExp(`^[a-z][a-z0-9]*:${SLUG}$`),
  source: new RegExp(`^src:${SLUG}$`),
  claim: new RegExp(`^claim:${SLUG}$`),
  universe: new RegExp(`^nx:universe/${SLUG}$`),
  module: new RegExp(`^nx:module/${SLUG}$`),
  'module-key': /^[a-z][a-z0-9]*$/,
  local: new RegExp(`^[a-z][a-z0-9]*/${SLUG}$`),
}

/** Todo id que existe no catálogo, emitido ou aposentado, de qualquer tipo. */
export function takenIds(tree) {
  const taken = new Map()
  const ledger = tree['ids-ledger.json']
  for (const i of ledger?.issued ?? []) taken.set(i.id, 'emitido no ledger')
  for (const r of ledger?.retired ?? []) taken.set(r.id, 'aposentado no ledger')
  return taken
}

/** @param {{ type: string, id?: string, next?: boolean }[]} requests */
export function planIds(tree, requests, reserved = new Set()) {
  const taken = takenIds(tree)
  // Entregues nesta chamada (aceitos ou sugeridos): o mesmo id nunca sai duas vezes como livre.
  const given = new Set()
  const requested = new Set(requests.map((r) => r.id))
  const isFree = (id) => !taken.has(id) && !reserved.has(id) && !given.has(id)
  const out = []
  for (const r of requests) {
    if (r.type === 'module-key' && r.next) {
      const nums = [...taken.keys()].filter((k) => /^[a-z]+[0-9]+$/.test(k) && taken.get(k)).map((k) => Number(k.replace(/^[a-z]+/, '')))
      let n = Math.max(0, ...nums) + 1
      const key = () => `m${String(n).padStart(2, '0')}`
      while (!isFree(key()) || requested.has(key())) n++
      given.add(key())
      out.push({ type: 'module-key', requested: null, id: key(), available: true, reasons: [] })
      continue
    }
    const format = FORMAT[r.type]
    if (!format) {
      out.push({ type: r.type, requested: r.id ?? null, id: null, available: false, reasons: [`tipo "${r.type}" desconhecido`] })
      continue
    }
    const reasons = []
    if (!format.test(r.id)) reasons.push('formato inválido para o tipo')
    if (taken.has(r.id)) reasons.push(`já ${taken.get(r.id)}`)
    if (reserved.has(r.id)) reasons.push('já usado por outro item da proposta')
    if (given.has(r.id)) reasons.push('já pedido nesta mesma chamada')
    let suggestion = null
    if (reasons.length && format.test(r.id)) {
      for (let n = 2; n < 1000 && !suggestion; n++) if (isFree(`${r.id}-${n}`) && !requested.has(`${r.id}-${n}`)) suggestion = `${r.id}-${n}`
    }
    if (!reasons.length) given.add(r.id)
    if (suggestion) given.add(suggestion)
    out.push({ type: r.type, requested: r.id, id: reasons.length ? null : r.id, available: !reasons.length, reasons, ...(suggestion ? { suggestion } : {}) })
  }
  return { plan: out }
}
