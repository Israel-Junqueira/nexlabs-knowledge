// Junta a fixture fictícia ao catálogo real, só em memória.
export type Catalog = Record<string, unknown>
type Lists = { universes: unknown[]; relations: unknown[] }

export function toCatalog(real: Catalog, files: Record<string, unknown>, prefix: string): Catalog {
  const out: Catalog = { ...real }
  for (const [path, value] of Object.entries(files)) {
    const rel = path.slice(prefix.length)
    // um módulo novo não tem chaves antigas (o kit não as cria); a fixture as traz para testar o validador
    if (rel.endsWith('/legacy-ids.json')) continue
    if (rel === 'universes.json') out[rel] = { ...(real[rel] as object), universes: [...(real[rel] as Lists).universes, ...(value as Lists).universes] }
    else if (rel === 'relations/catalog.json') out[rel] = { ...(real[rel] as object), relations: [...(real[rel] as Lists).relations, ...(value as Lists).relations] }
    else if (rel in real) throw new Error(`fixture colide com o catálogo real: ${rel}`)
    else out[rel] = value
  }
  // aresta só do teste, para desenhar o terceiro verbo novo (points-to)
  const edges = Object.keys(files).find((p) => /\/modules\/d01-[^/]+\/relations\.json$/.test(p))!.slice(prefix.length)
  const file = out[edges] as Lists
  out[edges] = {
    ...file,
    relations: [...file.relations, { id: 'demo:forno-a-lenha>points-to>demo:forno', source: 'demo:forno-a-lenha', target: 'demo:forno', verb: 'points-to', label: 'aponta para', explain: 'Relação fictícia, só do build de teste.' }],
  }
  return out
}
