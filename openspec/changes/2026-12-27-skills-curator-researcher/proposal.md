# Proposal

> Registro da Missão 131 (2026-12-27); o texto descreve a situação daquela data. O que foi implementado depois está em `tasks.md`.

## Why

O catálogo (`knowledge/`), os contratos (`knowledge/schema/`) e o validador (`tools/knowledge/`) existem desde a A3, mas **nada grava conhecimento novo**: todo o catálogo atual veio da extração do M01, `claims/` está vazio e `sources.json` tem uma fonte. O roadmap (`docs/VISAO-E-ROADMAP.md`, seções 4 e 6) prevê duas Skills permanentes, **Curator** e **Researcher**, mas elas não existem. Sem elas, e sem um caminho controlado de proposta, aprovação e aplicação, a plataforma não recebe materiais reais.

Esta mudança abre o contrato dessa frente. É a primeira etapa da Linha B (produto), executada em paralelo à conclusão da A3.5.1b (Linha A), em branch própria a partir da `main`.

## What Changes

- Duas Skills permanentes em `.claude/skills/`: `nexlabs-curator` e `nexlabs-researcher`, independentes e versionadas.
- Um **kit determinístico de ingestão** em `tools/knowledge/`, pequeno, que reutiliza o validador e `normalize.mjs`: busca no catálogo (`catalog-search`), planejamento de ids, validação de proposta (`proposal-validate`), registro de aprovação (`proposal-approve`) e aplicação (`proposal-apply`).
- Um **formato de proposta** (`proposal.json`) que embute estruturas que os schemas existentes já definem, sem criar estruturas paralelas.
- Um **mecanismo de aprovação vinculado ao hash exato da proposta** e à base do catálogo usada na preparação.
- Uma regra de **extensão controlada de vocabulário** e o uso do modelo de evidências existente.
- Um plano de implementação em missões numeradas (132 a 136), com critérios verificáveis.

Esta etapa (Missão 131) é **somente documental**: não entrega código, Skills, dados nem teste.

## Capabilities

### New Capabilities

- `ingestao-conhecimento`: preparação, validação, aprovação e aplicação de propostas de conhecimento sobre o catálogo, com as Skills Curator e Researcher. Os requisitos normativos (SHALL/MUST) estão no `design.md`; o delta de spec em `specs/` será criado na Missão 132, com autorização própria, junto com o kit.

### Modified Capabilities

Nenhuma. `catalogo-conhecimento` e `m01-referencia-visual` não mudam.

## Impact

- **Arquivos desta etapa:** somente `proposal.md`, `design.md` e `tasks.md` desta pasta.
- **Etapas seguintes (não autorizadas aqui):** `tools/knowledge/` (kit, `tools/knowledge/schema/proposal.schema.json`, testes), `.claude/skills/`, diretório de propostas e, em outra mudança de interface, a navegação multi-módulo.
- **Sem impacto:** `src/`, `knowledge/` (dados), o M01, a A3.5.1b e a branch `impl/a3-5-1b-etapas-1-2`.

## Out of scope

- Implementar o kit, as Skills ou agentes.
- Criar módulos, entidades ou conteúdos reais; qualquer conteúdo fiscal.
- Navegação multi-módulo e verificação do progresso v2 sem `legacyId` (Missão 134, outra frente).
- Exibir fontes e evidências na interface.
- Alterar schemas, o validador, `src/` ou o M01.
- Edição de entidades, relações ou módulos já existentes (a primeira versão só **acrescenta**; ver `design.md`, D5).
- Ingestão em lote, busca entre módulos na interface, trilhas de aprendizagem.
