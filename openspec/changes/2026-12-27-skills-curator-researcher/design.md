# Design

> Registro da Missão 131 (2026-12-27): o contexto e a sequência de missões descrevem aquela data. A situação atual está em `tasks.md`. Das decisões H1 a H6, a H2 foi decidida na Missão 132 e o delta de spec (H6) foi criado nela.

## Context

Fatos verificados no repositório (`main` em `6ff8744`):

- `knowledge/` tem 6 universos, 70 entidades, 24 relações, o módulo `m01-infra-global`, 1 fonte, `claims/` vazio e `ids-ledger.json` (nenhum id aposentado).
- O validador (`tools/knowledge/src/validate.mjs`) recebe uma **árvore em memória** `{ 'caminho/relativo.json': valor }` (`loadTree`) e devolve `{ errors, pending, ok }`. Saída da linha de comando: 0 válido, 1 erros, 2 só pendências de decisão. Ele já recusa id repetido, id fora do ledger, `validated` sem evidência `official` ou `primary`, kind/verbo/namespace fora do vocabulário, ícone ou diagrama desconhecido pelo app e arquivo fora da estrutura; e gera `HOMONYM_PENDING` para nome, alias ou sigla iguais ou muito parecidos (`isNearName`).
- `normalize.mjs` exporta `normalizeName`, `normalizeAcronym`, `levenshtein`, `isNearName`, `entityFileName`. `normalizeName` remove os prefixos «aws» e «amazon»; para outros domínios isso é inócuo.
- O M01 é protegido: `npm run extract:m01` e os testes conferem que `knowledge/` continua reproduzindo a extração. Editar o M01 quebra essas verificações.
- O modelo de evidências existe (`claims`, `sources`, quatro níveis `official`/`primary`/`secondary`/`insufficient`), mas **nunca foi usado com dados reais**. Esta mudança não presume que ele já está comprovado em uso.
- Há uma fixture fictícia (`tools/knowledge/test/fixtures/base`, namespace `demo`, 30 arquivos) que o validador aceita sem erro nem pendência. É a base do ensaio da Missão 133.
- Não há `.claude/skills/` no repositório.

## Goals / Non-Goals

**Goals.** (1) Receber um material, organizá-lo como conhecimento estruturado e inserir um módulo novo sem duplicar entidades existentes. (2) Garantir por código, e não só por instrução, que nada entra em `knowledge/` sem aprovação humana vinculada ao conteúdo exato. (3) Reutilizar schemas, validador e fixture.

**Non-Goals.** Os itens de «Out of scope» do `proposal.md`. Em especial: o kit não cria abstrações para necessidades que ainda não existem (sem plugins, sem banco, sem serviço).

## Decisions

### D1. Papéis (conforme `docs/VISAO-E-ROADMAP.md`, seção 4)

**Curator** (`.claude/skills/nexlabs-curator/`). The Curator SHALL: receber materiais; identificar o universo; consultar o catálogo com `catalog-search`; identificar entidades existentes; detectar possíveis duplicações; propor módulo, entidades, relações, conteúdos e fontes; preparar `proposal.json`; apresentar o resumo e o hash ao Israel e **parar**. The Curator MUST NOT gravar em `knowledge/`, nem editar `ids-ledger.json`, nem criar o registro de aprovação por conta própria.

**Researcher** (`.claude/skills/nexlabs-researcher/`). The Researcher SHALL: pesquisar assuntos e entidades; identificar fontes; organizar evidências; classificar cada evidência como `official`, `primary`, `secondary` ou `insufficient`; entregar um **pacote de pesquisa** ao Curator. The Researcher MUST NOT gravar no catálogo nem produzir `proposal.json`. MUST NOT inventar fonte, localizador, data de acesso ou citação; o que não foi encontrado é registrado como `insufficient` ou como lacuna.

