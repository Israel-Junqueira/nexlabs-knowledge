# Proposal

## Why

O conhecimento do NEXLABS está escrito dentro do código do M01 (`src/content/`). Para crescer em vários universos, reutilizar entidades entre módulos (o M02 vai citar serviços do M01) e registrar evidências, ele precisa virar dados validados num catálogo global independente de domínio. A proposta completa foi aprovada em 2026-11-26, com as decisões D1 a D10: https://claude.ai/artifact/QrpXRrwY3ZPbrpXgmFHtg2

## What Changes

A A3 tem cinco etapas, cada uma com aprovação própria. **Cada etapa só começa com autorização própria; a situação atual de cada uma está em `tasks.md`.** (Na proposta original, só a A3.1 estava autorizada.)

- **A3.1 (esta entrega)**: contratos JSON (JSON Schema) de todos os arquivos do catálogo, vocabulários controlados, registro de ids, validador e testes de mutação, de não bloqueio e de pendência. A pasta `knowledge/` nasce só com vocabulários e arquivos de dados vazios.
- A3.2: tabela de classificação dos 95 nós do M01 e homônimos, para aprovação; depois, extração do M01.
- A3.3: adaptador e teste de equivalência com o código atual.
- A3.4: interface passa a usar o adaptador; código antigo removido.
- A3.5: migração do progresso salvo no navegador (v1 → v2).

Fora do escopo da A3.1: migrar qualquer dado do M01; alterar a interface ou o comportamento do app; A3.2 em diante; Skills Curator e Researcher; GitHub Actions (D5).

## Capabilities

### New Capabilities
- `catalogo-conhecimento`: contratos dos arquivos do catálogo, vocabulários, identificadores, quatro dimensões, evidências, estrutura local dos módulos, mapa de chaves antigas, detecção de duplicação e o validador que garante tudo isso.

- `progresso` *(acrescentada em 2026-12-11, A3.5, em avaliação)*: progresso contextual por sujeito e módulo em `nexlabs.progress.v2`, resumo global derivado, migração da v1 sem gravar nela, gravação segura e retomável com fila de operações pendentes, várias abas sem perda de registros, dados corrompidos preservados, envelope de versão futura só leitura, remoções só com continuidade da v1, conflitos rastreáveis, falha de leitura do armazenamento sem gravações e oito tipos de aviso visível.

### Modified Capabilities

## Impact

- Novos: `knowledge/` (contratos, vocabulários, arquivos vazios), `tools/knowledge/` (validador com `package.json` e lockfile próprios, `ajv` 8.20.0 fixo, testes e fixture fictícia), `docs/a3/a3-1-relatorio.md`.
- Nenhum arquivo de `src/`, `index.html`, `package.json`, `package-lock.json`, `vite.config.ts`, `tsconfig.json` ou `tests/` é alterado. O build do app tem que continuar com o mesmo SHA-256 (`400298c9…f326a2`).
