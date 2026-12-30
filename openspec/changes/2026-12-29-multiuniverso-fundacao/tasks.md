# Tasks

## Implementado e integrado em `development`

- [x] Módulos a partir do catálogo, `published.ts`, seletor e `?m=` (`3eb5559`).
- [x] Integração com o progresso v2 (`impl/a3-5-1b-etapas-1-2`, `3cedd54`).
- [x] Verificação da integração em Windows e Chromium (`tests/multiuniverso/run.mjs`, `tests/progress/browser/`).

## Bloqueia o PR para `main`

- [x] I6: avisos no navegador com o prefixo `held-v1e.` — executada na Rodada 1 (2026-12-29): o `avisos.mjs` passou a injetar a falha na família `held-v1e.`, com conferência de que a falha disparou (na chave exata, no navegador e na lógica pura) e controle negativo; 31 cenários no Chromium (30 de comportamento e 1 controle negativo). Só Chromium; sem aprovação formal (plano, seção 14.70).
- [x] I8 (executada): validação em Chromium, Firefox e WebKit (execução de 2026-12-29: 9 de 9 execuções sem nome alterado nem ausência silenciosa; seção 14.71 do plano). **A aceitação da I8 e o efeito sobre a Dec-80, BLQ-1, BLQ-2 e o risco 23 continuam pendentes do Israel.** *[2026-12-30: I8 aceita; efeitos registrados no plano, seção 14.73.]*
- [x] I9 (executada em 2026-12-29; seção 14.72 do plano): auditoria consolidada de I3 a I8, sem achado bloqueante. **Não aprova I3 a I5 nem aceita a I8.**
- [x] BLQ-1: investigação e mitigação concluídas; encerrado, com classificação confirmada (plano, seção 14.73 E).
- [ ] BLQ-2: aberto; bloqueia a aprovação da 5.1b; correção em trabalho próprio, ainda não autorizado (14.73 F). BLQ-2: **aberto**, bloqueia a aprovação da 5.1b. Dois fatos distintos, ambos abertos e nenhum declarado resolvido: (a) ausência medida na família antiga `held-v1.` (medição `m20261226T164315Z-001b62`); (b) falta de detecção e de aviso de falha de preservação quando uma cópia desaparece. A gravação de chave não encontrada é regra aprovada (Dec-63; F14, passo 4). *[2026-12-30, posterior: o fato (b) (fato 2 do plano) foi aceito como limitação (plano, seção 14.74); nenhuma correção está prevista ou autorizada para ele. O BLQ-2 continua aberto pelo fato (a) (fato 1 do plano).]*
- [x] Risco 23, etapa 2: mitigado, com risco residual aceito sob condições; não declarado resolvido (14.73 G).
- [x] Dec-83 reavaliada (14.73 D); Dec-81 definitiva (14.73 C).
- [ ] Dec-80: critérios aceitos (14.73 B); cumprimento integral pendente (H4, H6, H22).
- [ ] Situação da etapa 10: reconhecidas só as partes comprovadas (14.73 H).
- [x] Spec atualizado para `held-v1e.` — feito na Rodada 1 (2026-12-29), junto com F14, TR36 e R4 do plano (seção 14.70). Demais ocorrências de `held-v1` no plano seguem como registro histórico.
- [ ] Aprovações: A3.5.1b, 5.1c, 5.1-av e 5.2.

## Registradas, sem conclusão presumida

- [ ] I3, I4 e I5: **implementação existente** (`5e2ce87` e `3cedd54`); a autorização formal continua pendente de confirmação documental. Não estão marcadas como aprovadas, e a Rodada 1 não alterou essas implementações.
- [x] I7: mutantes direcionados — executada na Rodada 1 (2026-12-29): 14 mutantes `held-v1e:` detectados no Node 22.23.5 e no Node 24.20.0, e 2 testes novos (`held-v1e-i7.test.mjs`). Sem aprovação formal; a bateria completa dos 855 mutantes anteriores não foi reexecutada (plano, seção 14.70).
- [x] I10 (executada em 2026-12-29): seção 18 da matriz CV-8 (17 Comprovado, 5 Parcial, 1 Sem evidência, 5 Bloqueado, 0 Validado) e relatório. **A aceitação e as decisões pendentes continuam do Israel.**

## Pode ficar para depois

- [ ] Navegação entre universos por relações e hierarquia de universos.
- [ ] Comparação visual instável em algumas cenas (diferença entre capturas do mesmo build). Diagnosticada em 2026-12-29 (seção 14.71 do plano): sem correção; propostas aguardam o Israel.
