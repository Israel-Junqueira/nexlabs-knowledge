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
As funções do progresso SHALL receber o horário como parâmetro e MUST NOT ler o relógio do sistema. A identidade dos itens registrados MUST NOT incluir datas. Uma carga sem nada novo MUST NOT gravar a v2; com a cópia da v1 falhando pelo mesmo motivo e com o mesmo texto da v1, a única gravação SHALL ser a nova tentativa da cópia, quando houver; no limite, também a chave preservada da v1, enquanto não existir.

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
- **THEN** nenhuma chave de cópia MUST ser gravada, e `backup` MUST ficar `failed` com o motivo `leitura-divergente`, sem aviso novo se a identidade, com o motivo e o conteúdo da v1, já estava registrada

#### Scenario: Duas abas com a mesma v1
- **WHEN** duas abas fazem a cópia da mesma v1 ao mesmo tempo
- **THEN** as duas MUST usar a mesma chave com o mesmo texto, sem perda

#### Scenario: v1 ausente depois da falha
- **WHEN** a cópia falhou e depois a v1 fica ausente ou vazia
- **THEN** o registro da falha MUST continuar e o aviso `falha-copia-v1` MUST NOT aparecer

#### Scenario: v1 volta depois da falha
- **WHEN** a v1 volta com o mesmo texto e a cópia falha de novo pelo mesmo motivo
- **THEN** o aviso MUST aparecer só se essa falha ainda não tiver sido fechada

#### Scenario: Mesma falha repetida
- **WHEN** a cópia falha de novo pelo mesmo motivo e com o mesmo texto da v1 numa carga seguinte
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

### Requirement: Ordem das gravações da carga
A carga e a carga refeita SHALL gravar, depois de todas as leituras da carga, na ordem: cópia `corrupt`, chave `held-v1e.`, cópia da v1 e, com o envelope calculado depois dela, a v2 em `written` e em `complete`, cada gravação seguida da sua leitura de volta. Depois de uma exceção numa leitura de volta, nenhuma gravação posterior MUST ocorrer na sessão.

#### Scenario: Ordem no limite
- **WHEN** no limite, a carga precisa guardar a chave `held-v1e.`, tentar de novo a cópia da v1 e gravar a v2
- **THEN** as gravações MUST ocorrer nessa ordem, depois de todas as leituras da carga

#### Scenario: Exceção na leitura de volta da chave
- **WHEN** a leitura de volta da chave `held-v1e.` lança exceção
- **THEN** a cópia da v1 e a v2 MUST NOT ser gravadas na sessão, e o aviso `falha-leitura-storage` MUST aparecer

#### Scenario: Interrupção depois da chave
- **WHEN** a aba é fechada depois da gravação da chave `held-v1e.`, antes ou depois da sua leitura de volta, e antes da gravação da v2, e a carga seguinte tenta a cópia no limite com o mesmo texto da v1
- **THEN** com o nome exato presente, a carga seguinte MUST NOT gravar a chave de novo; com a chave ausente, MUST tentar de novo; com um valor presente sem o nome exato, MUST NOT gravar e nenhum aviso MUST aparecer por esse motivo; e MUST refazer a cópia da v1 e a gravação da v2 quando necessárias

### Requirement: Fila de operações pendentes
Quando uma gravação da v2 falhar, nada MUST ser declarado `complete` e a operação SHALL entrar numa fila em memória. Se a gravação `written` lançar exceção, a v2 MUST continuar como estava; se a gravação `complete` lançar exceção, MUST ficar a `written`. Uma conferência com texto diferente pode deixar um texto desconhecido, classificado na carga seguinte. Cada nova tentativa SHALL reaplicar a fila em ordem antes da nova operação. A fila SHALL ser esvaziada quando uma gravação der certo.

#### Scenario: Falha seguida de nova operação
- **WHEN** a gravação do clique em `a` falha e depois o clique em `b` é gravado
- **THEN** a v2 gravada MUST conter `a` e `b`, aplicados nessa ordem

