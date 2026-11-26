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
- [ ] 1.11 Avaliação da A3.1 (responsável: Israel)

## 2. A3.2 — Classificação dos 95 nós e extração do M01 (não autorizada)

- [ ] 2.1 Tabela dos 95 nós (chave antiga, rótulo, tipo atual, classe, novo id, presença, destino, chave de progresso) e lista de homônimos com decisão proposta (responsável: Claude, após autorização)
- [ ] 2.2 Aprovação da tabela e dos homônimos (responsável: Israel)
- [ ] 2.3 Extração do M01 para `knowledge/` com o validador sem erro e sem pendência (responsável: Claude, após 2.2)

## 3. A3.3 — Adaptador e equivalência (não autorizada)

- [ ] 3.1 Adaptador que monta o `KnowledgeModule` a partir de `knowledge/` e teste de igualdade campo a campo com o código atual (responsável: Claude, após autorização)

## 4. A3.4 — Interface usando o adaptador (não autorizada)

- [ ] 4.1 Trocar `registry.ts` para o adaptador e remover o conteúdo antigo, com 17 capturas, 20 interações e build reproduzível (responsável: Claude, após autorização)

## 5. A3.5 — Migração do progresso (não autorizada)

- [ ] 5.1 Migrar `nexlabs.progress.v1` para v2 cobrindo as 95 chaves, sem perda, com `unmapped`, v1 intacta e execução repetível (responsável: Claude, após autorização)
