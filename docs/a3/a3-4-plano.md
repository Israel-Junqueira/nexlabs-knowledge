# A3.4 — Plano: interface usando o catálogo (especificação)

Data: 2026-12-09 · Mudança OpenSpec: `2026-11-26-a3-catalogo-e-modelo-de-dados` (seção 4 do `tasks.md`).

**Situação:**
- Especificação revisada depois das decisões do Israel em 2026-12-09: limite do pacote, conteúdo do carregador, destinos dos leitores do legado, ambientes de validação e comentário do adaptador.
- **A implementação da 4.1a ainda não está autorizada.** Nada aqui está implementado. *(Estado em 2026-12-09, antes da autorização.)*
- **Estado atual (revisão de 2026-12-10):** a 4.1a foi autorizada e implementada em 2026-12-09, sem commit, e verificada no Windows. A validação Linux foi dispensada (seção 16). **A 4.1a fica aberta até a avaliação formal do Israel (4.1a-av).** A 4.1b continua bloqueada (seção 11).
- **Aprovação formal (2026-12-10):** a 4.1a foi aprovada formalmente pelo Israel, verificada no Windows, com o Linux dispensado. Limitações aceitas: Linux sem execução nem aprovação; C6 só com Node 24.20.0; riscos residuais da seção 16; validação Linux obrigatória antes de builds oficiais ou CI nesse sistema. **A 4.1b não está autorizada** (seção 11).
- **Planejamento da 4.1b (2026-12-10):** ponto de restauração criado (commit local `13e2e92` da 4.1a aprovada, sem push); as seis decisões do Israel e o plano definitivo estão na seção 17. **A implementação da 4.1b não está autorizada.** **Correções finais (2026-12-10):** retorno com dois pontos de restauração (17.7), busca B1 ampliada, regras de comparação definitivas (17.9) e registro das correções (17.10). O segundo ponto de restauração é um commit local só com os documentos de planejamento.
- **Atualização de 2026-12-11 (encerramento técnico):**
  - a 4.1b foi autorizada e implementada nas subtarefas 4.1b.1 a 4.1b.6, todas aprovadas formalmente;
  - a avaliação final da A3.4 (4.1b-av) foi favorável e aprovada pelo Israel em 2026-12-11;
  - as menções acima a "não autorizada" e "bloqueada" valem para as datas em que foram escritas;
  - **a integração na `main` depende de autorização expressa e separada.** *Atualização de 2026-12-11: A3.4 integrada na `main` em 2026-12-11 por fast-forward de `d896c7c` para `56fe433` (oitavo ponto de restauração), com autorização expressa do Israel, e publicada no GitHub; a branch `integracao/a3-4` e os oito pontos de restauração foram mantidos.*

Este documento substitui o plano anterior da A3.4, que se perdeu com o ambiente local em dezembro de 2026 e nunca foi enviado ao GitHub. Ele foi reescrito a partir do que está versionado e do que foi medido em 2026-12-09. As ideias que vieram só de registros de conversa entraram como proposta nova e foram decididas agora, não herdadas.

## 1. Objetivo

Fazer a aplicação ler o M01 do catálogo canônico (`knowledge/`) por meio do adaptador da A3.3, sem mudar nada do que a pessoa vê ou faz, e depois remover o conteúdo antigo em `src/content/aws-global-infra/`.

## 2. Ponto de partida

| Item | Situação | Origem |
| --- | --- | --- |
| Adaptador `src/knowledge/adapter.ts` (SHA-256 `dd88e4b8e51e78f2230500c0437a48830ddb25e6e39fa19460d7d1fec6c5b6f7`), função pura, não importada pelo app | Implementado na A3.3 | `main` @ `d896c7c` |
| Fotografia de referência `tools/knowledge/test/golden/m01-knowledge-module.json` (SHA-256 `cb7960789a9ea21c679ec795eeb8c4ed56283b751899ab97456cbb913a7b694e`) | Implementada na A3.3 | `main` |
| `npm test` 180/180; `npm run validate` 181 JSON, VÁLIDO | Reexecutados em 2026-12-09 (Windows 11, Node v24.20.0) | Etapa 0 da retomada |
| Build `400298c9c7c4a73408718a79b22b6788afe094f1f6705e9b067236b07bf326a2`, reproduzível; interações 20/20; publicado × candidato 0,0059% | Reexecutados em 2026-12-09 | Etapa 0 da retomada |
| Tarefa 4.1 e pré-condições (a)–(f) | Versionada | `tasks.md` |
| P2: "a fotografia é a referência que sobrevive à remoção do código antigo na A3.4" | Versionada | `design.md` |
| `catalog.ts`, `import.meta.glob` eager, `adaptModule(catalog, 'm01')`, `registry.ts` na fonte canônica, migração dos testes, remoção do legado só depois da equivalência | Vinha só de registros de conversa; **decidido agora nas seções 4 a 7** | Decisões de 2026-12-09 |

## 3. Fora do escopo da A3.4

- **Progresso** (A3.5). A A3.4 não toca em `nexlabs.progress.v1`; o M01 continua exibindo as chaves antigas.
- **Mais de um módulo na interface** (frente multiuniverso). **A A3.5 é obrigatória antes de qualquer segundo módulo aparecer na aplicação** (seção 10).
- **Correções para outros domínios** (frente multiuniverso): estilo para verbo desconhecido, regra do validador para verbos exibíveis, rótulos AWS fixos, ícones genéricos, lista de módulos vinda do catálogo.
- **Modelo de domínio** (seção 12), **Skills Curator e Researcher** e o **procedimento de atualização da referência** (seção 8, que só define o princípio).
- Qualquer mudança em schemas, vocabulários, dados de `knowledge/`, no adaptador ou na fotografia.

## 4. Decisões

| Id | Decisão | Status |
| --- | --- | --- |
| A4-D1 | **Carregador em duas partes, só com dados de runtime.** `src/knowledge/catalog-core.ts`: função pura `toCatalog(glob, prefix)` que devolve `{ 'caminho/relativo.json': valor }`, com chaves no formato de `tools/knowledge/src/load.mjs` (relativas a `knowledge/`, separador `/`). Sintaxe TypeScript apagável, sem dependência além dos tipos. `src/knowledge/catalog.ts`: só o `import.meta.glob` eager (`import: 'default'`) com **lista permitida** — `knowledge/modules/**/*.json`, `knowledge/entities/**/*.json` e `knowledge/relations/catalog.json`, exatamente o que `adaptModule` lê. Ficam fora do pacote, e continuam no repositório: `ids-ledger.json`, `sources.json`, `claims/`, `decisions/`, `universes.json`, `vocab/` e `schema/`. Nenhum dos dois arquivos contém nome de domínio ou de módulo. | **Aprovada pelo Israel (2026-12-09)**, com a lista permitida |
| A4-D2 | **`registry.ts` muda só a origem**: `adaptModule(catalog, 'm01')`. A interface pública do registro (`modules`, `activeModule`, `buildIndex`, `KIndex`, `index`) continua igual; nenhum componente muda. A chave `'m01'` fica só no `registry.ts`, como configuração do app; a frente multiuniverso vai trocá-la pela lista de módulos do catálogo. | Proposta revisada, sem objeção; **aprovação final com a autorização da 4.1a** → **Aprovada pelo Israel em 2026-12-09.** |
| A4-D3 | **Dado inconsistente falha alto**: `AdapterError` no carregamento impede montar um M01 parcial. Sem validação em tempo de execução (o `ajv` fica fora do pacote); a garantia vem de `npm run validate` e dos testes. | Idem → **Aprovada pelo Israel em 2026-12-09.** |
| A4-D4 | **Adaptador e fotografia não mudam na A3.4.** SHA-256 `dd88e4b8…b6f7` e `cb796078…694e` iguais antes e depois da 4.1a. O comentário desatualizado do adaptador ("ainda não é usado pelo app") **não é corrigido na 4.1a**; a correção é avaliada na 4.1b, com o novo hash documentado. | **Aprovada pelo Israel (2026-12-09)** |
| A4-D5 | **Duas fases.** 4.1a: catálogo ligado ao app, legado ainda no repositório (fora do pacote, porque nada o importa). 4.1b: só depois da avaliação formal da 4.1a. | **Aprovada pelo Israel (2026-12-09)** |
| A4-D6 | **Comparação independente em três camadas na 4.1a.** (1) Dados pelo caminho do runtime: `toCatalog` sobre os arquivos do disco, com o mesmo formato de chaves e a mesma lista permitida do Vite, seguido de `adaptModule(…, 'm01')`, comparado com `deepStrictEqual` à fotografia **e** à saída de `read-legacy.mjs`. Também confirma que o resultado com a lista permitida é igual ao resultado com o catálogo inteiro (prova de que os arquivos excluídos não são necessários). (2) Ponta a ponta: interações e capturas do candidato, na mesma máquina, contra o build publicado e contra o build de `d896c7c`. (3) Build reproduzível. | **Aprovada pelo Israel (2026-12-09)** (fotografia como mecanismo de comparação independente) |
| A4-D7 | **O SHA-256 `400298c9…` deixa de ser critério de preservação**; os critérios C1–C10 o substituem e o novo SHA-256 é registrado. | Aprovada implicitamente nos critérios do Israel (novo SHA-256 registrado); **confirmação final com a autorização da 4.1a** → **Aprovada pelo Israel em 2026-12-09.** |
| A4-D8 | **Tamanho do pacote**: limite de **+100 KB bruto** e **+15 KB gzip** sobre a linha de base, medidos com o método da seção 9. Se passar, a 4.1a para e volta para decisão. | **Aprovada pelo Israel (2026-12-09)** |
| A4-D9 | **Nenhum leitor do M01 antigo é simplesmente excluído**; cada um tem destino na seção 7, **sem perda de cobertura importante**. Os testes de fidelidade da migração passam a cobrir **só os artefatos do M01**, para não bloquear outros universos (revisão final, seção 7). | **Aprovada pelo Israel (2026-12-09)**, com o ajuste de escopo da revisão final para confirmar → ajuste de escopo confirmado pelo Israel em 2026-12-09; aplicação na 4.1b. |
| A4-D10 | **Ids exibidos do M01 continuam as chaves antigas** (via `legacy-ids.json`); o id do módulo continua `aws-global-infra`. Links `#cloudfront` e progresso v1 seguem iguais. | Proposta revisada, sem objeção; **aprovação final com a autorização da 4.1a** → **Aprovada pelo Israel em 2026-12-09.** |

