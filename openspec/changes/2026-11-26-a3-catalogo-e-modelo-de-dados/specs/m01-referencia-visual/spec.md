# Spec Delta

## MODIFIED Requirements

### Requirement: Build reproduzível do app
O resultado do build do app (`dist/index.html`) SHALL depender somente das entradas definidas no requisito "Entradas do build do app". Qualquer outro arquivo do repositório MUST NOT alterar o resultado.

#### Scenario: Dois builds limpos
- **WHEN** o app é construído duas vezes a partir de instalações limpas (`npm ci`) do mesmo commit
- **THEN** os dois `dist/index.html` MUST ter o mesmo SHA-256

#### Scenario: Documentação alterada
- **WHEN** um arquivo que não é entrada do build é criado ou alterado (por exemplo, um `.md` em `docs/`, uma especificação, um teste, uma ferramenta em `tools/` ou um `dist/` antigo presente)
- **THEN** o `dist/index.html` gerado MUST ter o mesmo SHA-256 de antes

## ADDED Requirements

### Requirement: Entradas do build do app
As entradas do build SHALL ser exatamente estas, e nenhuma outra: (1) todos os arquivos em `src/`, com subpastas, e o `index.html` da raiz; (2) `vite.config.ts`, `tsconfig.json`, `package.json` e `package-lock.json` da raiz, e as dependências instaladas por `npm ci` a partir desse lockfile; (3) os arquivos `.json` em `knowledge/modules/` e em `knowledge/entities/`, com subpastas, e o arquivo `knowledge/relations/catalog.json`, que o app lê em tempo de execução desde a A3.4.

#### Scenario: Arquivo de conhecimento fora das entradas
- **WHEN** um arquivo de `knowledge/` que não está na entrada (3) é criado ou alterado: qualquer arquivo de `knowledge/schema/`, `knowledge/vocab/`, `knowledge/decisions/` ou `knowledge/claims/`; `knowledge/ids-ledger.json`, `knowledge/sources.json`, `knowledge/universes.json` ou `knowledge/README.md`; ou um arquivo que não seja `.json` em `knowledge/modules/` ou `knowledge/entities/`
- **THEN** o `dist/index.html` gerado MUST ter o mesmo SHA-256 de antes

#### Scenario: Dado do catálogo lido em tempo de execução alterado
- **WHEN** um arquivo da entrada (3) é criado, alterado ou removido (por exemplo, o resumo de uma entidade em `knowledge/entities/`)
- **THEN** o `dist/index.html` MAY ter outro SHA-256, e dois builds limpos desse novo estado MUST ter o mesmo SHA-256 entre si
