# A3.3 — Adaptador do catálogo e equivalência do M01

Data: 2026-11-26 · Mudança OpenSpec: `2026-11-26-a3-catalogo-e-modelo-de-dados` (tarefas 2.7 e 3.1 a 3.5) · Proposta aprovada: https://claude.ai/artifact/VsGdhipHRdiTNR6HkFfAjp

## Sincronização com a main (P4)

| Verificação | Resultado |
| --- | --- |
| SHA-256 do bundle `nexlabs-main-22975e8.bundle` | `9eaefb5267966489362fc85c2c7147157a71a17a10b6f9b573ee3f51383d2c7c`, igual ao `SHA256SUMS.txt` |
| `git bundle verify` | OK |
| `refs/heads/main` no bundle | `22975e8eeef398c4c51f99ef1f0796d3939c731b` |
| Clone a partir do bundle | Íntegro (`git fsck` sem erros), árvore limpa, inclui `5dccc08` |
| Linha de base antes de mudar | build `400298c9…f326a2`; `npm test` 134/134; validador sem erro e sem pendência |

## O que foi feito

- **Adaptador** `src/knowledge/adapter.ts` (P1): função pura `adaptModule(catálogo, chave)` → `KnowledgeModule`. Ids exibidos = chaves antigas (`legacy-ids.json`); nós pela hierarquia com irmãos por `order`; arestas na ordem do `relations.json` do módulo (`ref` resolvida no catálogo); `flow: false` quando a aresta não declara `flow`, como no código antigo; conteúdo sem `module`, `subject`, `validation` e `claims`. Ignora `represents`, `presentationIssue`, `relatedEntities`, universos, validação e relações não listadas. Erro `AdapterError` com a causa para dado inconsistente. SHA-256 do arquivo na entrega da A3.3: `84a2c39d4d17b356b8b67c04a74d21f2da1491443355aa85a307e7b5f7c1f508`; após a tarefa 3.8, com o ajuste só para aparições de sketch: `dd88e4b8e51e78f2230500c0437a48830ddb25e6e39fa19460d7d1fec6c5b6f7` (ver “Resolução da ressalva”).
- **Fotografia** (P2): `tools/knowledge/test/golden/m01-knowledge-module.json`, gerada uma vez do M01 antigo por `migration/snapshot-m01.mjs`. **SHA-256: `cb7960789a9ea21c679ec795eeb8c4ed56283b751899ab97456cbb913a7b694e`** (registrado em `.sha256`). O script se recusa a sobrescrever sem `--force`; os testes só a leem.
- **Testes** `tools/knowledge/test/adapter.test.mjs` (28) e `test/adapt-cli.mjs` (executa o TypeScript em processo separado, via `pathToFileURL`).
- **OpenSpec**: tarefa 2.7 fechada (aprovação formal da A3.2 em 26/11/2026); tarefas 3.1 a 3.5 concluídas com evidência; 3.6 (Windows) e 3.7 (sua avaliação) abertas; requisitos “Adaptador do catálogo” e “Fotografia de referência do M01” no delta da spec; decisões P1–P3 no design. (Estado no momento da entrega original da A3.3; o estado atual está em “Avaliação e ressalva” e “Resolução da ressalva”.)

## Critérios A1–A11

| # | Resultado |
| --- | --- |
| A1 | Adaptador = M01 antigo, com comparação estrita (`deepStrictEqual`): 95 nós, 36 arestas e 5 grupos na mesma ordem, ids antigos, 14 arestas com `flow: true`, 95 conteúdos |
| A2 | Adaptador = fotografia; fotografia = M01 antigo; SHA-256 conferido |
| A3 | 6 mutações (ordem de irmãos, rótulo, `nodeKind`, `flow`, texto de conteúdo, ordem de arestas) mudam o objeto e são detectadas; prova inversa: ordem dos irmãos invertida no adaptador → 9 testes falharam; restaurado → 162/162 |
| A4 | Nenhum sketch, nenhuma relação não listada; `represents`, `presentationIssue`, `relatedEntities`, universo e relação nova no catálogo não mudam o objeto (5 testes) |
| A5 | O mesmo adaptador monta o módulo fictício `d01`; o código do adaptador não contém “m01”, “aws”, “infra-global”, “route53”, “Infraestrutura” nem “d01” |
| A6 | 8 erros claros: módulo inexistente, `ref` ausente, chave antiga faltando, entidade ausente, `nodeKind` ausente, ciclo, pai fora do módulo, sketch sem ícone. Após a tarefa 3.8: o caso de sketch virou 11 testes em que validador e adaptador recusam o mesmo dado, mais 1 de que entidade `active` continua usando o catálogo |
| A7 | `dist/index.html` = `400298c9c7c4a73408718a79b22b6788afe094f1f6705e9b067236b07bf326a2` com o adaptador em `src/`; `build-reproducible.mjs` → REPRODUZÍVEL; `git diff` vazio em `src/` exceto o arquivo novo |
| A8 | `tsc -p .` sem erros (também dentro do `npm run build`) |
| A9 | `npm test` 162/162; `npm run validate` sem erro e sem pendência. Após a tarefa 3.8: 180/180 |
| A10 | Windows 11, Node v24.20.0 (tarefa 3.6, commit `83eda38`): `npm test` 162/162; `npm run validate` VÁLIDO; `snapshot:m01` recusou regenerar (código 1); build `400298c9…f326a2`; `build-reproducible.mjs` → REPRODUZÍVEL |
| A11 | `openspec validate` sem avisos; nenhuma ocorrência na varredura de segredos e de menções à empresa |

