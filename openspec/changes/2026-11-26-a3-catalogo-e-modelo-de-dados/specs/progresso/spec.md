# Spec Delta

## ADDED Requirements

### Requirement: Progresso contextual por módulo
O progresso SHALL ser gravado em `nexlabs.progress.v2`, por sujeito e módulo: `<id da entidade>@<chave do módulo>` para entidades e `<id local>@<chave do módulo>` para tópicos e estruturas, com valores `learning` ou `mastered`; `new` MUST NOT ser gravado. O progresso de um sujeito num módulo MUST NOT alterar o progresso dele em outro módulo.

#### Scenario: Mesma entidade em dois módulos
- **WHEN** uma entidade aparece em dois módulos e é marcada como `mastered` em um deles
- **THEN** o registro do outro módulo MUST continuar como estava

#### Scenario: Item local
- **WHEN** um tópico local recebe progresso no seu módulo
- **THEN** o registro MUST existir só nesse módulo e MUST NOT aparecer em outro contexto

### Requirement: Resumo global derivado
O resumo global de uma entidade SHALL ser calculado, nunca gravado, a partir do progresso contextual, considerando só entidades e só os módulos disponíveis na aplicação em que a entidade tem aparição. Ele SHALL informar quantos e quais módulos estão em `new`, `learning` e `mastered`, contando como `new` o módulo sem registro. Na A3.5 ele MUST NOT ser exibido.

#### Scenario: Estados diferentes em dois módulos
- **WHEN** uma entidade está `mastered` num módulo e `learning` em outro
- **THEN** o resumo MUST informar um módulo dominado e um em estudo, e MUST NOT informar só o estado mais avançado

#### Scenario: Itens locais e módulos fora da aplicação
- **WHEN** o resumo global é calculado
- **THEN** tópicos, estruturas e módulos que estão só no catálogo MUST NOT entrar nele

### Requirement: Migração da v1
Cada chave de `nexlabs.progress.v1` SHALL ser convertida pela união dos mapas `legacy-ids.json` dos módulos do app para `sujeito@módulo`, com o valor copiado exatamente. Uma chave em mais de um mapa SHALL ir para `unmapped` com o motivo `ambiguous-module`, sem escolher módulo. Chaves sem correspondência, valores `new` e valores inválidos SHALL ficar em `unmapped`, com o valor original e o motivo, uma vez por combinação distinta. O app novo MUST NOT gravar, apagar ou reformatar a v1.

#### Scenario: As 95 chaves do M01
- **WHEN** a v1 tem valores nas 95 chaves do M01 e uma chave desconhecida
- **THEN** as 95 MUST virar chaves v2 corretas por classe, com valor idêntico, a desconhecida MUST ir para `unmapped` e o texto da v1 MUST ficar idêntico

#### Scenario: Chave em dois módulos
- **WHEN** uma chave da v1 está no mapa de dois módulos, mesmo apontando para a mesma entidade
- **THEN** ela MUST ir para `unmapped` com o valor original e o motivo `ambiguous-module`, e nenhum registro MUST ser criado em `entries`

#### Scenario: Chaves com nomes especiais
- **WHEN** a v1 contém as chaves `__proto__`, `constructor` ou `toString`
- **THEN** elas MUST ir para `unmapped` e nenhum objeto do programa MUST ser alterado

### Requirement: Várias chaves antigas para o mesmo sujeito
Quando mais de uma chave da v1 levar ao mesmo sujeito, SHALL ficar o valor mais avançado, com desempate pela menor chave, e o valor descartado SHALL ser registrado em `conflicts` como fusão. Nenhum valor MUST ser descartado sem registro, e a chave antiga registrada nos itens SHALL seguir uma regra determinística.

#### Scenario: Duas chaves para o mesmo sujeito
- **WHEN** duas chaves da v1 levam ao mesmo sujeito com valores diferentes
- **THEN** `entries` MUST ter o valor mais avançado, e o outro valor MUST ficar em `conflicts` com as duas chaves

### Requirement: Repetibilidade com horário injetado
As funções do progresso SHALL receber o horário como parâmetro e MUST NOT ler o relógio do sistema. A identidade dos itens registrados MUST NOT incluir datas. Uma carga sem nada novo MUST NOT gravar a v2; com a cópia da v1 falhando pelo mesmo motivo, a única gravação SHALL ser a nova tentativa da cópia, quando houver.

