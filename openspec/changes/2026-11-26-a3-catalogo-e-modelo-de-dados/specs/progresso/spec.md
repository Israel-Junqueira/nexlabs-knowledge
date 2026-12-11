# Spec Delta

## ADDED Requirements

### Requirement: Progresso contextual por módulo
O progresso da pessoa SHALL ser gravado no navegador, na chave `nexlabs.progress.v2`, por sujeito e módulo: `<id da entidade>@<chave do módulo>` para entidades e `<id local>@<chave do módulo>` para tópicos e estruturas. Os valores SHALL ser `learning` ou `mastered`; `new` MUST NOT ser gravado. O progresso de um sujeito num módulo MUST NOT alterar o progresso dele em outro módulo.

#### Scenario: Mesma entidade em dois módulos
- **WHEN** uma entidade aparece em dois módulos e é marcada como `mastered` em um deles
- **THEN** o registro do outro módulo MUST continuar como estava

#### Scenario: Item local
- **WHEN** um tópico local recebe progresso no seu módulo
- **THEN** o registro MUST existir só nesse módulo e MUST NOT aparecer em outro contexto

### Requirement: Resumo global derivado
O resumo global de uma entidade SHALL ser calculado a partir do progresso contextual e MUST NOT ser gravado. Ele SHALL considerar só entidades globais e SHALL informar quantos e quais módulos estão em `new`, `learning` e `mastered`, contando como `new` cada módulo em que a entidade aparece sem registro. Na A3.5 o resumo MUST NOT ser exibido na interface.

#### Scenario: Estados diferentes em dois módulos
- **WHEN** uma entidade está `mastered` num módulo e `learning` em outro
- **THEN** o resumo MUST informar um módulo dominado e um em estudo, e MUST NOT informar só o estado mais avançado

#### Scenario: Tópico local
- **WHEN** o resumo global é calculado
- **THEN** tópicos e estruturas locais MUST NOT entrar nele

### Requirement: Migração da v1
Na carga do app, cada chave de `nexlabs.progress.v1` SHALL ser convertida pelo mapa `legacy-ids.json` do módulo para `sujeito@módulo`, com o valor copiado exatamente. Chaves sem correspondência, valores desconhecidos e valores `new` SHALL ser preservados em `unmapped`, com o valor original e o motivo. O app novo MUST NOT gravar, apagar ou reformatar `nexlabs.progress.v1`.

#### Scenario: As 95 chaves do M01
- **WHEN** a v1 tem valores nas 95 chaves do M01 e uma chave desconhecida
- **THEN** as 95 MUST virar chaves v2 corretas por classe, com valor idêntico, a desconhecida MUST ir para `unmapped` e o texto da v1 MUST ficar idêntico

#### Scenario: Migração repetida
- **WHEN** o app carrega duas vezes seguidas sem mudança na v1
- **THEN** o texto de todas as chaves `nexlabs.progress.v2*` MUST ser o mesmo depois das duas cargas

### Requirement: Gravação segura contra interrupções
A migração SHALL preservar o texto original da v1 em `nexlabs.progress.v2.backup-v1` antes de qualquer outra gravação, SHALL validar o envelope antes de gravá-lo, SHALL gravar a v2 com estado `written` e só depois SHALL registrar o estado `complete`. Uma v2 ausente ou em estado `written` MUST provocar nova tentativa na carga seguinte, com o mesmo resultado.

#### Scenario: Interrupção depois de gravar a v2
- **WHEN** a carga é interrompida depois da gravação com estado `written`
- **THEN** a próxima carga MUST refazer a migração e chegar ao mesmo envelope, sem perder nada da v1 nem do `backup-v1`

#### Scenario: Envelope inválido
- **WHEN** o envelope calculado não passa na validação
- **THEN** ele MUST NOT ser gravado e a última v2 válida MUST continuar

#### Scenario: Armazenamento indisponível
- **WHEN** o navegador recusa a gravação
- **THEN** o app MUST abrir e funcionar em memória, e nada MUST ser apagado