#### Scenario: Falha na gravação da carga
- **WHEN** a gravação da carga falha e depois a pessoa muda um status
- **THEN** a carga MUST ser a primeira operação da fila e MUST ser refeita, relendo a v1, a v2, as chaves de cópia e, só quando a cópia preservada vai ser tentada e nenhuma releitura anterior falhou, os nomes das chaves e a chave `held-v1e.`, antes da mudança de status, na ordem em que entraram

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
- **WHEN** uma v2 corrompida é recuperada e o maior número entre a contagem e os avisos fechados recuperados é 3, mesmo com a contagem recuperada menor
- **THEN** a v2 refeita MUST começar com a contagem 4, e um aviso criado nessa carga ou depois MUST receber um número maior que 3 e aparecer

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
- **THEN** as identidades fechadas MUST ser mantidas na v2 refeita, a contagem MUST continuar depois do maior número recuperado e os campos desconhecidos dela MUST ficar só na cópia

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
- **THEN** nenhuma remoção MUST ser aplicada, as remoções de itens que a v2 ainda tem MUST ficar em `heldRemovals`, com a causa `indeterminada`, e o aviso `remocoes-retidas` MUST ser registrado

#### Scenario: Remoção já refletida na v2
- **WHEN** sem continuidade, um sujeito some da v1 e já está como `new` na v2
- **THEN** ele MUST NOT entrar em `heldRemovals`, só as bases MUST ser atualizadas e, sem outra retenção, o aviso `remocoes-retidas` MUST NOT aparecer

#### Scenario: Redução sem continuidade
- **WHEN** a v1 volta depois de ausente com Estudando num item que estava Dominado nas duas bases e em `entries`
- **THEN** o item MUST continuar Dominado, o caso MUST ficar em `conflicts` e o aviso `reducoes-retidas` MUST aparecer

#### Scenario: Remoção parcial legítima
- **WHEN** um build antigo marca "Novo" num item e a v1 continua com outros registros
- **THEN** a remoção MUST ser aplicada na v2 e registrada em `incorporated`

### Requirement: Causa não determinada
Quando não for possível distinguir uma mudança de progresso de um efeito da mudança dos mapas, como numa v1 legível depois de ausência ou ilegibilidade, os dados SHALL ser preservados, a causa SHALL ser registrada como indeterminada e o aviso MUST NOT afirmar uma causa: SHALL informar que diferenças não puderam ser aplicadas com segurança, sem atribuí-las à pessoa.

#### Scenario: Remoção numa descontinuidade
- **WHEN** a v1 volta legível depois de ausente sem um item que a v2 tem como Estudando
- **THEN** o item MUST continuar Estudando, a remoção MUST ficar em `heldRemovals` com a causa `indeterminada` e o aviso `remocoes-retidas` MUST usar o texto neutro

#### Scenario: Remoção com a causa conhecida
- **WHEN** depois de uma observação legível da v1, a v1 fica sem registros, com os mapas sem mudança ou no passo da v1 de uma mudança dos mapas
- **THEN** a retenção MUST ter a causa `v1` e o aviso `remocoes-retidas` MUST usar o texto aprovado

#### Scenario: Retenção sem chave que leve ao sujeito
- **WHEN** numa descontinuidade, a chave de um sujeito retido passou a ser ambígua, o mapeamento foi retirado ou o módulo saiu do app, e nenhuma chave do mapa atual leva a ele
- **THEN** o item de `heldRemovals` com a causa `indeterminada` MUST ter `v1Key` igual ao texto vazio `""`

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

#### Scenario: Esvaziamento na mesma carga
- **WHEN** depois de uma observação legível, a v1 fica sem registros na mesma carga em que os mapas mudam
- **THEN** MUST valer só a regra da mudança dos mapas, com a v1 comparada à conversão pelos mapas atuais, e nenhum sujeito MUST ser retido duas vezes em `heldRemovals`