As Skills são permanentes, independentes (cada uma funciona sem a outra; o Curator aceita material sem pesquisa prévia, e o Researcher entrega um pacote que qualquer pessoa pode revisar) e versionadas no repositório. Cada uma tem `SKILL.md` e `references/` (vocabulários, regras de evidência, checklist de duplicação, formato da proposta), que **apontam** para os schemas e para este design em vez de copiá-los.

**Pacote de pesquisa** (`research-pack.json`): `{ "sources": [...], "claims": [...], "gaps": [{ "topic", "note" }] }`, em que `sources` e `claims` têm exatamente a forma dos arquivos `sources.json` (itens) e `claims/*.json` (itens). O Curator os copia para a proposta. Nenhum campo novo de evidência é criado.

### D2. Onde ficam os artefatos

- **Fora de `knowledge/`.** O validador recusa arquivo desconhecido dentro de `knowledge/` (`UNKNOWN_FILE`), e a preparação não pode alterar o catálogo. Propostas ficam em `proposals/<id-da-proposta>/` na raiz do repositório: `proposal.json`, `research-pack.json` (opcional) e, depois da decisão do Israel, `approval.json`. Versionadas, para rastreabilidade.
- O contrato da proposta (`proposal.schema.json`) fica em `tools/knowledge/schema/`, não em `knowledge/schema/`, para não tocar os contratos do catálogo.
- Cópia de recuperação da aplicação: `.kb/backup/` (ignorada pelo Git; ver D9).

### D3. Contrato de `proposal.json`

Cada seção de `changes` tem **a mesma forma do arquivo do catálogo que ela vai gerar**, para que a validação reaproveite os schemas existentes.

```json
{
  "proposalVersion": 1,
  "id": "2026-12-27-exemplo",
  "title": "texto",
  "createdOn": "AAAA-MM-DD",
  "preparedBy": "nexlabs-curator",
  "material": { "description": "texto", "origin": "texto" },
  "base": { "catalogHash": "<sha256 do catálogo usado, D4>", "validatorExit": 0 },
  "target": { "universe": "nx:universe/<slug>", "moduleKey": "m02" },
  "duplication": [
    { "candidate": "<id proposto ou nome>", "against": "<id existente>", "class": "exact-name | alias | acronym | near-name",
      "resolution": "reuse | distinct | not-applicable", "reason": "texto" }
  ],
  "vocabularyRequests": [
    { "file": "entity-kinds | relation-verbs | namespaces | source-kinds | attributes/<ns>", "entry": { }, "justification": "texto", "usedBy": ["<id>"] }
  ],
  "changes": {
    "universes":  [ /* itens de universes.json */ ],
    "entities":   [ /* conteúdo de cada entities/<universo>/<ns>-<slug>.json */ ],
    "relations":  [ /* itens de relations/catalog.json */ ],
    "sources":    [ /* itens de sources.json */ ],
    "claims":     [ /* itens de claims/*.json */ ],
    "homonymDecisions": [ /* itens de decisions/homonyms.json */ ],
    "module": {
      "module": { }, "appearances": [ ], "topics": [ ], "relations": [ ],
      "content": [ /* conteúdo de modules/<slug>/content/*.json */ ]
    }
  },
  "idsToIssue": [ { "id": "aws:exemplo", "type": "entity" } ]
}
```

Regras do contrato:

1. **Caminhos derivados, nunca informados.** O kit calcula o caminho de cada arquivo com as regras que o validador já impõe: `entities/<slug do primaryUniverse>/<ns>-<slug>.json` (`entityFileName`; `_sketches` para sketch sem universo), `modules/<slug do módulo>/…` com o slug começando pela chave do módulo, `modules/<slug>/content/<subject com ':' e '/' trocados por '-'>.json` (regra conferida nos 95 conteúdos do M01), `claims/<id da proposta>.json`.
2. **`idsToIssue` é derivado e conferido**: o kit recalcula a lista a partir de `changes` e recusa a proposta se divergir. Os tipos são os do `ids-ledger.schema.json` (`universe`, `module`, `module-key`, `entity`, `source`, `claim`, `local`).
3. **`base.catalogHash`** vincula a proposta ao catálogo usado na preparação (D4).
4. **Sem hash dentro do arquivo.** O hash da proposta é calculado sobre o arquivo (D4) e registrado na aprovação; assim não há auto-referência.
5. **`duplication`** registra o resultado da consulta de cada entidade nova (D8). Não substitui a detecção do validador.
6. Campos desconhecidos são recusados (`additionalProperties: false`), como nos schemas do catálogo.

