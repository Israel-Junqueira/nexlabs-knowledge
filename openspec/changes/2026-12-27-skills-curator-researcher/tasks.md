# Tasks

Convenção: cada tarefa concluída registra a data de conclusão `(concluída AAAA-MM-DD)`; tarefas abertas registram o responsável. Cada missão só começa com autorização explícita do Israel. Esta mudança corre na branch `feat/skills-curator-researcher` (a partir da `main`) e não incorpora a branch `impl/a3-5-1b-etapas-1-2`.

## 1. Missão 131 — Contrato (somente documental)

- [x] 1.1 Redigir `proposal.md`, `design.md` e `tasks.md` desta mudança (responsável: Claude) — verificação: leitura do `knowledge/schema/`, do validador e de `normalize.mjs` na `main` e conferência de que o contrato os reaproveita sem alterá-los; nenhum teste, build ou `openspec validate` foi executado (concluída 2026-12-27)
- [ ] 1.2 Avaliação do contrato e das decisões H1 a H6 do `design.md` (responsável: Israel)
- [ ] 1.3 Commit local desta mudança, após autorização própria (responsável: Claude)

## 2. Missão 132 — Kit determinístico de ingestão (implementada sem commit; aguarda avaliação do Israel)

- [x] 2.1 `tools/knowledge/schema/proposal.schema.json` e a função de JSON canônico e hashes (D3, D4) (responsável: Claude) (concluída 2026-12-27)
- [x] 2.2 `catalog-search` e `id-plan`, reutilizando `normalize.mjs` (D7, D8) (responsável: Claude) (concluída 2026-12-27)
- [x] 2.3 `proposal-validate` com os invariantes D5 e a árvore candidata em memória (responsável: Claude) (concluída 2026-12-27)
- [x] 2.4 `proposal-approve` e `proposal-apply` transacional, com restauração (D6, D9) e `.kb/` no `.gitignore` (responsável: Claude) (concluída 2026-12-27)
- [x] 2.5 Testes sobre a fixture fictícia: um caso de recusa por requisito da D6 e por classe da D8; falha no meio da aplicação com restauração comprovada; `knowledge/` real e M01 sem diferença (responsável: Claude) (concluída 2026-12-27)
- [x] 2.6 Delta de spec `specs/ingestao-conhecimento/spec.md` (H6) (responsável: Claude) (concluída 2026-12-27)
- [ ] 2.7 Aceite: `npm test` verde; proposta fictícia aprovada gera catálogo com saída 0 do validador (responsável: Israel avalia)

## 3. Missão 133 — Skills e ensaio fictício (não autorizada)

- [x] 3.1 `.claude/skills/nexlabs-curator/` e `.claude/skills/nexlabs-researcher/` (`SKILL.md` e `references/` que apontam para os schemas e para o `design.md`) (responsável: Claude) (concluída 2026-12-27)
- [ ] 3.2 Regra de permissão para `proposal-approve` e `proposal-apply`, se o Israel decidir H2 (responsável: Claude, após decisão) — regras `ask` criadas em `.claude/settings.json` (H2, decidida na Missão 132); correspondência conferida só contra o modelo da sintaxe documentada; roteiro portátil de verificação em `verificacao-h2/ROTEIRO.md` (Missão 133.1); **confirmação ao vivo parcialmente demonstrada: T1–T5 aprovados, T6–T10 e T11 pendentes** (`verificacao-h2/registro-observacoes.md`); pendências complementares, sem bloqueio automático das demais frentes
- [x] 3.3 Ensaio completo sobre cópia da fixture, documentado; as Skills param no hash; nada gravado no `knowledge/` real (responsável: Claude) — `tools/knowledge/test/ensaio.test.mjs` (concluída 2026-12-27)
- [ ] 3.4 Aceite do ensaio (responsável: Israel)

## 4. Missão 134 — Navegação multi-módulo (outra frente; não autorizada)

- [ ] 4.1 Módulo ativo no estado, seletor orientado a dados, rótulos e ícones genéricos; verificação do progresso v2 sem `legacyId`. Parte da base da A3.5; depende da conclusão ou da base da A3.5.1b e não é feita nesta branch (responsável: Claude, após autorização)

## 5. Missão 135 — Piloto real (não autorizada)

- [ ] 5.1 Escolha do material e do universo de destino (H5) (responsável: Israel)
- [ ] 5.2 Pesquisa, proposta, aprovação, aplicação e exibição do módulo novo (responsável: Claude; aprovação: Israel)
- [ ] 5.3 Aceite: `npm run validate` com saída 0; diff de `knowledge/` limitado ao módulo novo; M01 intacto; módulo estudável na interface (responsável: Israel)

## 6. Missão 136 — Universo Fiscal (não autorizada)

- [ ] 6.1 Planejamento, condicionado à avaliação do piloto. Nada fiscal é criado antes (responsável: Claude, após autorização)