#### Scenario: Carga seguinte
- **WHEN** a carga seguinte usa os mesmos mapas
- **THEN** nenhuma mudança MUST ser detectada e nenhum item MUST ser repetido

### Requirement: Limite da numeração
A contagem `seq` SHALL ir de 0 a `Number.MAX_SAFE_INTEGER - 1`. Uma v2 com `sync.seq` ou `seq` de item acima disso MUST ser inválida e copiada para `corrupt`; um número acima recuperado MUST ser ignorado. No limite, nenhum número MUST ser reutilizado ou ultrapassado, nada que precise de número SHALL ser aplicado, a preservação sem número SHALL continuar, e `limite-sequencia` SHALL aparecer só se a sincronização omitida criaria registro numerado ou mudaria o progresso, com a v1 não ilegível.

#### Scenario: Limite atingido
- **WHEN** a contagem está no limite e a v1 muda, continua legível e mudaria o progresso
- **THEN** o progresso, as bases e a contagem MUST continuar iguais, nenhum registro numerado MUST ser criado, o texto da v1 MUST ser gravado numa chave própria fora da v2, salvo falha (requisito "Cópia preservada no limite"), um clique MUST ser gravado normalmente e o aviso `limite-sequencia` MUST aparecer

#### Scenario: Limite sem efeito real
- **WHEN** a contagem está no limite e a v1 fica ausente, sem nada a aplicar
- **THEN** o aviso `limite-sequencia` MUST NOT aparecer

#### Scenario: Mesmo texto no limite
- **WHEN** a contagem está no limite e o mesmo texto da v1 é lido em várias cargas
- **THEN** MUST existir no máximo uma chave com esse texto, e uma aba que a encontrar existente MUST NOT gravá-la de novo

#### Scenario: v1 ilegível no limite
- **WHEN** a contagem está no limite e a v1 fica ilegível
- **THEN** o texto MUST ir para `quarantine`, o aviso `dados-ilegiveis` MUST aparecer e o aviso `limite-sequencia` MUST NOT aparecer

#### Scenario: Recuperação no limite
- **WHEN** uma v2 corrompida é recuperada com o maior número recuperado igual ao limite e a v1 legível
- **THEN** a v2 refeita MUST começar no limite, nenhum número novo MUST ser criado e o aviso `limite-sequencia` MUST NOT aparecer

#### Scenario: Número acima do limite
- **WHEN** a v2 tem uma contagem maior que o limite
- **THEN** a v2 MUST ser tratada como inválida e copiada para `corrupt`, e esse número MUST NOT ser recuperado

### Requirement: Cópia preservada no limite
No limite, o texto de uma v1 legível, não vazia e não sincronizada SHALL ficar, codificado, no nome de uma chave própria fora da v2, `nexlabs.progress.v2.held-v1e.<nome-codificado>`, com valor vazio e sem `sync.seq`. A aba MUST NOT gravar numa chave que encontrou existente, e nenhuma MUST ser apagada. A existência MUST ser conferida pelo nome inteiro, também na leitura de volta. Com a chave ausente nela e efeito real, `falha-preservacao-v1` SHALL aparecer só em memória; sem efeito real, não.

#### Scenario: Duas abas com o mesmo texto
- **WHEN** duas abas no limite guardam ao mesmo tempo o mesmo texto da v1
- **THEN** MUST existir uma única chave com esse texto e valor vazio, e nenhum aviso de falha MUST aparecer

#### Scenario: Duas abas com textos diferentes
- **WHEN** duas abas no limite guardam ao mesmo tempo textos diferentes da v1
- **THEN** MUST existir uma chave para cada texto, e nenhuma MUST ser alterada pela gravação da outra