### D4. Hashes determinísticos

- **JSON canônico:** chaves de objeto em ordem lexicográfica por unidade de código, ordem de arrays preservada, sem espaços, UTF-8, `JSON.stringify` para strings, só números inteiros e finitos. Uma única função no kit.
- **`proposalHash`** = SHA-256 (hexadecimal minúsculo) do JSON canônico do conteúdo de `proposal.json` **inteiro**. Qualquer alteração, inclusive de ordem de array ou de texto, muda o hash.
- **`catalogHash`** = SHA-256 do JSON canônico do objeto devolvido por `loadTree(knowledge/)` (todos os `.json` fora de `schema/`, que é como o validador lê o catálogo). Independe de formatação e de fim de linha.

### D5. Invariantes de uma proposta

`proposal-validate` MUST recusar a proposta que violar qualquer um destes:

1. **Somente acrescenta.** Comparado com a base, o catálogo candidato só tem arquivos **novos** e itens **acrescentados** aos arquivos compartilhados (`universes.json`, `relations/catalog.json`, `sources.json`, `decisions/homonyms.json`, `ids-ledger.json`, arquivos de `vocab/`). Nenhum arquivo existente é alterado ou removido, e nenhum item existente é modificado. Editar ou aposentar o que já existe fica fora da v1.
2. **M01 intacto:** nenhum arquivo em `modules/m01-infra-global/` muda; os testes e o `extract:m01` continuam válidos.
3. **Ledger só acrescenta** os ids de `idsToIssue`, nenhum id aposentado volta, e nenhum id já emitido é reemitido.
4. A árvore candidata passa em `validateTree` com os ícones e diagramas do app (`loadPresentation`) **sem erros e sem pendências**.
5. Todo `claim` e `source` usado existe na proposta ou no catálogo; nenhuma evidência sem fonte.
6. `target.moduleKey` é livre (não existe no catálogo nem no ledger).

### D6. Aprovação humana

Requisitos (todos obrigatórios):

1. Preparar a proposta **não** altera `knowledge/`.
2. Validar a proposta **não** altera `knowledge/` (a validação trabalha em memória, D7).
3. A aprovação é um arquivo `proposals/<id>/approval.json`: `{ "proposalId", "proposalHash", "catalogHash", "approvedBy", "approvedOn", "statement" }`, em que `statement` é a frase literal da aprovação do Israel e `proposalHash` é o hash do D4.
4. **Qualquer alteração na proposta invalida a aprovação:** `proposal-apply` recalcula o hash e o compara ao do `approval.json`.
5. `proposal-apply` **recusa** sem `approval.json` válido (código 4).
6. `proposal-apply` **valida de novo** a árvore candidata antes de gravar (D4 e D5).
7. `proposal-apply` **recalcula o `catalogHash` atual** e recusa se for diferente de `approval.catalogHash` (base incompatível, código 3).
8. A aplicação é **transacional**: ou grava tudo, ou nada (D9).
9. O **ledger só muda dentro de uma aplicação aprovada**, na mesma transação que os arquivos. Nenhum outro comando escreve nele.
10. Os dados anteriores são preservados e recuperáveis (D9).