## 5. Revisão arquitetural final (2026-12-09)

| Aspecto | Conclusão |
| --- | --- |
| Independência do catálogo em relação à AWS e ao M01 | Carregador e adaptador sem nomes de domínio ou de módulo (o C10 exige essa verificação). A única referência ao M01 no runtime é `'m01'` no `registry.ts`, que é configuração do app. |
| Dependências desnecessárias no carregador | Nenhuma biblioteca nova. `catalog-core.ts` é TypeScript apagável e puro. A lista permitida deixa de fora os 10 arquivos que o runtime não usa (seção 9). |
| Fotografia e equivalência do M01 | Fotografia e adaptador com SHA-256 fixos durante a A3.4; equivalência em três camadas (A4-D6). |
| Evolução futura dos módulos e conteúdos | **Corrigido nesta revisão:** o teste de determinismo de `m01.test.mjs` compara hoje o catálogo **inteiro** com a extração do M01, e as contagens são globais (65 entidades ativas, 5 sketches, 24 relações). Migrado sem ajuste, ele quebraria com qualquer universo, entidade ou relação nova, mesmo sem tocar no M01. A seção 7 limita esses testes aos artefatos do M01, e a seção 8 separa referência da migração de conhecimento vivo. |
| Compatibilidade com a navegação multiuniverso | O `registry.ts` mantém a API atual; a frente multiuniverso só troca a origem da lista de módulos. A lista permitida é ampliada quando o runtime precisar de outro arquivo (por exemplo, `universes.json` para a navegação), com decisão daquela frente. |
| IDs e progresso existente | Inalterados (A4-D10). Nenhuma chave de `localStorage` é lida, gravada ou renomeada. |
| Antecipação indevida | Nenhuma: a A3.5 está só como dependência (seção 10); as Skills e o procedimento de atualização da referência só têm o princípio registrado (seção 8). |

**Efeito colateral útil, registrado:** uma aparição sem `display.icon`/`display.summary` usa o ícone e o resumo da entidade (`adapter.ts:157-158`). Assim, editar uma entidade compartilhada (por exemplo, `aws:s3` ao criar outro módulo) muda o que o M01 exibe. O C1 detecta isso, o que é desejável: a mudança passa a exigir o procedimento da seção 8.

## 6. Fases e tarefas

**4.1a — Integração com o legado presente**
1. Confirmar as pré-condições (a)–(f) da tarefa 4.1 e obter a autorização específica.
2. Linha de base: no build de `d896c7c`, registrar o SHA-256, o tamanho bruto e gzip (seção 9) e guardar uma cópia desse build fora do repositório, para a comparação C5.
3. Criar `catalog-core.ts` e `catalog.ts` (A4-D1) e trocar a origem no `registry.ts` (A4-D2).
4. Criar o teste da camada (1) da A4-D6 (`catalog.test.mjs` e um executor `catalog-cli.mjs`) e incluí-lo no script `test`.
5. Atualizar a linha 3 de `knowledge/README.md` ("O app ainda **não** lê esta pasta…"). O adaptador fica intocado (A4-D4).
6. Verificar no Windows e no Linux os critérios automatizados (C1, C2, C6, C7, C9); na mesma máquina, os critérios visuais e de interação (C3–C5); medir C8; conferir C10. **Revisão de 2026-12-10:** Linux dispensado. Os critérios automatizados foram verificados só no Windows: C1, C2, C6, C7 e C9 com Node 24.20.0; C1, C2, C7 e C9 também com Node 22.23.5. **C6 foi executado só com Node 24.20.0** (seção 16).
7. Registrar as evidências no `tasks.md` e em `docs/a3/a3-4-relatorio.md`. Sem merge e sem push.

**4.1b — Remoção do legado** (somente depois da avaliação formal da 4.1a; condições na seção 11)
1. Criar a leitura da fotografia no formato de saída de `read-legacy.mjs` e provar, **com o legado ainda presente**, que as saídas são iguais (`deepStrictEqual`) e que a extração a partir da fotografia reproduz byte a byte os arquivos do M01 em `knowledge/`.
2. Aplicar os destinos da seção 7, incluindo o ajuste de escopo de `m01.test.mjs`.
3. Remover `src/content/aws-global-infra/`; atualizar o comentário do `registry.ts`, a seção "Adicionar um novo universo" do `README.md` e, se aprovado, o comentário do adaptador (novo SHA-256 registrado).
4. Repetir C1–C10 e registrar.

**Revisão de 2026-12-10:** a sequência definitiva da 4.1b, com as decisões do Israel, está na seção 17.4. O comentário do `registry.ts` já foi atualizado na 4.1a e não muda na 4.1b.

### Critérios de aceitação e comprovação objetiva

| # | Critério | Comprovação objetiva | Ambiente | 4.1b |
| --- | --- | --- | --- | --- |
| C1 | **Adaptador = fotografia** | `adaptModule(catálogo, 'm01')` `deepStrictEqual` a `m01-knowledge-module.json` (teste A1/A2 existente); SHA-256 da fotografia = `cb7960789a9ea21c…694e` | Windows (Linux dispensado em 2026-12-10, seção 16) | igual |
| C2 | **Caminho do runtime = fotografia = código antigo; lista permitida suficiente** | Novo teste: `toCatalog` sobre os arquivos do disco, com chaves no formato do Vite e só a lista permitida, seguido de `adaptModule`, `deepStrictEqual` à fotografia e à saída de `read-legacy.mjs`, e igual ao resultado com o catálogo inteiro; chaves de `toCatalog` = chaves de `loadTree` restritas à lista | Windows (Linux dispensado em 2026-12-10, seção 16) | sem o código antigo |
| C3 | **20 interações preservadas** | `tests/baseline/interactions.mjs` no candidato: 20/20, código de saída 0 | mesma máquina | igual |
| C4 | **Visual × publicado** | 17 cenas do candidato × build publicado, capturadas na mesma máquina e na mesma sessão; diferença máxima ≤ 0,05% em cada cena | mesma máquina | igual |
| C5 | **Visual × build anterior** | 17 cenas do candidato × build de `d896c7c` (`400298c9…`), na mesma máquina; ≤ 0,05% em cada cena | mesma máquina | candidato 4.1b × candidato 4.1a |
| C6 | **Novo build reproduzível** | `tests/baseline/build-reproducible.mjs` → "REPRODUZÍVEL" (4 builds com SHA-256 iguais) | Windows (Linux dispensado em 2026-12-10, seção 16) | igual |
| C7 | **Novo SHA-256 registrado** | SHA-256 do `dist/index.html` registrado no `tasks.md` e no relatório; se Windows e Linux divergirem, os dois valores são registrados e a divergência é investigada antes da avaliação (aplicável quando houver validação Linux; dispensada na A3.4, seção 16) | Windows (Linux dispensado em 2026-12-10, seção 16) | novo valor registrado |
| C8 | **Tamanho do pacote dentro do limite** | Método da seção 9 antes e depois; diferença ≤ +100.000 bytes bruto e ≤ +15.000 bytes gzip; registro de antes, depois e diferença | Windows (registro) | igual |
| C9 | **Testes, catálogo, tipos e OpenSpec** | `npm test` em `tools/knowledge` sem falhas (180 + novos); `npm run validate` → "VÁLIDO: nenhum erro e nenhuma pendência"; `npm run build` sem erro de `tsc`; `openspec validate --all` válido | Windows (Linux dispensado em 2026-12-10, seção 16) | igual |
| C10 | **Áreas protegidas e independência** | `git diff --stat main` lista só os arquivos da seção 14; SHA-256 do adaptador = `dd88e4b8…b6f7`; nada em `src/components`, `src/graph`, `src/state`, `src/icons`, `src/diagrams`, `knowledge/` (exceto `README.md`), `tests/baseline/`, schemas e vocabulários; `catalog-core.ts` e `catalog.ts` sem nomes de domínio ou módulo (busca por `aws`, `m01`) e sem import fora de tipos; `localStorage` e chave de progresso inalterados | Windows | só a remoção do legado e os destinos da seção 7 |

