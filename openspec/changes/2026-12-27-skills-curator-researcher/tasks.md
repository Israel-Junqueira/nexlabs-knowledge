# Tasks

Convenção: cada tarefa concluída registra a data de conclusão `(concluída AAAA-MM-DD)`; tarefas abertas registram o responsável. Cada missão só começa com autorização explícita do Israel. Esta mudança foi desenvolvida na branch `feat/skills-curator-researcher` (a partir da `main`), sem incorporar a branch `impl/a3-5-1b-etapas-1-2`.

**Situação em 2026-12-29 (Onda 1):** as Missões 131 a 133 e o registro da verificação H2 até T5 (commit `dd59040`, identificado como Missão 134; não é a frente da seção 4) estão commitados e foram integrados na branch `development` por merge commit, autorizado pelo Israel. Não estão na `main`. A integração não é aceite: as avaliações abaixo que estão abertas continuam abertas, e a H2 **não está concluída**.

## 1. Missão 131 — Contrato (somente documental)

- [x] 1.1 Redigir `proposal.md`, `design.md` e `tasks.md` desta mudança (responsável: Claude) — verificação: leitura do `knowledge/schema/`, do validador e de `normalize.mjs` na `main` e conferência de que o contrato os reaproveita sem alterá-los; nenhum teste, build ou `openspec validate` foi executado (concluída 2026-12-27)
- [ ] 1.2 Avaliação do contrato e das decisões H1 a H6 do `design.md` (responsável: Israel)
- [x] 1.3 Commit local desta mudança, após autorização própria (responsável: Claude) — commit `e00182e` (concluída 2026-12-27)

## 2. Missão 132 — Kit determinístico de ingestão (implementada, commit `326b1d0`; aguarda avaliação do Israel)

- [x] 2.1 `tools/knowledge/schema/proposal.schema.json` e a função de JSON canônico e hashes (D3, D4) (responsável: Claude) (concluída 2026-12-27)
- [x] 2.2 `catalog-search` e `id-plan`, reutilizando `normalize.mjs` (D7, D8) (responsável: Claude) (concluída 2026-12-27)
- [x] 2.3 `proposal-validate` com os invariantes D5 e a árvore candidata em memória (responsável: Claude) (concluída 2026-12-27)
- [x] 2.4 `proposal-approve` e `proposal-apply` transacional, com restauração (D6, D9) e `.kb/` no `.gitignore` (responsável: Claude) (concluída 2026-12-27)
- [x] 2.5 Testes sobre a fixture fictícia: um caso de recusa por requisito da D6 e por classe da D8; falha no meio da aplicação com restauração comprovada; `knowledge/` real e M01 sem diferença (responsável: Claude) (concluída 2026-12-27)
- [x] 2.6 Delta de spec `specs/ingestao-conhecimento/spec.md` (H6) (responsável: Claude) (concluída 2026-12-27)
- [ ] 2.7 Aceite: `npm test` verde; proposta fictícia aprovada gera catálogo com saída 0 do validador (responsável: Israel avalia)

## 3. Missão 133 — Skills e ensaio fictício (implementada, commit `ee82a7f`; aguarda aceite do Israel)

- [x] 3.1 `.claude/skills/nexlabs-curator/` e `.claude/skills/nexlabs-researcher/` (`SKILL.md` e `references/` que apontam para os schemas e para o `design.md`) (responsável: Claude) (concluída 2026-12-27)
- [ ] 3.2 Regra de permissão para `proposal-approve` e `proposal-apply`, se o Israel decidir H2 (responsável: Claude, após decisão) — regras `ask` criadas em `.claude/settings.json` (H2, decidida na Missão 132); correspondência conferida só contra o modelo da sintaxe documentada; roteiro portátil de verificação em `verificacao-h2/ROTEIRO.md` (Missão 133.1); **confirmação ao vivo parcialmente demonstrada: T1–T5 aprovados, T6–T10 e T11 pendentes** (`verificacao-h2/registro-observacoes.md`); pendências complementares, sem bloqueio automático das demais frentes
- [x] 3.3 Ensaio completo sobre cópia da fixture, documentado; as Skills param no hash; nada gravado no `knowledge/` real (responsável: Claude) — `tools/knowledge/test/ensaio.test.mjs` (concluída 2026-12-27)
- [ ] 3.4 Aceite do ensaio (responsável: Israel)

## 4. Missão 134 — Navegação multi-módulo (outra frente; Onda 2)

Há uma implementação na branch `feat/multiuniverso-134-1` (Missão 134.1), **não integrada** na `development` nem na `main`; a tarefa 4.1 continua aberta, e a A3.5.1b, de que ela depende, não está aprovada. Essa branch contém também ajustes na Skill Curator e nos testes do kit (entre eles, os campos que um módulo precisa ter para abrir na interface), que só chegam com a Onda 2. Na base atual, a interface só registra o `m01` (`src/content/registry.ts`). Recomendação (não decisão): não executar `proposal-apply` sobre o catálogo real antes da Onda 2.

- [ ] 4.1 Módulo ativo no estado, seletor orientado a dados, rótulos e ícones genéricos; verificação do progresso v2 sem `legacyId`. Parte da base da A3.5; depende da conclusão ou da base da A3.5.1b e não é feita nesta frente (responsável: Claude, após autorização)

## 5. Missão 135 — Piloto real (não autorizada)

- [ ] 5.1 Escolha do material e do universo de destino (H5) (responsável: Israel)
- [ ] 5.2 Pesquisa, proposta, aprovação, aplicação e exibição do módulo novo (responsável: Claude; aprovação: Israel)
- [ ] 5.3 Aceite: `npm run validate` com saída 0; diff de `knowledge/` limitado ao módulo novo; M01 intacto; módulo estudável na interface (responsável: Israel)

## 6. Missão 136 — Universo Fiscal (não autorizada)

- [ ] 6.1 Planejamento, condicionado à avaliação do piloto. Nada fiscal é criado antes (responsável: Claude, após autorização)
