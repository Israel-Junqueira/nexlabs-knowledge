# knowledge/ — catálogo de conhecimento do NEXLABS

Dados do catálogo global (A3). O app ainda **não** lê esta pasta: até a A3.3 o M01 continua vindo de `src/content/`.
Na A3.1 só existem os contratos, os vocabulários e os arquivos de dados vazios.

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
| `modules/<slug>/` | `module.json` (estrutura local), `appearances.json`, `topics.json`, `relations.json`, `legacy-ids.json`, `content/` |

Validação: `cd tools/knowledge && npm ci && npm run validate` (ver `tools/knowledge/README.md`).