#### Scenario: Cópia feita por outra aba
- **WHEN** a gravação da chave falha numa aba e outra aba grava a mesma chave antes da leitura de volta
- **THEN** a leitura de volta MUST encontrar a chave e o aviso `falha-preservacao-v1` MUST NOT aparecer

#### Scenario: Falha ao guardar a cópia
- **WHEN** numa sincronização omitida com efeito e com a v1 legível e não vazia, a chave continua ausente na leitura de volta
- **THEN** a v1 MUST ficar idêntica, o aviso `falha-preservacao-v1` MUST aparecer e a carga seguinte, ainda no limite, fora do modo de falha de leitura e com o mesmo texto da v1, MUST tentar de novo

#### Scenario: v1 vazia no limite
- **WHEN** a contagem está no limite e a v1 fica vazia
- **THEN** nenhuma chave `held-v1e.` MUST ser gravada

#### Scenario: Sem efeito real no limite
- **WHEN** no limite, a v1 legível muda sem efeito real e a gravação da chave falha
- **THEN** a gravação MUST ter sido tentada, o aviso `falha-preservacao-v1` MUST NOT aparecer e a carga seguinte, ainda no limite, fora do modo de falha de leitura e com o mesmo texto da v1, MUST tentar de novo

#### Scenario: Nome codificado
- **WHEN** o texto da v1 a guardar tem barra invertida, caractere fora de 0x20 a 0x7E, substituto isolado ou par válido de substitutos
- **THEN** (Dec-198) o nome codificado MUST ser calculado por unidade UTF-16, com `charCodeAt`: a unidade de 0x20 a 0x7E, exceto a barra invertida, permanece como está, e qualquer outra vira `\u` e quatro dígitos hexadecimais minúsculos; a chave MUST ter o nome `nexlabs.progress.v2.held-v1e.` seguido desse nome, e textos diferentes MUST ter nomes diferentes

#### Scenario: Chave da família antiga
- **WHEN** existe uma chave `nexlabs.progress.v2.held-v1.<texto>` com o mesmo texto da v1 a guardar
- **THEN** ela MUST NOT ser lida como cópia, interpretada, gravada nem apagada, e a chave `held-v1e.` MUST ser gravada normalmente quando ausente

#### Scenario: Nome lido depois de reabrir
- **WHEN** a chave foi gravada e o contexto do navegador é reaberto
- **THEN** a conferência MUST ser pela igualdade do nome inteiro, nunca por prefixo e sem decodificar, e o nome lido MUST ser exatamente o gravado; um nome lido diferente, com valor encontrado pela consulta do nome esperado, MUST ser tratado como divergência, sem nova gravação e sem `falha-preservacao-v1`

> **Nota não normativa (BLQ-2, aberto):** se, depois de reabrir, o nome gravado não é lido e a consulta por ele não encontra valor, quando a cópia vai ser tentada vale a regra da chave ausente; ver a nota de "Chave sem valor na consulta pelo nome esperado".

#### Scenario: Nome divergente
- **WHEN** a consulta pela chave do texto encontra um valor, mas nenhum nome lido é exatamente igual ao nome esperado
- **THEN** os nomes MUST ser relidos e, sem o nome exato, nada MUST ser gravado, a cópia MUST NOT ser dada como feita e o aviso `falha-preservacao-v1` MUST NOT aparecer

#### Scenario: Chave sem valor na consulta pelo nome esperado
- **WHEN** na leitura que antecede a gravação, a consulta pelo nome esperado não encontra valor, ainda que o nome exato tenha sido lido
- **THEN** a chave MUST ser tratada como ausente e gravada

