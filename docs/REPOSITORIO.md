# Repositório NEXLABS KNOWLEDGE

Fonte da verdade do projeto (GitHub público `nexlabs-knowledge`).

- `src/` — aplicação (Fase 1). Não alterada na etapa A1.
- `src/progress/` — progresso v2 (A3.5, 5.1a): funções puras, sem acesso ao `localStorage` e sem ligação ao app, que recebem o armazenamento e o horário como parâmetro. Sem nome de módulo nem namespace específico (P6). A ligação ao app é da 5.1b.
- `openspec/` — especificações e mudanças. Mudanças são nomeadas por data (`AAAA-MM-DD-descricao`) e as tarefas registram a data de conclusão.
- `tests/` — testes de linha de base do M01 (capturas e interações), com dependências próprias, e testes do progresso em `tests/progress/` (sem dependências).
- `docs/baseline/` — contrato de interações do M01 e resultados das execuções.

Regras: nunca versionar credenciais AWS, senhas, `.env`, chaves, tokens ou informação confidencial da empresa.
Especificações, decisões e planejamento aprovado ficam nos documentos versionados deste repositório, especialmente no OpenSpec (`openspec/`).