#### Scenario: Duas cargas seguidas
- **WHEN** o app carrega duas vezes, com horários diferentes, sem mudança no armazenamento e com a cópia da v1 feita ou desnecessária
- **THEN** o texto de todas as chaves `nexlabs.progress.v2*` MUST ser idêntico e a segunda carga MUST NOT gravar

#### Scenario: Identidade canônica
- **WHEN** os mesmos campos de identidade são montados em ordens diferentes
- **THEN** a identidade MUST ser o mesmo JSON, com as chaves em ordem lexicográfica e sem espaços

### Requirement: Cópia de segurança da v1
A v1 não vazia SHALL ser copiada para `nexlabs.progress.v2.backup-v1.<id>`, com o identificador do texto, ou para `-2` e `-3`, e conferida. O app MUST NOT gravar numa chave de cópia ocupada, e uma cópia divergente MUST NOT valer como feita. A falha MUST NOT bloquear a v2; ela SHALL ficar `failed`, com o motivo e a data da primeira falha seguida com esse motivo, e SHALL ser tentada de novo nas cargas com a v1 não vazia, se houver chave livre. O aviso SHALL aparecer só com a v1 não vazia.

#### Scenario: Falha da cópia
- **WHEN** o navegador recusa a gravação da cópia
- **THEN** a v2 MUST ser gravada com `backup.status` igual a `failed`, a v1 MUST ficar idêntica e o aviso `falha-copia-v1` MUST ser registrado

#### Scenario: Cópia divergente
- **WHEN** a leitura de volta da cópia tem texto diferente da v1
- **THEN** `backup` MUST ficar `failed`, a chave divergente MUST ficar intacta e a próxima tentativa MUST usar a chave seguinte, no máximo três por texto da v1

#### Scenario: Três chaves ocupadas
- **WHEN** as três chaves de cópia do texto atual da v1 existem com outro conteúdo
- **THEN** nenhuma chave de cópia MUST ser gravada, e `backup` MUST ficar `failed` com o motivo `sem-chave-livre`

#### Scenario: Duas abas com a mesma v1
- **WHEN** duas abas fazem a cópia da mesma v1 ao mesmo tempo
- **THEN** as duas MUST usar a mesma chave com o mesmo texto, sem perda

#### Scenario: v1 ausente depois da falha
- **WHEN** a cópia falhou e depois a v1 fica ausente ou vazia
- **THEN** o registro da falha MUST continuar e o aviso `falha-copia-v1` MUST NOT aparecer

#### Scenario: v1 volta depois da falha
- **WHEN** a v1 volta a ter dados e a cópia falha de novo pelo mesmo motivo
- **THEN** o aviso MUST aparecer só se essa falha ainda não tiver sido fechada

#### Scenario: Mesma falha repetida
- **WHEN** a cópia falha de novo pelo mesmo motivo numa carga seguinte
- **THEN** o envelope MUST NOT mudar e nada MUST ser gravado na v2

#### Scenario: v1 vazia antes de ter conteúdo
- **WHEN** a v1 está ausente ou é `{}` e depois recebe registros de um build antigo
- **THEN** a cópia MUST ser feita só quando a v1 tiver conteúdo, e MUST NOT mudar depois

### Requirement: Protocolo de gravação e recuperação
Toda gravação da v2 SHALL reler o estado atual, aplicar as operações pendentes e a nova operação, validar, gravar com estado `written` e depois `complete`, conferindo cada gravação. Uma v2 válida em `written` SHALL ser a entrada da carga seguinte. O fechamento de um aviso persistido SHALL ser uma operação desse protocolo.

#### Scenario: Interrupção depois do estado written
- **WHEN** a carga, um clique ou um fechamento de aviso é interrompido depois da gravação com estado `written`
- **THEN** a próxima carga MUST partir dessa v2, sem repetir itens, e MUST concluir com estado `complete`

#### Scenario: Envelope igual em estado written
- **WHEN** o envelope calculado é igual ao relido, desconsiderando o campo `state`, e o relido está em `written`
- **THEN** MUST haver uma única gravação, a de estado `complete`, e um envelope `complete` igual MUST NOT ser regravado

