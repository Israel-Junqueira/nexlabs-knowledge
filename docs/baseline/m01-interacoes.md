# M01 — interações que precisam continuar funcionando

Contrato de comportamento do Módulo 01 (Infraestrutura Global AWS) congelado na etapa A1.
Roteiro automático: `tests/baseline/interactions.mjs`. Cada verificação roda numa página nova, com armazenamento limpo.

## Resultado da execução da A1

Executado em 2026-11-26 (UTC), Chromium headless em Linux, viewport 1600×950.

| Id | Interação | Build publicado (referência) | Build do repositório |
| --- | --- | --- | --- |
| I01 | Carrega sem erros de página nem de console | aprovado | aprovado |
| I02 | Visão inicial: núcleo + 5 grupos (6 nós) e minimapa visível | aprovado | aprovado |
| I03 | Hover em grupo mostra tooltip com a descrição | aprovado | aprovado |
| I04 | Clique em grupo expande tecnologias, abre painel, atualiza trilha e endereço | aprovado | aprovado |
| I05 | Botão de recolher no grupo esconde as tecnologias | aprovado | aprovado |
| I06 | Caminho completo até o detalhamento: Delegação DNS (NS) | aprovado | aprovado |
| I07 | Botão Voltar retorna à seleção anterior | aprovado | aprovado |
| I08 | Esc volta um nível | aprovado | aprovado |
| I09 | Busca: botão abre, "anycast" encontra resultados, Enter seleciona | aprovado | aprovado |
| I10 | Atalho Ctrl+K abre a busca | aprovado | aprovado |
| I11 | Diagrama do painel abre ampliado e Esc fecha | aprovado | aprovado |
| I12 | Clique no rótulo de uma conexão explica a relação | aprovado | aprovado |
| I13 | Selecionar CloudFront revela parceiros de relação (S3 e Edge Locations) | aprovado | aprovado |
| I14 | Status "Dominado" atualiza o contador e persiste após recarregar | aprovado | aprovado |
| I15 | Link direto #cloudfront abre o painel do CloudFront | aprovado | aprovado |
| I16 | Legenda oculta e mostra um grupo | aprovado | aprovado |
| I17 | Expandir tudo mostra as tecnologias; Recolher volta à visão inicial | aprovado | aprovado |
| I18 | Contrastes: aparecem ao focar Route 53 e somem ao desligar | aprovado | aprovado |
| I19 | Controles de zoom alteram a escala do mapa | aprovado | aprovado |
| I20 | Fechar o painel (X) remove a seleção | aprovado | aprovado |

**Prova de que o roteiro detecta falhas:** com um build alterado de propósito (dois textos trocados), I03 e I06 foram reprovadas (18/20). As demais passaram, como esperado.

## Comparação visual

17 cenas em `tests/baseline/reference/` (geradas do build publicado).

| Comparação | Maior diferença | Resultado |
| --- | --- | --- |
| Build publicado × ele mesmo (ruído) | 0,0065% | base do limite |
| Build do repositório × referência | 0,0065% | aprovado (limite 0,05%) |

## O que não é coberto automaticamente

- Qualidade estética subjetiva (equilíbrio, sensação premium) — continua exigindo sua revisão visual das capturas.
- Arrastar o mapa com o mouse e rolagem do painel.
- Celulares e tablets (não fazem parte do escopo da Fase 1).
- Renderização em Windows/macOS: as capturas valem para o ambiente em que foram geradas (Chromium Linux).
