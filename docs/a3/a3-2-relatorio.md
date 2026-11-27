# A3.2 — Classificação e extração do M01 para o catálogo

Data: 2026-11-26 · Mudança OpenSpec: `2026-11-26-a3-catalogo-e-modelo-de-dados` (tarefas 2.1 a 2.5) · Classificação aprovada: https://claude.ai/artifact/5Whs2hkk1AsnJYciXFWiGg (revisão 2, com E1 a E9)

## Escopo cumprido

- Ajustes de contrato E1 e E9, com testes.
- Extração do M01 para `knowledge/`, exatamente conforme a classificação aprovada, por um script determinístico que lê o M01 atual só para leitura.
- Fora do escopo e não feito: adaptador (A3.3), qualquer alteração em `src/`, na interface ou no comportamento do M01, migração do progresso (A3.5), evidências ou validações.

## Contratos alterados

| Arquivo | Mudança |
| --- | --- |
| `knowledge/schema/appearances.schema.json` | `display.nodeKind` (`service`, `concept`, `detail`) — E1 |
| `knowledge/schema/topics.schema.json` | `nodeKind` (E1) e `relatedEntities` (E9b) |
| `knowledge/schema/module.schema.json` | `legacyId` (E1) |
| `knowledge/schema/module-relations.schema.json` | **Novo**: arestas exibidas pelo módulo, `{ref}` ou local com `represents` e `presentationIssue` (E9a) |
| `knowledge/schema/relations.schema.json` | Passa a valer só para `relations/catalog.json` (sem `module`) |
| `knowledge/vocab/relation-verbs.json` | Verbos `serves-as` e `points-to`, com definição (E9c) |

Regras novas no validador: `LEGACY_NODEKIND_MISSING`, `PRESENTATION_ISSUE_VALIDATED`, referências de `ref`, `represents` e `relatedEntities`, pontas de aresta `ref` dentro do módulo, aresta exibida duas vezes. `root` e `group` não são aceitos em `nodeKind`.

## Arquivos criados em `knowledge/` (175, todos gerados pelo extrator)

| Caminho | Conteúdo |
| --- | --- |
| `universes.json` | 6 universos: Infraestrutura Global AWS (`ativo`), Fundamentos, Computação AWS, Armazenamento AWS, Redes AWS e Segurança AWS (`em-formacao`) |
| `sources.json` | 1 fonte: o material original do M01 (`study-material`) |
| `entities/infra-global-aws/` | 46 entidades |
| `entities/fundamentos/` | 12 entidades (`concept:` e `std:`) |
| `entities/armazenamento-aws/`, `redes-aws/`, `computacao-aws/`, `seguranca-aws/` | 3, 2, 1 e 1 entidades |
| `entities/_sketches/` | 5 sketches: ALB, NLB, EBS, RDS, DynamoDB |
| `relations/catalog.json` | 24 relações, todas `proposed` (15 do M01 + 9 corrigidas) |
| `decisions/homonyms.json` | us-east-1 × sa-east-1 `distinct` (E7) |
| `ids-ledger.json` | 109 ids emitidos: 6 universos, módulo, chave `m01`, fonte, 70 entidades, 30 ids locais |
| `modules/m01-infra-global/module.json` | `legacyId: aws-global-infra`, raiz e 5 grupos com cores, rótulos e ícones originais |
| `modules/m01-infra-global/appearances.json` | 65 aparições com `display.nodeKind` |
| `modules/m01-infra-global/topics.json` | 24 tópicos com `nodeKind`; `edge-cache` com `relatedEntities` |
| `modules/m01-infra-global/relations.json` | 36 arestas na ordem atual: 15 `ref`, 7 locais com `represents`, 14 só locais; 10 com `presentationIssue` |
| `modules/m01-infra-global/legacy-ids.json` | 95 chaves antigas, um para um |
| `modules/m01-infra-global/content/` | 95 arquivos de conteúdo, copiados sem edição, todos `proposed` |

Ferramentas: `tools/knowledge/migration/m01-classification.json` (classificação aprovada), `extract-m01.mjs` (extrator), `read-legacy.mjs` (leitura do M01) e `test/m01.test.mjs`.

## Condições da aprovação de E9

| Condição | Como foi atendida |
| --- | --- |
| `represents` é só mapeamento | O validador não deriva nada de `represents`; teste: aresta local `validated` que representa uma relação do catálogo continua exigindo afirmações próprias (recusada) |
| #13 só representa o que de fato mostra | A aresta liga o Global Accelerator à rede global; o endpoint é citado na explicação, mas não é ponta da aresta. `represents` tem só `uses` a rede global; `routes` ao endpoint fica só no catálogo (teste dedicado) |
| Pendências visuais registradas | `presentationIssue` nas arestas #13, #14, #15, #16, #17, #18, #19, #22, #28 e #29, todas `proposed`; o validador recusa `validated` nelas. A #18 entrou porque tem o mesmo verbo `routes` para resolução DNS |
| `relatedEntities` | Referência inexistente, id local ou lista vazia são recusados; o campo não aparece em nenhuma aresta e não tem chave de progresso (testes) |
| Verbos novos | Definidos no vocabulário; testes recusam relações com eles quando o verbo não está no vocabulário; 3 `serves-as` e 3 `points-to` no catálogo |

## Evidências (Linux, Node 22.23.5)

| Verificação | Resultado |
| --- | --- |
| `npm test` em `tools/knowledge` | 134/134 (120 do validador e da fixture, 14 da extração do M01) |
| `npm run validate` | VÁLIDO: nenhum erro e nenhuma pendência; 181 JSON lidos |
| Extração determinística | Arquivos gravados idênticos aos gerados de novo (teste) |
| Prova inversa | Um texto alterado à mão em `content/aws-route53.json` → 2 testes falharam; nova extração → 134/134 |
| Completude | Todos os campos de 95 nós, 5 grupos, módulo, 95 conteúdos e 36 arestas iguais ao M01 atual |
| `dist/index.html` | `400298c9c7c4a73408718a79b22b6788afe094f1f6705e9b067236b07bf326a2` (o mesmo de antes) |
| `tests/baseline/build-reproducible.mjs` | REPRODUZÍVEL, 4 builds com o mesmo SHA-256 |
| Áreas protegidas | Sem alteração em `src/`, `index.html`, `package*.json`, `tests/`, `vite.config.ts`, `tsconfig.json` |
| Varredura de segredos e menções à empresa | Nenhuma ocorrência |
| `openspec validate` | Válido, sem avisos |

Como o `dist/index.html` é byte a byte igual, as 17 capturas e as 20 interações do M01 continuam garantidas. O app ainda lê `src/content/`; `knowledge/` só passa a ser usado na A3.3/A3.4.

## Observações

- Cores e ícones dos 6 universos são provisórios: vêm da paleta e dos ícones que o app já tem e ainda não aparecem na interface.
- 4 entidades receberam resumo geral no catálogo porque o resumo do M01 é ligado à aula (Multi-AZ, Public Hosted Zone, Delegação DNS, ERB); o M01 continua exibindo o resumo original.
- As 9 relações corrigidas do catálogo têm rótulo e explicação escritos só com o que o M01 já afirma; o fundamento de cada uma está em `m01-classification.json` (`basis`).