### Requirement: Fila de operações pendentes
Quando uma gravação da v2 falhar, nada MUST ser declarado `complete` e a operação SHALL entrar numa fila em memória. Se a gravação `written` lançar exceção, a v2 MUST continuar como estava; se a gravação `complete` lançar exceção, MUST ficar a `written`. Uma conferência com texto diferente pode deixar um texto desconhecido, classificado na carga seguinte. Cada nova tentativa SHALL reaplicar a fila em ordem antes da nova operação. A fila SHALL ser esvaziada quando uma gravação der certo.

#### Scenario: Falha seguida de nova operação
- **WHEN** a gravação do clique em `a` falha e depois o clique em `b` é gravado
- **THEN** a v2 gravada MUST conter `a` e `b`, aplicados nessa ordem

#### Scenario: Falha na gravação da carga
- **WHEN** a gravação da carga falha e depois a pessoa muda um status
- **THEN** a carga MUST ser a primeira operação da fila e MUST ser refeita, relendo a v1, a v2 e as chaves de cópia, antes da mudança de status, na ordem em que entraram

#### Scenario: Falha na conclusão
- **WHEN** a gravação `written` dá certo e a gravação `complete` lança exceção
- **THEN** a v2 MUST ficar com o estado `written`, e a carga seguinte MUST concluí-la

#### Scenario: Falha persistente
- **WHEN** as gravações continuam falhando
- **THEN** a interface MUST mostrar o estado em memória e o aviso `falha-gravacao-v2`, e nada MUST ser declarado `complete`

### Requirement: Validação sem bloquear registros e campos desconhecidos
A validação antes da gravação SHALL verificar só a forma dos campos conhecidos e que nenhum item do estado de partida se perdeu. Um valor desconhecido que perder o lugar numa troca de variante SHALL ser guardado em `displaced`, com a origem. Registros de sujeito ou módulo fora da aplicação e campos desconhecidos do envelope SHALL ser preservados; os registros MUST NOT entrar na visão, no contador ou no resumo, e nenhum deles MUST bloquear gravações.

#### Scenario: Entidade fundida ou módulo retirado
- **WHEN** a v2 tem um registro de um id de entidade antigo ou de um módulo que não está na aplicação
- **THEN** o registro MUST ser preservado em todas as gravações seguintes e as gravações MUST continuar

#### Scenario: Campo desconhecido
- **WHEN** o envelope tem um campo que o build não conhece
- **THEN** o campo MUST continuar idêntico depois de cargas, cliques e fechamentos de aviso

#### Scenario: Troca de variante com nome ocupado
- **WHEN** `backup` muda de variante e tinha uma propriedade desconhecida com o nome de uma propriedade da nova variante
- **THEN** o valor anterior MUST ser guardado em `displaced`, com o caminho e o motivo, antes de receber o novo

### Requirement: Envelope de versão futura
Um envelope cuja raiz tem `version` uma única vez, inteiro maior que 2, mesmo com número não finito ou propriedade duplicada em outro lugar, MUST NOT ser tratado como corrompido, copiado, migrado, reformatado ou gravado, e nenhuma chave de progresso MUST ser gravada. O app SHALL abrir só para leitura, com as operações apenas em memória, e SHALL mostrar o aviso `versao-futura`.

#### Scenario: Versão 3
- **WHEN** a v2 tem `version: 3` e campos desconhecidos
- **THEN** nenhuma chave de progresso MUST ser gravada, o texto da v2 MUST ficar idêntico e o aviso MUST mostrar: "O progresso salvo neste navegador foi criado por uma versão mais nova do app. Ele foi mantido sem alteração, e as mudanças feitas nesta versão não serão salvas."

#### Scenario: Versão futura com número não finito
- **WHEN** a v2 é `{"version":3,"x":1e400}`
- **THEN** ela MUST ser tratada como versão futura, sem cópia `corrupt` e sem nenhuma gravação

#### Scenario: Versão futura com propriedade duplicada
- **WHEN** a v2 tem `version: 3` uma única vez na raiz e uma propriedade duplicada em outro objeto
- **THEN** ela MUST ser tratada como versão futura, sem cópia e sem gravação

