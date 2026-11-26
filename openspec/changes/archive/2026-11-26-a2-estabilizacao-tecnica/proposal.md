# Proposal

## Why

A verificação final da A1 (2026-11-26) encontrou três problemas técnicos que impedem repetir as validações com confiança: o build do app muda quando arquivos de documentação mudam, o roteiro de interações falha ao gravar o resultado, e os testes dependem de um Playwright que não está declarado. A A2 corrige só isso, antes de qualquer evolução da arquitetura.

## What Changes

- Build reproduzível: o Tailwind v4 passa a ler apenas `src/` e `index.html` (`source(none)` + `@source` explícitos). Hoje ele varre o repositório inteiro e gera CSS diferente quando um `.md` de `docs/` ou `openspec/` muda.
- `tests/package.json` declara o `playwright` com versão exata e o lockfile é atualizado; `npm ci` em `tests/` passa a ser suficiente.
- `interactions.mjs` cria a pasta de destino antes de gravar (`capture.mjs` e `compare.mjs` já criavam).
- A spec `m01-referencia-visual` passa a dizer explicitamente que a comparação de pixels vale no **mesmo ambiente** em que a referência foi gerada, e ganha um requisito de build reproduzível.
- Fora do escopo: qualquer mudança de visual, conteúdo ou comportamento do M01; regenerar referências; funcionalidades novas; etapas da arquitetura multiuniverso.

## Capabilities

### New Capabilities

### Modified Capabilities
- `m01-referencia-visual`: esclarece o ambiente da comparação visual e acrescenta o requisito de build reproduzível.

## Impact

- `src/index.css`: somente a linha de importação do Tailwind (diretivas de fonte). Nenhuma regra visual alterada.
- `tests/package.json`, `tests/package-lock.json`, `tests/baseline/interactions.mjs`, `tests/README.md`.
- Novo `tests/baseline/build-reproducible.mjs` para provar a reprodutibilidade.
- O CSS gerado deixa de conter utilitários não usados que vinham de textos fora de `src/`; a equivalência visual é verificada contra as 17 referências.