**Nota histórica sobre o C10 (2026-12-11, aprovação da 4.1b.6).** O texto do C10 acima fica como foi aprovado na 4.1a.
- O SHA-256 `dd88e4b8e51e78f2230500c0437a48830ddb25e6e39fa19460d7d1fec6c5b6f7` era a referência original do adaptador e valeu para a 4.1a.
- A decisão B-D4 (seção 17.1) autorizou, na 4.1b.5, uma mudança só no comentário do arquivo.
- O SHA-256 vigente do adaptador é `302cce879dd9bc3a3ca55ba40f7716d88b802be117f4409b8b49855033c664d6`.
- O JavaScript compilado sem comentários continuou idêntico (relatório, seções 17 e 18).

## 7. Leitores do M01 antigo e destino de cada um (4.1b)

| Leitor atual | Uso | Destino | Prova exigida antes da remoção |
| --- | --- | --- | --- |
| `migration/read-legacy.mjs` | Lê `src/content/aws-global-infra` e imprime `{nodes, groups, relations, content, module}` | **Substituído** por uma leitura da fotografia que imprime exatamente o mesmo formato. O arquivo antigo é aposentado (fica no histórico do Git), porque sua entrada deixa de existir | `deepStrictEqual` entre as duas saídas |
| `migration/extract-m01.mjs` (`loadLegacyM01`, `npm run extract:m01`) | Gera os arquivos do M01 a partir do código antigo | **Migrado**: `loadLegacyM01` passa a usar a leitura da fotografia. O script continua reproduzindo a extração da A3.2 como registro da migração | Extração a partir da fotografia igual, byte a byte, aos arquivos do M01 no catálogo |
| `test/m01.test.mjs` (14 testes) | Fidelidade da migração da A3.2 | **Migrado para a fotografia, com escopo limitado ao M01**: arquivos do módulo `m01-infra-global` comparados por igualdade; arquivos compartilhados (`universes.json`, `relations/catalog.json`, `ids-ledger.json`, `decisions/homonyms.json`, `sources.json`, entidades) comparados por **inclusão** (o que a migração gerou continua presente e igual); contagens restritas às entidades, sketches e relações da migração do M01. Nenhuma asserção sobre o M01 é removida | Cada asserção atual mapeada para a nova forma, com a cobertura do M01 igual; os testes passando antes da remoção |
| `test/adapter.test.mjs`, "a fotografia é igual ao KnowledgeModule do código antigo" | Prova legado = fotografia | **Aposentado com justificativa**: a igualdade é comprovada pela última vez na 4.1a (C2) e fica protegida pelo SHA-256 da fotografia, que continua testado | Resultado registrado na evidência da 4.1a |
| `test/adapter.test.mjs`, "A1: igual também ao M01 lido agora do código antigo" | Prova adaptador = legado | **Aposentado com justificativa**: "A1/A2: adaptador = fotografia" continua e, somado ao item anterior, mantém a mesma garantia | Idem |
| `test/validator.test.mjs`, "leitura dos ícones e diagramas do app cobre tudo o que o M01 usa hoje" | Lê `nodes.ts`/`content.ts` por expressão regular | **Migrado**: ícones e diagramas lidos da fotografia (`area`, grupos, nós, `purpose`/`useCases`/`table`, `diagram`) | Mesmos conjuntos pelas duas leituras, incluindo os 20 diagramas |
| `migration/snapshot-m01.mjs` (`npm run snapshot:m01`) | Gerou a fotografia a partir do legado | **Aposentado com justificativa**: gerar "do código antigo" deixa de ser possível. A atualização intencional da referência terá procedimento próprio (seção 8) | — |
| `tests/baseline/*` | Não leem o legado; o build reproduzível já inclui `knowledge/` (usa `git ls-files`) | **Sem mudança** | — |
| Leitura de ícones e diagramas pelo validador | Não depende do legado | **Sem mudança** | — |

**Revisão de 2026-12-10 (decisões do Israel, seção 17.1):**
1. O `extract-m01.mjs` deixa de gravar em `knowledge/` e passa a ser só verificação (B-D2). Motivo: a função `writeKnowledge` apaga `knowledge/entities` e `knowledge/modules` inteiras e regrava os arquivos compartilhados, o que destruiria qualquer outro módulo.
2. O `catalog.test.mjs`, criado na 4.1a depois desta tabela, também lê o legado. A comparação "igual ao M01 lido agora do código antigo" é aposentada junto com as duas do `adapter.test.mjs` (B-D5).
3. O `snapshot-m01.mjs` e o script `snapshot:m01` são removidos, sem substituto (B-D3).

O restante da tabela continua valendo.

## 8. Referência da migração × conhecimento vivo

- A fotografia **congela a referência da migração** (o M01 tal como estava no código antigo), **não o conhecimento do M01**. Depois da A3.4, o catálogo é a fonte da verdade e pode evoluir.
- Hoje, uma alteração intencional no que o M01 exibe faz falhar, por desenho, o C1 (adaptador = fotografia) e os testes de fidelidade da migração. Isso protege o M01 contra mudanças acidentais, mas **não pode impedir** atualizações aprovadas, inclusive propostas pela Skill Curator.
- **Princípio aprovado:** alterações intencionais terão um **procedimento próprio de atualização da referência e dos testes**, com aprovação explícita. Ele deve registrar o motivo, a diferença estrutural e visual revisada, a nova referência com SHA-256 e a referência da migração preservada no histórico. Também deve reclassificar os testes de fidelidade da A3.2 como registro histórico ligado àquela referência.
- **Fora da A3.4:** o procedimento será especificado antes da primeira alteração intencional do conteúdo do M01, na frente das Skills ou numa tarefa própria. Universos, módulos e entidades novos que não mudem o que o M01 exibe **não** dependem desse procedimento, graças ao ajuste de escopo da seção 7.

## 9. Tamanho do pacote

**Método de medição** (o mesmo antes e depois): SHA-256 e tamanho em bytes de `dist/index.html`; gzip com `node:zlib` nível 9. O valor que o Vite informa é registrado só como referência.

| Medida (build de `d896c7c`, 2026-12-09) | Valor |
| --- | --- |
| `dist/index.html` bruto | **884.165 bytes** |
| gzip nível 9 | **270.824 bytes** (Vite: 274,76 kB) |
| Catálogo inteiro (181 JSON, sem `schema/`), minificado | 115.761 bytes (gzip 21.461) |
| **Subconjunto de runtime** (171 arquivos: `modules/`, `entities/`, `relations/catalog.json`), minificado | **101.400 bytes (gzip 18.126)** |
| Fora do pacote (10 arquivos) | `decisions/homonyms.json`, `ids-ledger.json`, `sources.json`, `universes.json` e 6 de `vocab/`; `claims/` está vazio hoje |
| Objeto exibido do M01 (fotografia), minificado | 51.336 bytes (gzip 12.575) |

**Estimativa** (não é a medição do resultado): sai o conteúdo do M01 compilado do TS, perto de 51 KB, e entra o subconjunto de runtime, de 101 KB. Isso dá **≈ +50 KB bruto e ≈ +6 KB gzip**, mais o carregador. Fica abaixo dos limites aprovados (+100 KB / +15 KB). A forma como o Vite embute JSON pode alterar o valor; o C8 mede o resultado real.

## 10. Dependência da A3.5