#### Scenario: Versão futura com a v1 inacessível
- **WHEN** a leitura da v1 lança exceção e a v2 é de versão futura
- **THEN** só o aviso `versao-futura` MUST aparecer, e nenhuma chave MUST ser gravada

#### Scenario: Clique com versão futura
- **WHEN** a pessoa muda um status com a v2 de versão futura
- **THEN** a mudança MUST valer só em memória, nada MUST ser gravado e o aviso `falha-gravacao-v2` MUST NOT aparecer

### Requirement: Várias abas sem perda de registros
Uma gravação de uma aba MUST NOT remover registros ou itens que outra aba gravou antes da releitura. Uma operação SHALL aplicar só a própria mudança, e as pendentes da fila, sobre o estado relido. Sem bloqueio entre abas, gravações simultâneas podem se cruzar; isso não é evitado.

#### Scenario: Duas abas
- **WHEN** duas abas fazem cargas, cliques e fechamentos intercalados, sem gravações simultâneas, no mesmo armazenamento
- **THEN** todos os itens registrados MUST permanecer e os cliques em sujeitos diferentes MUST permanecer

### Requirement: Dados corrompidos preservados
Conteúdo que não pode ser interpretado SHALL ser preservado em formato bruto, e o app MUST abrir sem apagá-lo. Uma v2 ilegível SHALL ser copiada para `nexlabs.progress.v2.corrupt.<id>`, com o `<id>` derivado do conteúdo, uma vez por conteúdo. Sem cópia conferida, a v2 ilegível MUST NOT ser sobrescrita.

#### Scenario: v1 ilegível
- **WHEN** a v1 contém JSON inválido, `null`, array, número, texto ou booleano
- **THEN** o app MUST abrir, o texto MUST ficar em `quarantine`, a v1 MUST ficar idêntica e o aviso `dados-ilegiveis` MUST aparecer

#### Scenario: Número não finito
- **WHEN** o texto da v1 ou da v2 contém, em qualquer nível, um número que `JSON.parse` transforma em valor não finito, como `1e400`
- **THEN** o texto MUST ser tratado como ilegível e preservado, e nenhum valor alterado, como `null` no lugar do número, MUST ser gravado

#### Scenario: Propriedade duplicada na v2
- **WHEN** a v2 tem duas propriedades com o mesmo nome num objeto
- **THEN** a v2 MUST ser tratada como ilegível e o texto original MUST ser copiado para `corrupt`, sem descartar valores

#### Scenario: version duplicada
- **WHEN** a raiz da v2 tem a propriedade `version` duas vezes
- **THEN** a v2 MUST ser ilegível, o texto MUST ser copiado para `corrupt` e nenhum aviso fechado ou contagem MUST ser recuperado dele

#### Scenario: Contagem retomada
- **WHEN** a contagem da v2 corrompida não pode ser recuperada e um aviso fechado com `seq` 3 é recuperado
- **THEN** a contagem MUST retomar de 3, e um aviso novo MUST receber um `seq` maior e aparecer

#### Scenario: Mesma corrupção em várias cargas
- **WHEN** a mesma v2 ilegível é encontrada em cargas seguidas
- **THEN** MUST existir uma única cópia `corrupt` desse conteúdo

#### Scenario: Identificador do conteúdo
- **WHEN** o identificador de uma v2 ilegível é calculado
- **THEN** ele MUST ser o hash FNV-1a de 32 bits dos bytes UTF-8 do texto, com 8 dígitos hexadecimais minúsculos

#### Scenario: Falha ao copiar a v2 corrompida
- **WHEN** a cópia da v2 ilegível falha
- **THEN** a v2 original MUST continuar no armazenamento, a interface MUST mostrar a migração da v1 calculada só em memória, a cópia da v1 MUST continuar sendo tentada e os avisos `dados-ilegiveis` e `falha-gravacao-v2` MUST aparecer

#### Scenario: Avisos fechados numa v2 corrompida
- **WHEN** a v2 inválida ainda é um objeto JSON com avisos fechados
- **THEN** as identidades fechadas e a contagem de sincronizações MUST ser mantidas na v2 refeita, e os campos desconhecidos dela MUST ficar só na cópia

