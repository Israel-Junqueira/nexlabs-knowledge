# Proposal

> Registro feito na Onda 2 (2026-12-29) do que a branch `feat/multiuniverso-134-1` implementou (commit `3eb5559`). Descreve o comportamento existente; não aprova a publicação.

## Why

A aplicação tinha um único módulo fixo no código. Para receber outros universos, a navegação precisa vir dos dados do catálogo, sem misturar o progresso de um módulo no outro.

## What Changes

- Módulos abríveis montados a partir de `knowledge/`, restritos às chaves de `src/content/published.ts`.
- Seletor de universos na barra lateral e módulo ativo em `?m=<chave>`.
- Progresso v2 separado por módulo (depende da A3.5.1b).
- `area` em `module.json` e `nodeKind` obrigatório em aparições e tópicos.

## Impact

- Capability nova: `multiuniverso`. A mudança nos schemas está em `catalogo-conhecimento`.
- Publicação bloqueada pelas pendências da A3.5.1b listadas em `tasks.md`.
- Fora do escopo: navegação entre universos por relações e hierarquia de universos.