> **Nota não normativa (BLQ-2, aberto):** a gravação exigida por este cenário é regra aprovada (Dec-63; F14, passo 4). Ela só ocorre quando a cópia vai ser tentada (F14, passo 1; Dec-87): v2 válida fora do modo de versão futura, `sync.seq` igual a `LIMITE`, nenhuma exceção nas demais leituras da carga, v1 legível e não vazia e texto diferente de `sync.v1Raw`, com ou sem efeito real; o mesmo vale na carga refeita. Hoje não há detecção de que uma cópia anterior se perdeu; quando a leitura de volta encontra a chave, também não há aviso de falha de preservação. Essa falta permanece aberta (plano, seção 14.73 F): não é critério de aceitação nem é declarada segura ou aprovada. O comportamento desejado não está definido. O BLQ-2 tem também outro fato aberto: a ausência medida na família antiga `held-v1.` (medição `m20261226T164315Z-001b62`). Nenhum dos dois é declarado resolvido. *[2026-12-30: ficam superadas, **somente quanto à perda posterior de uma cópia já criada**, as frases «Essa falta permanece aberta» e «O comportamento desejado não está definido»: essa falta foi aceita como limitação (plano, seção 14.74, fato 2), sem ser declarada segura nem resolvida. O BLQ-2 continua aberto pelo outro fato (fato 1).]*

> **Nota não normativa (limitação aceita):** A cópia é uma proteção pontual, não um backup permanente. Esta especificação não exige detectar nem avisar a exclusão ou a limpeza posterior de uma cópia já criada, nem avisar a sua renomeação posterior, e não há restauração automática. A divergência de nome continua tratada pelos cenários próprios (Dec-67, Dec-81), e o risco 23 e os seus gatilhos não mudam. É uma limitação aceita pelo Israel (plano, seção 14.74): o texto antigo ainda pode se perder. A alteração do nome pelo próprio navegador ao persistir a chave não faz parte deste aceite, inclusive quando, depois de reabrir o contexto, a consulta pelo nome esperado não encontra valor e a chave é gravada de novo: continua sendo o risco 23, com o gatilho (a) da seção 14.73 G do plano.

#### Scenario: Falha de gravação e de leitura
- **WHEN** numa sincronização omitida com efeito e com a v1 legível e não vazia, a gravação da chave lança exceção e a leitura de confirmação também falha
- **THEN** os avisos `falha-leitura-storage` e `falha-preservacao-v1` MUST aparecer juntos

#### Scenario: Confirmação impossível
- **WHEN** a gravação da chave termina sem exceção e a leitura de confirmação falha
- **THEN** a gravação MUST ser considerada realizada, sem ser dada como falha nem como confirmada, o aviso `falha-leitura-storage` MUST aparecer e o aviso `falha-preservacao-v1` MUST NOT aparecer

#### Scenario: Divergência na leitura de volta
- **WHEN** a aba grava a chave e a leitura de volta encontra um valor, mas nenhum nome exatamente igual
- **THEN** a cópia MUST NOT ser dada como feita, nada mais MUST ser gravado e o aviso `falha-preservacao-v1` MUST NOT aparecer

#### Scenario: Aviso anterior na carga refeita
- **WHEN** um aviso `falha-preservacao-v1` de tentativa anterior está visível e a carga refeita termina com a confirmação impossível ou com divergência de nome, na leitura de volta ou na leitura da carga
- **THEN** esse aviso MUST deixar de aparecer

#### Scenario: Falha de leitura no limite
- **WHEN** no limite, uma leitura da carga falha antes da tentativa
- **THEN** nenhuma chave MUST ser gravada, nenhum aviso `falha-preservacao-v1` novo MUST aparecer por essa falha (um aviso anterior visível MUST continuar visível, como em "Aviso anterior sem nova tentativa") e o aviso `falha-leitura-storage` MUST aparecer

#### Scenario: Limite sem texto a guardar
- **WHEN** no limite, a v1 é igual à última observada, vazia, ilegível ou ausente
- **THEN** os nomes das chaves MUST NOT ser lidos, e uma falha que só ocorreria nessa leitura MUST NOT levar ao modo de falha de leitura

