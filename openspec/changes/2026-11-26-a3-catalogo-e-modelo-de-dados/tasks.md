# Tasks

Convenção: cada tarefa concluída registra a data de conclusão `(concluída AAAA-MM-DD)`; tarefas abertas registram o responsável. Cada etapa só começa com autorização explícita do Israel.

## 1. A3.1 — Contratos, vocabulários, validador e testes (autorizada em 2026-11-26)

- [x] 1.1 Contratos JSON Schema 2020-12 em `knowledge/schema/` (14 arquivos: comuns, universos, entidade, relações, afirmações, fontes, módulo, aparições, tópicos, conteúdo, mapa de chaves antigas, homônimos, registro de ids, vocabulários) — verificação: o `ajv` 8.20.0 compila todos em modo estrito na execução do validador (concluída 2026-11-26)
- [x] 1.2 Vocabulários em `knowledge/vocab/` (namespaces `aws`, `concept`, `std` e `nx` com finalidade; 7 tipos de entidade; 12 verbos do M01 + `evolved-from` restrito; 8 tipos de fonte; 4 níveis de qualidade; atributo `aws.category`) e arquivos de dados vazios — verificação: `npm run validate` → "VÁLIDO: nenhum erro e nenhuma pendência", 11 JSON lidos (concluída 2026-11-26)
- [x] 1.3 Validador em `tools/knowledge/` com `package.json` e lockfile próprios (`ajv` 8.20.0 exato) e códigos de saída 0/1/2 — verificação: `npm ci` numa instalação apagada ("added 5 packages") e teste da linha de comando com saídas 0, 1 e 2 (concluída 2026-11-26)
- [x] 1.4 Fixture fictícia fora da AWS (`test/fixtures/base`, 30 arquivos, namespace `demo`) — verificação: validada sem erro e sem pendência; o vocabulário dela contém todo o vocabulário real (teste) (concluída 2026-11-26)
- [x] 1.5 Testes de mutação, de não bloqueio e de pendência — verificação: `npm test` → 100/100 (80 mutações cobrindo 62 códigos de erro, 8 casos legítimos que não podem ser bloqueados, 5 casos de pendência, mais catálogo real, ausência de dados do M01, normalização, ícones e diagramas do app e linha de comando); prova inversa: com a regra de laboratório desligada de propósito, 1 teste falhou (99/100) e voltou a 100/100 com a regra restaurada (concluída 2026-11-26)
- [x] 1.6 Checagem de ícones e diagramas contra o app — verificação: o validador conhece 116 ícones e 20 diagramas; teste confirma que todos os ícones e os 20 diagramas usados hoje pelo M01 seriam aceitos (concluída 2026-11-26)
- [x] 1.7 App intocado — verificação: `git diff` vazio em `src/`, `index.html`, `package.json`, `package-lock.json`, `vite.config.ts`, `tsconfig.json` e `tests/`; `dist/index.html` antes e depois = `400298c9c7c4a73408718a79b22b6788afe094f1f6705e9b067236b07bf326a2` (o mesmo do Windows na A2); `tests/baseline/build-reproducible.mjs` com as pastas novas presentes → "REPRODUZÍVEL: os 4 builds têm o mesmo SHA-256" (concluída 2026-11-26)
- [x] 1.8 Sem dados sensíveis — verificação: varredura de chaves, senhas, tokens, `.env`, `.pem`, `.key` e menções à empresa nos arquivos novos → nenhuma ocorrência (concluída 2026-11-26)
- [x] 1.9 Documentação: `knowledge/README.md`, `tools/knowledge/README.md`, `docs/a3/a3-1-relatorio.md`, proposta, design e delta da spec `catalogo-conhecimento` — verificação: `openspec validate 2026-11-26-a3-catalogo-e-modelo-de-dados` → válido, sem avisos (concluída 2026-11-26)
- [x] 1.10 Aplicar os patches no clone, repetir no Windows (`npm ci` e `npm test` em `tools/knowledge`, `npm run validate`, `npm ci && npm run build` na raiz com SHA-256 `400298c9…f326a2`) e fazer push (responsável: Claude do terminal) — verificação no Windows 11 (Node 24.20): `sha256sum -c SHA256SUMS.txt` em `testesite\patches-a3-1` → 2/2 OK; partindo de HEAD = `origin/main` = `63f0623` com árvore limpa, `git am --3way` aplicou sem conflito `5d09e3e` (A3: abrir mudança) e `3d50b61` (A3.1: contratos); `tools/knowledge`: `npm ci` → 0 vulnerabilidades, `npm test` → "tests 100, pass 100, fail 0", código 0; `npm run validate` → "Arquivos JSON lidos: 11 · Ícones conhecidos no app: 116 · diagramas: 20 · VÁLIDO: nenhum erro e nenhuma pendência.", código 0; raiz: `npm ci && npm run build` → `dist/index.html` = `400298c9c7c4a73408718a79b22b6788afe094f1f6705e9b067236b07bf326a2`; `git diff HEAD~2 --stat -- src index.html package.json package-lock.json vite.config.ts tsconfig.json tests` → vazio; `openspec validate 2026-11-26-a3-catalogo-e-modelo-de-dados` → válido; `git status` limpo depois das verificações. O push para `main` é feito junto com este registro (concluída 2026-11-26)
- [x] 1.11 Avaliação da A3.1 — verificação: aprovação formal do Israel na conversa de 2026-11-26, depois da análise do relatório completo e do registro da regra D10 no documento da A3 (concluída 2026-11-26)