### Requirement: Dados corrompidos preservados
Conteúdo que não pode ser interpretado SHALL ser preservado integralmente, em formato bruto, e o app MUST abrir sem apagá-lo. Uma v2 ilegível SHALL ser copiada para uma chave nova `nexlabs.progress.v2.corrupt.<data ISO>` antes de ser recalculada.

#### Scenario: v1 ilegível
- **WHEN** a v1 contém JSON inválido, `null`, array, número ou outro tipo inesperado
- **THEN** o app MUST abrir, o texto MUST ficar em `quarantine` e no `backup-v1`, e a v1 MUST ficar idêntica

#### Scenario: v2 ilegível
- **WHEN** a v2 não pode ser lida ou validada
- **THEN** o texto MUST ser copiado para uma chave `corrupt` nova e a v2 MUST ser recalculada a partir da v1

### Requirement: Alterações na v1 depois da migração
A cada carga, o texto da v1 SHALL ser comparado com o da última sincronização. Se mudou, cada sujeito SHALL ser comparado em três vias: o valor da última sincronização (base), o da v1 atual e o da v2. Quando só a v1 mudou, o valor da v1 SHALL ser aplicado e registrado em `incorporated`, com o valor anterior. Uma v1 ilegível depois da migração MUST NOT ser tratada como remoção dos registros.

#### Scenario: Só a v1 mudou
- **WHEN** um build antigo marca na v1 um sujeito que a v2 não alterou desde a última sincronização
- **THEN** o valor MUST ser aplicado na v2 e registrado em `incorporated`

#### Scenario: Sem nova mudança
- **WHEN** o app carrega de novo sem que a v1 tenha mudado
- **THEN** nenhuma incorporação ou conflito novo MUST ser registrado

#### Scenario: v1 ilegível depois da migração
- **WHEN** a v1 passa a conter conteúdo que não pode ser interpretado
- **THEN** os registros da v2 MUST continuar e o texto MUST ficar em `quarantine`

### Requirement: Conflitos entre v1 e v2
Quando o mesmo sujeito mudou na v1 e na v2 para valores diferentes, a v2 SHALL ser mantida e o caso SHALL ser registrado em `conflicts`, com a base, o valor da v1, o valor da v2, a chave v1 e a data. Itens de `conflicts` e `incorporated` MUST NOT ser removidos ou alterados.

#### Scenario: Conflito
- **WHEN** o mesmo sujeito mudou na v1 e na v2 para valores diferentes
- **THEN** a v2 MUST ser mantida e o conflito MUST ser registrado com os valores das duas versões

#### Scenario: Recuperação
- **WHEN** alguém precisa recuperar o valor da v1 de um conflito
- **THEN** o registro em `conflicts` MUST conter o valor original da v1 e a chave de origem

### Requirement: Progresso independente de domínio
O código do progresso MUST NOT citar namespace, universo ou módulo específico. A tradução entre id exibido e sujeito SHALL usar o `legacy-ids.json` quando o módulo tiver `legacyId` e a identidade nos demais casos.

#### Scenario: Módulo fictício
- **WHEN** o progresso é testado com módulos de um namespace fictício
- **THEN** chaves, migração e resumo MUST funcionar sem código específico da AWS ou do M01

### Requirement: Interface preservada na migração
A interface SHALL mostrar o progresso do módulo ativo com o mesmo comportamento da v1. A única diferença permitida: chaves sem correspondência MUST NOT ser contadas no progresso visível.

#### Scenario: Mesma v1 nos dois builds
- **WHEN** a mesma v1 válida é aberta no build anterior e no novo
- **THEN** o contador e os status no painel e nos nós MUST ser iguais

#### Scenario: Chave sem correspondência
- **WHEN** a v1 tem uma chave que não corresponde a nenhum item do módulo
- **THEN** ela MUST NOT entrar no contador e MUST ficar preservada em `unmapped`
