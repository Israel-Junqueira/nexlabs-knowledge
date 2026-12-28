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

### Requirement: Arestas exibidas pelo módulo
O arquivo `relations.json` de cada módulo SHALL listar as arestas que o módulo exibe, cada uma como referência direta a uma relação do catálogo (`ref`) ou como aresta local. Relações do catálogo MUST NOT aparecer num módulo sem estarem listadas nele.

#### Scenario: Referência a relação inexistente
- **WHEN** uma aresta `ref` aponta para uma relação que não está em `relations/catalog.json`
- **THEN** o validador MUST recusar

### Requirement: Representação legada e pendências visuais
Uma aresta local MAY declarar em `represents` as relações do catálogo que ela apresenta do jeito legado; esse mapeamento MUST NOT validar a aresta nem alterar a relação do catálogo. Uma aresta com `presentationIssue` MUST NOT ser `validated`.

#### Scenario: Pendência visual marcada como validada
- **WHEN** uma aresta com `presentationIssue` está `validated`
- **THEN** o validador MUST recusar

#### Scenario: Represents não valida a aresta
- **WHEN** uma aresta local `validated` sem afirmações próprias representa uma relação do catálogo
- **THEN** o validador MUST recusar por falta de afirmações

### Requirement: Tipo visual do nó e id legado do módulo
Aparições (`display.nodeKind`) e tópicos (`nodeKind`) SHALL aceitar apenas `service`, `concept` e `detail`; `root` e `group` SHALL ficar só em `structure[].kind`. Todo módulo SHALL ter `nodeKind` em todas as aparições e tópicos, e `area` em `module.json` (Missão 134.1).

#### Scenario: Valor de estrutura em nodeKind
- **WHEN** uma aparição usa `nodeKind: root`
- **THEN** o validador MUST recusar

#### Scenario: Aparição ou tópico sem nodeKind
- **WHEN** um módulo, legado ou não, tem uma aparição sem `display.nodeKind` ou um tópico sem `nodeKind`
- **THEN** o validador MUST recusar

#### Scenario: Módulo sem area
- **WHEN** um `module.json` não tem `area`
- **THEN** o validador MUST recusar

### Requirement: Ligação de tópicos ao catálogo
Tópicos MAY declarar `relatedEntities` com entidades do catálogo. O campo SHALL apenas ligar o tópico ao catálogo: MUST NOT criar aresta visual nem progresso. Referências inexistentes MUST ser recusadas.

#### Scenario: Entidade inexistente
- **WHEN** um tópico aponta em `relatedEntities` para uma entidade que não existe
- **THEN** o validador MUST recusar

### Requirement: Verbos serves-as e points-to
O vocabulário SHALL definir `serves-as` (A pode atuar como B: possibilidade de configuração, não fluxo de tráfego) e `points-to` (A aponta, por resolução de nomes, para B: resposta do DNS, não encaminhamento de tráfego).

#### Scenario: Verbo removido do vocabulário
- **WHEN** uma relação usa `serves-as` ou `points-to` e o verbo não está no vocabulário
- **THEN** o validador MUST recusar

### Requirement: M01 no catálogo
O M01 SHALL estar em `knowledge/` conforme a classificação aprovada em 2026-11-26: 65 entidades `active`, 24 tópicos, 6 estruturas, 5 `sketch` sem aparição, conteúdo ou progresso, 24 relações do catálogo e 36 arestas exibidas (15 `ref`, 7 com `represents`, 14 só locais). Cada campo de cada nó, grupo, conteúdo e aresta do M01 da fotografia de referência SHALL estar preservado.

#### Scenario: Chaves antigas
- **WHEN** o mapa `legacy-ids.json` do M01 é conferido
- **THEN** ele MUST conter as 95 chaves antigas, um para um

#### Scenario: Nada validado na extração
- **WHEN** a verificação da migração do M01 roda
- **THEN** nenhuma entidade, relação, aresta ou conteúdo produzido pela migração do M01 MUST estar `validated`, e a migração MUST NOT ter produzido afirmação ou evidência; dados, validações e afirmações de outros módulos e universos do catálogo global não entram nessa verificação