### Requirement: Falha de leitura do armazenamento
Se qualquer leitura do armazenamento lançar exceção, na carga ou durante a sessão, o app SHALL funcionar só em memória até o fim da sessão: MUST NOT gravar nenhuma chave, MUST NOT migrar a partir do dado inacessível, MUST NOT tratá-lo como corrompido e SHALL mostrar `falha-leitura-storage`, só em memória, salvo com a v2 de versão futura. Só uma nova carga SHALL tentar de novo.

#### Scenario: Só a v1 inacessível
- **WHEN** a leitura da v1 lança exceção e a v2 é válida
- **THEN** a tela MUST mostrar o progresso da v2, sem sincronizar, e nenhuma chave MUST ser gravada

#### Scenario: Só a v2 inacessível
- **WHEN** a leitura da v2 lança exceção e a v1 é legível
- **THEN** a tela MUST mostrar a migração da v1 calculada em memória, e nenhuma chave MUST ser gravada nem copiada

#### Scenario: Falha durante a sessão
- **WHEN** uma leitura lança exceção ao gravar um clique
- **THEN** nenhuma chave MUST ser gravada até o fim da sessão, a tela MUST manter o estado em memória e o aviso `falha-leitura-storage` MUST aparecer no lugar de `falha-gravacao-v2`

#### Scenario: Acesso restabelecido
- **WHEN** a carga seguinte lê o armazenamento sem exceção
- **THEN** o app MUST seguir o comportamento normal, e o aviso `falha-leitura-storage` MUST NOT aparecer

### Requirement: Sincronização com a v1 em três vias
Quando o texto da v1 difere do da última sincronização, a contagem `seq` SHALL somar 1, e cada sujeito SHALL ser comparado com duas bases: a v1 e a v2 da última sincronização. Se só a v1 mudou, o valor dela SHALL ser aplicado e registrado em `incorporated`. Se as duas mudaram para valores diferentes, a v2 SHALL ser mantida e o caso SHALL ir para `conflicts`.

#### Scenario: Só a v1 mudou
- **WHEN** um build antigo muda na v1 um sujeito que a v2 não alterou desde a última sincronização
- **THEN** o valor MUST ser aplicado na v2 e registrado em `incorporated`

#### Scenario: Conflito
- **WHEN** o mesmo sujeito mudou na v1 e na v2 para valores diferentes
- **THEN** a v2 MUST ser mantida e o conflito MUST ser registrado com as bases e os valores das duas versões

#### Scenario: Mudança depois de um conflito
- **WHEN** depois de um conflito só a v1 muda de novo naquele sujeito
- **THEN** o valor MUST ser incorporado, sem novo conflito

#### Scenario: A v1 alcança a v2
- **WHEN** a v1 muda para o valor que a v2 já tem
- **THEN** só as bases MUST ser atualizadas, sem registro em `incorporated`

#### Scenario: Evento legítimo repetido
- **WHEN** o build antigo muda um sujeito de `new` para `mastered`, de volta para `new` e de novo para `mastered`, com outros registros na v1
- **THEN** as três mudanças MUST ficar registradas em `incorporated`, com contagens `seq` distintas

### Requirement: Remoções só com continuidade da v1
A v1 é legível quando é um objeto JSON sem número não finito. Remoções da v1 convertida SHALL ser aplicadas só com a observação anterior legível e a atual com registros. Uma v1 ausente ou ilegível MUST NOT alterar `entries` nem as bases. Numa v1 legível depois de ausência ou ilegibilidade, ou esvaziada, remoções e reduções de status MUST NOT ser aplicadas: as remoções com a v2 fora de `new` SHALL ir para `heldRemovals`, e as reduções para `conflicts`.

#### Scenario: v1 apagada
- **WHEN** a v1 deixa de existir depois da migração
- **THEN** os registros da v2 MUST continuar como estavam

#### Scenario: v1 corrompida e depois regravada por um build antigo
- **WHEN** a v1 fica ilegível e depois um build antigo grava `{}` nela
- **THEN** nenhuma remoção MUST ser aplicada, as remoções de itens que a v2 ainda tem MUST ficar em `heldRemovals` e o aviso `remocoes-retidas` MUST ser registrado

#### Scenario: Remoção já refletida na v2
- **WHEN** sem continuidade, um sujeito some da v1 e já está como `new` na v2
- **THEN** ele MUST NOT entrar em `heldRemovals`, só as bases MUST ser atualizadas e, sem outra retenção, o aviso `remocoes-retidas` MUST NOT aparecer

