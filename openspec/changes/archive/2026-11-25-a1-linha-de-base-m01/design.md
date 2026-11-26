# Design

## Context

Estado de partida: código da Fase 1 (Vite + React + React Flow), build em arquivo único publicado como artifact. Não havia testes, repositório nem histórico. O app usa animações contínuas (partículas SVG, órbitas, transições), o que torna capturas de tela instáveis se nada for feito.

## Goals / Non-Goals

**Goals:**
- Capturas determinísticas o bastante para detectar regressões visuais reais.
- Asserções de comportamento que falhem quando algo quebra (comprovado com um teste de mutação).
- Ferramental de teste sem tocar no app.

**Non-Goals:**
- Mudar qualquer aparência, estrutura visual ou comportamento do M01.
- Corrigir a reprodutibilidade do build (fica registrada para a A2).
- Integração contínua (CI) no GitHub — pode ser proposta depois.

## Decisions

- **Referência = build publicado**, não um build novo. O build do repositório não sai byte a byte igual (ver Riscos), então a referência fiel é o que o usuário aprovou. Alternativa descartada: reconstruir e aceitar o novo build como referência sem prova de equivalência.
- **Determinismo**: contexto com `reducedMotion: reduce` (o app já desliga órbitas e o tween de posições), armazenamento limpo por cena, fontes carregadas, animações SVG pausadas no instante zero e animações finitas concluídas antes da captura. Alternativa descartada: mascarar regiões animadas (esconderia regressões).
- **Limite calibrado**: duas capturas do mesmo build variaram no máximo 0,0065%; o limite foi fixado em 0,05% (cerca de 8× o ruído). Alternativa descartada: 0,5% (largo demais para pegar mudanças pequenas de texto).
- **Cliques "humanos"**: mover, esperar 250 ms, pressionar 80 ms. Um clique instantâneo pode ser lido pelo React Flow como início de arrasto do painel; isso é limitação do teste, não do app.
- **Pasta `tests/` com `package.json` próprio**, para não alterar dependências nem o lockfile do app.

## Risks / Trade-offs

- [Build não reprodutível: o Tailwind v4 detecta fontes automaticamente; na sessão original o `dist/` antigo foi lido e gerou ~1,8 KB a mais de CSS não usado] → Comparação visual provou equivalência (máx. 0,0065%, igual ao ruído). Na A2, declarar `@source` explícito para tornar o build reprodutível.
- [Fontes vêm do Google Fonts: sem internet, a captura muda] → Registrado; o roteiro espera `document.fonts.ready`.
- [O ambiente de execução das capturas é um Chromium Linux; no Windows a renderização de fonte difere] → As referências valem para o mesmo ambiente de captura; não comparar capturas de sistemas diferentes.
- [A ferramenta que grava arquivos no computador do usuário acrescenta metadados de procedência C2PA em imagens (SVG e PNG), mudando os bytes sem mudar os pixels] → As 72 imagens vão num zip (zip não é alterado) e são extraídas por cima no clone; a integridade é conferida contra `docs/baseline/checksums-a1.sha256`.
- [Push depende do computador do usuário: a sessão em nuvem não tem credencial válida do GitHub] → Arquivos gravados no clone local; commit e push feitos pelo usuário.
