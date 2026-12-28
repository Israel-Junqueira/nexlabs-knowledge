# Verificação da Missão 134.1 (fundação multiuniverso)

Execução única de `node tests/multiuniverso/run.mjs` em 2026-12-28, Windows 11, Node 24.14.1, Chromium do Playwright 1.63.0.
Base: `3cedd54d5ed2f013d98fb316cf2d1f450aebb11f` (`impl/a3-5-1b-etapas-1-2`), com alterações sem commit na branch `feat/multiuniverso-134-1`.

## Veredito

- **Saída automática do `run.mjs`: 1 (reprovada)**, somente pela etapa `cmp-referencia-original`.
- **Decisão de Israel, posterior à execução:** o critério visual no Windows é candidato × publicado local, e o botão do globo no M01 é uma mudança aceita. Com isso o critério visual está atendido (17/17). Ver `tests/README.md`.
- O `run.mjs` não foi alterado: ele ainda trata a comparação com a referência como obrigatória.

## Etapas

| Etapa | Saída | Resultado |
|---|---|---|
| pre-condicoes | 0 | referência íntegra, base presente |
| kit-testes | 0 | 287/287 |
| validador | 0 | catálogo válido, sem pendências |
| progresso | 0 | 741/741 |
| typescript | 0 | |
| build | 0 | |
| build-multi | 0 | validate, approve e apply só na fixture temporária |
| navegador | 0 | 12/12 |
| cenas-candidato / cenas-sem-erro | 0 / 0 | 17 cenas, sem erros |
| cmp-referencia-original | **1** | 0/17 dentro do limite |
| cenas-publicado-local | 0 | |
| cmp-publicado-local | 0 | 17/17 |
| diagnostico-publicado-x-referencia (informativa) | 1 | 0/17 |
| cmp-base | 0 | 17/17 |
| interacoes | 0 | 20/20 |
| referencia-e-knowledge-intactos | 0 | |

## Comparação visual (diferença por cena)

| Cena | × referência | × publicado local | × base |
|---|---|---|---|
| 01 | 0,9339% | 0,0103% | 0,0103% |
| 02 | 1,0984% | 0,0107% | 0,0107% |
| 03 | 1,6339% | 0,0103% | 0,0103% |
| 04 | 1,5586% | 0,0103% | 0,0103% |
| 05 | 2,2553% | 0,0103% | 0,0103% |
| 06 | 1,9464% | 0,0109% | 0,0103% |
| 07 | 2,0999% | 0,0116% | 0,0116% |
| 08 | 1,7045% | 0,0103% | 0,0103% |
| 09 | 1,7530% | 0,0108% | 0,0111% |
| 10 | 1,9668% | 0,0103% | 0,0103% |
| 11 | 0,6387% | 0,0103% | 0,0103% |
| 12 | 0,2960% | 0,0000% | 0,0000% |
| 13 | 1,0676% | 0,0000% | 0,0000% |
| 14 | 0,8791% | 0,0103% | 0,0195% |
| 15 | 1,6653% | 0,0103% | 0,0103% |
| 16 | 1,1813% | 0,0154% | 0,0154% |
| 17 | 2,0377% | 0,0167% | 0,0212% |

A imagem de diferença da cena 01 contra o publicado local mostra só o botão do globo (156 pixels). As imagens das demais cenas não foram inspecionadas.

## Builds (SHA-256 de `index.html`)

| Build | SHA-256 |
|---|---|
| publicado (`dist/`) | `1cfe97f0478314647218810751e427dda70fb922d446b6c9339680f93bba2719` |
| multiuniverso | `819932d7ecd131abb503c20aed8a7fd9c567089d511663b43c9943d39195c863` |
| base | `2c4171c88d87881f041ea9b29aacfc334e8f2323e2f7a910508e45c90c8a722f` |
| publicado original | `ea4cf901a2ba68e3227d410e15247c9fd0031865f9799cd7ec4266bff630d6d1` |

**Procedência da base:** um build novo do commit `3cedd54`, extraído com `git archive`, produziu o mesmo SHA-256, e suas 17 cenas passaram contra as capturas da base (maior diferença 0,0093%).

## Evidências (não versionadas)

- `tests/output/multiuniverso/2026-12-28T13-19-42-155Z/`: logs, `relatorio.json`, capturas e diffs.
- Retratos do Git e procedência da base ficaram no scratchpad temporário da sessão e podem ser apagados pelo sistema.
- O `cmp` dos retratos do Git, antes e depois da execução, saiu com 0 nos dois worktrees.

## Limitações

**Da verificação**
- Testado só em Windows, Node 24.14.1 e Chromium. Não testado em Node 22, Linux, Firefox ou WebKit.
- O limite de 0,05% (cerca de 760 pixels em 1600×950) pode deixar passar mudanças pequenas.
- O `run.mjs` continuará saindo com 1 no Windows enquanto a comparação com a referência for obrigatória nele.

**Do produto**
- A liberação de módulos no site depende só de `src/content/published.ts`. Quem editar o arquivo libera o módulo; o teste do kit serve de alarme.
- Arquivos de um módulo aplicado ao catálogo entram no pacote do site, mesmo sem o módulo poder ser aberto.
- O validador não exige `relations.json`, mas o adaptador exige. O kit sempre grava o arquivo.
- O adaptador usa `legacy-ids.json` mesmo sem `legacyId` no módulo (observado por leitura do código).
- Os testes do kit deixam pastas `kb-ingest-*` em `%TEMP%` (comportamento anterior a esta missão).

## Pendências

- Commit, push e merge da branch `feat/multiuniverso-134-1` não foram autorizados.
- A publicação depende da aprovação da A3.5.1b: a base desta branch ainda não está aprovada.
- A3.5.1b, V2: I3, I4 e I5 tiveram autorização explícita, e a implementação e os testes dessas etapas foram realizados (confirmado por Israel em 2026-12-28; o diagnóstico só por leitura desta missão não tinha encontrado esse registro). I6–I10 continuam pendentes, e os bloqueios BLQ-1 e BLQ-2 seguem abertos. A A3.5.1b não está concluída.
- Verificação da H2: T6–T11 pendentes.
- Documentação desatualizada: o `README.md` da raiz (passo 3 e árvore de arquivos) ainda manda registrar módulo em `src/content/registry.ts`; hoje o registro é por `src/content/published.ts`. O `tools/knowledge/README.md` cita `registry.ts` como consumidor do adaptador.
- OpenSpec: não há registro próprio desta missão (revisão da A3.4 para `universes.json` e vínculo com a tarefa 4.1).
