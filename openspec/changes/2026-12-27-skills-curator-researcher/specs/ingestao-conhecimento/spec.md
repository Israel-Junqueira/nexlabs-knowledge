# Spec Delta

## ADDED Requirements

### Requirement: Proposta com contrato e hashes reproduzíveis
O kit de ingestão SHALL aceitar conhecimento novo só por `proposals/<id>/proposal.json`, validado por `tools/knowledge/schema/proposal.schema.json`. O `proposalHash` SHALL ser o SHA-256 do JSON canônico (UTF-8, chaves ordenadas, sem espaços, ordem de arrays preservada, só números finitos) do conteúdo inteiro de `proposal.json`. O `catalogHash` SHALL ser o SHA-256 do JSON canônico da árvore lida por `loadTree` sobre `knowledge/`. Os dois hashes SHALL ser documentados como distintos: o primeiro identifica o que o Israel aprova; o segundo, a base sobre a qual a aprovação vale.

#### Scenario: Mesmo conteúdo, outra ordem de chaves
- **WHEN** `proposal.json` é regravado com as chaves em outra ordem e o mesmo conteúdo
- **THEN** o `proposalHash` MUST ser o mesmo

#### Scenario: Conteúdo diferente
- **WHEN** qualquer valor de `proposal.json` muda
- **THEN** o `proposalHash` MUST mudar e a aprovação anterior MUST deixar de valer

### Requirement: Busca de duplicação sem veredito
`catalog-search` SHALL classificar candidatos em `identical-id`, `exact-name`, `alias`, `acronym` e `near-name`, reutilizando `normalize.mjs`, e SHALL NOT emitir veredito de duplicação.

#### Scenario: Candidato forte sem resolução
- **WHEN** uma entidade nova tem candidato `identical-id`, `exact-name`, `alias` ou `acronym` sem registro em `duplication` (`reuse`, `distinct` ou `not-applicable`, com motivo)
- **THEN** `proposal-validate` MUST recusar a proposta

### Requirement: Planejamento de ids sem gravação
`id-plan` SHALL indicar ids livres, ocupados (emitidos ou aposentados) e formato inválido, e SHALL NOT gravar em `knowledge/` nem no ledger. Ids só entram no ledger em `proposal-apply`, na mesma transação dos arquivos.

#### Scenario: Id já emitido
- **WHEN** o id pedido já existe no ledger
- **THEN** `id-plan` MUST marcá-lo indisponível e MAY sugerir um sucessor livre

### Requirement: Aprovação vinculada ao conteúdo e à base
`proposal-approve` SHALL ser o único comando que cria `approval.json`, SHALL exigir `--hash` igual ao `proposalHash` atual, `--by` e `--statement` com a frase literal `Aprovo a proposta <id> com o hash <proposalHash> sobre o catálogo <catalogHash>`, e SHALL registrar os pedidos de vocabulário aprovados e um `approvalDigest` que cobre o resto do arquivo. A aprovação SHALL NOT ser tratada como prova de identidade humana. A confirmação interativa de `proposal-approve` e `proposal-apply` SHALL ser exigida pelas permissões do Claude Code (regra `ask`), e o rastro SHALL ficar no Git.

#### Scenario: Resumo para quem aprova
- **WHEN** `proposal-validate` ou `proposal-approve` processa uma proposta que passa no esquema
- **THEN** a saída MUST mostrar todos os campos da proposta, as entidades reutilizadas, os ids a emitir, os arquivos afetados e os dois hashes, com caracteres de controle escapados

#### Scenario: Proposta alterada depois da aprovação
- **WHEN** `proposal.json` muda depois de `proposal-approve`
- **THEN** `proposal-apply` MUST recusar com saída 4 e nada MUST ser gravado

#### Scenario: Aprovação adulterada
- **WHEN** um campo de `approval.json` é alterado sem refazer o `approvalDigest`, ou a frase não é a literal
- **THEN** `proposal-apply` MUST recusar com saída 4

### Requirement: Somente acréscimos na v1
Uma proposta SHALL NOT editar nem remover entidades, módulos, conteúdos, relações, fontes ou outros itens existentes, nem tocar o M01. Arquivos compartilhados só MAY crescer pelo acréscimo de itens ao fim da coleção.

#### Scenario: Tentativa de editar item existente
- **WHEN** a árvore candidata difere da base em item já existente
- **THEN** a validação MUST recusar (`APPEND_ONLY_EDITED`, `APPEND_ONLY_REMOVED`, `M01_TOUCHED` ou `PATH_EXISTS`)

### Requirement: Vocabulário só por pedido aprovado
Valor novo de vocabulário SHALL entrar apenas por `vocabularyRequests` usado por algo da própria proposta e aprovado na `approval.json`, na mesma transação da aplicação.

#### Scenario: Valor não aprovado
- **WHEN** uma entidade usa um tipo que não existe e não há pedido
- **THEN** a validação MUST recusar (`CATALOG_KIND_UNKNOWN`)

### Requirement: Aplicação transacional com restauração
`proposal-apply` SHALL exigir `knowledge/` limpo no Git, base com o `catalogHash` aprovado, trava exclusiva em `.kb/apply.lock`, nova validação completa, nova conferência do `catalogHash` imediatamente antes da primeira gravação, cópia dos arquivos compartilhados em `.kb/backup/<id>/`, gravação por temporário e renomeação com o ledger por último, e validação do disco ao final. Em qualquer falha SHALL restaurar o que gravou e sair com 5. O kit SHALL NOT sobrescrever arquivo alterado por fora durante a aplicação e SHALL NOT fazer commit, push ou merge. A proteção contra alteração concorrente é a trava, a verificação imediatamente anterior e a conferência de cada arquivo antes de gravar; não é um bloqueio do sistema de arquivos e não impede um processo externo de escrever entre duas verificações.

#### Scenario: Falha no meio da aplicação
- **WHEN** a aplicação falha depois de gravar alguns arquivos
- **THEN** todos os arquivos e o ledger MUST voltar byte a byte ao estado anterior e a saída MUST ser 5

#### Scenario: Falha ao confirmar a aplicação no manifesto
- **WHEN** o catálogo foi gravado e validado, mas a gravação final do manifesto falha
- **THEN** o catálogo MUST voltar byte a byte à base, o manifesto MUST NOT ficar como `applied` e a saída MUST ser 5

#### Scenario: Catálogo sujo ou base diferente
- **WHEN** `knowledge/` tem alterações não confirmadas, ou o `catalogHash` mudou desde a aprovação
- **THEN** `proposal-apply` MUST recusar com saída 3 sem gravar

### Requirement: Códigos de saída
Os comandos do kit SHALL sair com 0 (sucesso), 1 (conteúdo inválido), 2 (pendências), 3 (base incompatível, `knowledge/` sujo ou trava ocupada), 4 (aprovação ausente, inválida ou de outro hash), 5 (falha na aplicação com restauração) e 64 (uso incorreto), e SHALL oferecer `--json` com saída determinística.

#### Scenario: Uso incorreto

- **WHEN** o kit é chamado sem um comando conhecido
- **THEN** termina com o código 64
