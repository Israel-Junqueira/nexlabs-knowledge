// Carregador do catálogo (A3.4), parte pura: sem dependência do Vite, testável no Node.
// Recebe os arquivos JSON como o import.meta.glob os entrega ({ caminho de importação: valor }) e devolve
// o catálogo no formato de tools/knowledge/src/load.mjs: chaves relativas a knowledge/, separador "/".
// Só entram os arquivos que o adaptador lê em tempo de execução (lista permitida); validação, governança
// e pesquisa ficam fora do pacote. Qualquer divergência interrompe o carregamento (sem fallback).

/** Arquivos que a aplicação lê em tempo de execução, relativos a knowledge/. */
export const RUNTIME_PREFIXES = ['modules/', 'entities/'] as const
export const RUNTIME_FILES = ['relations/catalog.json', 'universes.json'] as const

export function isRuntimeFile(rel: string): boolean {
  if (!rel.endsWith('.json')) return false
  return RUNTIME_FILES.some((f) => f === rel) || RUNTIME_PREFIXES.some((p) => rel.startsWith(p))
}

export class CatalogLoadError extends Error {}

/**
 * Normaliza as chaves do glob. `prefix` é o caminho de importação da pasta knowledge/ (com "/" no fim).
 * As chaves saem em ordem alfabética, para o resultado não depender da ordem em que o glob as entrega.
 */
export function toCatalog(files: Record<string, unknown>, prefix: string): Record<string, unknown> {
  if (!prefix.endsWith('/')) throw new CatalogLoadError(`prefixo sem "/" no fim: ${prefix}`)
  const out: Record<string, unknown> = {}
  for (const path of Object.keys(files).sort()) {
    if (!path.startsWith(prefix)) throw new CatalogLoadError(`arquivo fora do catálogo: ${path}`)
    const rel = path.slice(prefix.length).replace(/\\/g, '/')
    if (!isRuntimeFile(rel)) throw new CatalogLoadError(`arquivo fora da lista permitida: ${rel}`)
    if (files[path] === undefined) throw new CatalogLoadError(`arquivo sem conteúdo: ${rel}`)
    out[rel] = files[path]
  }
  if (Object.keys(out).length === 0) throw new CatalogLoadError('catálogo vazio')
  return out
}