#### Scenario: Redução sem continuidade
- **WHEN** a v1 volta depois de ausente com Estudando num item que está Dominado
- **THEN** o item MUST continuar Dominado, o caso MUST ficar em `conflicts` e o aviso `reducoes-retidas` MUST aparecer

#### Scenario: Remoção parcial legítima
- **WHEN** um build antigo marca "Novo" num item e a v1 continua com outros registros
- **THEN** a remoção MUST ser aplicada na v2 e registrada em `incorporated`

### Requirement: Mudança dos mapas de chaves antigas
Com a observação anterior e a atual da v1 legíveis, se a conversão do texto anterior com os mapas atuais diferir da base registrada, os mapas SHALL ser considerados mudados. Nenhum valor de `entries` MUST mudar por isso: remoções SHALL ir para `heldRemovals`, quando a v2 não estiver em `new`, e valores diferentes de `entries` para `conflicts`, com o aviso `remocoes-retidas-mapas`.

#### Scenario: Chave que passa a ser ambígua
- **WHEN** um build novo acrescenta um módulo que repete uma chave antes convertida, com o texto da v1 igual
- **THEN** o progresso do sujeito MUST continuar, a remoção MUST ficar em `heldRemovals` e o aviso `remocoes-retidas-mapas` MUST aparecer, sem `remocoes-retidas`

#### Scenario: Valor menor vindo de outra chave
- **WHEN** a chave que dava Dominado passa a ser ambígua e outra chave, com Estudando, passa a levar ao mesmo sujeito
- **THEN** o sujeito MUST continuar Dominado, e o caso MUST ficar em `conflicts` com o aviso `remocoes-retidas-mapas`

#### Scenario: Mapas mudados durante a ausência da v1
- **WHEN** a v1 fica ausente, os mapas mudam e a v1 volta dando um status menor a um item
- **THEN** a redução MUST NOT ser aplicada e MUST ficar em `conflicts`, com o aviso `reducoes-retidas`

#### Scenario: Carga seguinte
- **WHEN** a carga seguinte usa os mesmos mapas
- **THEN** nenhuma mudança MUST ser detectada e nenhum item MUST ser repetido

### Requirement: Tipos de aviso
A interface SHALL ter oito tipos de aviso, nesta ordem: `falha-leitura-storage`, `falha-gravacao-v2` (inclui falha ao copiar uma v2 corrompida), `versao-futura`, `dados-ilegiveis` (v1 ou v2 ilegível), `remocoes-retidas`, `remocoes-retidas-mapas`, `reducoes-retidas` e `falha-copia-v1`. Nenhum texto MUST afirmar que dados foram perdidos. Os avisos MUST NOT bloquear a navegação e MUST NOT aparecer com o armazenamento limpo.

#### Scenario: Falha de gravação
- **WHEN** a gravação da v2 falha
- **THEN** o aviso MUST mostrar: "Não foi possível salvar o progresso neste navegador. As alterações desta sessão continuam visíveis, mas podem não estar disponíveis ao recarregar a página."

#### Scenario: Falha de leitura
- **WHEN** uma leitura do armazenamento lança exceção, na carga ou durante a sessão, e a v2 não é de versão futura
- **THEN** o aviso MUST mostrar: "Não foi possível acessar o armazenamento de progresso deste navegador, por isso não é possível confirmar o que está salvo. As alterações feitas a partir de agora não serão salvas. Recarregue a página mais tarde para tentar de novo."

#### Scenario: Falha da cópia da v1
- **WHEN** a cópia da v1 falha e resta chave livre para o texto atual
- **THEN** o aviso MUST mostrar: "Não foi possível criar a cópia de segurança do progresso anterior. Os dados originais continuam guardados sem alteração, e uma nova tentativa será feita na próxima abertura."

#### Scenario: Dados ilegíveis
- **WHEN** o app abre com a v1 ou a v2 ilegível
- **THEN** o aviso MUST mostrar: "Encontramos dados de progresso que não puderam ser lidos. O conteúdo original foi preservado no armazenamento do navegador, mas parte do progresso pode não aparecer na tela."