#### Scenario: Campo alterado na extração
- **WHEN** um campo do M01 no catálogo difere da fotografia de referência
- **THEN** o teste de completude MUST falhar

#### Scenario: Outro módulo no catálogo
- **WHEN** uma entidade e um módulo válidos, fora do M01, são acrescentados ao catálogo
- **THEN** a verificação do M01 MUST continuar passando, porque as contagens e restrições valem para o que a migração do M01 gerou

### Requirement: Adaptador do catálogo
O projeto SHALL ter um adaptador genérico (`src/knowledge/adapter.ts`) que recebe o catálogo carregado e a chave de um módulo e devolve o `KnowledgeModule` consumido pela interface, usando as chaves antigas como ids quando existirem. O adaptador MUST NOT incluir `represents`, `presentationIssue`, `relatedEntities`, entidades não listadas no módulo nem relações do catálogo que o módulo não exibe, e MUST falhar com erro claro diante de dado inconsistente.

#### Scenario: Equivalência do M01
- **WHEN** o adaptador monta o módulo `m01` a partir de `knowledge/`
- **THEN** o resultado MUST ser igual à fotografia de referência, com a mesma ordem de nós, grupos e arestas e os mesmos valores de `flow` (a igualdade com o `KnowledgeModule` do código antigo foi comprovada na A3.3 e, pela última vez, na A3.4 — 4.1a)

#### Scenario: Módulo fora da AWS
- **WHEN** o adaptador monta o módulo fictício `d01` da fixture
- **THEN** o resultado MUST conter os nós, arestas e conteúdos do módulo, sem código específico do M01

### Requirement: Fotografia de referência do M01
A fotografia `tools/knowledge/test/golden/m01-knowledge-module.json` SHALL ser a referência do M01 da migração: gerada uma única vez a partir do M01 antigo (A3.3), com SHA-256 registrado, e mantida fixa. Testes e ferramentas MUST NOT regenerá-la nem alterá-la. Depois da remoção do código antigo, ela é a única referência da equivalência do M01.

#### Scenario: Fotografia alterada
- **WHEN** o conteúdo da fotografia não corresponde ao SHA-256 registrado
- **THEN** o teste MUST falhar

#### Scenario: Ferramentas sem gerador da fotografia
- **WHEN** qualquer script de `tools/knowledge` é executado
- **THEN** nenhum MUST gravar a fotografia nem o arquivo `.sha256`

### Requirement: Verificação da extração do M01
A ferramenta `extract:m01` SHALL apenas verificar: reproduz em memória a extração do M01 a partir da fotografia e da classificação aprovada, exige igualdade byte a byte nos arquivos do módulo M01 e aplica a regra de inclusão aos arquivos de entidade e aos compartilhados. Ela MUST NOT criar, alterar ou remover arquivos em `knowledge/`.

#### Scenario: Catálogo íntegro
- **WHEN** `extract:m01` roda sobre o catálogo atual
- **THEN** a verificação MUST passar e o SHA-256 de cada arquivo de `knowledge/` MUST ser igual antes e depois, sem arquivo criado ou removido

#### Scenario: Arquivo do M01 divergente
- **WHEN** um arquivo do módulo M01 difere da extração em memória
- **THEN** a verificação MUST falhar indicando o arquivo e MUST NOT gravar nada

### Requirement: Regra de inclusão da migração do M01
Os arquivos de `modules/m01-infra-global/` SHALL ser iguais byte a byte ao gerado, sem normalização e sem arquivo a mais ou a menos. Cada entidade gerada SHALL existir no mesmo caminho, uma única vez, com os campos gerados iguais. Cada item gerado numa lista SHALL aparecer uma única vez e igual ao gerado, casado pelo `id` e sem exigência de ordem; itens não gerados são permitidos. O catálogo inteiro MUST NOT precisar ser idêntico.

#### Scenario: Diferença só de bytes no módulo M01
- **WHEN** um arquivo do módulo M01 difere do gerado só em fim de linha (CRLF), BOM, espaços ou bytes inválidos, mesmo com o mesmo conteúdo JSON
- **THEN** a verificação MUST falhar indicando o arquivo

