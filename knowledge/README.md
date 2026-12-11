# knowledge/ — catálogo de conhecimento do NEXLABS

Dados do catálogo global (A3). Desde a A3.4 o app lê o M01 desta pasta (`src/knowledge/catalog.ts` → adaptador). Entram no pacote só os arquivos usados em tempo de execução: `modules/`, `entities/` e `relations/catalog.json`. Os demais (`ids-ledger.json`, `sources.json`, `universes.json`, `vocab/`, `decisions/`, `claims/`, `schema/`) servem à validação, à governança e à pesquisa e ficam fora do pacote. O conteúdo antigo do M01, que ficava no código da interface, foi removido na A3.4 (tarefa 4.1b.4) e está só no histórico do Git.
Desde a A3.2, a pasta contém o M01 extraído (6 universos, 65 entidades `active`, 5 `sketch`, 24 relações do catálogo e o módulo `m01-infra-global`).
Os arquivos do M01 foram gerados na A3.2 por `tools/knowledge/migration/extract-m01.mjs`, a partir da classificação aprovada. Desde a A3.4 o script só verifica (`npm run extract:m01`, em `tools/knowledge`) se a pasta continua reproduzindo a extração, sem gravar nada. Uma edição à mão nos arquivos do M01 aparece como divergência; não edite sem atualizar a classificação.

| Caminho | Conteúdo |
| --- | --- |
| `schema/` | Contratos (JSON Schema 2020-12) de cada tipo de arquivo |
| `vocab/` | Vocabulários controlados: namespaces, tipos de entidade, verbos, tipos de fonte, qualidade da evidência, atributos por namespace |
| `universes.json` | Universos (domínios do NEXLABS; ids `nx:universe/<slug>`) |
| `entities/<universo>/` | Uma entidade por arquivo (`<namespace>-<slug>.json`); `entities/_sketches/` para sketch sem universo |
| `relations/catalog.json` | Relações entre entidades, válidas em qualquer contexto |
| `claims/` | Afirmações verificáveis e suas evidências |
| `sources.json` | Fontes citáveis (o tipo descreve o documento; a qualidade fica em cada evidência) |
| `decisions/homonyms.json` | Decisões sobre pares com nome, alias ou sigla parecidos |
| `ids-ledger.json` | Todo id emitido e todo id aposentado (nenhum id é reutilizado) |
| `modules/<slug>/` | `module.json` (estrutura local e `legacyId`), `appearances.json` (com `display.nodeKind`), `topics.json` (com `nodeKind` e `relatedEntities`), `relations.json` (arestas exibidas: `ref` ou locais com `represents` e `presentationIssue`), `legacy-ids.json`, `content/` |

Validação: `cd tools/knowledge && npm ci && npm run validate` (ver `tools/knowledge/README.md`).