**`proposal-approve`** é o único comando que cria `approval.json`. Ele mostra o resumo (títulos, contagens, ids novos, entidades reutilizadas, pedidos de vocabulário, decisões de homônimos, hash) — o **mesmo** que `proposal-validate` mostra, com todos os campos da proposta, gerado do objeto que foi hasheado (`summary.mjs`); a decisão é tomada sobre o do `proposal-validate`, que não grava nada — e exige `--hash <proposalHash>` e `--statement "<texto>"`. Ele recusa se o hash não corresponder à proposta atual ou se a proposta não validar.

**Limite honesto da garantia.** O kit garante vínculo com o conteúdo exato, base inalterada, nova validação e atomicidade. Ele **não consegue provar** que quem executou `proposal-approve` é o Israel, porque um processo executado por um agente tem o mesmo acesso ao disco. A proteção contra o Curator contornar o mecanismo tem três camadas: (a) a instrução da Skill (parar depois de apresentar o hash, nunca chamar `proposal-approve` nem `proposal-apply`, nunca escrever em `knowledge/`); (b) o rastro no Git (`approval.json` e o diff de `knowledge/` são versionados e revisáveis); (c) **recomendada, a decidir pelo Israel (Decisão H2)**: regra de permissão do Claude Code em `.claude/settings.json` que exija confirmação interativa para os comandos `proposal-approve` e `proposal-apply`, de modo que o ato humano seja a confirmação do pedido de permissão.

### D7. Contrato do kit

Local: `tools/knowledge/src/ingest/` com uma única entrada de linha de comando, `node src/ingest/cli.mjs <comando> …`, para manter o pacote do validador (dependência única: `ajv`, sem acrescentar outras). Todos os comandos aceitam `--catalog <pasta>` (padrão `../../knowledge`), para testar na fixture fictícia sem tocar o catálogo real, e `--json` para saída estruturada e determinística (ordem estável, sem datas nem caminhos absolutos na saída de dados).

Códigos de saída comuns: **0** sucesso; **1** erro de conteúdo (proposta inválida, erros do validador); **2** pendências de decisão (como o validador); **3** base incompatível (`catalogHash` mudou) ou `knowledge/` com alterações não confirmadas no Git; **4** aprovação ausente, inválida ou vinculada a outro hash; **5** falha durante a aplicação, com restauração concluída; **64** uso incorreto.

| Comando | Entrada | Saída | Escreve? |
|---|---|---|---|
| `catalog-search` | termos (nome, alias ou sigla) ou `--batch arquivo.json`; `--kind`, `--universe` | para cada termo, candidatos com `class`, `id`, `name`, universo e módulos em que aparece (D8) | Não |
| `id-plan` | `--entity "ns:slug"`, `--source`, `--claim`, `--module-key` ou `--next-module-key`, `--universe` | para cada pedido: id livre ou conflito com o motivo (ledger, aposentado, arquivo, outra entrada da proposta) e alternativa sugerida | **Não** (nunca grava o ledger) |
| `proposal-validate` | `proposals/<id>/proposal.json` | erros e pendências do esquema da proposta, de D5 e do validador sobre a árvore candidata; `proposalHash`; `catalogHash` atual; se a base está desatualizada | **Não** |
| `proposal-approve` | proposta, `--hash`, `--statement`, `--by` | grava `approval.json` | Só `proposals/<id>/approval.json` |
| `proposal-apply` | proposta aprovada | resumo dos arquivos gravados e do ledger; o validador sobre o disco depois da gravação | `knowledge/` (único comando) |

`proposal-apply` MUST: (1) recusar com 3 se `git status --porcelain -- knowledge` não estiver vazio; (2) recusar com 4 sem aprovação válida; (3) recalcular e comparar `catalogHash`; (4) validar a árvore candidata (D5); (5) executar a gravação transacional (D9); (6) **não** fazer commit, push nem merge: o Israel revisa o `git diff` e versiona.

### D8. Busca e duplicação