#### Scenario: Item ausente, duplicado ou alterado
- **WHEN** um item gerado pela migração falta, aparece mais de uma vez ou difere do gerado
- **THEN** a verificação MUST falhar

#### Scenario: Acréscimo legítimo
- **WHEN** outro módulo acrescenta itens a listas compartilhadas ou a `secondaryUniverses` ou `mentionedIn` de uma entidade gerada
- **THEN** a verificação MUST continuar passando

#### Scenario: Lista sem id
- **WHEN** a lista não tem `id`
- **THEN** a identidade MUST ser o par sem ordem em `decisions/homonyms.json`, o próprio valor nas listas de texto das entidades e o conteúdo canônico completo do item em `mentionedIn`

### Requirement: Remoção do código antigo do M01
Ao fim da A3.4, `src/content/aws-global-infra/` MUST NOT existir, e nenhum código, teste, script ou README ativo MUST lê-lo ou indicá-lo como fonte. O id `aws-global-infra` SHALL continuar como `legacyId` do M01 e na fotografia.

#### Scenario: Busca por referências
- **WHEN** código, testes, scripts e READMEs ativos são pesquisados pelo caminho do código antigo, pelos seus leitores e pelas instruções da antiga estrutura `src/content/<módulo>/`
- **THEN** a busca MUST voltar vazia; histórico, relatórios datados e mudanças arquivadas não contam

### Requirement: Aparição de sketch num módulo
Uma entidade com presença `sketch` SHALL poder aparecer num módulo somente se a própria aparição trouxer `display.icon` e `display.summary` com conteúdo real. A aparição MUST ser recusada quando qualquer um dos dois estiver ausente, nulo, vazio ou só com espaços, mesmo que a entidade tenha ícone ou resumo próprios.

#### Scenario: Sketch sem display.icon
- **WHEN** a aparição de um sketch não tem `display.icon`
- **THEN** o validador MUST recusar com `SKETCH_APPEARANCE_DISPLAY_MISSING` e o adaptador MUST recusar com erro claro

#### Scenario: Sketch sem display.summary
- **WHEN** a aparição de um sketch não tem `display.summary`
- **THEN** o validador MUST recusar com `SKETCH_APPEARANCE_DISPLAY_MISSING` e o adaptador MUST recusar com erro claro

#### Scenario: Sketch sem os dois campos
- **WHEN** a aparição de um sketch não tem `display.icon` nem `display.summary`
- **THEN** o validador MUST recusar com `SKETCH_APPEARANCE_DISPLAY_MISSING`, citando os dois campos, e o adaptador MUST recusar com erro claro

#### Scenario: Valor nulo, vazio ou só com espaços
- **WHEN** `display.icon` ou `display.summary` da aparição de um sketch é nulo, vazio ou só com espaços
- **THEN** o validador MUST recusar e o adaptador MUST recusar com erro claro

#### Scenario: Ícone e resumo só na entidade
- **WHEN** o sketch tem `icon` e `summary` na entidade, mas não na aparição
- **THEN** o validador MUST recusar e o adaptador MUST recusar com erro claro, sem usar o ícone e o resumo da entidade

#### Scenario: Sketch com aparição completa
- **WHEN** a aparição de um sketch traz `display.icon` e `display.summary` preenchidos
- **THEN** o validador MUST aceitar e o adaptador MUST montar o nó com esse ícone e esse resumo

### Requirement: Mesmo critério de aceitação no validador e no adaptador
Para a obrigatoriedade e o conteúdo real de `display.icon` e `display.summary` nas aparições de entidades `sketch`, o validador e o adaptador MUST recusar os mesmos dados. As demais validações, como o padrão da chave do ícone, ficam só no validador. A regra MUST NOT tornar esses campos obrigatórios para aparições de entidades `active`.

#### Scenario: Dado inválido recusado pelos dois
- **WHEN** a aparição de um sketch viola a regra de ícone e resumo
- **THEN** o validador MUST recusar e o adaptador MUST recusar com erro claro

#### Scenario: Entidade active sem display
- **WHEN** a aparição de uma entidade `active` não traz `display.icon` nem `display.summary`
- **THEN** o validador MUST aceitar e o adaptador MUST usar o ícone e o resumo da entidade no catálogo