- A A3.4 não implementa nem antecipa a A3.5.
- **Regra: nenhum segundo módulo é disponibilizado na aplicação antes da A3.5 concluída e aprovada**, porque o progresso v1 não registra o módulo.
- A regra de progresso por módulo (D10, chave `entidade@módulo`) e o procedimento de migração estão aprovados no documento da A3 (https://claude.ai/artifact/QrpXRrwY3ZPbrpXgmFHtg2) e serão trazidos para o OpenSpec na especificação da A3.5.

## 11. Condições para iniciar a 4.1b

1. Avaliação formal da 4.1a pelo Israel (tarefa 4.1a-av), com C1–C10 registrados no Windows e no Linux, conforme a seção 6. **Revisão de 2026-12-10:** C1–C10 registrados no Windows; Linux dispensado na 4.1a e na 4.1b (seção 16). — *Cumprida em 2026-12-10 (4.1a aprovada formalmente).*
2. Leitura da fotografia equivalente à saída de `read-legacy.mjs`, provada com o legado presente.
3. Extração a partir da fotografia igual, byte a byte, aos arquivos do M01 no catálogo.
4. Mapeamento asserção por asserção do `m01.test.mjs` para a forma com escopo no M01, sem perda de cobertura do M01, revisado pelo Israel. — *Mapeamento registrado na seção 17.3 em 2026-12-10; aguarda a avaliação final do Israel.*
5. Decisão sobre corrigir o comentário do adaptador na 4.1b (novo SHA-256) ou mantê-lo. — *Resolvida em 2026-12-10: corrigir, só no comentário (B-D4).*
6. Autorização específica do Israel para a 4.1b.
7. *(Acrescentada em 2026-12-10.)* Ponto de restauração da 4.1a aprovada, antes de qualquer mudança da 4.1b. — *Cumprida: commit local `13e2e92`, sem push (B-D1). Segundo ponto, com o planejamento corrigido: seção 17.7.*

## 12. Separação das frentes e direção de domínio

| Frente | Contém | Não contém |
| --- | --- | --- |
| **Conclusão da A3** (esta mudança) | A3.4 (4.1a, 4.1b) e A3.5 (progresso v2 com D10 e migração) | Navegação entre módulos, ajustes para outros domínios, Skills |
| **Navegação multiuniverso** (mudança OpenSpec nova, depois de arquivar a A3) | Modelo de domínio; módulo ativo no estado; seleção de domínio/módulo; links com módulo; rótulos vindos dos dados; estilo para verbo desconhecido e regra no validador; ícones genéricos; ampliação da lista permitida do carregador quando necessário | Conteúdo de domínios reais |
| **Skills Curator e Researcher** (mudança OpenSpec própria) | `.claude/skills/…`, referências, regras de extensão de vocabulário, procedimento de atualização da referência (seção 8), testes com material fictício | Gravação sem aprovação explícita |

**Direção arquitetural registrada, não aprovada e não implementada:** "Domínio → Áreas de conhecimento → Módulos → Entidades, relações e conteúdos" (orientação preliminar do Israel, 2026-12-09). Exemplo: AWS é um domínio, com áreas Redes, Computação e Armazenamento; Fiscal é outro domínio. Os `universes.json` atuais ("Computação AWS", "Redes AWS"…) ficam próximos de "áreas"; `module.area` (`aws`, "AWS Cloud") fica próximo de "domínio". A direção ainda precisa de especificação e aprovação formal na frente multiuniverso. A A3.4 não altera catálogo, schemas nem validador por causa dela.

## 13. Riscos restantes

| Risco | Mitigação |
| --- | --- |
| **Ambiente Linux indisponível nesta máquina** (WSL não instalado, sem Docker) | Condição da 4.1a: instalar o WSL (exige administrador e, em geral, reinício) ou usar uma sessão Linux na nuvem; decisão do Israel. **Revisão de 2026-12-10:** validação Linux dispensada; riscos residuais na seção 16 |
| Chaves do `import.meta.glob` diferentes das do `load.mjs`, ou lista permitida incompleta | Função pura testada; o C2 compara com a lista permitida e com o catálogo inteiro |
| JSON embutido pelo Vite maior que o estimado | C8 com método fixo e limite aprovado; se passar, a 4.1a para |
| Extração a partir da fotografia não reproduzir byte a byte (ordem de campos) | Provado antes da remoção (seção 11); se falhar, a 4.1b para |
| Ajuste de escopo do `m01.test.mjs` enfraquecer a cobertura do M01 | Mapeamento asserção por asserção, revisado antes da 4.1b |
| Edição futura de entidade compartilhada mudar o M01 sem perceber | O C1 detecta; o procedimento da seção 8 trata |
| Diferença de renderização entre máquinas | Comparação visual sempre na mesma máquina |
| O pacote cresce com todo o catálogo de todos os domínios (arquivo único) | Aceitável na v1.0; carregamento por módulo é tema da frente multiuniverso, se o tamanho exigir |

## 14. Arquivos previstos para a 4.1a (lista definitiva)

| Arquivo | Mudança |
| --- | --- |
| `src/knowledge/catalog-core.ts` | **Novo**: `toCatalog`, puro |
| `src/knowledge/catalog.ts` | **Novo**: `import.meta.glob` com a lista permitida |
| `src/content/registry.ts` | Origem do M01 via `adaptModule(catalog, 'm01')`; exportações iguais |
| `tools/knowledge/test/catalog-cli.mjs` | **Novo**: executa `catalog-core.ts` e o adaptador sobre os arquivos do disco em processo separado, como o `adapt-cli.mjs` da A3.3, para funcionar no Node 22 (`--experimental-strip-types`) e no Node 24 |
| `tools/knowledge/test/catalog.test.mjs` | **Novo**: teste C2 |
| `tools/knowledge/package.json` | Inclusão do teste novo no script `test` |
| `knowledge/README.md` | Troca da linha 3 ("O app ainda **não** lê esta pasta: até a A3.4 o M01 continua vindo de `src/content/`") pela situação nova, incluindo a lista permitida do carregador |
| `openspec/changes/2026-11-26-a3-catalogo-e-modelo-de-dados/tasks.md` | Evidências da 4.1a |
| `docs/a3/a3-4-relatorio.md` | **Novo**: relatório com medições e evidências |

Não mudam: `src/knowledge/adapter.ts`, a fotografia, `src/content/aws-global-infra/`, componentes, estado, `knowledge/` (exceto o `README.md`), schemas, `tests/baseline/` e `vite.config.ts`. Se a implementação mostrar que algum outro arquivo precisa mudar, a 4.1a para e a mudança volta para aprovação.

**Revisão de 2026-12-10 (para o C10):** além destes 9 arquivos, a branch contém três documentos aprovados em etapas próprias, nenhum deles código ou dado: `docs/a3/a3-4-plano.md` e `openspec/changes/2026-11-26-a3-catalogo-e-modelo-de-dados/design.md` (especificação, Passo 1) e o delta `openspec/changes/2026-11-26-a3-catalogo-e-modelo-de-dados/specs/m01-referencia-visual/spec.md` (aprovado em 2026-12-10). No total, 12 arquivos diferem da `main`: 5 modificados e 7 novos.

## 15. Decisões pendentes

1. **Ambiente Linux** para a 4.1a: WSL nesta máquina ou sessão na nuvem. — *Resolvido:* sessão na nuvem escolhida em 2026-12-09; validação Linux dispensada em 2026-12-10 (seção 16).
2. **Confirmação do ajuste de escopo** do `m01.test.mjs` (seção 7), que resulta da revisão final. — *Resolvido:* aprovado em 2026-12-09.
3. **Aprovação final de A4-D2, A4-D3, A4-D7 e A4-D10**, junto com a autorização específica da 4.1a. — *Resolvido:* aprovados em 2026-12-09.
4. Para a 4.1b: comentário do adaptador (seção 11, item 5). — ~~*Em aberto.*~~ *Resolvido em 2026-12-10: corrigir, só no comentário (seção 17.1, B-D4).*

## 16. Dispensa da validação Linux (decisão do Israel, 2026-12-10)

**Decisão.** A validação Linux dos critérios C1, C2, C6, C7 e C9 está dispensada na A3.4 (4.1a e 4.1b). Esses critérios foram verificados **no Windows** e **não foram executados nem aprovados no Linux**. A dispensa **não** é aprovação de compatibilidade entre sistemas operacionais.

**Motivo.**
- Nenhum ambiente Linux estava acessível.
- A sondagem de uma sessão remota em 2026-12-09 rodou no próprio Windows, não na nuvem.
- A instalação do WSL foi excluída pelo Israel.
- O Windows foi considerado suficiente para o objetivo da A3.4: exibir o M01 a partir do catálogo sem mudança visível.

**Resultado por sistema operacional e versão do Node.** Nenhum critério foi executado no Linux.

| Critério | Windows 11, Node 24.20.0 (npm 11.19.0) | Windows 11, Node 22.23.5 portátil (npm 10.9.9) | Linux |
| --- | --- | --- | --- |
| C1 adaptador = fotografia | aprovado (testes "fotografia intacta" e "A1/A2"; SHA-256 da fotografia conferido) | aprovado (os mesmos testes, dentro dos 189) | dispensado; não executado |
| C2 caminho do runtime | 9/9 | 9/9, pelo caminho `--experimental-strip-types` | dispensado; não executado |
| C6 `build-reproducible.mjs` | REPRODUZÍVEL (4 builds) | **não executado** (o script usa o Node do PATH e só foi rodado com o 24.20.0) | dispensado; não executado |
| C7 SHA-256 do build | `a6b3ef5a…7d1364` | `a6b3ef5a…7d1364`, idêntico (um build comum, não a prova do C6) | dispensado; não medido |
| C9 `npm test` | 189/189 | 189/189 | dispensado; não executado |
| C9 `npm run validate` | 181 JSON, VÁLIDO | 181 JSON, VÁLIDO | dispensado; não executado |
| C9 build com `tsc` | sem erro | sem erro | dispensado; não executado |
| C9 OpenSpec 2.2.0 `validate --all` | 2/2 | 2/2 | dispensado; não executado |

Os demais critérios não dependem do sistema operacional na forma em que foram definidos:
- C3, C4 e C5 exigem a mesma máquina e foram executados no Windows com Node 24.20.0.
- C8 foi medido no build do Node 24.20.0; o build do Node 22.23.5 tem o mesmo SHA-256, portanto o mesmo tamanho.
- C10 é conferência do repositório.

**Garantias que deixamos de ter.**
- Que o mesmo código gera o mesmo SHA-256 em Windows e Linux (C7 entre sistemas).
- Que o build se reproduz dentro do Linux (C6 no Linux).
- Que testes e validação passam num sistema de arquivos que diferencia maiúsculas de minúsculas (C1, C2, C9 no Linux).
- Que o build se reproduz em cópias limpas com Node 22.23.5 (C6 com Node 22). A especificação não exige isso; registrado só para que não haja dúvida.

**O que foi conferido para reduzir esses riscos**, sem prová-los:
- Os imports novos e os arquivos do glob batem exatamente com a caixa dos nomes; nenhum arquivo do glob tem maiúscula ou espaço.
- O Vite ordena os arquivos encontrados pelo glob (`node_modules/vite/dist/node/chunks/node.js`, rotina do `import.meta.glob`).
- O `.gitattributes` força LF.
- O build anterior (`400298c9…`) saiu idêntico em Linux e Windows com o mesmo conjunto de ferramentas.
- Um build comum da 4.1a com Node 22.23.5 deu o mesmo SHA-256 do Node 24.20.0. Não houve prova de reprodutibilidade (C6) com Node 22.

**Riscos residuais.**
1. Um build futuro em Linux (CI, D5) pode produzir hash diferente de `a6b3ef5a…`. A diferença só apareceria tarde.
2. Arquivos futuros do catálogo com erro de maiúsculas e minúsculas passam no Windows e falham no Linux.
3. A 4.1b herda a mesma lacuna.

**Quando a validação Linux volta a ser obrigatória.**
- Antes de qualquer build oficial ou verificação automatizada em Linux (por exemplo, a primeira execução de GitHub Actions, D5).
- Antes de afirmar compatibilidade entre sistemas operacionais.
- Por decisão do Israel.

O roteiro preparado em 2026-12-09 (pacote de transferência e `validar-linux.sh`, ambos fora do repositório, numa pasta temporária) pode ser gerado de novo a partir desta seção e do relatório.

## 17. Plano definitivo da 4.1b (2026-12-10)

**Situação:** planejada. As decisões do Israel de 2026-12-10 estão registradas. **A implementação não está autorizada** e depende de autorização específica (seção 11, item 6). Este plano complementa as seções 6, 7 e 11; nada daquelas seções foi apagado.

### 17.1 Decisões do Israel (2026-12-10)

| # | Decisão |
| --- | --- |
| B-D1 | **Ponto de restauração:** commit local da 4.1a aprovada, só na branch `integracao/a3-4`, depois de conferir os 12 arquivos um a um; sem push nem merge. **Feito: `13e2e920b6337ab120e5b328e2c210ec6289d011`.** *Correção de 2026-12-10:* segundo ponto, um commit local só com os documentos de planejamento corrigidos, filho direto de `13e2e92` (17.7). |
| B-D2 | **`extract:m01` passa a ser só verificação.** Ele lê a fotografia e reproduz a extração em memória. Compara os arquivos do módulo M01 byte a byte e verifica os arquivos de entidade e os compartilhados por inclusão, sem exigir igualdade global que impeça outros módulos (regras definitivas na 17.9). Não apaga, cria, sobrescreve nem modifica nada em `knowledge/`. Um teste demonstra isso. |
| B-D3 | **`snapshot-m01.mjs` e o script npm `snapshot:m01` são removidos.** A fotografia continua congelada, com o SHA-256 `cb796078…694e` protegido pelos testes. |
| B-D4 | **O comentário obsoleto de `src/knowledge/adapter.ts` é corrigido**, sem nenhuma outra mudança: lógica, resultado e fotografia continuam iguais. O novo SHA-256 do arquivo será registrado (o atual é `dd88e4b8…b6f7`). Isso revisa a A4-D4 só no que diz respeito ao comentário. *Registrado na 4.1b.5 (2026-12-10): novo SHA-256 `302cce879dd9bc3a3ca55ba40f7716d88b802be117f4409b8b49855033c664d6`. A mudança é uma única linha de comentário, e o JavaScript compilado sem comentários é idêntico ao anterior.* |
| B-D5 | **As três comparações diretas com o código legado são aposentadas**: duas no `adapter.test.mjs`, uma no `catalog.test.mjs`. As demais asserções sobre o M01 continuam, agora contra a fotografia. A cobertura de campos, entidades, relações e estruturas fica igual, e entram duas provas inversas (17.3). |
| B-D6 | **Documentação antes da implementação:** este plano, os deltas OpenSpec e as subtarefas da 4.1b no `tasks.md`, todas abertas. |

### 17.2 Inventário e destino de cada dependente

Legado: `src/content/aws-global-infra/` (`index.ts`, `nodes.ts`, `relations.ts`, `content.ts`; 50.188 bytes, 792 linhas). Os quatro arquivos só importam tipos de `src/domain/types`. O app não importa o legado desde a 4.1a.

| # | Dependente | Uso do legado | Destino |
| --- | --- | --- | --- |
| D1 | `tools/knowledge/migration/read-legacy.mjs` | Importa os `.ts`; lê o `index.ts` por expressão regular | **Substituído** por `migration/read-reference.mjs`, que lê a fotografia (com normalização de CRLF) e imprime o mesmo formato. O arquivo antigo é removido e fica no histórico |
| D2 | `migration/extract-m01.mjs` (`loadLegacyM01`, `npm run extract:m01`) | Entrada da extração; `writeKnowledge` apaga e regrava `knowledge/` | **Migrado e desarmado** (B-D2): lê a fotografia, verifica e não grava. O nome do script npm não muda |
| D3 | `migration/snapshot-m01.mjs` (`npm run snapshot:m01`) | Gerou a fotografia | **Removido** com o script npm (B-D3) |
| D4 | `test/m01.test.mjs` (14 testes) | `loadLegacyM01()` | **Migrado para a fotografia**, com escopo no M01 (17.3) |
| D5 | `test/adapter.test.mjs` | Lê o D1 quando o arquivo é carregado; 2 testes comparam com o legado | **2 testes aposentados** e a leitura do D1 removida (B-D5) |
| D6 | `test/catalog.test.mjs` (4.1a) | Lê o D1 quando o arquivo é carregado; 1 teste compara com o legado | **1 teste aposentado** e a leitura do D1 removida; os outros 8 ficam (B-D5) |
| D7 | `test/validator.test.mjs` ("leitura dos ícones e diagramas…") | Lê `nodes.ts` e `content.ts` por expressão regular | **Migrado**: ícones e diagramas vêm da fotografia |
| D8 | Documentação | `README.md` (árvore de pastas e "Adicionar um novo universo", que manda criar `src/content/redes/`); `tools/knowledge/README.md` (linha do `extract:m01` que "regrava", seções "Extração do M01" e "Adaptador"); `knowledge/README.md`, linha 5; comentário de `adapter.ts`, linha 6 | **Atualizar**. A seção "Adicionar um novo universo" passa a orientar a criação do módulo em `knowledge/`, validada por `npm run validate`, e o registro em `registry.ts`. O comentário do adaptador segue a B-D4 |

**Sem mudança:**
- `tests/baseline/*`;
- `tools/knowledge/src/presentation.mjs`, que lê `src/icons` e `src/diagrams`;
- `m01-classification.json`, que passa a ser entrada da verificação;
- `docs/baseline/checksums-a1.sha256`, manifesto histórico do commit `c26b0f2` que nenhum script confere;
- os relatórios datados e `openspec/changes/archive/`;
- `src/content/registry.ts` e `src/knowledge/catalog*.ts`;
- o id `aws-global-infra`, que continua como `legacyId` do M01 e na fotografia (é um id, não um caminho).

**Pré-verificação, só leitura, em 2026-12-10, com o legado presente:**
- A leitura da fotografia gerou o mesmo texto JSON do `read-legacy.mjs`.
- A extração a partir da fotografia reproduziu os 175 arquivos de `knowledge/` byte a byte e foi idêntica à extração a partir do legado.
- A coleta na fotografia encontrou os mesmos 85 ícones e os mesmos 20 diagramas que a expressão regular sobre o legado, nenhum ausente no app.

Essas provas serão repetidas formalmente na fase A (B2, B3, B5).

### 17.3 Mapeamento do `m01.test.mjs` e provas inversas

"Gerado pela migração" significa o que `buildKnowledge(fotografia, classificação)` produz: 175 arquivos. São 100 do módulo `modules/m01-infra-global/`, 70 de entidade (65 `active` e 5 `sketch`) e 5 compartilhados (`universes.json`, `relations/catalog.json`, `ids-ledger.json`, `decisions/homonyms.json`, `sources.json`). As regras de comparação definitivas estão na 17.9.

| # | Teste atual | Mudança | Forma nova |
| --- | --- | --- | --- |
| 1 | Catálogo válido | Nenhuma | Igual (vale para o catálogo inteiro) |
| 2 | Extração determinística | Entrada e escopo | Entrada: fotografia. Módulo M01 byte a byte; entidades e compartilhados por inclusão. Hoje compara o catálogo inteiro e quebraria com outro módulo |
| 3 | Contagens 65/24/6/5 | Escopo | 65 entidades `active` e 5 `sketch` contadas entre as **geradas pela migração**; 24 tópicos e 6 estruturas do módulo, sem mudança |
| 4 | Sketches sem aparição | Escopo | Os sketches da classificação (`cls.sketches`), não "todo sketch do catálogo" |
| 5 | 36 arestas, 24 relações | Escopo | 36 arestas do módulo, sem mudança; "24 relações, todas `proposed`, 3 `serves-as`, 3 `points-to`" entre as **relações geradas pela migração** |
| 6 | Aresta #13 | Nenhuma | Igual |
| 7 | Pendências visuais | Nenhuma | Igual |
| 8 | Nada `validated`, sem afirmações, só a fonte original | Escopo | Restrito às entidades, conteúdos e fontes da migração; uma afirmação ou fonte futura legítima não pode quebrar o teste |
| 9 | Fundamentos com 12 conceitos | Escopo | Entre as entidades da migração |
| 10 | relatedEntities | Nenhuma | Igual |
| 11 | 95 chaves antigas | Só a entrada | `legacy.nodes` vem da fotografia (mesmos ids, mesma ordem) |
| 12 | Completude dos nós | Só a entrada | Asserções iguais |
| 13 | Completude de grupos, módulo e conteúdo | Só a entrada | Asserções iguais |
| 14 | Completude das 36 arestas | Só a entrada | Asserções iguais |

Nenhuma asserção sobre o M01 é removida. A verificação vira uma função pura sobre um catálogo carregado, usada pelo `extract:m01` e pelos testes. É isso que permite as provas inversas sem tocar em `knowledge/`:
- **P1, alteração indevida falha:** numa cópia em memória do catálogo, cada caso abaixo faz a verificação falhar.
  - Módulo M01: um caso por categoria (estrutura, aparição, conteúdo e aresta).
  - Entidade gerada: campo gerado alterado, campo gerado removido e arquivo ausente.
  - Listas (17.9.3): item gerado ausente, duplicado e alterado.
- **P2, acréscimo legítimo não falha:** numa cópia em memória, a verificação do M01 continua passando quando:
  - se acrescentam uma entidade fictícia e um módulo fictício válidos, fora da AWS;
  - se acrescentam itens novos em listas compartilhadas e em `secondaryUniverses` ou `mentionedIn` de uma entidade gerada;
  - um par de `decisions/homonyms.json` aparece em ordem invertida.
- **Extrator não grava (B-D2):** os SHA-256 de todos os arquivos de `knowledge/` são iguais antes e depois de `extract:m01`, e nenhum arquivo é criado ou removido.

### 17.4 Sequência de execução

0. **Pontos de restauração:** `13e2e92`, com a implementação da 4.1a, e o commit de planejamento corrigido (17.7). Linha de base: 189 testes; build `a6b3ef5a…7d1364`.
1. **Fase A, com o legado presente e só acréscimos:** criar `read-reference.mjs` e provar B2 e B3.
2. **Fase B, com o legado ainda presente:**
   - extrator em modo só verificação (B15);
   - `m01.test.mjs` migrado conforme 17.3, com P1 e P2;
   - as três comparações aposentadas (B-D5);
   - ícones e diagramas lidos da fotografia (B5);
   - `npm test` completo **ainda com o legado presente**.
3. **Fase C, remoção:**
   - a busca B1 precisa listar só os arquivos que vão ser removidos. *Esclarecimento de 2026-12-10 (decisão do Israel): esta pré-condição vale para o código e os scripts operacionais. Os READMEs e demais documentos da 4.1b.5 são corrigidos na Fase D, e as referências legítimas da 17.9.4 não contam;*
   - remover os 4 arquivos do legado, `read-legacy.mjs`, `snapshot-m01.mjs` e o script `snapshot:m01`;
   - repetir `npm test`.
4. **Fase D, documentação:** READMEs; comentário do adaptador com o novo SHA-256; relatório; evidências no `tasks.md`.
5. **Fase E, verificação completa:** B1–B15 e C1–C10 *(nota de 2026-12-11: a tabela da 17.6 inclui a B16, e a 4.1b.6 verificou B1–B16)*. Sem commit até autorização própria; sem merge e sem push.

Qualquer gatilho da 17.7 interrompe a sequência.

### 17.5 Arquivos previstos (lista definitiva)

| Arquivo | Mudança |
| --- | --- |
| `tools/knowledge/migration/read-reference.mjs` | **Novo** (D1); criado na 4.1b.1 |
| `tools/knowledge/test/read-reference.test.mjs` | **Novo**: 6 testes do leitor; criado na 4.1b.1 *(incluído na lista em 2026-12-10)* |
| `tools/knowledge/migration/extract-m01.mjs` | Entrada pela fotografia; só verificação (D2) |
| `tools/knowledge/test/m01.test.mjs` | Mapeamento da 17.3, P1, P2 e o teste do extrator que não grava |
| `tools/knowledge/test/adapter.test.mjs` | Sai a leitura do legado e saem 2 testes (D5) |
| `tools/knowledge/test/catalog.test.mjs` | Sai a leitura do legado e sai 1 teste (D6) |
| `tools/knowledge/test/validator.test.mjs` | Ícones e diagramas vêm da fotografia (D7) |
| `tools/knowledge/package.json` | Sai o script `snapshot:m01` (4.1b.4); entra `test/read-reference.test.mjs` no script `test` (4.1b.2) |
| `src/knowledge/adapter.ts` | **Só o comentário** (B-D4) |
| `README.md`, `tools/knowledge/README.md`, `knowledge/README.md` | Documentação (D8) |
| `docs/a3/a3-4-plano.md`, `docs/a3/a3-4-relatorio.md`, `tasks.md`, `design.md`, delta da spec `catalogo-conhecimento` | Registro e evidências |
| `src/content/aws-global-infra/` (4), `migration/read-legacy.mjs`, `migration/snapshot-m01.mjs` | **Removidos** |

**Não mudam:**
- a fotografia e o `.sha256`;
- os dados de `knowledge/`, schemas e vocabulários;
- `m01-classification.json`;
- `registry.ts` e `catalog*.ts`;
- componentes, estado, `tests/baseline/` e `vite.config.ts`.

Se a implementação mostrar que outro arquivo precisa mudar, a 4.1b para e a mudança volta para aprovação.

**Revisão de 2026-12-10 (4.1b.1 aprovada):** o arquivo de teste do leitor não estava nesta lista. Foi criado como arquivo novo para não modificar testes existentes e incluído aqui com a aprovação do Israel. Os 6 testes ainda rodam à parte (`node --test test/read-reference.test.mjs`). A inclusão no script `test` acontece na 4.1b.2, porque o `package.json` não muda na 4.1b.1.

**Revisão de 2026-12-11 (aprovação da 4.1b.6):** a branch contém também três documentos aprovados pelo Israel junto com a 4.1b.5 (2026-12-11) como documentação de contexto permanente:
- `docs/VISAO-E-ROADMAP.md` (novo): visão, princípios e roadmap;
- `docs/REPOSITORIO.md`: repositório público; planejamento aprovado versionado no repositório;
- `openspec/config.yaml`: resumo no bloco `context`, com as `rules` inalteradas.

Nenhum deles altera código funcional ou dados do catálogo, e nenhum entra no build.

### 17.6 Critérios de aceitação da 4.1b

| # | Critério | Comprovação | Relação com C1–C10 |
| --- | --- | --- | --- |
| B1 | Nenhuma referência operacional ao legado | A busca da 17.9.4 no escopo operacional dá vazio, e a revisão dirigida dos três READMEs fica registrada linha a linha. Referências históricas legítimas (17.9.4) não contam | C10 |
| B2 | `read-reference` equivalente ao `read-legacy` | Texto JSON idêntico, provado **antes** da remoção | — |
| B3 | A extração reproduz o M01 | Extração a partir da fotografia igual, byte a byte, aos 175 arquivos atuais, antes e depois da remoção | — |
| B4 | Fidelidade sem perda de cobertura | Os 14 testes do `m01.test.mjs` passam na forma da 17.3; P1 e P2 passam | C9 |
| B5 | Ícones e diagramas | Coletados da fotografia: 85 ícones e 20 diagramas, nenhum ausente no app | C9 |
| B6 | Adaptador = fotografia | Teste A1/A2; SHA-256 da fotografia = `cb796078…694e` | C1 |
| B7 | Caminho do runtime | Os 8 testes restantes do `catalog.test.mjs` passam | C2 ("sem o código antigo") |
| B8 | Testes | `npm test` sem falhas, com o total registrado. Previsão revisada em 2026-12-10: cerca de 206 (189 − 3 + 20; 17.9.5). **Contagem real, medida:** 215 na entrega da 4.1b.2; 217 depois das correções da auditoria (teste de bytes estritos e teste da lista exata de imports do B15). **Previsão ao fim da 4.1b:** cerca de 214, quando a 4.1b.3 aposentar 3 testes. **É só previsão:** não é limite nem meta, e nenhuma cobertura pode ser reduzida para chegar a um número | C9 |
| B9 | Catálogo, tipos e OpenSpec | `npm run validate` VÁLIDO; `tsc` sem erro; `openspec validate --all --strict` válido | C9 |
| B10 | Build | **Hash esperado: `a6b3ef5a…7d1364`, igual ao da 4.1a.** O legado já não entra no pacote e o comentário do adaptador é removido na minificação. Hash diferente para a etapa até ser explicado | C7 |
| B11 | Reprodutibilidade | "REPRODUZÍVEL" com Node 24.20.0; Linux dispensado (seção 16) | C6 |
| B12 | Interações e visual | 20/20 interações; ≤ 0,05% por cena contra as capturas da 4.1a e contra o publicado, na mesma máquina | C3–C5 |
| B13 | Tamanho | Igual ao da 4.1a (944.842 bytes) se o hash for o mesmo; dentro do limite da A4-D8 em qualquer caso | C8 |
| B14 | Áreas protegidas | `git diff --stat <commit de planejamento>` (17.7) lista só os arquivos da 17.5. Fotografia, dados, schemas, vocabulários, componentes e estado sem diferença. Ids e progresso v1 iguais. Novo SHA-256 do adaptador registrado, com diferença restrita ao comentário | C10 |
| B15 | Extrator seguro | `extract:m01` não cria, altera nem remove arquivos em `knowledge/` (teste com SHA-256 de antes e depois) e falha quando um arquivo do M01 diverge | — |
| B16 | Regras de comparação | P1 (todos os casos da 17.3) falha e P2 passa, com as regras da 17.9 | C9 |

### 17.7 Estratégia de retorno (corrigida em 2026-12-10)

Há dois pontos de restauração. Nenhum dos dois pode ser alterado, emendado ou substituído. *Revisão de 2026-12-10: hoje são quatro pontos publicados; ver "Revisão de 2026-12-10 (aprovação da 4.1b.4)" no fim desta seção.*

| Ponto | Commit | Conteúdo | Uso |
| --- | --- | --- | --- |
| 1 | `13e2e920b6337ab120e5b328e2c210ec6289d011` | Implementação aprovada da 4.1a (12 arquivos) | Referência da 4.1a e ancestral do ponto 2 |
| 2 | Commit local de planejamento da 4.1b, filho direto do ponto 1 | Ponto 1 mais **apenas** os documentos de planejamento corrigidos | **Origem de qualquer restauração da 4.1b** |

O hash completo do ponto 2 é registrado no relatório dessa etapa ao Israel e no `tasks.md`, na primeira atualização documental autorizada depois do commit. Um commit não pode conter o próprio hash.

**Regras:**
1. Toda restauração parte do ponto 2. Código, testes, scripts e dados no ponto 2 são idênticos aos do ponto 1, porque o ponto 2 só acrescenta documentos.
2. **Documentos de planejamento e de evidência nunca voltam a uma versão anterior.** Um retorno é registrado por revisão datada, dizendo o que foi desfeito e por quê.
3. **Antes da fase C:** `git restore --source=<ponto 2> -- <arquivos de código, testes e scripts da 17.5>`, e apagar o `read-reference.mjs`.
4. **Depois da fase C:** `git restore --source=<ponto 2> -- src/content/aws-global-infra tools/knowledge/migration/read-legacy.mjs tools/knowledge/migration/snapshot-m01.mjs` e, se for preciso, o passo 3.
5. **Proibido:**
   - restaurar qualquer documento a partir de `13e2e92`;
   - `commit --amend`, `rebase`, `reset` para trás do ponto 2 ou qualquer reescrita dos dois commits.

   Voltar a branch inteira ao ponto 2 só com autorização do Israel, porque descarta trabalho não commitado.
6. **Conferência depois de um retorno:** `git diff --stat <ponto 2>` mostra só o que foi decidido manter. Se tudo foi desfeito, `npm test` dá 189/189 e o build dá `a6b3ef5a…`.

**Gatilhos de parada e retorno:**
- B2 ou B3 falham;
- hash diferente de `a6b3ef5a…` sem explicação;
- qualquer teste do M01 falha;
- diferença visual acima do limite;
- qualquer mudança em `knowledge/` ou na fotografia;
- diferença no adaptador fora do comentário.

**Revisão de 2026-12-10 (aprovação da 4.1b.4, decisão do Israel).** O texto acima fica preservado como registro. Para a situação atual, valem as regras abaixo.

**Pontos de restauração publicados** na branch `integracao/a3-4` do GitHub. Nenhum pode ser alterado, emendado ou substituído.

| Ponto | Commit | Conteúdo |
| --- | --- | --- |
| 1 | `13e2e920b6337ab120e5b328e2c210ec6289d011` | Implementação aprovada da 4.1a |
| 2 | `63240b69e46e5e6fb2b5e422d5fe12309399cbaa` | Planejamento da 4.1b corrigido |
| 3 | `4be0f008b62c8f93b8db0aa996ba6320b2cbc3c0` | 4.1b.1 e 4.1b.2 aprovadas |
| 4 | `790f7ee18e3e3429438ce80d6fd95fd687261097` | 4.1b.3 aprovada; último estado com o legado presente |

**Reversão da remoção da 4.1b.4.** Substitui a regra 4 para este caso:

```
git restore --source=790f7ee --staged --worktree -- src/content/aws-global-infra tools/knowledge/migration/read-legacy.mjs tools/knowledge/migration/snapshot-m01.mjs tools/knowledge/package.json
```

- **Origem:** `790f7ee`, não `63240b6`. Os seis arquivos do legado são idênticos nos dois commits, mas o `package.json` não: o de `790f7ee` mantém o `read-reference.test.mjs` no `npm test` (4.1b.2) e traz de volta o script `snapshot:m01`. O `package.json` não constava da regra 4.
- **`--staged` é obrigatório:** as remoções foram feitas com `git rm` e ficam registradas no índice. Sem `--staged`, o índice continuaria marcando os arquivos como removidos.
- **Documentos não são restaurados** (planejamento, relatório e `tasks.md`). Uma reversão é registrada por nota datada, dizendo o que foi desfeito e por quê.
- **Conferência:** `git diff --stat 790f7ee` mostra só documentos; `npm test` dá 214/214; o build dá `a6b3ef5a…`.
- **Continua proibido:** `reset`, `commit --amend`, `rebase` e qualquer reescrita dos pontos de restauração.

### 17.8 Riscos e prevenção

| Risco | Prevenção |
| --- | --- |
| Perda de cobertura ao aposentar 3 testes | SHA-256 da fotografia, teste A1/A2 e a última comparação com o legado registrada na 4.1a |
| A mudança de escopo enfraquecer a fidelidade | Mapeamento da 17.3; P1 e P2 |
| Extrator apagando ou regravando dados | Modo só verificação; teste B15 |
| Documentação orientando a criar `src/content/<módulo>` | Atualização dos READMEs (D8) |
| Hash do build mudar sem motivo | B10 com parada obrigatória |
| Finais de linha CRLF na leitura da fotografia no Windows | Normalização no `read-reference`, como o `adapter.test` já faz |
| Diferença no adaptador além do comentário | B14: diff do arquivo restrito às linhas do comentário; testes A1–A6 |
| Lacunas do Linux | Herdadas e já aceitas (seção 16) |
| Um retorno restaurar documentos de planejamento antigos | Dois pontos de restauração; documentos nunca voltam a versões anteriores (17.7) |
| A regra de inclusão deixar passar perda ou alteração | Identidade, ocorrência única e igualdade do item gerado (17.9); casos de P1 |

### 17.9 Regras de comparação e de busca (definitivas, 2026-12-10)

Os formatos e schemas reais foram conferidos em 2026-12-10: `knowledge/schema/*.schema.json`, os arquivos de `knowledge/` e `tools/knowledge/src/validate.mjs`.

#### 17.9.1 Arquivos exclusivos do M01

- **Quais são:** os 100 arquivos de `modules/m01-infra-global/`.
- **Regra:** igualdade byte a byte com o que foi gerado, ~~depois da normalização de fim de linha para LF que o `.gitattributes` já impõe~~ *(trecho substituído em 2026-12-10: sem nenhuma normalização)*. O conjunto de arquivos da pasta tem de ser igual ao gerado, sem arquivo a mais nem a menos.
- **Revisão de 2026-12-10 (auditoria de aprovação da 4.1b.2, decisão do Israel):** a comparação é **estrita**, sem nenhuma normalização, inclusive de fim de linha. O `.gitattributes` já impõe LF, então o verificador não normaliza nada em silêncio. CRLF, BOM, CR isolado, espaços e bytes UTF-8 inválidos num arquivo do módulo são divergências, mesmo que o conteúdo JSON seja igual. Um teste da P1 demonstra isso, em memória e com arquivos gravados numa cópia temporária.

#### 17.9.2 Entidades globais compartilhadas

- **Quais são:** os 70 arquivos de entidade gerados pela migração, 65 `active` e 5 `sketch`. O número 65 das decisões se refere às `active`; a regra vale para os 70, que **não** são reclassificados como exclusivos do M01.
- **Por que inclusão:** as entidades pertencem ao catálogo global e podem ser compartilhadas por outros módulos e universos, que as citam (`mentionedIn`) ou lhes acrescentam universo secundário (`secondaryUniverses`).
- **Regras:**
  - O arquivo gerado existe no mesmo caminho, e o `id` aparece em um único arquivo de `entities/`. Ausência ou duplicação falha.
  - Cada campo de valor único gerado pela migração tem o mesmo valor. Remover ou alterar um desses campos falha.
  - Cada lista gerada (`aliases`, `acronyms`, `secondaryUniverses`, `mentionedIn`) contém todos os itens gerados, cada um uma única vez e igual ao gerado, sem exigência de ordem (17.9.3).
  - Campos que a migração não gerou podem ser acrescentados.
  - Nunca se exige que o catálogo inteiro seja idêntico ao gerado a partir da fotografia.

#### 17.9.3 Listas: identidade estável, sem exigência de ordem

**Regra geral.** Para cada item gerado pela migração:
1. **Ausente:** a identidade não aparece. **Falha.**
2. **Duplicado:** a identidade aparece mais de uma vez. **Falha.**
3. **Alterado:** o item encontrado difere do gerado, comparando valores JSON sem considerar a ordem das chaves. **Falha.**
4. **Itens não gerados pela migração:** permitidos.
5. **Ordem:** não é exigida.

| Arquivo | Lista | Identidade |
| --- | --- | --- |
| `universes.json` | `universes` (6) | `id` |
| `relations/catalog.json` | `relations` (24) | `id` |
| `ids-ledger.json` | `issued` (109, todos com `id` único) | `id` |
| `ids-ledger.json` | `retired` (vazia na migração) | `id` |
| `sources.json` | `sources` (1) | `id` |
| `decisions/homonyms.json` | `decisions` (1) | **Sem `id`: exceção 1** |
| Entidades | `aliases`, `acronyms`, `secondaryUniverses` (texto; `uniqueItems` no schema) | O próprio valor |
| Entidades | `mentionedIn` (5 entidades `sketch`) | **Sem identificador: exceção 2** |

Na lista `retired` vale também uma regra: nenhum id emitido pela migração pode aparecer nela. Uma aposentadoria silenciosa conta como alteração indevida.

**Exceções propostas para aprovação.** Não há chave inventada: os dois critérios são determinísticos.
- **Exceção 1 (`decisions/homonyms.json`):** a identidade é o par `pair` sem considerar a ordem. Os dois ids são ordenados e unidos por `" | "`. É a mesma chave que o validador já usa para recusar decisões duplicadas (`pairKey`, `validate.mjs:570`, `DECISION_DUPLICATE`). Um par em ordem invertida é o mesmo item.
- **Exceção 2 (`mentionedIn`):** o item é um objeto com `module`, `source` e `note`. Nenhum desses campos é identificador sozinho, e o schema não exige unicidade. A identidade é o conteúdo completo do item em forma canônica (JSON com chaves ordenadas). Cada item gerado tem de aparecer exatamente uma vez. Alterar a nota faz o item gerado ficar ausente, e isso é detectado.

#### 17.9.4 Busca B1 e referências históricas

**Escopo operacional:**
- pastas `src/`, `tools/` (sem `node_modules`) e `tests/` (sem `tests/baseline/build-publicado/`, que é artefato publicado congelado);
- arquivos `package.json`, `vite.config.ts`, `tsconfig.json` e `index.html`;
- os READMEs `README.md`, `tools/knowledge/README.md` e `knowledge/README.md`.

**Termos (expressão regular):** `src/content/aws-global-infra`, `aws-global-infra/`, `src/content/[a-z-]+/` (qualquer subpasta de conteúdo em `src/content/`, incluindo `src/content/redes/`), `content/redes`, `{nodes,relations,content,index}`, `seguindo o módulo AWS`, `read-legacy`, `awsGlobalInfra`, `loadLegacyM01`, `snapshot-m01`, `snapshot:m01`.

**Resultado exigido:** nenhuma ocorrência. `src/content/registry.ts` continua e é referência legítima; o termo de subpasta não o alcança.

**Aplicação em duas fases** *(esclarecimento de 2026-12-10, decisão do Israel)*:
- **Antes da remoção (4.1b.4):** a busca vale para o código e os scripts operacionais. Fora as referências legítimas, só podem aparecer os arquivos e o script que a 4.1b.4 remove.
- **Depois da Fase D (4.1b.5–4.1b.6):** vale para todo o escopo operacional, incluindo os três READMEs.
- **Pendências documentais da 4.1b.5,** identificadas na auditoria da 4.1b.3, que continuam até lá:
  - `README.md`, árvore e "Adicionar um novo universo";
  - `tools/knowledge/README.md`: a linha 11 diz que `extract:m01` "regrava" a extração, e as linhas 39 e 45 citam `read-legacy.mjs` e `snapshot:m01`;
  - `knowledge/README.md`: a linha 5 diz que os arquivos "são gerados por" `extract-m01.mjs`, o que não vale desde a 4.1b.2, porque o extrator só verifica;
  - o comentário obsoleto do cabeçalho de `src/knowledge/adapter.ts` ("Ainda não é usado pelo app").
- **O que a B1 continua detectando:** imports, chamadas, leituras e dependências operacionais reais do legado. As referências legítimas não são eliminadas só para satisfazer a busca textual.

**Revisão dirigida, registrada linha a linha:**
- `README.md`: árvore "Arquitetura" e "Adicionar um novo universo";
- `tools/knowledge/README.md`: lista de scripts e seções "Extração do M01" e "Adaptador";
- `knowledge/README.md`: linhas 3 a 5.

**Critério para distinguir:**
- **Operacional:** caminho, instrução ou estrutura que alguém seguiria hoje. Tem de ser removido ou atualizado.
- **Histórica:** registro datado do que existiu. É permitida.

**Referências históricas legítimas** (fora do escopo, não contam):
- o histórico do Git;
- `docs/baseline/checksums-a1.sha256`;
- `openspec/changes/archive/`;
- os relatórios datados `docs/a3/a3-2-relatorio.md`, `docs/a3/a3-3-relatorio.md` e `docs/a3/a3-4-relatorio.md`;
- este plano;
- na mudança `2026-11-26-a3-catalogo-e-modelo-de-dados`: `design.md`, `tasks.md`, `proposal.md` e o delta `specs/catalogo-conhecimento/spec.md`, cujo requisito de remoção cita o caminho;
- `tests/baseline/build-publicado/`;
- o id `aws-global-infra`: `legacyId`, fotografia, exemplo no `knowledge/schema/module.schema.json` e a asserção negativa do `catalog.test.mjs`;
- *(acrescentadas em 2026-12-10, decisão do Israel; não são dependência operacional):*
  - `tools/knowledge/migration/read-reference.mjs`: o comentário que explica a compatibilidade de formato com `read-legacy.mjs`;
  - `tools/knowledge/test/read-reference.test.mjs`: o comentário de cabeçalho e o título do teste "formato igual ao de read-legacy.mjs…";
  - `tools/knowledge/test/m01.test.mjs`: a expressão regular da asserção negativa que verifica a independência do legado.

**Ensaio em 2026-12-10** (só leitura, legado presente): todas as ocorrências no escopo operacional estão em arquivos da 17.5 (READMEs, extrator, leitores, testes e o próprio legado). Nenhuma está fora dela, e o build publicado não tem nenhuma.

#### 17.9.5 Previsão de testes (revisada em 2026-12-10)

*Tabela revista em 2026-12-10, depois da auditoria da 4.1b.2. "Previsto" guarda a estimativa anterior; "Real" é o número medido na 4.1b.2. Estimativas não são apresentadas como resultado.*

| Grupo | Previsto | Real (4.1b.2, depois da auditoria) |
| --- | --- | --- |
| Linha de base (4.1a) | 189 | 189 |
| Testes do `read-reference.mjs` | +1 (revisto para +6 depois da 4.1b.1) | +6 |
| B15: extrator não grava | +1 | +3 (execução no catálogo real; arquivo divergente numa cópia; lista exata de imports) |
| P1, módulo M01 | +4 | +6 (estrutura, aparição, conteúdo, aresta, arquivo a mais ou a menos, bytes estritos) |
| P1, entidade | +3 | +4 (campo alterado, campo removido, arquivo ausente, id em mais de um arquivo) |
| P1, listas | +3 | +5 (ausente, duplicado, alterado, id em `retired`, listas das entidades) |
| P2 | +3 | +3 |
| Independência do leitor antigo | não previsto | +1 |
| **Total depois da 4.1b.2** | — | **217 (medido)** |
| Comparações aposentadas (B-D5, 4.1b.3) | −3 | ainda não executado |
| **Total ao fim da 4.1b** | cerca de 206 *(previsão anterior)* | **previsão: cerca de 214** |

É só previsão: não é limite nem meta. O número real é registrado na 4.1b.6. Nenhuma cobertura pode ser reduzida para chegar a um número, e casos a mais são bem-vindos.

*Nota de 2026-12-11:*
- o total real ao fim da 4.1b foi **214** (validator 127, m01 36, adapter 37, catalog 8, read-reference 6), registrado na 4.1b.6 (relatório, seção 18);
- as 3 comparações aposentadas saíram na 4.1b.3 (217 − 3);
- a tabela acima fica como estava.

### 17.10 Registro das correções do planejamento (autorizadas pelo Israel em 2026-12-10)

1. **Retorno (bloqueador da auditoria):** a 17.7 mandava restaurar "os arquivos da 17.5" a partir de `13e2e92`, o que apagaria os documentos de planejamento, que não estavam nesse commit. O procedimento foi substituído pelo de dois pontos de restauração. O B14 passou a comparar com o ponto 2.
2. **Busca B1:** os termos antigos não alcançavam a árvore do `README.md` nem a instrução "Adicionar um novo universo". A busca foi ampliada, ganhou revisão dirigida dos três READMEs e uma lista de exceções que inclui `design.md`, `proposal.md` e a spec (17.9.4).
3. **Entidades:** a regra de inclusão foi formalizada para os 70 arquivos de entidade (65 `active` e 5 `sketch`), sem reclassificação (17.9.2). O texto anterior ("itens a mais são permitidos") foi substituído pelas regras da 17.9.
4. **Listas:** identidade por `id`, sem exigência de ordem, detectando ausência, duplicação e alteração. Duas exceções sem `id` têm critério determinístico proposto para aprovação (17.9.3).
5. **Cenário "Nada validado":** restrito ao que a migração do M01 produziu (delta da spec `catalogo-conhecimento`).
6. **Subtarefa 4.1b.5:** limitada, no próprio texto, à correção do comentário obsoleto do adaptador, sem mudança de lógica, comportamento, assinatura ou estrutura. O B14 verifica.
7. **Previsão de testes:** de 190 para cerca de 201, só como previsão (17.9.5). *Revisão posterior (2026-12-10, autorizada com a 4.1b.2):* cerca de 206, porque o leitor tem 6 testes em vez de 1. Continua sendo só estimativa, não limite.
8. *(Acrescentado em 2026-12-10, auditoria de aprovação da 4.1b.2.)* **Comparação estrita e previsões:**
   - A normalização de CRLF na comparação dos arquivos do módulo M01 foi removida (17.9.1), com um teste da P1 para CRLF, BOM e UTF-8 inválido.
   - O B15 passou a conferir a lista exata de imports do extrator e do leitor.
   - A 17.9.5 mostra previsto e real por grupo: 215 medidos na entrega da 4.1b.2, 217 depois das correções e cerca de 214 previstos ao fim da 4.1b.
