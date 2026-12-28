// Fonte do registry só no build de teste (`npm run build:multi`): o catálogo real mais o módulo FICTÍCIO das
// fixtures (namespace demo) depois de um proposal-apply numa cópia delas (prepare.mjs). Nada daqui entra no build publicado.
import { catalog as real } from '../../src/knowledge/catalog'
import { toCatalog, type Catalog } from './merge'

const fixture = import.meta.glob(
  [
    '../output/applied-catalog/modules/**/*.json',
    '../output/applied-catalog/entities/**/*.json',
    '../output/applied-catalog/relations/catalog.json',
    '../output/applied-catalog/universes.json',
  ],
  { eager: true, import: 'default' },
)

export const catalog: Catalog = toCatalog(real, fixture, '../output/applied-catalog/')
export const moduleKeys: readonly string[] = ['m01', 'd01', 'd02']
