# Spec Delta

## ADDED Requirements

### Requirement: Contratos dos arquivos do catálogo
O catálogo SHALL ficar em `knowledge/`, em arquivos JSON, e cada tipo de arquivo SHALL ter um contrato JSON Schema em `knowledge/schema/`. Um arquivo fora da estrutura prevista MUST ser recusado.

#### Scenario: Arquivo que respeita o contrato
- **WHEN** uma entidade traz id, tipo, nome, presença e validação nos formatos do contrato
- **THEN** o validador MUST aceitá-la

#### Scenario: Valor fora dos valores aprovados
- **WHEN** um arquivo usa presença, validação ou qualidade de evidência fora de `sketch`/`active`, `proposed`/`validated`/`review` e `official`/`primary`/`secondary`/`insufficient`
- **THEN** o validador MUST recusá-lo

#### Scenario: Arquivo desconhecido
- **WHEN** existe um JSON em um caminho que não pertence à estrutura do catálogo
- **THEN** o validador MUST recusá-lo

### Requirement: Identificadores e não reutilização
Entidades SHALL usar `namespace:slug` com namespace de finalidade `entity` declarado em `vocab/namespaces.json`. O namespace `nx` SHALL ser usado só para objetos do NEXLABS, no formato `nx:<tipo>/<slug>` com tipo declarado. A chave curta do módulo SHALL ser imutável e nunca reutilizada; ids locais SHALL ter a forma `<chave>/<slug>`, ser únicos entre estruturas e tópicos do mesmo módulo e nunca ser reutilizados. Todo id em uso SHALL estar registrado em `ids-ledger.json`.

#### Scenario: Id reutilizado depois de aposentado
- **WHEN** um id de entidade, chave de módulo ou id local aparece em uso e também como aposentado no registro
- **THEN** o validador MUST recusar

#### Scenario: Id que some sem ser aposentado
- **WHEN** um id emitido no registro não existe mais nos dados e não foi aposentado
- **THEN** o validador MUST recusar

#### Scenario: Estrutura e tópico com o mesmo id
- **WHEN** um tópico local usa o mesmo id de uma estrutura do módulo
- **THEN** o validador MUST recusar

#### Scenario: Entidade com namespace nx
- **WHEN** uma entidade usa um namespace cuja finalidade não é `entity`
- **THEN** o validador MUST recusar

### Requirement: Estrutura local do módulo e mapa de chaves antigas
Raiz e grupos SHALL ficar no `module.json` do módulo, fora do catálogo. A hierarquia de cada módulo SHALL ter uma única raiz, nenhum ciclo, pais dentro do próprio módulo e ordem sem empate entre irmãos. Ids locais MUST ser referenciados só de dentro do próprio módulo. O mapa `legacy-ids.json` SHALL cobrir, um para um e com a classe correta, exatamente os itens que declaram chave antiga, na quantidade exigida pelo módulo.

#### Scenario: Referência a id local de outro módulo
- **WHEN** um item do módulo d02 tem como pai um id local do módulo d01
- **THEN** o validador MUST recusar

#### Scenario: Chave antiga sem entrada no mapa
- **WHEN** um item declara uma chave antiga que o mapa não aponta para ele
- **THEN** o validador MUST recusar

### Requirement: Quatro dimensões, afirmações e evidências
Presença, progresso, validação e qualidade da evidência SHALL ficar em campos separados. Evidências SHALL ligar uma afirmação individual a uma fonte, com qualidade atribuída pelo que a fonte comprova para aquela afirmação; o tipo da fonte MUST NOT determinar a qualidade. Evidência de fonte `lab-record` MUST registrar as condições testadas.

#### Scenario: Artigo como primary ou secondary
- **WHEN** a mesma fonte do tipo `article` é usada como `primary` em uma afirmação e como `secondary` em outra
- **THEN** o validador MUST aceitar as duas

#### Scenario: Laboratório sem condições
- **WHEN** uma evidência de fonte `lab-record` não registra as condições testadas
- **THEN** o validador MUST recusar

### Requirement: Regras de validação
Uma afirmação SHALL ser `validated` só com evidência de apoio `official` ou `primary` e sem evidência contrária não resolvida. Entidade, relação ou conteúdo `validated` MUST ter afirmações associadas, todas `validated`.

#### Scenario: Validated só com evidência secondary
- **WHEN** uma afirmação está `validated` e só tem evidência `secondary`
- **THEN** o validador MUST recusar

#### Scenario: Contradição não resolvida
- **WHEN** uma afirmação `validated` tem evidência `contradicts` sem registro de resolução
- **THEN** o validador MUST recusar

#### Scenario: Objeto validated sem afirmações
- **WHEN** uma entidade, relação ou conteúdo está `validated` e nenhuma afirmação se refere a ele
- **THEN** o validador MUST recusar

### Requirement: Linhagem evolved-from
Uma relação `evolved-from` SHALL exigir uma afirmação `validated` que declare explicitamente a linhagem direta entre suas pontas, sustentada por evidência `official` ou por evidência `primary` de fonte `historical-record`. Registros de laboratório MUST NOT sustentar linhagem.

#### Scenario: Linhagem sem declaração explícita
- **WHEN** uma relação `evolved-from` não tem afirmação `validated` com a linhagem declarada
- **THEN** o validador MUST recusar

#### Scenario: Linhagem sustentada só por laboratório ou artigo
- **WHEN** a afirmação de linhagem tem como apoio forte só um laboratório ou um artigo `primary`
- **THEN** o validador MUST recusar

### Requirement: Duplicação sem bloquear conceitos distintos
O validador SHALL recusar como erro apenas id repetido, id aposentado reutilizado e duas entidades indistinguíveis na tela (mesmo namespace, mesmo nome normalizado e mesmo qualificador). Nome ou alias iguais, sigla compartilhada e nomes muito parecidos SHALL gerar pendência até existir decisão `distinct` ou `same` em `decisions/homonyms.json`.

#### Scenario: Mesmo nome em namespaces diferentes, com decisão
- **WHEN** `concept:fermentacao` e `demo:fermentacao` existem e o par está decidido como `distinct`
- **THEN** o validador MUST aceitar sem erro e sem pendência

#### Scenario: Sigla compartilhada sem decisão
- **WHEN** duas entidades usam a mesma sigla e não há decisão para o par
- **THEN** o validador MUST registrar uma pendência e MUST NOT registrar erro

#### Scenario: Entidades indistinguíveis
- **WHEN** duas entidades do mesmo namespace têm o mesmo nome e o mesmo qualificador
- **THEN** o validador MUST recusar

### Requirement: Validador e testes
O validador SHALL rodar com `npm ci` e `npm run validate` em `tools/knowledge/`, com código de saída 0 (válido), 1 (erros) ou 2 (só pendências). Os testes SHALL incluir mutações que têm que ser recusadas com um código específico, casos legítimos que não podem ser bloqueados, casos que têm que gerar pendência e uma fixture de domínio fictício fora da AWS. O validador e seus testes MUST NOT alterar o build do app.

#### Scenario: Regra desligada
- **WHEN** uma regra do validador deixa de ser aplicada
- **THEN** ao menos um teste de mutação MUST falhar

#### Scenario: Build do app
- **WHEN** o app é construído depois da A3.1
- **THEN** `dist/index.html` MUST ter o mesmo SHA-256 de antes da A3.1
