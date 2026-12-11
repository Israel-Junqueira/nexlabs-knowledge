# Design

## Context

Desenho aprovado em 2026-11-26 (documento da A3, revisão 3). A A3.1 entrega a base sobre a qual a A3.2 vai extrair o M01: se o contrato e o validador estiverem certos, os dados do M01 entram já verificados.

## Goals / Non-Goals

**Goals:**
- Um contrato verificável para cada tipo de arquivo do catálogo.
- Um validador que recusa o que é inequivocamente errado e transforma semelhanças em decisões registradas, sem bloquear conceitos distintos.
- Testes que provem as duas coisas: cada regra recusa o caso errado e não recusa o caso legítimo.

**Non-Goals:**
- Migrar dados do M01, criar universos reais ou alterar o app.
- Exibir dimensões, afirmações ou evidências na interface.

## Decisions

- **JSON + JSON Schema 2020-12, validado com `ajv` 8.20.0 (D1).** Contratos em `knowledge/schema/`, um por tipo de arquivo, com definições comuns em `common.schema.json`. O `ajv` roda em modo estrito (exceto `strictRequired`, que não aceita `required` dentro de `if/then`).
- **Validador fora do app.** `tools/knowledge/` tem `package.json` e lockfile próprios, como `tests/`. Assim o `package.json` do app e o build não mudam. O `.gitignore` atual (`node_modules/`) já cobre a nova pasta.
- **Duas camadas de regra.** Primeiro o contrato de cada arquivo; só sem erro de contrato rodam as regras entre arquivos (referências, hierarquia, dimensões, ids, homônimos). Isso evita erros em cascata sobre dados malformados.
- **Registro de ids (`ids-ledger.json`) para D7.** A regra "nunca reutilizar" não pode ser verificada só olhando o estado atual. O registro lista tudo o que já foi emitido e o que foi aposentado; o validador exige que todo id em uso esteja registrado, que id emitido e ausente esteja aposentado e que id aposentado não volte. Relações não entram no registro: o id delas é a própria tripla `origem>verbo>destino`, então recriá-la significa a mesma relação.
- **Ids locais `<chave>/<slug>` (D7).** Únicos somando estruturas e tópicos, prefixados pela chave do módulo e só referenciáveis de dentro dele.
- **`nx` com tipos declarados (D4).** `nx:<tipo>/<slug>`, com os tipos permitidos em `vocab/namespaces.json` (`universe`, `module`, `trail`, `lab`). Entidade com namespace de finalidade `nexlabs` é recusada.
- **Evidência separada da afirmação e da fonte (D8).** A qualidade fica na evidência; o tipo, na fonte; o validador nunca deduz um do outro. Fonte `lab-record` exige `conditions` na evidência.
- **Validação (D9).** `validated` exige evidência de apoio `official` ou `primary` e nenhuma evidência contrária sem `resolution`. Objeto `validated` sem afirmações é recusado. `evolved-from` exige afirmação `validated` com `lineage` explícito igual às pontas da relação e evidência `official` ou `primary` de fonte `historical-record`.
- **Homônimos.** Erro só para duas entidades no mesmo namespace com mesmo nome e mesmo qualificador (indistinguíveis na tela). Nome ou alias igual, sigla compartilhada e nomes muito parecidos (distância de edição 1 para nomes de 4 a 7 letras, até 2 a partir de 8) viram pendência até haver decisão `distinct` ou `same`. A normalização tira acentos, pontuação e os prefixos "AWS" e "Amazon".
- **Ícones e diagramas checados contra o app.** O validador lê (sem alterar) `src/assets/aws`, `src/icons/index.tsx` e `src/diagrams/index.tsx`. Um teste prova que todos os ícones e os 20 diagramas usados hoje pelo M01 seriam aceitos.
- **Fixture fictícia fora da AWS.** `tools/knowledge/test/fixtures/base` (cozinha, namespace `demo`) exercita todos os contratos e prova que o modelo não depende da AWS. Nunca é publicada.