#### Scenario: Remoções retidas
- **WHEN** remoções vindas da v1 são retidas por falta de continuidade da própria v1
- **THEN** o aviso MUST mostrar: "Algumas alterações de progresso não puderam ser aplicadas com segurança. Por isso, os itens afetados continuam com o status anterior. Se algum item deveria estar como Novo, altere seu status novamente nesta versão."

#### Scenario: Retenções pela mudança dos mapas
- **WHEN** efeitos da mudança dos mapas são retidos
- **THEN** o aviso MUST mostrar: "Esta versão do app associa parte do progresso anterior de outra forma. Para não alterar nada sem segurança, os itens afetados continuam com o status que tinham. Se algum deles deveria estar diferente, altere o status nesta versão."

#### Scenario: Cópia sem chave livre
- **WHEN** as três chaves de cópia do texto atual da v1 estão ocupadas por conteúdo divergente
- **THEN** o aviso MUST mostrar: "Não foi possível criar uma nova cópia de segurança do progresso anterior. Os dados originais e as cópias já existentes continuam guardados sem alteração, e não há espaço disponível para uma nova tentativa automática nesta situação."

#### Scenario: Reduções retidas
- **WHEN** reduções de status são retidas por falta de continuidade da v1
- **THEN** o aviso MUST mostrar: "Parte do progresso anterior indicava um status menor que o atual, e não foi possível confirmar se essa mudança foi intencional. Por isso, os itens afetados continuam com o status atual. Se algum deles deveria ter um status menor, altere o status nesta versão."

### Requirement: Fechamento e reapresentação dos avisos
Os avisos `dados-ilegiveis`, `falha-copia-v1` e os três de retenção SHALL ser persistidos; fechar um tipo MUST registrar todas as identidades visíveis dele, mantidas fechadas, e `falha-copia-v1` MUST NOT aparecer com a cópia feita. Os avisos `falha-gravacao-v2`, `versao-futura` e `falha-leitura-storage` SHALL existir só em memória e ser fechados só na sessão; `falha-gravacao-v2` volta numa nova falha depois de uma gravação certa ou na carga seguinte em que uma gravação falhar.

#### Scenario: Aviso persistido fechado
- **WHEN** a pessoa fecha o aviso `dados-ilegiveis` e recarrega sem evento novo
- **THEN** o aviso MUST NOT aparecer de novo

#### Scenario: Evento novo
- **WHEN** um novo evento do mesmo tipo acontece depois do fechamento
- **THEN** o aviso MUST aparecer de novo

#### Scenario: Falha de gravação continua
- **WHEN** a pessoa fecha o aviso `falha-gravacao-v2`, recarrega e a gravação da carga falha de novo
- **THEN** o aviso MUST aparecer de novo

#### Scenario: Carga sem gravação depois de uma falha
- **WHEN** a página é recarregada depois de uma falha e a carga não tem nada a gravar
- **THEN** nenhuma gravação de teste MUST ser feita e o aviso `falha-gravacao-v2` MUST NOT aparecer

#### Scenario: Vários avisos do mesmo tipo
- **WHEN** a pessoa fecha o aviso `dados-ilegiveis` com identidades da v1 e da v2 visíveis
- **THEN** as duas identidades MUST ser registradas em `dismissedNotices`

#### Scenario: Cópia feita depois da falha
- **WHEN** a cópia da v1 dá certo depois de falhar
- **THEN** o aviso `falha-copia-v1` MUST NOT aparecer, mesmo sem ter sido fechado

#### Scenario: Motivo de falha já registrado
- **WHEN** a cópia da v1 falha pelo motivo A, depois por B e de novo por A, com os avisos fechados
- **THEN** na volta a A o aviso `falha-copia-v1` MUST NOT aparecer de novo, e `backup` MUST registrar o motivo e a data atuais

#### Scenario: Versão futura depois de recarregar
- **WHEN** a pessoa fecha o aviso `versao-futura` e recarrega com o mesmo envelope futuro
- **THEN** o aviso MUST aparecer de novo e MUST NOT ser gravado

#### Scenario: Nova falha depois de fechar
- **WHEN** a pessoa fecha `falha-gravacao-v2`, uma gravação dá certo e depois outra falha na mesma sessão
- **THEN** o aviso MUST aparecer de novo

