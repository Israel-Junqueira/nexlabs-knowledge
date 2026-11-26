# Proposal

## Why

O NEXLABS KNOWLEDGE vai evoluir para múltiplos universos (planejamento aprovado em 2026-11-25). Antes de qualquer mudança estrutural, o Módulo 01 (Infraestrutura Global AWS) precisa virar uma referência verificável: se a A2 em diante alterar a aparência ou o comportamento do M01, isso tem de ser detectado automaticamente, e não por inspeção visual.

## What Changes

- Backup datado do estado da Fase 1 (código + build publicado + SHA-256), guardado fora do repositório.
- Repositório Git como fonte da verdade, com `.gitignore` que impede versionar segredos, `.env`, chaves e dependências.
- OpenSpec inicializado (pt-BR) com mudanças nomeadas por data (`AAAA-MM-DD-descricao`) e tarefas com data de conclusão.
- Pasta `tests/` isolada do app (dependências próprias) com:
  - captura de 17 cenas de referência do M01 a partir do **build publicado**;
  - comparação pixel a pixel com limite calibrado pelo ruído medido;
  - roteiro de 20 interações com asserções reais.
- Nenhuma alteração em `src/`, `index.html`, `vite.config.ts` ou nas dependências do app.

## Capabilities

### New Capabilities
- `m01-referencia-visual`: contrato de aparência e comportamento do Módulo 01 que as próximas etapas devem preservar.

### Modified Capabilities

## Impact

- Novos arquivos: `openspec/`, `.agents/skills/` (instruções do OpenSpec), `tests/`, `docs/baseline/`, `.gitignore`, `.gitattributes`.
- Código do app: nenhum arquivo alterado (conferido por diff contra o backup).
- Descoberta registrada para a A2: o build não é byte a byte reprodutível, porque o Tailwind detecta fontes automaticamente e, na sessão original, também leu o `dist/` antigo. A diferença é de CSS não utilizado e ficou dentro do ruído visual medido.