## Limites respeitados

Adaptador não importado pelo app; `registry.ts` e componentes intocados; `src/content/aws-global-infra` mantido; nenhum schema, vocabulário, dado de `knowledge/`, fixture ou extrator alterado; progresso intocado; nada do M02; nada da A3.4 ou A3.5; sem merge e sem push. (Situação da entrega da A3.3. Na tarefa 3.8 mudaram, só para aparições de sketch, o validador, o adaptador e a aparição de `concept:levain` na fixture `d01`; continuam sem alteração schemas, vocabulários, dados de `knowledge/`, extrator, progresso e interface.)

## Observações

- No checkout do Windows a fotografia pode vir com CRLF; o teste compara o SHA-256 com as quebras normalizadas para LF, que é como ela foi gerada e registrada.
- Na entrega da A3.3, o sketch `concept:levain` aparecia na fixture sem ícone nem resumo e o teste A5 fornecia `display.icon` e `display.summary` em memória. Desde a tarefa 3.8 a fixture traz esses campos na aparição e o A5 a monta direto do disco (ver “Resolução da ressalva”). No M01 nenhum sketch aparece.

## Avaliação e ressalva

**Avaliação formal (Israel, 2026-11-28): A3.3 aprovada, com ressalva.** Critérios atendidos: equivalência estrita com o M01 atual, fotografia de referência protegida, testes A1–A6 e prova inversa aprovados, generalidade demonstrada com a fixture `d01`, build idêntico à linha de base, 162/162 no Windows, validador sem erro e sem pendência nos dados atuais e OpenSpec válido. A aprovação não autoriza a integração na `main`, que será autorizada separadamente (tarefa 3.9).

**Ressalva — pendência arquitetural obrigatória antes da A3.4 (tarefa 3.8):**

- Regra confirmada: um sketch pode aparecer num módulo quando a aparição fornece `display.icon` e `display.summary`.
- Inconsistência: o validador aceita uma aparição de sketch sem esses campos (a fixture base, com `concept:levain`, passa como VÁLIDA), mas o adaptador a recusa (`src/knowledge/adapter.ts:153-154`, teste A6). Hoje um catálogo pode passar no validador e falhar no adaptador.
- Correção esperada: alinhar o validador às precondições do adaptador, preservando o comportamento atual do adaptador.
- Impacto atual: nenhum no M01 (nenhum sketch aparece) e nenhum no build. Nenhum código do validador ou do adaptador foi alterado nesta etapa.

Registro histórico da ressalva, como formulada na avaliação da A3.3. A “correção esperada” acima foi substituída pela decisão final da tarefa 3.8 (orientação do Israel em 2026-11-28): validador e adaptador aplicam o mesmo critério, com ajuste mínimo no adaptador — ver a seção seguinte.

## Resolução da ressalva (tarefa 3.8, 2026-11-28)

Autorizada pelo Israel em 2026-11-28, com as decisões: regra no delta da spec e no `design.md`; fixture `d01` completa (opção A); testes negativos separados; trava verificável na tarefa 4.1; e, na orientação complementar, o mesmo critério de aceitação no validador e no adaptador, com só os ajustes estritamente necessários no adaptador.