#### Scenario: Aviso anterior numa carga refeita sem efeito real
- **WHEN** um aviso `falha-preservacao-v1` de tentativa anterior está visível e a carga refeita, sem efeito real, tenta guardar a chave e falha
- **THEN** esse aviso MUST deixar de aparecer, e a carga seguinte, ainda no limite, fora do modo de falha de leitura e com o mesmo texto da v1, MUST tentar de novo

#### Scenario: Carga refeita sem tentativa necessária
- **WHEN** um aviso `falha-preservacao-v1` de tentativa anterior está visível e a carga refeita não exige nova tentativa, porque a v1 ficou igual à última observada, ausente, vazia ou ilegível
- **THEN** esse aviso MUST continuar visível

#### Scenario: Aviso anterior quando a chave é encontrada
- **WHEN** um aviso `falha-preservacao-v1` de tentativa anterior está visível e a carga refeita encontra a chave pelo nome exato
- **THEN** esse aviso MUST deixar de aparecer, e nada MUST ser gravado na chave

#### Scenario: Nomes não lidos depois de outra exceção
- **WHEN** no limite, com texto da v1 a guardar, outra leitura da carga lança exceção
- **THEN** os nomes das chaves e a chave `held-v1e.` MUST NOT ser lidos, e nenhuma chave MUST ser gravada

#### Scenario: Exceção na leitura dos nomes na carga refeita
- **WHEN** um aviso `falha-preservacao-v1` de tentativa anterior está visível e, na carga refeita, a leitura dos nomes das chaves lança exceção
- **THEN** esse aviso MUST continuar visível, junto de `falha-leitura-storage`, e nenhuma gravação MUST ocorrer depois da exceção

#### Scenario: Exceção na releitura dos nomes antes da gravação na carga refeita
- **WHEN** um aviso `falha-preservacao-v1` de tentativa anterior está visível e, na carga refeita, a releitura dos nomes feita antes da gravação da chave `held-v1e.` (F14, passo 3) lança exceção
- **THEN** esse aviso MUST continuar visível, junto de `falha-leitura-storage`, e nenhuma gravação MUST ocorrer depois da exceção

#### Scenario: Exceção na leitura da chave pelo nome na carga refeita
- **WHEN** um aviso `falha-preservacao-v1` de tentativa anterior está visível e, na carga refeita, a leitura da chave `held-v1e.` pelo nome exato, feita junto da leitura dos nomes do passo 1 da F14, antes de qualquer gravação da chave, lança exceção
- **THEN** esse aviso MUST continuar visível, junto de `falha-leitura-storage`, e nenhuma gravação MUST ocorrer depois da exceção

#### Scenario: Aviso anterior sem nova tentativa
- **WHEN** um aviso `falha-preservacao-v1` está visível e uma leitura falha durante a sessão antes de qualquer nova tentativa
- **THEN** esse aviso MUST continuar visível, junto de `falha-leitura-storage`

#### Scenario: Texto guardado não reaplicado
- **WHEN** existe uma chave `held-v1e.` com um texto anterior da v1
- **THEN** `entries` MUST NOT mudar pelo conteúdo dessa chave

#### Scenario: Recuperação da v2 corrompida no limite
- **WHEN** a v2 corrompida é recuperada e existem chaves `held-v1e.`
- **THEN** as chaves MUST continuar no armazenamento, e a v2 refeita MUST NOT referir-se a elas

### Requirement: Tipos de aviso
A interface SHALL ter dez tipos de aviso, nesta ordem: `falha-leitura-storage`, `falha-gravacao-v2` (inclui falha ao copiar uma v2 corrompida), `versao-futura`, `limite-sequencia`, `dados-ilegiveis` (v1 ou v2 ilegível), `remocoes-retidas`, `remocoes-retidas-mapas`, `reducoes-retidas`, `falha-copia-v1` e `falha-preservacao-v1`. Nenhum texto MUST afirmar que dados foram perdidos ou uma causa não determinada. Os avisos MUST NOT bloquear a navegação e MUST NOT aparecer com o armazenamento limpo.