## 2. A3.2 — Classificação dos 95 nós e extração do M01 (autorizada em 2026-11-26)

- [x] 2.1 Tabela dos 95 nós (chave antiga, rótulo, tipo atual, classe, novo id, universo, destino do progresso) e lista de homônimos — verificação: documento https://claude.ai/artifact/5Whs2hkk1AsnJYciXFWiGg, revisão 2; as 95 chaves conferidas por script contra `nodes.ts` (nenhuma falta, nenhuma sobra) (concluída 2026-11-26)
- [x] 2.2 Aprovação da tabela, de E1 a E8 e de E9 (E9a, E9b, E9c) — verificação: aprovação do Israel na conversa de 2026-11-26, com as condições registradas no design (concluída 2026-11-26)
- [x] 2.3 Ajustes de contrato E1 e E9: `display.nodeKind`, `nodeKind` e `relatedEntities` nos tópicos, `legacyId` no módulo, novo contrato `module-relations.schema.json` (`ref`, `represents`, `presentationIssue`), verbos `serves-as` e `points-to` — verificação: 21 testes novos sobre a fixture (18 mutações recusadas com o código esperado e 3 casos que não podem ser bloqueados), todos passando (concluída 2026-11-26)
- [x] 2.4 Extração do M01 para `knowledge/` por `tools/knowledge/migration/extract-m01.mjs` — verificação: 175 arquivos gerados; `npm run validate` → "VÁLIDO: nenhum erro e nenhuma pendência" (181 JSON); `test/m01.test.mjs` 14/14 (contagens 65/24/6/5, 36 arestas 15/7/14, 24 relações `proposed`, 95 chaves um para um, nada `validated`, sketches sem aparição/conteúdo/progresso, completude campo a campo de nós, grupos, módulo, 95 conteúdos e 36 arestas, extração determinística); prova inversa: texto alterado em `aws-route53.json` → 2 testes falharam, nova extração → 134/134 (concluída 2026-11-26)
- [x] 2.5 M01 intocado — verificação: `git status` vazio em `src/`, `index.html`, `package*.json`, `tests/`, `vite.config.ts`, `tsconfig.json`; `dist/index.html` = `400298c9c7c4a73408718a79b22b6788afe094f1f6705e9b067236b07bf326a2`; `build-reproducible.mjs` → REPRODUZÍVEL (4 builds) (concluída 2026-11-26)
- [ ] 2.6 Aplicar os patches, repetir no Windows (`npm ci`, `npm test` e `npm run validate` em `tools/knowledge`; build com o mesmo SHA-256) e fazer push (responsável: Claude do terminal)
- [ ] 2.7 Avaliação da A3.2 (responsável: Israel)

## 3. A3.3 — Adaptador e equivalência (não autorizada)

- [ ] 3.1 Adaptador que monta o `KnowledgeModule` a partir de `knowledge/` e teste de igualdade campo a campo com o código atual (responsável: Claude, após autorização)

## 4. A3.4 — Interface usando o adaptador (não autorizada)

- [ ] 4.1 Trocar `registry.ts` para o adaptador e remover o conteúdo antigo, com 17 capturas, 20 interações e build reproduzível (responsável: Claude, após autorização)

## 5. A3.5 — Migração do progresso (não autorizada)

- [ ] 5.1 Migrar `nexlabs.progress.v1` para v2 cobrindo as 95 chaves, sem perda, com `unmapped`, v1 intacta e execução repetível (responsável: Claude, após autorização)