| Item | Resultado |
| --- | --- |
| Validador | Regra `SKETCH_APPEARANCE_DISPLAY_MISSING` em `tools/knowledge/src/validate.mjs`, aplicada só quando a entidade referenciada é `sketch`: a aparição precisa de `display.icon` e `display.summary` com conteúdo real; recusa campo ausente ou só com espaços. Nulo, vazio e ícone só com espaços já eram recusados pelo contrato (`SCHEMA`), que interrompe antes das regras semânticas. Schema não alterado; aparições de entidades `active` sem nova obrigatoriedade |
| Adaptador | Verificação prévia: recusava a ausência, mas aceitava resumo/ícone só com espaços, string vazia e ícone/resumo vindos da entidade do sketch. Ajuste mínimo: lê `presence` e, só para `sketch`, exige `display.icon`/`display.summary` com conteúdo real, sem cair na entidade; `active` usa a mesma expressão de antes; mensagens de erro iguais. SHA-256 `84a2c39d…f508` → `dd88e4b8e51e78f2230500c0437a48830ddb25e6e39fa19460d7d1fec6c5b6f7`. A1/A2 (adaptador = fotografia = M01 antigo) continuam aprovados |
| Fixture `d01` | Aparição de `concept:levain` com `display.icon: "info"` e `display.summary: "Citado na aula de pão (teste)."`; a fixture é válida no validador e o A5 a monta direto do disco |
| Testes do validador | 7 casos novos: sem `display.icon`; sem `display.summary`; sem os dois; nulo; vazio; só espaços; ícone e resumo só na entidade |
| Consistência (A6) | 11 testes que alteram cópias em memória e exigem recusa do validador (código esperado e, na regra nova, os campos certos na mensagem) e do adaptador (`sem ícone` / `sem resumo`): sem `display.icon`; sem `display.summary`; sem os dois; resumo só com espaços; ícone só com espaços; os dois só com espaços; ícone nulo; resumo nulo; ícone vazio; resumo vazio; ícone e resumo só na entidade (ausência, nulo, vazio e só espaços cobertos para os dois campos). Mais 1 teste: entidade `active` sem `display` continua montada com o ícone e o resumo do catálogo |
| Prova inversa | Adaptador da A3.3 com o validador novo → 6 falhas (174/180), exatamente os casos que ele aceitava (resumo e ícone só com espaços, os dois só com espaços, ícone vazio, resumo vazio, ícone e resumo só na entidade); regra do validador desligada → 10 falhas (170/180); arquivos restaurados com SHA-256 idêntico → 180/180 |
| Windows 11, Node v24.20.0 | `npm test` 180/180 (validador 127, M01 14, adaptador 39), código 0; `npm run validate` VÁLIDO, 181 JSON, código 0; build (inclui `tsc`) `400298c9…f326a2`; `build-reproducible.mjs` REPRODUZÍVEL; `openspec validate` válido |
| Áreas protegidas | Em `src/`, só `src/knowledge/adapter.ts` (não importado pelo app); sem alteração em `src/content` (M01), progresso, interface, `knowledge/`, schemas, fotografia de referência e `tests/` |

**Decisão arquitetural final:** para os campos obrigatórios da aparição de sketch, validador e adaptador aplicam o mesmo critério. O critério único cobre a obrigatoriedade e o conteúdo real de `display.icon` e `display.summary` nas aparições de entidades `sketch`: os dois componentes recusam os mesmos dados (provado pelos 11 testes A6). O validador continua responsável pelas demais validações (padrão da chave do ícone, ícone existente no app, tipos e o restante do contrato); o adaptador não duplica a validação do catálogo. No validador, o código do erro é `SCHEMA` quando o próprio contrato já recusa o valor (nulo, vazio, ícone só com espaços) e `SKETCH_APPEARANCE_DISPLAY_MISSING` nos demais casos.

Trava da A3.4: a tarefa 4.1 lista pré-condições verificáveis (3.8 e 3.10 concluídas, testes e `validate` aprovados com evidência registrada e autorização específica). A aprovação formal da 3.8 fica na tarefa 3.10.

**Aprovação formal da tarefa 3.10 (Israel, 2026-12-02):** correção arquitetural da tarefa 3.8 aprovada. A inconsistência entre validador e adaptador nas aparições de sketch foi corrigida; as quatro imprecisões da auditoria final foram corrigidas (commit `bba7e43`, evidência em `25df973`); `npm test` 180/180; `npm run validate` com 181 JSON, sem erros nem pendências; build `400298c9…f326a2` mantido e reproduzível; fotografia golden e equivalência do M01 preservadas; documentação e evidências atualizadas. A integração na `main` (tarefa 3.9) e a A3.4 continuam dependendo de autorizações separadas.