#### Scenario: Falha de gravação
- **WHEN** a gravação da v2 falha
- **THEN** o aviso MUST mostrar: "Não foi possível salvar o progresso neste navegador. As alterações desta sessão continuam visíveis, mas podem não estar disponíveis ao recarregar a página."

#### Scenario: Falha de leitura
- **WHEN** uma leitura do armazenamento lança exceção, na carga ou durante a sessão, e a v2 não é de versão futura
- **THEN** o aviso MUST mostrar: "Não foi possível acessar o armazenamento de progresso deste navegador, por isso não é possível confirmar o que está salvo. As alterações feitas a partir de agora não serão salvas. Recarregue a página mais tarde para tentar de novo."

#### Scenario: Falha da cópia da v1
- **WHEN** a cópia da v1 falha e resta chave livre para o texto atual
- **THEN** o aviso MUST mostrar: "Não foi possível criar a cópia de segurança do progresso anterior. Os dados originais continuam guardados sem alteração, e uma nova tentativa será feita na próxima abertura."

#### Scenario: Cópia sem tentativa por falha de leitura
- **WHEN** a leitura de uma chave de cópia lança exceção na carga e a v2 registra a cópia como falha
- **THEN** o aviso `falha-copia-v1` MUST NOT aparecer, e o aviso `falha-leitura-storage` MUST aparecer

#### Scenario: Falha da cópia preservada
- **WHEN** a chave da cópia preservada no limite continua ausente na leitura de volta, numa sincronização omitida com efeito e com a v1 legível e não vazia
- **THEN** o aviso MUST mostrar: "Não foi possível guardar uma cópia do progresso anterior que não pôde ser registrado. A tentativa não alterou os dados originais, mas eles poderão deixar de estar disponíveis se forem modificados antes da próxima tentativa. Uma nova tentativa será feita na próxima abertura."

#### Scenario: Limite da numeração
- **WHEN** a sincronização omitida no limite criaria um registro numerado ou mudaria o progresso, e a v1 não está ilegível
- **THEN** o aviso MUST mostrar: "Este navegador atingiu o limite de registros do progresso. Por isso, algumas diferenças em relação ao progresso anterior não foram registradas nem aplicadas, e o progresso atual foi mantido."

#### Scenario: Dados ilegíveis
- **WHEN** o app abre com a v1 ou a v2 ilegível
- **THEN** o aviso MUST mostrar: "Encontramos dados de progresso que não puderam ser lidos. O conteúdo original foi preservado no armazenamento do navegador, mas parte do progresso pode não aparecer na tela."

#### Scenario: Remoções retidas
- **WHEN** remoções vindas da v1 são retidas depois de uma observação legível da v1, com os mapas sem mudança ou no passo da v1 de uma mudança dos mapas
- **THEN** o aviso MUST mostrar: "Algumas alterações de progresso não puderam ser aplicadas com segurança. Por isso, os itens afetados continuam com o status anterior. Se algum item deveria estar como Novo, altere seu status novamente nesta versão."

#### Scenario: Remoções retidas com causa indeterminada
- **WHEN** remoções são retidas numa v1 legível depois de ausência ou ilegibilidade
- **THEN** o aviso MUST mostrar: "Algumas diferenças em relação ao progresso anterior não puderam ser aplicadas com segurança. Por isso, os itens afetados continuam com o status que tinham. Se algum deles deveria estar como Novo, altere o status nesta versão."

#### Scenario: Remoções retidas com causas diferentes
- **WHEN** retenções de causa conhecida e de causa indeterminada estão visíveis ao mesmo tempo
- **THEN** o aviso `remocoes-retidas` MUST usar o texto neutro

