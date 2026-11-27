# Validador do catálogo (A3.1) e extração do M01 (A3.2)

Ferramenta separada do app: tem `package.json` e lockfile próprios e não entra no build.

```bash
cd tools/knowledge
npm ci
npm run validate          # valida ../../knowledge
npm test                  # contratos, mutações, não bloqueio, pendências, linha de comando
node src/cli.mjs <pasta>  # valida outra pasta (ex.: test/fixtures/base); --json para saída estruturada
npm run extract:m01       # regrava a extração do M01 em ../../knowledge (determinística)
```

Código de saída: `0` válido · `1` há erros · `2` sem erros, mas com pendências de decisão (homônimos).

## O que é verificado

1. **Contratos**: cada arquivo respeita seu JSON Schema (`knowledge/schema/`); arquivos fora da estrutura são recusados.
2. **Vocabulários**: namespaces com finalidade (`entity` ou `nexlabs`), tipos de entidade, tipos de fonte, verbos e atributos com prefixo.
3. **Ids (D7)**: únicos; chave de módulo e ids locais únicos e nunca reutilizados; todo id em uso registrado em `ids-ledger.json`; id que some precisa ser aposentado; id aposentado não volta.
4. **Estrutura do módulo**: uma raiz, sem ciclos, pais dentro do módulo, ids locais só referenciados pelo próprio módulo, ordem sem empate entre irmãos, grupos válidos.
5. **Quatro dimensões e evidências (D8, D9)**: `validated` exige apoio `official` ou `primary`, sem contradição pendente, e objeto `validated` precisa de afirmações, todas `validated`; laboratório exige as condições testadas; o tipo da fonte não define a qualidade.
6. **`evolved-from`**: só com afirmação `validated` que declare explicitamente a linhagem direta, sustentada por evidência `official` ou por fonte `historical-record` `primary`.
7. **Duplicação**: bloqueia só o inequívoco (id repetido, id aposentado reutilizado, duas entidades indistinguíveis na tela). Nome, alias ou sigla iguais, e nomes muito parecidos, viram **pendência** até haver decisão em `decisions/homonyms.json`.
8. **Mapa de chaves antigas**: cobre exatamente os itens que declaram `legacyKey`, um para um, com a classe certa e a quantidade exigida pelo módulo.
9. **Arestas exibidas pelo módulo (E9a)**: `{ "ref" }` precisa existir no catálogo e ter as duas pontas no módulo; `represents` só mapeia para relações do catálogo (não valida a aresta nem muda a relação global); aresta com `presentationIssue` não pode ser `validated`.
10. **`relatedEntities` (E9b)**: só entidades existentes; não cria aresta nem progresso.
11. **`nodeKind` (E1)**: `service`, `concept` ou `detail`; obrigatório em toda aparição e tópico de módulo com `legacyId`. `root` e `group` ficam só em `structure[].kind`.
12. **Ícones e diagramas**: precisam existir no app (lidos de `src/assets/aws`, `src/icons/index.tsx` e `src/diagrams/index.tsx`, só leitura). `--no-presentation` desliga essa checagem.

## Testes

- `test/fixtures/base/`: catálogo fictício (cozinha), **só para testes**, fora da AWS, que exercita todos os contratos.
- `test/cases.mjs`: mutações (cada uma tem que ser recusada com um código específico), casos que não podem ser bloqueados e casos que têm que gerar pendência.

## Extração do M01 (A3.2)

- `migration/m01-classification.json`: classificação aprovada em 2026-11-26 (95 nós, sketches, relações corrigidas, arestas, homônimos).
- `migration/extract-m01.mjs`: lê `src/content/aws-global-infra` só para leitura (via `migration/read-legacy.mjs`) e grava `knowledge/`.
- `test/m01.test.mjs`: contagens aprovadas, restrições (nada `validated`, sketches sem aparição, pendências visuais) e completude campo a campo em relação ao M01 atual.

## Adaptador (A3.3)

- `src/knowledge/adapter.ts`: `adaptModule(catálogo, chave)` devolve o `KnowledgeModule` da interface a partir de `knowledge/`. Ainda não é usado pelo app (A3.4).
- `test/golden/m01-knowledge-module.json`: fotografia fixa do M01 antigo, com SHA-256 em `.sha256`. Os testes só a leem; regenerar exige `npm run snapshot:m01 -- --force`.
- `test/adapter.test.mjs`: equivalência com a fotografia e com o M01 antigo, mutações, módulo fictício `d01` e erros. O adaptador roda em processo separado (`test/adapt-cli.mjs`), com `--experimental-strip-types` só no Node 22.
