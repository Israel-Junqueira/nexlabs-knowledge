# Validador do catálogo (A3.1)

Ferramenta separada do app: tem `package.json` e lockfile próprios e não entra no build.

```bash
cd tools/knowledge
npm ci
npm run validate          # valida ../../knowledge
npm test                  # contratos, mutações, não bloqueio, pendências, linha de comando
node src/cli.mjs <pasta>  # valida outra pasta (ex.: test/fixtures/base); --json para saída estruturada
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
9. **Ícones e diagramas**: precisam existir no app (lidos de `src/assets/aws`, `src/icons/index.tsx` e `src/diagrams/index.tsx`, só leitura). `--no-presentation` desliga essa checagem.

## Testes

- `test/fixtures/base/`: catálogo fictício (cozinha), **só para testes**, fora da AWS, que exercita todos os contratos.
- `test/cases.mjs`: mutações (cada uma tem que ser recusada com um código específico), casos que não podem ser bloqueados e casos que têm que gerar pendência.
