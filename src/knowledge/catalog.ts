// Carregador do catálogo (A3.4), parte do Vite: embute no pacote só os arquivos da lista permitida
// (ver catalog-core.ts). Eager: o build continua um arquivo único, sem busca de dados pela rede.
// Os padrões abaixo precisam ser literais (exigência do Vite) e corresponder a RUNTIME_PREFIXES/RUNTIME_FILES;
// se divergirem, toCatalog interrompe o carregamento e o teste do carregador falha.
import { toCatalog } from './catalog-core'

const files = import.meta.glob(
  ['../../knowledge/modules/**/*.json', '../../knowledge/entities/**/*.json', '../../knowledge/relations/catalog.json', '../../knowledge/universes.json'],
  { eager: true, import: 'default' },
)

export const catalog = toCatalog(files, '../../knowledge/')