## Decisions (A3.2, aprovadas em 2026-11-26)

- **Classificação dos 95 nós** (documento https://claude.ai/artifact/5Whs2hkk1AsnJYciXFWiGg, revisão 2): 65 entidades, 24 tópicos, 6 estruturas; 6 universos; 5 sketches; decisões E1 a E9.
- **E1: `nodeKind` e `legacyId`.** Preservam o tipo visual de cada nó e o id antigo do módulo. `root` e `group` continuam só em `structure[].kind`.
- **E9a: o módulo declara as arestas que exibe.** Sem isso, o M01 mudaria quando outro módulo criasse relações entre entidades dele, e não haveria como corrigir a semântica no catálogo sem mudar o desenho. `represents` é só mapeamento; `presentationIssue` registra as 10 arestas com apresentação legada imprecisa (#13 a #19, #22, #28, #29) para correção visual futura.
- **#13 representa só `uses` a rede global.** A explicação da aresta cita o endpoint como destino, mas a aresta liga o Global Accelerator à rede global; o encaminhamento ao endpoint fica só no catálogo.
- **E9b: `relatedEntities`** liga `edge-cache` a `concept:cache-na-borda` sem aresta nova.
- **E9c: `serves-as` e `points-to`** corrigem #14/#15 (tipos de endpoint) e #16/#17/#19 (resolução DNS por Alias).
- **Extração por script determinístico** (`tools/knowledge/migration/extract-m01.mjs`) a partir de `m01-classification.json`, lendo o M01 atual só para leitura; o teste de completude compara campo a campo com o M01.

## Decisions (A3.3, aprovadas em 2026-11-26)

- **P1: adaptador em `src/knowledge/adapter.ts`**, função pura e genérica, ainda não importada pelo app. Fica em `src/` para o `tsc` do build conferir os tipos desde já; o hash do build prova que nada muda no app.
- **P2: fotografia fixa** do `KnowledgeModule` atual, gerada do código antigo, com SHA-256 registrado. É a referência que sobrevive à remoção do código antigo na A3.4. Os testes só a leem; regenerar exige `--force`.
- **P3: comparação.** Só `undefined` é tratado como ausência (o transporte em JSON entre processos já o remove); `null` não é convertido, a ordem dos arrays é preservada e `flow` é comparado como está. O adaptador grava `flow: false` quando a aresta não declara `flow`, como o código antigo fazia.
- **Execução do TypeScript nos testes**: o adaptador roda num processo separado (`test/adapt-cli.mjs`), com `--experimental-strip-types` só no Node 22, e é importado por `pathToFileURL` (lição do Windows na A3.2).
- **Sketch que aparece num módulo** precisa de `display.icon` e `display.summary`, porque sketch não tem ícone nem resumo próprios; o adaptador recusa a aparição sem eles. No M01 nenhum sketch aparece. Decisão consolidada e estendida ao validador na tarefa 3.8 (seção seguinte).

## Decisions (tarefa 3.8, aprovadas pelo Israel em 2026-11-28)

- **Regra da aparição de sketch é do catálogo, não só do adaptador.** Uma entidade `sketch` pode aparecer num módulo somente com `display.icon` e `display.summary` na própria aparição; o validador recusa campo ausente, nulo, vazio ou só com espaços — ausência e resumo só com espaços pelo código `SKETCH_APPEARANCE_DISPLAY_MISSING`; nulo, vazio e ícone só com espaços pelo contrato, como `SCHEMA` (ver "Nulo e vazio pelo contrato"). Justificativa: na conferência da A3.3, a fixture `d01` passava como VÁLIDA no validador e era recusada pelo adaptador; o validador é a porta de entrada do catálogo e não pode aceitar dado que a interface não consegue montar.
- **Na própria aparição, mesmo que a entidade tenha ícone ou resumo.** O ícone e o resumo de um sketch dependem do contexto do módulo em que ele é citado; exigir na aparição torna a regra explícita e independente do que a entidade tiver.
- **Mesmo critério de aceitação no validador e no adaptador** (orientação do Israel em 2026-11-28: "não queremos que os dois componentes tenham critérios diferentes de aceitação"). A verificação do adaptador aprovado mostrou que ele recusava a ausência, mas aceitava texto só com espaços, string vazia e ícone/resumo vindos da entidade do sketch. Ajuste mínimo em `src/knowledge/adapter.ts`: lê `presence` da entidade e, **só para `sketch`**, exige `display.icon` e `display.summary` com conteúdo real, sem cair na entidade. Para entidades `active` a expressão é a mesma de antes (`display` ou catálogo), por isso a montagem do M01 e a fotografia de referência não mudam; as mensagens de erro (`sem ícone` / `sem resumo`) são as mesmas. SHA-256 do adaptador: `84a2c39d…f508` (A3.3) → `dd88e4b8…b6f7`.
- **Escopo do critério único.** A equivalência entre validador e adaptador cobre a obrigatoriedade e o conteúdo real de `display.icon` e `display.summary` nas aparições de entidades `sketch`: ausente, nulo, vazio ou só com espaços é recusado pelos dois. As demais validações (padrão da chave do ícone, ícone existente no app, tipos e o restante do contrato) continuam só no validador; o adaptador não duplica a validação do catálogo.
- **Sem nova obrigatoriedade global.** A regra depende da presença da entidade referenciada, que fica em outro arquivo; por isso é uma regra semântica do validador e não uma exigência do schema. Aparições de entidades `active` continuam podendo omitir `display.icon` e `display.summary`.
- **Nulo e vazio pelo contrato.** `display.icon` e `display.summary` já são `string` com `minLength: 1` no schema, e `display.icon` segue o padrão de chave de ícone; nulo, vazio e ícone só com espaços são recusados como `SCHEMA`, porque o validador interrompe antes das regras semânticas quando há erro de contrato. A regra nova cobre ausência e resumo só com espaços. O schema não foi alterado.
- **Fixture `d01` completa (opção A).** A aparição de `concept:levain` traz `display.icon` e `display.summary`, então a fixture continua válida e demonstra a generalidade do adaptador sem montagem em memória; os testes de recusa removem os campos só em cópias em memória.

## Decisions (A3.4, especificadas em 2026-12-09)

A especificação completa, com critérios C1–C10 e a revisão arquitetural final, está em `docs/a3/a3-4-plano.md`. O plano anterior da A3.4 se perdeu com o ambiente local e não estava no GitHub; estas decisões foram reescritas a partir do que está versionado e de medições feitas em 2026-12-09. **Nada está implementado; a 4.1a ainda não está autorizada.** *(Estado em 2026-12-09, antes da autorização.)* **Estado atual (2026-12-10):** 4.1a implementada e verificada no Windows, sem commit; aberta até a avaliação formal do Israel; 4.1b bloqueada. **Aprovação formal (2026-12-10):** 4.1a aprovada pelo Israel, verificada no Windows, com o Linux dispensado e as limitações aceitas registradas no `tasks.md` (4.1a-av); a 4.1b não está autorizada. **Atualização de 2026-12-11:**
- a 4.1b foi autorizada, implementada nas subtarefas 4.1b.1 a 4.1b.6 e aprovada formalmente;
- a avaliação final da A3.4 (4.1b-av) foi favorável e aprovada pelo Israel em 2026-12-11;
- a integração na `main` depende de autorização separada. *Atualização de 2026-12-11: A3.4 integrada na `main` em 2026-12-11 por fast-forward de `d896c7c` para `56fe433` (oitavo ponto de restauração), com autorização expressa do Israel, e publicada no GitHub; a branch `integracao/a3-4` e os oito pontos de restauração foram mantidos.*

- **A4-D1 (aprovada pelo Israel em 2026-12-09): carregador em duas partes, só com dados de runtime.**
  - `src/knowledge/catalog-core.ts`: função pura `toCatalog`, com chaves no formato de `tools/knowledge/src/load.mjs`.
  - `src/knowledge/catalog.ts`: só o `import.meta.glob` eager, com **lista permitida**: `modules/**`, `entities/**` e `relations/catalog.json`.
  - Ficam no repositório, **fora do pacote**: `ids-ledger.json`, `sources.json`, `claims/`, `decisions/`, `universes.json`, `vocab/` e `schema/`.
  - Nenhum nome de domínio ou de módulo nos dois arquivos; nenhuma biblioteca nova.
- **A4-D2 (aprovação final com a autorização da 4.1a; aprovada pelo Israel em 2026-12-09): `registry.ts` muda só a origem**, `adaptModule(catalog, 'm01')`. A interface pública continua igual e nenhum componente muda. `'m01'` fica só no `registry.ts`, como configuração do app.
- **A4-D3 (aprovação final com a autorização da 4.1a; aprovada pelo Israel em 2026-12-09): dado inconsistente falha alto**, sem validação em tempo de execução.
- **A4-D4 (aprovada em 2026-12-09): adaptador (`dd88e4b8…b6f7`) e fotografia (`cb796078…694e`) não mudam na A3.4.** O comentário desatualizado do adaptador só é avaliado na 4.1b.
- **A4-D5 (aprovada em 2026-12-09): duas fases.** 4.1a com o legado presente; 4.1b só depois da avaliação formal da 4.1a.
- **A4-D6 (aprovada em 2026-12-09): comparação independente em três camadas**, com a fotografia como mecanismo independente.
  - Caminho do runtime = fotografia = código antigo, e lista permitida = catálogo inteiro.
  - Interações e capturas na mesma máquina, contra o build publicado e contra o build de `d896c7c`.
  - Build reproduzível.
- **A4-D7 (aprovação final com a autorização da 4.1a; aprovada pelo Israel em 2026-12-09): o SHA-256 `400298c9…` deixa de ser critério de preservação.** Os critérios C1–C10 o substituem e o novo SHA-256 é registrado.
- **A4-D8 (aprovada em 2026-12-09): limite do pacote de +100 KB bruto e +15 KB gzip** sobre a linha de base (884.165 bytes / 270.824 gzip nível 9).
- **A4-D9 (aprovada em 2026-12-09): nenhum leitor do M01 antigo é simplesmente excluído e nenhuma cobertura importante se perde.** A revisão final limita os testes de fidelidade da migração aos artefatos do M01, para não bloquear outros universos; esse ajuste aguardava confirmação e foi aprovado pelo Israel em 2026-12-09; será aplicado na 4.1b.
- **A4-D10 (aprovação final com a autorização da 4.1a; aprovada pelo Israel em 2026-12-09): os ids exibidos do M01 continuam as chaves antigas.** Links e progresso v1 seguem iguais.
- **Referência da migração × conhecimento vivo (princípio aprovado em 2026-12-09):**
  - A fotografia congela a referência da migração, não o conhecimento do M01.
  - Alterações intencionais, inclusive propostas pela Skill Curator, terão um procedimento próprio de atualização da referência e dos testes, especificado fora da A3.4.
- **Validação:** testes automatizados, validação do catálogo, build e reprodutibilidade em Windows e Linux; comparação visual sempre na mesma máquina.
  - **Revisão de 2026-12-10 (decisão do Israel): validação Linux dispensada na A3.4.**
    - C1, C2, C6, C7 e C9 foram verificados no Windows com Node 24.20.0. C1, C2, C7 e C9 também com Node 22.23.5 portátil. **C6 não foi executado com Node 22.23.5.** **Nenhum deles foi executado nem aprovado no Linux.**
    - A dispensa **não** é aprovação de compatibilidade entre sistemas operacionais.
    - A exigência volta antes de qualquer build oficial ou verificação feita em Linux (por exemplo, GitHub Actions, D5).
    - Riscos residuais e condições em `docs/a3/a3-4-plano.md`, seção 16.
- **Entradas do build (revisão de 2026-12-10):**
  - Desde a A3.4, os arquivos `.json` de `knowledge/modules/` e `knowledge/entities/` e o arquivo `knowledge/relations/catalog.json` são entradas legítimas do build.
  - Na spec `m01-referencia-visual`, o requisito "Build reproduzível do app" passa a remeter ao novo requisito "Entradas do build do app", que lista as entradas de forma fechada; delta em `specs/m01-referencia-visual/spec.md`.
  - Os demais arquivos de `knowledge/`, a documentação, as specs, os testes e as ferramentas continuam sem poder alterar o resultado. O Tailwind só lê `src/` e `index.html` (`src/index.css`).
- **Dependência registrada, sem antecipação:** a A3.5 (progresso por módulo, D10) é obrigatória antes de qualquer segundo módulo aparecer na aplicação. A A3.4 não toca no progresso.
- **Fora da A3.4:** navegação multiuniverso, estilo para verbo desconhecido, rótulos AWS fixos, ícones genéricos, modelo de domínio e Skills. A direção preliminar "Domínio → Áreas de conhecimento → Módulos → Entidades, relações e conteúdos" fica registrada no plano como **não aprovada**.

## Decisions (4.1b, aprovadas pelo Israel em 2026-12-10 para o planejamento)

O plano definitivo da 4.1b está em `docs/a3/a3-4-plano.md`, seção 17. A implementação depende de autorização específica. *(Atualização de 2026-12-11: autorizada, implementada e aprovada; ver `tasks.md`, 4.1b.)*

- **B-D1: ponto de restauração.** Commit local `13e2e92` da 4.1a aprovada, na `integracao/a3-4`, sem push nem merge. **Correção de 2026-12-10:** há um segundo ponto, um commit local só com os documentos de planejamento corrigidos, filho direto de `13e2e92`. Toda restauração da 4.1b parte dele, e documentos nunca voltam a versões anteriores (plano, seção 17.7).
- **B-D2: `extract:m01` só verifica.** Lê a fotografia e reproduz a extração em memória. Exige igualdade byte a byte nos arquivos do módulo M01 e inclusão nos arquivos de entidade e nos compartilhados. **Regra definitiva (correção de 2026-12-10; plano, seção 17.9):**
  - os 100 arquivos do módulo são comparados byte a byte, sem arquivo a mais nem a menos e sem nenhuma normalização, inclusive de fim de linha (decisão do Israel em 2026-12-10, auditoria da 4.1b.2);
  - os 70 arquivos de entidade (65 `active` e 5 `sketch`) pertencem ao catálogo global e seguem a inclusão: mesmo caminho, ocorrência única, campos gerados iguais e listas por inclusão;
  - as listas são casadas por `id`, sem exigência de ordem, detectando ausência, duplicação e alteração;
  - exceções sem `id`: o par sem ordem em `decisions/homonyms.json` (a chave que o validador já usa) e o conteúdo canônico do item em `mentionedIn`. Não grava em `knowledge/`. Isso substitui, para a 4.1b, o destino "continua reproduzindo a extração da A3.2" do plano (seção 7): a gravação apagaria outros módulos.
- **B-D3: `snapshot-m01.mjs` e `snapshot:m01` removidos**; a fotografia continua congelada (`cb796078…694e`).
- **B-D4: comentário do adaptador corrigido**, só documental. Revisa a A4-D4 apenas nesse ponto: a lógica e a fotografia não mudam, e o novo SHA-256 do adaptador será registrado. *Registrado na 4.1b.5 (2026-12-10): `302cce87…64d6`.*
- **B-D5: três comparações diretas com o legado aposentadas** (duas no `adapter.test.mjs`, uma no `catalog.test.mjs`). As demais asserções sobre o M01 continuam contra a fotografia, com as provas inversas P1 e P2.
- **B-D6: documentação antes da implementação.**
- **Deltas da spec `catalogo-conhecimento` (2026-12-10):** descrevem o estado depois da 4.1b. Até a implementação, o código antigo continua presente e os testes atuais continuam valendo. *Atualização de 2026-12-11: implementados; o código antigo foi removido na 4.1b.4, e os deltas descrevem o estado atual.*
- **Correções do planejamento (2026-12-10):** busca B1 ampliada (READMEs, `src/content/<módulo>/`, `src/content/redes/`); cenário "Nada validado" restrito ao que a migração do M01 produziu; 4.1b.5 limitada ao comentário do adaptador; previsão de testes revista para cerca de 201, só como previsão. Registro completo em `docs/a3/a3-4-plano.md`, seção 17.10.

## Decisions (A3.5, especificadas em 2026-12-11; em avaliação)

Especificação completa em `docs/a3/a3-5-plano.md` e no delta da spec `progresso`. **Nada está implementado, e a implementação não está autorizada.** As propostas P1–P15 e os critérios R1–R16 aguardam aprovação formal (tarefa 5.0).

**Regras anteriores trazidas para o repositório.** A regra D10 e o procedimento de migração foram aprovados no documento da A3 (https://claude.ai/artifact/QrpXRrwY3ZPbrpXgmFHtg2) e ficam no plano, no início.

**Decisões do Israel (2026-12-11):**
- **Q1:** criar e testar o resumo global derivado, sem exibi-lo na interface na A3.5.
- **Q2:** chaves sem correspondência deixam de ser contadas e ficam preservadas em `unmapped`.
- **Q3:** alterações feitas na v1 por um build antigo são incorporadas. Em conflito, nada é sobrescrito ou descartado em silêncio: mantém-se a v2 e registram-se o conflito e os dados da v1.
- **Q4:** o app novo não grava na v1; a v2 é a fonte de escrita.
- **Requisitos acrescentados:** segurança contra interrupções; preservação de dados corrompidos em formato bruto; conflitos rastreáveis e recuperáveis.

**Propostas principais, em avaliação:**
- **Armazenamento:** envelope versionado em `nexlabs.progress.v2`, com `entries` (`sujeito@módulo`) e listas que só recebem itens: `unmapped`, `quarantine`, `conflicts` e `incorporated`. Cópia única da v1 em `nexlabs.progress.v2.backup-v1`; uma v2 ilegível vai para `nexlabs.progress.v2.corrupt.<data>`.
- **Gravação segura:** backup da v1, cálculo puro, validação, gravação em estado `written` e só depois `complete`. Nova tentativa automática depois de uma interrupção.
- **Alterações na v1:** detectadas pelo texto da última sincronização e incorporadas por comparação em três vias (base, v1, v2).
- **Interface:** com a mesma forma para os componentes, por uma camada de tradução entre id exibido e sujeito. Adaptador, fotografia e catálogo sem mudança.
- **Código:** funções puras em `src/progress/`, sem dependência nova e sem nome de domínio.

## Risks / Trade-offs

- [Leitura dos ícones e diagramas por expressão regular no código do app] → Coberta por teste que compara com tudo o que o M01 usa hoje; se o formato de `src/icons/index.tsx` mudar, o teste falha.
- [O registro de ids só vale se for mantido junto com os dados] → O validador recusa qualquer id em uso fora do registro, então esquecer de registrar não passa despercebido. A garantia contra apagar uma linha do registro virá com a verificação no GitHub Actions (D5, depois da A3).
- [Nomes parecidos geram pendências que exigem decisão] → É intencional (C10 da proposta); a decisão fica registrada e não precisa ser repetida.
