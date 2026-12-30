# Tasks

## Implementado e integrado em `development`

- [x] Módulos a partir do catálogo, `published.ts`, seletor e `?m=` (`3eb5559`).
- [x] Integração com o progresso v2 (`impl/a3-5-1b-etapas-1-2`, `3cedd54`).
- [x] Verificação da integração em Windows e Chromium (`tests/multiuniverso/run.mjs`, `tests/progress/browser/`).

## Bloqueia o PR para `main`

- [x] I6: avisos no navegador com o prefixo `held-v1e.` — executada na Rodada 1 (2026-12-29): o `avisos.mjs` passou a injetar a falha na família `held-v1e.`, com conferência de que a falha disparou (na chave exata, no navegador e na lógica pura) e controle negativo; 31 cenários no Chromium (30 de comportamento e 1 controle negativo). Só Chromium; sem aprovação formal (plano, seção 14.70).
- [x] I8 (executada): validação em Chromium, Firefox e WebKit (execução de 2026-12-29: 9 de 9 execuções sem nome alterado nem ausência silenciosa; seção 14.71 do plano). **A aceitação da I8 e o efeito sobre a Dec-80, BLQ-1, BLQ-2 e o risco 23 continuam pendentes do Israel.**
- [x] I9 (executada em 2026-12-29; seção 14.72 do plano): auditoria consolidada de I3 a I8, sem achado bloqueante. **Não aprova I3 a I5 nem aceita a I8.**
- [ ] BLQ-1 e BLQ-2.
- [ ] Risco 23, etapa 2.
- [ ] Decisões: Dec-80, Dec-83 e situação da etapa 10. A proposta de critério da Dec-80 **não** foi registrada como decisão: aguarda a avaliação do Israel sobre os resultados reais de I6 e I7.
- [x] Spec atualizado para `held-v1e.` — feito na Rodada 1 (2026-12-29), junto com F14, TR36 e R4 do plano (seção 14.70). Demais ocorrências de `held-v1` no plano seguem como registro histórico.
- [ ] Aprovações: A3.5.1b, 5.1c, 5.1-av e 5.2.

## Registradas, sem conclusão presumida

- [ ] I3, I4 e I5: **implementação existente** (`5e2ce87` e `3cedd54`); a autorização formal continua pendente de confirmação documental. Não estão marcadas como aprovadas, e a Rodada 1 não alterou essas implementações.
- [x] I7: mutantes direcionados — executada na Rodada 1 (2026-12-29): 14 mutantes `held-v1e:` detectados no Node 22.23.5 e no Node 24.20.0, e 2 testes novos (`held-v1e-i7.test.mjs`). Sem aprovação formal; a bateria completa dos 855 mutantes anteriores não foi reexecutada (plano, seção 14.70).
- [x] I10 (executada em 2026-12-29): seção 18 da matriz CV-8 (17 Comprovado, 5 Parcial, 1 Sem evidência, 5 Bloqueado, 0 Validado) e relatório. **A aceitação e as decisões pendentes continuam do Israel.**

## Pode ficar para depois

- [ ] Navegação entre universos por relações e hierarquia de universos.
- [ ] Comparação visual instável em algumas cenas (diferença entre capturas do mesmo build). Diagnosticada em 2026-12-29 (seção 14.71 do plano): sem correção; propostas aguardam o Israel.