A busca reutiliza `normalizeName`, `normalizeAcronym` e `isNearName` (`normalize.mjs`), exportando-as, sem reimplementar. Ela considera nome, aliases, siglas e `qualifier` das entidades existentes e das novas da mesma proposta. Cada candidato recebe **uma classe de evidência**, nunca um veredito:

| Classe | Critério | Tratamento |
|---|---|---|
| `identical-id` | mesmo id | Bloqueia: referenciar a entidade existente; não criar |
| `exact-name` | mesmo nome normalizado | Candidato forte: resolver |
| `alias` | alias de uma coincide com nome ou alias da outra | Candidato forte: resolver |
| `acronym` | mesma sigla normalizada | Candidato forte: resolver |
| `near-name` | `isNearName`, ou termo igual ao `qualifier` de uma entidade | Candidato fraco: registrar |

Como o `qualifier` conta: nome ou alias acompanhado do `qualifier` (nas duas ordens) vale como o próprio nome (`exact-name`) ou alias (`alias`). O `qualifier` sozinho é só `near-name`, porque várias entidades compartilham o mesmo contexto. `qualifier` diferente não dispensa a resolução: homônimas continuam candidatas fortes até serem registradas como `distinct`.

«Duplicação confirmada» é uma **conclusão do Curator ou do Israel**, registrada em `duplication[].resolution`: `reuse` (a entidade existente é referenciada e a nova **não** é criada), `distinct` (entidades diferentes, com `qualifier` e uma entrada em `homonymDecisions`) ou `not-applicable`. `proposal-validate` recusa candidato forte sem resolução, e o validador continua gerando `HOMONYM_PENDING` sobre a árvore candidata: a proposta só é aplicável sem pendências, isto é, com as decisões de homônimo incluídas e aprovadas junto com ela.

### D9. Aplicação transacional e recuperação

Pré-condição: `knowledge/` limpo no Git (D7). Procedimento de `proposal-apply`:

1. Montar o conjunto de arquivos a criar e os compartilhados a acrescentar, tudo em memória.
2. Copiar para `.kb/backup/<id>/` os compartilhados que serão alterados (nenhum arquivo é removido ou sobrescrito além deles).
3. Gravar cada arquivo novo e cada compartilhado em arquivo temporário na mesma pasta e renomear; o `ids-ledger.json` por último.
4. Rodar o validador sobre o disco. Se houver erro ou pendência, **restaurar** a partir do backup, remover os arquivos novos criados e terminar com código 5.
5. A confirmação `applied` no `manifest.json` é o último passo da transação. Qualquer exceção em 3, 4 ou nessa gravação segue o mesmo caminho de restauração; o manifesto passa a `rolled-back`, ou a `rollback-incomplete` se algo não pôde ser restaurado, ou permanece `in-progress` se ele próprio não puder ser gravado. `in-progress` significa **não confirmado** (inclusive após processo interrompido): conferir o `git status`.
6. Em caso de sucesso, manter o backup até o commit do Israel; a recuperação definitiva é o Git (`git restore` e remoção dos arquivos novos).

Não há apagamento, regravação de arquivo existente com conteúdo diferente do acréscimo, nem reutilização de id.

### D10. Vocabulário e evidências

- **Vocabulário.** Uma Skill MUST NOT usar valor que não esteja em `knowledge/vocab/` (kind, verbo, namespace, tipo de fonte, atributo). Para um valor novo, a proposta inclui `vocabularyRequests` com a entrada na forma do próprio arquivo de vocabulário, a justificativa e as entidades ou relações que a usam (pelo menos uma, na mesma proposta). O pedido é aplicado **na mesma transação** e **aparece destacado no resumo de aprovação** como mudança de vocabulário. `proposal-validate` recusa uso de valor fora do vocabulário sem pedido correspondente, e recusa pedido sem uso.
- **Não extensível por proposta:** os níveis de evidência (`official`, `primary`, `secondary`, `insufficient`, que são `enum` nos schemas), os estados `validation`/`presence` e os próprios schemas. Mudar isso é mudança de contrato, fora desta frente.
- **Ícones e diagramas** só podem ser os conhecidos pelo app (o validador os lê de `src/`); ampliar o conjunto é trabalho de interface.
- **Evidências.** O modelo existente é usado sem alterações. Uma afirmação `validated` continua exigindo apoio `official` ou `primary` sem contradição pendente (regra do validador). O Researcher MUST NOT elevar a qualidade de uma evidência para justificar `validated`; sem evidência forte, a afirmação fica `proposed` ou `review`. **Não está comprovado** que o modelo funcione bem com dados reais: o primeiro uso (Missão 133, fictício; Missão 135, real) é também o teste do modelo, e qualquer dificuldade vira registro, não ajuste silencioso do schema.

