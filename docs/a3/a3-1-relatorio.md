# A3.1 — Contratos, vocabulários, validador e testes

Data: 2026-11-26 · Mudança OpenSpec: `2026-11-26-a3-catalogo-e-modelo-de-dados` · Proposta aprovada: https://claude.ai/artifact/QrpXRrwY3ZPbrpXgmFHtg2

## Escopo cumprido

- Contratos JSON Schema 2020-12 de todos os arquivos do catálogo (`knowledge/schema/`, 14 arquivos).
- Vocabulários controlados (`knowledge/vocab/`) e arquivos de dados vazios (`universes.json`, `sources.json`, `relations/catalog.json`, `decisions/homonyms.json`, `ids-ledger.json`).
- Validador (`tools/knowledge/`), com `package.json` e lockfile próprios.
- Testes de mutação, de não bloqueio e de pendência, sobre uma fixture fictícia fora da AWS.

Fora do escopo e não feito: nenhum dado do M01 migrado; nenhuma alteração na interface ou no comportamento do app; A3.2 em diante não iniciadas; Skills Curator e Researcher não criadas.

## Como as decisões aprovadas viraram regra

| Decisão | Onde está | Código de erro ou pendência |
| --- | --- | --- |
| D1 JSON | `knowledge/schema/*.schema.json`, `ajv` 8.20.0 | `SCHEMA`, `JSON_PARSE`, `UNKNOWN_FILE` |
| D4 namespaces e `nx` | `vocab/namespaces.json` (finalidade `entity` ou `nexlabs`; tipos `universe`, `module`, `trail`, `lab`) | `NAMESPACE_UNKNOWN`, `ENTITY_NAMESPACE_NOT_ALLOWED`, `NX_TYPE_UNKNOWN` |
| D7 ids | `ids-ledger.json`; ids locais `<chave>/<slug>` | `ID_DUPLICATE`, `MODULE_KEY_DUPLICATE`, `ID_RETIRED_REUSED`, `ID_NOT_IN_LEDGER`, `ID_REMOVED_WITHOUT_RETIREMENT`, `LOCAL_ID_PREFIX`, `LOCAL_REF_FOREIGN`, `DEPRECATED_NOT_RETIRED` |
| D8 evidências | qualidade na evidência, tipo na fonte; `conditions` para `lab-record` | `LAB_EVIDENCE_WITHOUT_CONDITIONS`; testes de não bloqueio para artigo `primary`/`secondary` e documentação `insufficient` |
| D9 validação | regras sobre afirmações e objetos | `VALIDATED_WITHOUT_STRONG_EVIDENCE`, `VALIDATED_WITH_UNRESOLVED_CONTRADICTION`, `VALIDATED_WITHOUT_CLAIMS`, `VALIDATED_WITH_UNVALIDATED_CLAIM` |
| D9 `evolved-from` | `lineage` explícito + evidência `official` ou `historical-record` `primary` | `EVOLVED_FROM_WITHOUT_LINEAGE_CLAIM`, `LINEAGE_EVIDENCE_INSUFFICIENT`, `LINEAGE_MISMATCH`, `LINEAGE_ON_NON_EVOLVED` |
| D2/D10 estrutura local | `module.json` (raiz e grupos fora do catálogo), `topics.json`, `legacy-ids.json` | `HIERARCHY_ROOT`, `HIERARCHY_CYCLE`, `PARENT_MISSING`, `ORDER_DUPLICATE`, `GROUP_INVALID`, `LEGACY_*` |
| Duplicação | bloqueio só do inequívoco; homônimos como pendência | `DISPLAY_INDISTINGUISHABLE`, `HOMONYM_DECIDED_SAME_NOT_MERGED`; pendência `HOMONYM_PENDING` |

D10 (resumo global de progresso como agregação por módulo) não tem regra na A3.1: o progresso não fica no catálogo; a regra entra na A3.5.

## Evidências de validação (Linux, Node 22.23.5)

| Verificação | Resultado |
| --- | --- |
| `npm ci` em `tools/knowledge` (instalação apagada) | added 5 packages |
| `npm test` | 100/100 (80 mutações em 62 códigos, 8 de não bloqueio, 5 de pendência, 7 gerais) |
| Prova inversa (regra de laboratório desligada de propósito) | 99/100, falhou exatamente o teste da regra; 100/100 depois de restaurar |
| `npm run validate` no catálogo real | VÁLIDO, 11 JSON lidos, 116 ícones e 20 diagramas conhecidos |
| Fixture fictícia `test/fixtures/base` | VÁLIDO, sem pendências |
| `dist/index.html` antes e depois | `400298c9c7c4a73408718a79b22b6788afe094f1f6705e9b067236b07bf326a2` nos dois (igual ao Windows na A2) |
| `tests/baseline/build-reproducible.mjs` | REPRODUZÍVEL, 4 builds com o mesmo SHA-256 |
| `git diff` em `src/`, `index.html`, `package*.json`, `vite.config.ts`, `tsconfig.json`, `tests/` | vazio |
| Varredura de segredos e de menções à empresa | nenhuma ocorrência |
| `openspec validate 2026-11-26-a3-catalogo-e-modelo-de-dados` | válido, sem avisos |

Como o `dist/index.html` é byte a byte igual ao da A2, as 17 capturas e as 20 interações do M01 ficam garantidas sem precisar ser repetidas nesta etapa.

## Limitações conhecidas

- A garantia contra alguém apagar uma linha de `ids-ledger.json` depende de comparar com o commit anterior; isso entra com o GitHub Actions (D5, depois da A3).
- A leitura de ícones e diagramas usa expressões regulares sobre `src/icons/index.tsx` e `src/diagrams/index.tsx`; um teste falha se o formato desses arquivos mudar.
- O validador não verifica ainda a quantidade de 95 chaves do M01, porque o M01 não foi migrado; a regra existe (`legacyExpectedCount`) e será usada na A3.2.
