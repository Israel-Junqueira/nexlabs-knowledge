# A3.4 — Plano: interface usando o catálogo (especificação)

Data: 2026-12-09 · Mudança OpenSpec: `2026-11-26-a3-catalogo-e-modelo-de-dados` (seção 4 do `tasks.md`).

**Situação:**
- Especificação revisada depois das decisões do Israel em 2026-12-09: limite do pacote, conteúdo do carregador, destinos dos leitores do legado, ambientes de validação e comentário do adaptador.
- **A implementação da 4.1a ainda não está autorizada.** Nada aqui está implementado. *(Estado em 2026-12-09, antes da autorização.)*
- **Estado atual (revisão de 2026-12-10):** a 4.1a foi autorizada e implementada em 2026-12-09, sem commit, e verificada no Windows. A validação Linux foi dispensada (seção 16). **A 4.1a fica aberta até a avaliação formal do Israel (4.1a-av).** A 4.1b continua bloqueada (seção 11).
- **Aprovação formal (2026-12-10):** a 4.1a foi aprovada formalmente pelo Israel, verificada no Windows, com o Linux dispensado. Limitações aceitas: Linux sem execução nem aprovação; C6 só com Node 24.20.0; riscos residuais da seção 16; validação Linux obrigatória antes de builds oficiais ou CI nesse sistema. **A 4.1b não está autorizada** (seção 11).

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
4. Mapeamento asserção por asserção do `m01.test.mjs` para a forma com escopo no M01, sem perda de cobertura do M01, revisado pelo Israel.
5. Decisão sobre corrigir o comentário do adaptador na 4.1b (novo SHA-256) ou mantê-lo.
6. Autorização específica do Israel para a 4.1b.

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
4. Para a 4.1b: comentário do adaptador (seção 11, item 5). — *Em aberto.*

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