#### Scenario: Gravação volta a funcionar
- **WHEN** uma gravação dá certo depois de uma falha
- **THEN** o aviso `falha-gravacao-v2` MUST desaparecer

### Requirement: Progresso independente de domínio
O código do progresso MUST NOT citar namespace, universo ou módulo específico, e SHALL usar só sintaxe TypeScript que o Node 22 remove sem transformação. A tradução entre id exibido e sujeito SHALL usar o `legacy-ids.json` quando o módulo tiver `legacyId` e a identidade nos demais casos.

#### Scenario: Módulo fictício
- **WHEN** o progresso é testado com módulos de um namespace fictício
- **THEN** chaves, migração e resumo MUST funcionar sem código específico da AWS ou do M01

### Requirement: Interface preservada
A interface SHALL mostrar o progresso do módulo ativo com o comportamento da v1, contando os itens válidos exibidos com `learning` ou `mastered`: entidades, tópicos e estruturas. Com a mesma v1 válida, o contador, o painel e as classes dos nós MUST ser iguais aos do build anterior.

#### Scenario: Mesma v1 válida nos dois builds
- **WHEN** a mesma v1 válida é aberta no build anterior e no novo
- **THEN** o contador e os status no painel e nos nós MUST ser iguais

### Requirement: Diferenças de interface declaradas
Em relação ao build anterior, só as diferenças D1 a D9 descritas nos cenários deste requisito SHALL ser permitidas.

#### Scenario: D1 chave sem correspondência
- **WHEN** a v1 tem uma chave sem item correspondente, inclusive `__proto__`, `constructor` ou `toString`, com `learning` ou `mastered`
- **THEN** ela MUST NOT entrar no contador, ao contrário do build anterior, e MUST ficar em `unmapped`

#### Scenario: D2 valor diferente de learning e mastered
- **WHEN** uma chave válida da v1 tem qualquer valor diferente de `learning` e `mastered`, como `"dominado"`, `5`, `"new"`, `true`, `false`, `0`, `""`, `null`, objeto ou array
- **THEN** o painel MUST marcar Novo e o nó MUST NOT receber classe de status, embora o build anterior pudesse deixar nenhum botão marcado e usar o texto do valor como classe, e o valor MUST ficar em `unmapped`

#### Scenario: D3 v1 null
- **WHEN** a v1 é `null`
- **THEN** o app MUST abrir, embora o build anterior não abrisse, com o aviso `dados-ilegiveis`

#### Scenario: D4 JSON inválido
- **WHEN** a v1 tem JSON inválido
- **THEN** o texto MUST ser preservado, embora o build anterior gravasse `{}` por cima, e o aviso `dados-ilegiveis` MUST aparecer

#### Scenario: D5 array, número, texto, booleano ou número não finito
- **WHEN** a v1 é um array, número, texto ou booleano, ou um objeto com número não finito
- **THEN** o contador MUST ser 0, embora o build anterior contasse elementos de um array ou as chaves válidas do objeto, o conteúdo MUST ser preservado, embora o build anterior o convertesse ou descartasse no primeiro clique, ou trocasse o número por `null` ao abrir, e o aviso `dados-ilegiveis` MUST aparecer

#### Scenario: D6 gravação na v1
- **WHEN** o app abre ou recebe um clique
- **THEN** a v1 MUST NOT ser gravada, embora o build anterior gravasse `{}` na primeira abertura e a cada mudança

#### Scenario: D7 remoções retidas
- **WHEN** remoções ou reduções são retidas por falta de continuidade da v1 ou pela mudança dos mapas
- **THEN** os valores MUST continuar visíveis e o aviso de retenção correspondente MUST aparecer

#### Scenario: D8 progresso do build novo num build antigo
- **WHEN** o progresso feito no build novo é aberto num build antigo
- **THEN** o build antigo MUST NOT vê-lo, porque só lê a v1

#### Scenario: D9 falha de armazenamento
- **WHEN** o navegador recusa a gravação da v2 ou da cópia da v1, ou lança exceção na leitura
- **THEN** o aviso `falha-gravacao-v2`, `falha-copia-v1` ou `falha-leitura-storage` MUST aparecer, embora o build anterior ignorasse a falha sem aviso, e, com a leitura em falha, a v1 MUST NOT ser gravada, embora o build anterior pudesse gravar `{}` sobre ela