### D11. Compatibilidade com a arquitetura atual

- **Schemas existentes:** reaproveitados integralmente (D3); só o schema da proposta é novo, em `tools/knowledge/schema/`.
- **Validador:** usado como está (`loadTree`, `validateTree`, `loadPresentation`); a única mudança prevista é **exportar** funções já existentes de `normalize.mjs`, sem alterar o comportamento. Se a implementação mostrar que o validador precisa mudar, a Missão 132 para e volta para aprovação.
- **`src/` e A3.5.1b:** sem alteração. A interface só passa a exibir um módulo novo depois da Missão 134.
- **Dependências:** nenhuma nova em `tools/knowledge/` (usa `node:fs`, `node:crypto`, `node:child_process` para o Git e o `ajv` já presente).

## Sequência de implementação e critérios de conclusão

| Missão | Entrega | Conclusão verificável |
|---|---|---|
| **132** | Kit (`catalog-search`, `id-plan`, `proposal-validate`, `proposal-approve`, `proposal-apply`), `proposal.schema.json`, testes sobre a fixture fictícia, delta de spec `ingestao-conhecimento` | `npm test` verde com casos de recusa para cada requisito de D6 (sem aprovação, hash alterado, base alterada, falha no meio da aplicação com restauração comprovada, ledger intacto na falha, M01 intacto) e de D8 (as quatro classes); uma proposta fictícia aprovada gera catálogo que o validador aceita com saída 0; `knowledge/` real sem diferença |
| **133** | Skills `nexlabs-curator` e `nexlabs-researcher` e ensaio sobre a fixture fictícia | Ensaio documentado: material fictício → pacote de pesquisa → proposta → validação → aprovação → aplicação, tudo em cópia da fixture; as Skills param no hash; nada gravado no `knowledge/` real |
| **134** | Navegação multi-módulo mínima e verificação do progresso v2 sem `legacyId` (frente de interface; parte da base da A3.5, conforme o roadmap) | Módulo fictício exibido e estudável; M01 idêntico ao baseline; progresso por módulo sem chave antiga |
| **135** | Piloto real ponta a ponta | Material real → proposta → aprovação do Israel → aplicação → módulo na interface → estudo e progresso; `npm run validate` com saída 0; diff de `knowledge/` limitado ao módulo novo |
| **136** | Planejamento do Universo Fiscal, **condicionado à avaliação do piloto** | Documento de planejamento aprovado; nada fiscal criado antes |

## Decisões que dependem do Israel

- **H1.** Local das propostas: `proposals/` na raiz (recomendado) ou outro.
- **H2.** Exigir confirmação interativa de permissão para `proposal-approve` e `proposal-apply` em `.claude/settings.json` (recomendado).
- **H3.** Forma da aprovação: `--statement` com a frase literal (recomendado) ou outra.
- **H4.** Aceitar a regra «somente acrescenta» (D5) como limite da v1, deixando edição de entidades e módulos existentes para uma versão posterior.
- **H5.** Primeiro material do piloto (Missão 135) e o universo de destino.
- **H6.** Criar o delta de spec `ingestao-conhecimento` na Missão 132 (recomendado) ou já agora.