#### Scenario: Retenções pela mudança dos mapas
- **WHEN** efeitos da mudança dos mapas são retidos
- **THEN** o aviso MUST mostrar: "Esta versão do app associa parte do progresso anterior de outra forma. Para não alterar nada sem segurança, os itens afetados continuam com o status que tinham. Se algum deles deveria estar diferente, altere o status nesta versão."

#### Scenario: Cópia sem chave livre
- **WHEN** depois da tentativa da carga, as três chaves de cópia do texto atual da v1 existem e nenhuma tem esse texto
- **THEN** o aviso MUST mostrar: "Não foi possível criar uma nova cópia de segurança do progresso anterior. Os dados originais e as cópias já existentes continuam guardados sem alteração, e não há espaço disponível para uma nova tentativa automática nesta situação."

#### Scenario: Reduções retidas
- **WHEN** reduções de status são retidas por falta de continuidade da v1
- **THEN** o aviso MUST mostrar: "Algumas reduções de status vindas do progresso anterior não foram aplicadas, porque não foi possível compará-las com segurança. Os itens afetados continuam com o status atual. Se algum deles deveria ter um status menor, altere o status nesta versão."

### Requirement: Fechamento e reapresentação dos avisos
Os avisos `dados-ilegiveis`, `falha-copia-v1` e os três de retenção SHALL ser persistidos, salvo `dados-ilegiveis` sem gravação da v2 ou o da v1 no limite; fechar um tipo MUST registrar todas as identidades visíveis dele, mantidas fechadas, e `falha-copia-v1` MUST NOT aparecer com a cópia feita. Os demais SHALL existir só em memória e ser fechados só na sessão; `falha-gravacao-v2` volta numa nova falha depois de uma gravação certa ou na carga seguinte em que uma gravação falhar.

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
- **WHEN** a cópia do mesmo texto da v1 falha pelo motivo A, depois por B e de novo por A, com os avisos fechados
- **THEN** na volta a A o aviso `falha-copia-v1` MUST NOT aparecer de novo, e `backup` MUST registrar o motivo e a data atuais

#### Scenario: Chaves esgotadas depois do fechamento
- **WHEN** a pessoa fecha `falha-copia-v1` de uma leitura divergente e depois as três chaves do mesmo texto ficam ocupadas
- **THEN** o motivo MUST continuar o mesmo, o envelope MUST NOT mudar e o aviso MUST NOT aparecer de novo

#### Scenario: Conteúdo novo com a mesma falha
- **WHEN** a v1 muda de texto e a cópia falha pelo motivo de um aviso já fechado
- **THEN** um aviso novo MUST aparecer, identificado pelo tipo, pelo motivo e pelo conteúdo da v1, e a mesma condição repetida MUST NOT criar outro

#### Scenario: Registro do aviso sem espaço
- **WHEN** a cópia da v1 falha por falta de espaço e a v2 também não comporta o registro do aviso
- **THEN** o aviso `falha-gravacao-v2` MUST aparecer e nenhuma mensagem MUST afirmar que a gravação foi feita

#### Scenario: Quarentena depois da recuperação
- **WHEN** depois da recuperação de uma v2 corrompida, a identidade fechada de `dados-ilegiveis` da v1 foi recuperada sem o item de `quarantine`, e um texto ilegível diferente tem o mesmo hash
- **THEN** o texto MUST receber outro identificador em `quarantine`

#### Scenario: Identificador recuperado sem texto
- **WHEN** depois da recuperação de uma v2 corrompida, a identidade fechada de um aviso de cópia foi recuperada sem o texto de origem, e a cópia de um texto com o mesmo hash falha pelo mesmo motivo
- **THEN** o texto MUST receber outro identificador e o aviso MUST aparecer

#### Scenario: Textos com o mesmo identificador
- **WHEN** a cópia de dois textos diferentes da v1 com o mesmo hash falha pelo mesmo motivo
- **THEN** cada texto MUST ter uma identidade própria, com sufixo registrado, e o aviso de cada um MUST aparecer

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
