# A3.4 — Relatório da tarefa 4.1a (catálogo ligado à aplicação, legado presente)

Data: 2026-12-09 · Branch local `integracao/a3-4` sobre `main` @ `d896c7c` · Especificação: `docs/a3/a3-4-plano.md` · Situação: **implementada e verificada no Windows; validação Linux dispensada em 2026-12-10 (seção 8); aguardando a avaliação formal do Israel (tarefa 4.1a-av)**. **Atualização de 2026-12-10: aprovada formalmente pelo Israel (seção 9).** Sem commit, sem merge e sem push. A 4.1b não foi iniciada. *Nota de 2026-12-11:* este relatório começou com a 4.1a e passou a registrar toda a A3.4:
- 4.1a: seções 1 a 9;
- planejamento e execução da 4.1b: seções 10 a 18;
- avaliação final: seção 19.

A situação acima é a de 2026-12-10; o estado atual está na seção 19.

## 1. O que foi feito

| Arquivo | Mudança |
| --- | --- |
| `src/knowledge/catalog-core.ts` | **Novo.** `toCatalog(files, prefix)`, puro: normaliza as chaves do glob para o formato de `load.mjs`, ordena, recusa arquivo fora do prefixo, fora da lista permitida, sem conteúdo ou catálogo vazio (`CatalogLoadError`). Exporta a lista permitida (`RUNTIME_PREFIXES`, `RUNTIME_FILES`, `isRuntimeFile`). Sem imports |
| `src/knowledge/catalog.ts` | **Novo.** Só o `import.meta.glob` eager de `knowledge/modules/**/*.json`, `knowledge/entities/**/*.json` e `knowledge/relations/catalog.json`, passado a `toCatalog` |
| `src/content/registry.ts` | `adaptModule(catalog, 'm01')` no lugar do import de `./aws-global-infra`; exportações (`modules`, `activeModule`, `buildIndex`, `KIndex`, `index`) iguais; comentário atualizado |
| `tools/knowledge/test/catalog-cli.mjs` | **Novo.** Executa `catalog-core.ts` e o adaptador em processo separado (Node 22 e 24), como `adapt-cli.mjs` |
| `tools/knowledge/test/catalog.test.mjs` | **Novo.** 9 testes: critério C2, falha alta (D3), glob = lista permitida e ausência de nomes de domínio/módulo (D1), registro usando o catálogo (D2) |
| `tools/knowledge/package.json` | Teste novo no script `test`; descrição menciona a A3.4 |
| `knowledge/README.md` | Linha 3: o app lê esta pasta; quais arquivos entram e quais ficam fora do pacote; legado ainda presente |
| `openspec/.../tasks.md` | Evidências da 4.1a |
| `docs/a3/a3-4-relatorio.md` | Este relatório |

Não mudaram: adaptador, fotografia, `src/content/aws-global-infra/` (4 arquivos, intactos, não importados), componentes, estado, ícones, diagramas, tipos, schemas, vocabulários, dados de `knowledge/`, `tests/`, `vite.config.ts`, `package.json` e `package-lock.json` da raiz.

## 2. Ambiente

| Item | Windows (executado) | Linux |
| --- | --- | --- |
| Sistema | Windows 11 Pro 10.0.26200 | **Não disponível** — nenhuma sessão Linux acessível a partir desta sessão (sem sessão na nuvem conectada; uma sessão remota só veria o GitHub e exigiria push, não autorizado). **Pendente** → **Dispensado** em 2026-12-10 por decisão do Israel; não executado (seção 8) |
| Node.js / npm | v24.20.0 (portátil, SHA conferido) / 11.19.0; complementar: v22.23.5 (portátil, SHA conferido, sem instalação) / 10.9.9 | — |
| Build | Vite 8.3.8, TypeScript 5.8.3, vite-plugin-singlefile 2.3.4, @tailwindcss/vite 4.3.5, React 19.3.1 | — |
| Linha de base visual | Playwright 1.63.0 (chromium-1243), pixelmatch 7.2.0, pngjs 7.0.0 | — |
| Validador | ajv 8.20.0 · OpenSpec 2.2.0 | — |

## 3. Critérios de aceitação

| # | Critério | Resultado (Windows, Node 24.20.0) | Evidência |
| --- | --- | --- | --- |
| C1 | Adaptador = fotografia | **APROVADO** | "A1/A2: o adaptador devolve exatamente a fotografia do M01" passa; SHA-256 da fotografia `cb7960789a9ea21c679ec795eeb8c4ed56283b751899ab97456cbb913a7b694e` = registrado |
| C2 | Caminho do runtime = fotografia = código antigo; chaves = validador; lista permitida suficiente | **APROVADO** | `catalog.test.mjs`: 9/9 (chaves = `loadTree` restrito à lista; = fotografia; = `read-legacy.mjs`; = catálogo inteiro; ordem do glob irrelevante) |
| C3 | 20 interações | **APROVADO** | `interactions.mjs` no candidato: 20/20 |
| C4 | Visual × build publicado ≤ 0,05% | **APROVADO** | 17/17 cenas, maior diferença 0,0016% (`07-popover-relacao-alias`, 25 px); 15 cenas com 0 px |
| C5 | Visual × build de `d896c7c` ≤ 0,05% | **APROVADO** | 17/17 cenas, maior diferença 0,0017% (`07-popover-relacao-alias`, 26 px; `06-cloudfront-relacoes`, 10 px) |
| C6 | Build reproduzível | **APROVADO** | `tests/baseline/build-reproducible.mjs` → "REPRODUZÍVEL": cópias limpas A e B, cópia B com docs e `dist/` antigo alterados e segundo build sobre `dist/` existente, todos `a6b3ef5a…7d1364`, igual ao build local |
| C7 | Novo SHA-256 registrado | **REGISTRADO (Windows)** | `a6b3ef5a52d3eacbe9d5eb3aed5ad69c369ca2c79bef8c6572ac57b0837d1364` (Node 24.20.0 e Node 22.23.5, idêntico); Linux não medido (dispensado, seção 8) |
| C8 | Pacote dentro do limite (+100.000 bruto, +15.000 gzip) | **APROVADO** | +60.677 bytes bruto; +8.083 bytes gzip (seção 4) |
| C9 | Testes, catálogo, tipos, OpenSpec | **APROVADO** | `npm test` 189/189 (180 anteriores + 9 novos); `npm run validate` → 181 JSON, "VÁLIDO: nenhum erro e nenhuma pendência"; `npm run build` (inclui `tsc -p .`) sem erro; `openspec validate --all` 2/2 |
| C10 | Áreas protegidas e independência | **APROVADO** | `git status`: só os arquivos autorizados (seção 6); adaptador `dd88e4b8…b6f7` inalterado; teste D1 confirma carregador sem `m01`, `aws`, `infra-global`, `route53` e sem imports além de `./catalog-core`; nenhuma chave de `localStorage` tocada |

**Node 22.23.5 (Windows, 2026-12-10):** C1, C2, C7 e C9 também verificados (seção 8). **C6 não foi executado com Node 22.23.5.**

**Linux:** C1, C2, C6, C7 e C9 **não foram executados no Linux** e não são declarados aprovados nesse ambiente. Em 2026-12-10 o Israel dispensou essa validação na A3.4 (seção 8); a dispensa não é aprovação de compatibilidade entre sistemas operacionais.

## 4. Tamanho do pacote

Método: bytes de `dist/index.html`; gzip com `node:zlib` nível 9 (Vite informado só como referência).

| Medida | Antes (`d896c7c`) | Depois (4.1a) | Diferença | Limite |
| --- | --- | --- | --- | --- |
| SHA-256 | `400298c9…f326a2` | `a6b3ef5a…7d1364` | — | — |
| Bruto | 884.165 | 944.842 | **+60.677 (+6,9%)** | +100.000 |
| gzip nível 9 | 270.824 | 278.907 | **+8.083 (+3,0%)** | +15.000 |
| brotli | 232.431 | 239.188 | +6.757 | — |
| Vite (gzip informado) | 274,76 kB | 282,33 kB | +7,57 kB | — |

Conteúdo do pacote conferido: marcadores exclusivos dos arquivos excluídos (`issuedOn` do registro de ids, `study-material` de `sources.json`, decisões de homônimos) **não** aparecem no `dist/index.html`; os dados de `modules/` e `entities/` (incluindo `legacyId`, `appearances`, as 5 entidades sketch) aparecem. A diferença real (+60,7 KB) ficou um pouco acima da estimativa (+50 KB) por causa da forma como o Vite embute JSON (cadeias escapadas dentro de `JSON.parse`), e abaixo do limite.

## 5. Problemas encontrados

- Nenhum critério falhou no Windows.
- As diferenças visuais de 25–26 px na cena do popover da relação (e 10 px numa cena do CloudFront) são da mesma natureza das já observadas na Etapa 0 (publicado × candidato 0,0059%): antialiasing de animação, não conteúdo; ficam 30 vezes abaixo do limite.
- O comentário desatualizado do adaptador ("ainda não é usado pelo app") continua lá, por decisão (A4-D4); será avaliado na 4.1b.

## 6. Estado do repositório

- Branch `integracao/a3-4`, HEAD = `main` = `d896c7c` (nenhum commit).
- Modificados: `knowledge/README.md`, `src/content/registry.ts`, `tools/knowledge/package.json`, `openspec/.../tasks.md`; e, desde o Passo 1 (especificação), `openspec/.../design.md`.
- Novos: `src/knowledge/catalog-core.ts`, `src/knowledge/catalog.ts`, `tools/knowledge/test/catalog-cli.mjs`, `tools/knowledge/test/catalog.test.mjs`, `docs/a3/a3-4-relatorio.md`; e, desde o Passo 1, `docs/a3/a3-4-plano.md`; e, desde 2026-12-10, o delta `openspec/changes/2026-11-26-a3-catalogo-e-modelo-de-dados/specs/m01-referencia-visual/spec.md`.
- Total: 12 arquivos diferem da `main` (5 modificados e 7 novos).
- Legado `src/content/aws-global-infra/`: 4 arquivos, sem diferença em relação à `main`.

## 7. Pendências

1. **Linux:** ~~executar C1, C2, C6, C7 e C9 numa sessão Linux quando houver acesso; comparar o SHA-256 com o do Windows~~ — dispensado em 2026-12-10 (seção 8). A exigência volta antes de qualquer build ou verificação em Linux (D5).
2. ~~**Avaliação formal da 4.1a** (tarefa 4.1a-av).~~ — concluída em 2026-12-10 (seção 9).
3. Para a 4.1b: o ajuste dos testes de fidelidade (aprovado pelo Israel em 2026-12-09) será feito lá, com a lista asserção por asserção do que foi adaptado e por quê; nesta etapa nenhum teste existente foi alterado.

## 8. Validação Linux: tentativa e dispensa (2026-12-09/10)

- **Tentativa (2026-12-09):** pacote de transferência gerado fora do repositório (os 11 arquivos da 4.1a, `tar` com SHA-256 `1999091e…2001`; bundle da `main` `1ccd3c06…e2cb`; `dist` do Windows `a6b3ef5a…`; `validar-linux.sh`). A sondagem de uma sessão remota rodou no próprio Windows (`MINGW64_NT-10.0-26200`), não na nuvem. **Nenhum resultado Linux foi obtido.**
- **Dispensa (2026-12-10, decisão do Israel):** C1, C2, C6, C7 e C9 verificados no Windows; **não executados nem aprovados no Linux**. Motivo, garantias perdidas, riscos residuais e condições para voltar a exigir o Linux: `docs/a3/a3-4-plano.md`, seção 16.
- **Verificação complementar com Node 22.23.5** (Windows, portátil, SHA `4a191082…a0e3` conferido, npm 10.9.9, sem instalação no sistema). As duas colunas abaixo são do Windows; nada foi executado no Linux:

| Verificação | Node 24.20.0 | Node 22.23.5 |
| --- | --- | --- |
| `npm test` (`tools/knowledge`) | 189/189 | 189/189 (saída em formato TAP); C1 (fotografia intacta, A1/A2) e os 9 testes do carregador aprovados pelo caminho `--experimental-strip-types` |
| `npm run validate` | 181 JSON, VÁLIDO | 181 JSON, VÁLIDO |
| `npm run build` (com `tsc`) | sem erro, `a6b3ef5a…7d1364` | sem erro, `a6b3ef5a…7d1364` (idêntico) |
| OpenSpec 2.2.0 `validate --all` | 2/2 | 2/2 |
| `build-reproducible.mjs` (C6) | REPRODUZÍVEL | **não executado** |

- **Spec:** na spec `m01-referencia-visual`, o requisito "Build reproduzível do app" passa a remeter ao novo requisito "Entradas do build do app", que lista as entradas de forma fechada, incluindo os dados do catálogo lidos em tempo de execução; delta em `openspec/changes/2026-11-26-a3-catalogo-e-modelo-de-dados/specs/m01-referencia-visual/spec.md`.

## 9. Aprovação formal (2026-12-10)

- **A 4.1a foi aprovada formalmente pelo Israel em 2026-12-10**, com base no parecer técnico e nas evidências deste relatório.
- **Resultado por critério:** C1, C2, C3, C4, C5, C8, C9 e C10 aprovados no Windows; C6 aprovado só com Node 24.20.0; C7 registrado (`a6b3ef5a52d3eacbe9d5eb3aed5ad69c369ca2c79bef8c6572ac57b0837d1364`).
- **Limitações aceitas expressamente:**
  - Linux dispensado, sem execução nem aprovação de testes nesse sistema;
  - C6 executado só com Node 24.20.0, não com Node 22.23.5;
  - riscos residuais de compatibilidade entre sistemas operacionais documentados (plano, seção 16);
  - validação Linux obrigatória antes de builds oficiais ou CI nesse sistema.
- **Tarefas concluídas no `tasks.md`:** 4.0, 4.1a e 4.1a-av. A 4.1 continua aberta, porque inclui a 4.1b. A 4.2 continua aberta.
- **A aprovação da 4.1a não autoriza a 4.1b**, que depende de autorização específica (plano, seção 11).

## 10. Planejamento da 4.1b (2026-12-10)

- A observação da seção 5 sobre o comentário do adaptador ("será avaliado na 4.1b") foi decidida pelo Israel (B-D4): o comentário será corrigido na 4.1b, sem nenhuma outra mudança no adaptador.
- Plano definitivo da 4.1b: `docs/a3/a3-4-plano.md`, seção 17, com as correções finais registradas na 17.10.
- Pontos de restauração: commit local `13e2e92` (esta 4.1a) e o commit local de planejamento corrigido, filho direto dele.
- A 4.1b não foi iniciada.

## 11. 4.1b.1 — Leitor da fotografia (2026-12-10)

Situação: **aprovada tecnicamente pelo Israel em 2026-12-10.** Verificada no Windows; Linux dispensado (plano, seção 16).

**Arquivos criados** (nenhum arquivo rastreado alterado):
- `tools/knowledge/migration/read-reference.mjs`: lê só a fotografia, normaliza CRLF, confere os 9 campos obrigatórios (falha com erro claro se faltar algum) e devolve `{ nodes, groups, relations, content, module }`, com `module = { id, title, tagline, rootId, area }`, no mesmo formato e na mesma ordem de chaves do `read-legacy.mjs`. Pode ser importado (`readReference()`) ou rodado como script, que imprime o JSON.
- `tools/knowledge/test/read-reference.test.mjs`: 6 testes.

**Evidências:**

| Verificação | Resultado |
| --- | --- |
| B2: `read-legacy` × `read-reference`, com o legado presente | Texto JSON idêntico (50.557 caracteres); `nodes` 15.881, `groups` 587, `relations` 8.324, `content` 25.506, `module` 205 caracteres, todos iguais |
| B3: extração a partir do leitor novo | 175/175 arquivos idênticos byte a byte: módulo 100/100, entidades 70/70, compartilhados 5/5 |
| Testes do leitor | 6/6 com Node 24.20.0 e com Node 22.23.5: formato e contagens (95 nós, 5 grupos, 36 arestas, 95 conteúdos); reconstrução da fotografia byte a byte; script = função; leitura restrita à fotografia pelo modelo de permissões do Node; erro claro com fotografia incompleta; SHA-256 intacto depois das leituras |
| Controles da restrição de leitura | `read-legacy` com a mesma permissão: acesso negado; `read-reference` sem permissão para a fotografia: acesso negado |
| Suíte existente | `npm test` 189/189, sem mudança; `npm run validate` VÁLIDO; `openspec validate --all --strict` 2/2 |
| Fotografia | `cb7960789a9ea21c679ec795eeb8c4ed56283b751899ab97456cbb913a7b694e` antes e depois |
| Legado, adaptador e catálogo | Inalterados: 4 arquivos de `src/content/aws-global-infra/`, `read-legacy.mjs`, `extract-m01.mjs`, `snapshot-m01.mjs`, adaptador `dd88e4b8…b6f7` e dados de `knowledge/` |

**Observações:**
- Os 6 testes ainda rodam à parte (`node --test test/read-reference.test.mjs`). A inclusão no `npm test` fica para a 4.1b.2, por decisão do Israel.
- O plano previa 1 teste do leitor (17.9.5); são 6. A previsão total de testes da 4.1b passa de cerca de 201 para cerca de 206, e continua sendo só previsão.
- O arquivo de teste foi incluído na lista de arquivos da 4.1b (plano, seção 17.5).
- Nenhuma subtarefa posterior foi iniciada.

## 12. 4.1b.2 — Testes e extrator migrados para a fotografia (2026-12-10)

Situação: **todos os critérios da 4.1b.2 aprovados na execução; aguardando a avaliação do Israel.** *Atualização de 2026-12-10: reaberta pela auditoria de aprovação; correções na seção 13.* Verificada no Windows; Linux dispensado (plano, seção 16).

**Arquivos alterados:**
- `tools/knowledge/migration/extract-m01.mjs`: só verifica. Lê a fotografia (`readReference`), gera a extração em memória com `buildKnowledge` (corpo idêntico byte a byte ao anterior) e compara com o catálogo por `verifyM01`, que é uma função pura e devolve a lista de divergências. `readKnowledgeTexts` só lê. Saíram `loadLegacyM01`, `tsFlag` e `writeKnowledge`, e as funções de gravação de arquivos não são mais importadas. Script: código 0 se íntegro, 1 se divergente; opção `--knowledge <pasta>` no lugar de `--out`. Lista ou arquivo compartilhado sem regra de identidade faz a verificação parar, em vez de inventar uma chave.
- `tools/knowledge/test/m01.test.mjs`: migrado conforme o plano (17.3), com provas inversas e B15.
- `tools/knowledge/package.json`: `test/read-reference.test.mjs` no script `test`. O `snapshot:m01` continua até a 4.1b.4.
- `docs/a3/a3-4-plano.md`: previsão de testes atualizada para cerca de 206 (17.9.5, B8 e 17.10), só como estimativa.

**Testes antes e depois:**

| Arquivo | Antes | Depois |
| --- | --- | --- |
| `validator.test.mjs` | sem mudança | sem mudança |
| `m01.test.mjs` | 14 | 34 (14 mantidos + 20 novos) |
| `adapter.test.mjs` | sem mudança | sem mudança (4.1b.3) |
| `catalog.test.mjs` | 9 | 9 (4.1b.3) |
| `read-reference.test.mjs` | 6, à parte | 6, no `npm test` |
| **`npm test`** | **189** | **215** |

A previsão era de cerca de 206 ao fim da 4.1b, já descontando as 3 comparações que saem na 4.1b.3. Depois dela, o total previsto é 212. *Nota de 2026-12-10: a previsão de 212 é histórica, do momento da entrega. Foi superada pelas correções da auditoria, que levaram a contagem medida a 217 e a previsão ao fim da 4.1b a cerca de 214 (seção 13).* A diferença vem de casos a mais na P1 e no B15, e continua sendo só previsão.

**Os 14 testes mantidos:**
- Os testes 1, 6, 7 e 10 não mudaram.
- Teste 2: passou a ser determinismo mais verificação completa (175 = 100 + 70 + 5) por `verifyM01`.
- Testes 3, 5, 8 e 9: contagens e restrições valem para as entidades, relações e fontes geradas pela migração (65 `active`, 5 `sketch`, 24 relações, 12 em Fundamentos). Afirmações e validações de outros módulos não contam.
- Teste 4: os sketches vêm da classificação.
- Testes 11 a 14: a entrada é a fotografia, e as asserções não mudaram.

**Provas inversas** (cópias em memória; o catálogo nunca é tocado):
- **P1, 14 testes, todos detectam a alteração:**
  - módulo: estrutura, inclusive mudança só de espaços com o mesmo conteúdo JSON; aparição; conteúdo; aresta; arquivo a mais ou a menos;
  - entidade: campo alterado, campo removido, arquivo ausente, id em mais de um arquivo;
  - listas: item ausente (relações, universos, ids), duplicado (fontes, ids, par de homônimos invertido duplicado), alterado (universo, homônimo, id emitido, relação `validated`), id emitido em `retired`, item de `mentionedIn` ou de `acronyms` alterado ou removido.
- **P2, 3 testes, todos passam:**
  - módulo e entidades fictícios da fixture `d01`, fora da AWS;
  - itens novos em todas as listas compartilhadas, em `mentionedIn` e `secondaryUniverses`, e campos novos numa entidade gerada;
  - par de homônimos invertido e listas em outra ordem.

**Extrator não grava (B15):**
- Rodando no catálogo real, os SHA-256 de todos os arquivos de `knowledge/` ficam iguais antes e depois, e nenhuma função de gravação aparece no código.
- Numa cópia temporária com um arquivo do M01 divergente, o extrator falha (código 1), indica o arquivo e não grava nada.
- Rodando com a leitura restrita a `tools/knowledge` e `knowledge/`, ele passa, o que prova que não lê o legado.

**Resultados:**

| Verificação | Node 24.20.0 | Node 22.23.5 (npm 10.9.9) |
| --- | --- | --- |
| `npm test` | 215/215 | 215/215 |
| `npm run validate` | VÁLIDO | VÁLIDO |
| `npm run extract:m01` | íntegro, nada gravado | íntegro, nada gravado |
| `npm run build` (`tsc` + Vite) | sem erro; `a6b3ef5a…7d1364` (igual à 4.1a) | não executado |
| `openspec validate --all --strict` | 2/2 | — |

**Integridade:**
- `knowledge/`: 198 arquivos com SHA-256 iguais à linha de base, tirada antes da primeira execução do verificador.
- Fotografia: `cb7960789a9ea21c679ec795eeb8c4ed56283b751899ab97456cbb913a7b694e`.
- Adaptador: `dd88e4b8…b6f7`.
- Sem diferença: legado, `read-legacy.mjs`, `snapshot-m01.mjs`, `adapter.test.mjs`, `catalog.test.mjs` e `validator.test.mjs`.

**Não executado nesta etapa, por pertencer a outras subtarefas ou estar dispensado:**
- Linux (seção 16);
- C3–C5 (o pacote do app tem o mesmo hash da 4.1a);
- C6 (4.1b.6);
- B1 (4.1b.4);
- B5 (4.1b.3);
- build com Node 22.

**Pendência documental conhecida, prevista na 4.1b.5:** `tools/knowledge/README.md` (linha do `extract:m01`, que "regrava") e `knowledge/README.md` (linha 5) ainda descrevem o extrator como gravador.

## 13. 4.1b.2 — Correções da auditoria de aprovação (2026-12-10)

Situação: **4.1b.2 reaberta no `tasks.md` antes das correções; correções aplicadas e verificadas; aguardando nova aprovação formal do Israel.** *Atualização de 2026-12-10: aprovada formalmente (seção 14).*

**Achados da auditoria corrigidos:**
1. **Comparação estrita byte a byte.** Saiu a normalização `replace(/\r\n/g, '\n')` na comparação dos arquivos do módulo M01 (`extract-m01.mjs`).
   - O texto lido em UTF-8 mantém BOM e terminadores de linha.
   - Bytes inválidos viram U+FFFD, que a extração nunca contém; o verificador interrompe se a extração contiver U+FFFD.
   - Por isso, texto igual equivale a bytes iguais.
2. **Teste novo da P1:** "comparação estrita de bytes, sem normalização". São detectados arquivo inteiro em CRLF, CRLF numa linha, quebra final em CRLF, BOM e byte UTF-8 inválido, em memória. CRLF, BOM e byte inválido também são detectados em arquivos gravados numa cópia temporária do catálogo e lidos por `readKnowledgeTexts`. A cópia restaurada volta a ficar íntegra.
3. **B15 reforçado:** um teste novo confere a lista exata de imports do extrator e do leitor.
   - Extrator, `node:fs`: `readFileSync`, `readdirSync`, `statSync`.
   - Leitor, `node:fs`: só `readFileSync`.
   - Ficam recusados import dinâmico, `require`, importação não nomeada, `fs/promises`, `child_process` e rede.
   - Nenhum nome importado de `node:fs` pode gravar, truncar ou excluir.
4. **Plano sincronizado:**
   - 17.9.1: nota datada;
   - 17.9.5: previsto e real por grupo;
   - B8: 215 e 217 medidos, cerca de 214 previstos;
   - 17.10: item 8.

   A spec (requisito "Regra de inclusão" e cenário "Diferença só de bytes no módulo M01") e o `design.md` (B-D2) agora dizem "sem normalização".

**Os testes novos realmente discriminam.** Fiz uma prova de mutação numa cópia temporária, fora do repositório:
- com a normalização de CRLF recolocada, o teste de bytes falha ("arquivo inteiro em CRLF não foi detectado");
- com `writeFileSync` importado de `node:fs`, ou com um import de `node:fs/promises`, o teste de imports falha;
- na cópia sem mutação, os dois passam.

**Testes:** `m01.test.mjs` foi de 34 para 36. **`npm test` foi de 215 para 217.** Previsão ao fim da 4.1b: cerca de 214.

## 14. 4.1b.2 — Auditoria final e aprovação formal (2026-12-10)

Situação: **aprovada formalmente pelo Israel em 2026-12-10.** A auditoria final não encontrou bloqueadores. Verificada no Windows; Linux dispensado (plano, seção 16).

**Ajustes de legibilidade feitos na auditoria final**, sem mudança de comportamento:
- **`m01.test.mjs`:** a variante "BOM no início" já continha os bytes `EF BB BF`, mas como caractere literal invisível no código-fonte. Foi trocada pelo escape `\uFEFF`, com asserções de que a variante começa com `EF BB BF` e de que o resto é igual ao original. Um U+FFFD literal do mesmo teste foi trocado pelo escape `\uFFFD`.
- **`extract-m01.mjs`:** o U+FFFD literal da guarda foi trocado pelo escape `\uFFFD`. A comparação continua exatamente `texts[p] !== want`, sem nenhuma normalização.

Nenhum dos dois arquivos tem mais caracteres invisíveis.

**Provas de mutação**, feitas numa cópia fora do repositório; o teste de bytes falha em todos os casos:

| Mutação | Resultado |
| --- | --- |
| Extrator remove o BOM antes de comparar | "BOM no início não foi detectado" |
| Extrator normaliza CRLF | "arquivo inteiro em CRLF não foi detectado" |
| Extrator apaga U+FFFD | "byte UTF-8 inválido não foi detectado" |
| Variante do teste sem BOM | A asserção dos bytes `EF BB BF` falha |
| Imports de gravação no extrator (`writeFileSync`; `node:fs/promises`) | O teste B15 de imports falha (seção 13) |
| Nenhuma (controle) | Os testes passam |

**Resultados finais:**

| Verificação | Node 24.20.0 | Node 22.23.5 (npm 10.9.9) |
| --- | --- | --- |
| `npm test` | 217/217 | 217/217 |
| `npm run validate` | VÁLIDO | VÁLIDO |
| `tsc` e build | sem erro; `a6b3ef5a52d3eacbe9d5eb3aed5ad69c369ca2c79bef8c6572ac57b0837d1364`, igual ao da 4.1a | não executado (previsto só no Node 24) |
| `openspec validate --all --strict` | 2/2 | — |

**Integridade:**
- `knowledge/`: 198 arquivos com SHA-256 iguais à linha de base.
- Fotografia: `cb7960789a9ea21c679ec795eeb8c4ed56283b751899ab97456cbb913a7b694e`.
- Adaptador: `dd88e4b8…b6f7`.
- Sem diferença: legado, `read-legacy.mjs` e `snapshot-m01.mjs`.
- Commits de restauração `13e2e92` e `63240b6` íntegros.

## 15. 4.1b.3 — Comparações com o legado aposentadas e ícones lidos da fotografia (2026-12-10)

Situação: **implementada e verificada; aguardando avaliação e aprovação formal do Israel.** O legado continua presente (a remoção é da 4.1b.4). *Atualização de 2026-12-10: aprovada formalmente pelo Israel, depois da auditoria independente (ver "Auditoria e aprovação", no fim desta seção).*

**Alterações** (só testes; plano, seções 17.2 D5–D7 e 17.6 B5–B8; decisão B-D5):
- `adapter.test.mjs`: saem a leitura de `read-legacy.mjs` e os testes "a fotografia é igual ao KnowledgeModule do código antigo" e "A1: igual também ao M01 lido agora do código antigo". Continuam o SHA-256 da fotografia e "A1/A2: o adaptador devolve exatamente a fotografia do M01" (B6).
- `catalog.test.mjs`: saem a leitura do legado e o teste "C2: caminho do runtime é igual ao M01 lido agora do código antigo". Os outros 8 continuam (B7).
- `validator.test.mjs`: a leitura de ícones e diagramas deixa de usar expressões regulares sobre `nodes.ts` e `content.ts` e passa a ler a fotografia: `area`, grupos, nós, `purpose`, `useCases`, `table` e `diagram`. Uma varredura de todos os campos `icon` e `diagram` da fotografia confere que a leitura não deixa nada de fora. Resultado: 85 ícones e 20 diagramas, nenhum ausente no app (B5). Antes da troca, as duas leituras foram comparadas e deram os mesmos conjuntos.

A justificativa da aposentadoria ficou nos comentários de cabeçalho dos dois arquivos: a igualdade código antigo = fotografia foi comprovada pela última vez na 4.1a e fica protegida pelo SHA-256 da fotografia.

**Provas**, numa cópia fora do repositório:

| Prova | Resultado |
| --- | --- |
| `adapter`, `catalog` e `validator` novos, sem `src/content/aws-global-infra`, `read-legacy.mjs` e `snapshot-m01.mjs` | 37, 8 e 127 passam |
| Mesmos testes do commit `4be0f00`, sem o legado (controle) | ~~Os três arquivos falham~~ *Correção da auditoria:* `adapter` e `catalog` falham ao carregar (leem o legado no início); no `validator`, falha 1 dos 127 testes (a leitura de ícones) |
| Leitura de ícones sem `table` | O teste falha (o ícone `firewall` só aparece em `table`) |
| App sem um ícone usado (`aws-cloud`) | O teste falha e aponta o ícone |
| Leitura sem os ícones de grupos | Equivalente: todos os ícones de grupo também aparecem em nós |

**Contagem:** 217 − 3 = **214**, igual à previsão (validator 127, m01 36, adapter 37, catalog 8, read-reference 6).

**Auditoria e aprovação (2026-12-10).** A auditoria independente (só leitura) reproduziu todos os resultados: 214/214 e VÁLIDO com Node 24.20.0 e com Node 22.23.5, `tsc --noEmit` sem erro, build `a6b3ef5a…7d1364` (944.842 bytes), OpenSpec 2/2, fotografia, adaptador, 198 arquivos de `knowledge/`, legado e os três commits de restauração intactos. A comparação das listas de testes executados (217 antes, 214 depois) mostra só os 3 testes aposentados. **Aprovada formalmente pelo Israel em 2026-12-10.** Três detalhes registrados pela auditoria:
1. O título do teste do validator mudou de "…cobre tudo o que o M01 usa hoje" para "…cobre tudo o que o M01 usa", sem a palavra "hoje". Essa troca não constava da entrega.
2. A prova de mutação de diagrama ausente no app foi feita durante a auditoria, não na entrega: retirado `global-network` da apresentação, o teste falha e aponta o diagrama. Na mesma rodada, as leituras sem `useCases`, sem `purpose` e sem os ícones dos nós também fazem o teste falhar. A leitura sem o ícone da área é equivalente, como a dos grupos: o ícone da área também aparece em nós.
3. Sem o legado, os testes novos passam: 37 do `adapter`, 8 do `catalog` e 127 do `validator`. No controle com os testes de `4be0f00`, falha o `validator` em 1 teste, e não o arquivo inteiro (correção na tabela acima).

## 16. 4.1b.4 — Remoção do legado (2026-12-10)

Situação: **implementada e verificada; aguardando avaliação e aprovação formal do Israel.** Ponto de partida: `790f7ee`. *Atualização de 2026-12-10: aprovada formalmente (ver "Auditoria e aprovação", no fim desta seção).*

**Pré-condição (busca B1 antes da remoção, só código e scripts; plano, 17.4 e 17.9.4):** as ocorrências estavam só nos arquivos removidos, no script `snapshot:m01` e nas exceções registradas na 17.9.4. Nenhuma dependência operacional fora do previsto. Nada em `src/` importava os quatro arquivos do legado.

**Removidos** (com `git rm`, para que as cópias de `build-reproducible.mjs`, montadas com `git ls-files`, também fiquem sem eles; sem commit):
- `src/content/aws-global-infra/`: `content.ts`, `index.ts`, `nodes.ts` e `relations.ts`;
- `tools/knowledge/migration/read-legacy.mjs`;
- `tools/knowledge/migration/snapshot-m01.mjs`;
- o script `snapshot:m01` em `tools/knowledge/package.json` (uma linha a menos; JSON válido).

Os arquivos removidos continuam no histórico do Git.

**Preservados sem diferença:** `extract-m01.mjs` (só verificação), `read-reference.mjs`, `src/content/registry.ts`, `src/knowledge/` (adaptador `dd88e4b8…`), `src/domain/`, todos os testes, o validador, a classificação, a fotografia (`cb796078…694e`) e os 198 arquivos de `knowledge/`.

**Busca B1 depois da remoção:**
- **Código e scripts:** restam só as quatro exceções legítimas da 17.9.4 (`read-reference.mjs:3`, `read-reference.test.mjs:1` e `:24`, `m01.test.mjs:426`).
- **READMEs:** restam as pendências da 4.1b.5 (`README.md:29` e `:45`, `knowledge/README.md:3`, `tools/knowledge/README.md:39` e `:45`), conforme a aplicação em duas fases da 17.9.4.

**Resultados:**

| Verificação | Node 24.20.0 | Node 22.23.5 |
| --- | --- | --- |
| `npm test` | 214/214 | 214/214 |
| `npm run validate` | VÁLIDO | VÁLIDO |
| `extract:m01` (B15) | íntegro; `knowledge/` com o mesmo SHA-256 agregado e as mesmas 216 entradas antes e depois | idem |
| `tsc --noEmit` | sem erro | — |
| Build | `a6b3ef5a52d3eacbe9d5eb3aed5ad69c369ca2c79bef8c6572ac57b0837d1364`, 944.842 bytes, igual ao da 4.1a | — |
| `build-reproducible.mjs` (B11/C6) | REPRODUZÍVEL: 4 builds com o mesmo SHA-256 | não executado (o plano exige só o 24.20.0) |
| `openspec validate --all --strict` | 2/2 | — |

**Não executados nesta etapa** (pertencem à verificação completa da 4.1b.6): interações e comparação visual (B12, C3–C5) e o conjunto B1–B16/C1–C10.

**Auditoria e aprovação (2026-12-10).** A auditoria independente foi só de leitura. **Aprovada formalmente pelo Israel em 2026-12-10.**

**Remoções:** comparadas com `790f7ee`, saíram só os seis arquivos autorizados e a linha `snapshot:m01`. Os documentos receberam só acréscimos, e nada mais foi alterado ou criado.

**Independência do legado**, verificada com uma busca diferente da B1:
- nenhum import relativo aponta para arquivo inexistente, em 45 arquivos de código (os 2 apontados eram strings dentro de asserções);
- nenhuma leitura ou execução operacional cita o legado;
- nenhum script npm o cita;
- as quatro exceções da 17.9.4 foram conferidas uma a uma: são comentários, um título de teste e uma asserção negativa.

**Integridade:**
- fotografia, adaptador, `read-reference.mjs` e `extract-m01.mjs` sem mudança desde `790f7ee`;
- `knowledge/` idêntica antes e depois do `extract:m01`;
- 198 arquivos iguais à linha de base;
- schemas, vocabulários, `ids-ledger`, `src/domain`, `src/state` (chave `nexlabs.progress.v1`) e `src/components` sem diferença.

**Verificações reproduzidas:**
- `npm test` 214/214 e `validate` VÁLIDO com Node 24.20.0 e com Node 22.23.5;
- `tsc --noEmit` sem erro;
- build `a6b3ef5a…7d1364` (944.842 bytes) e REPRODUZÍVEL nos 4 builds;
- OpenSpec 2/2 e `git diff --check` limpo.

**Divergência documental, corrigida junto com a aprovação:** a regra 4 da 17.7 não incluía o `package.json`, apontava como origem o ponto 2 (cujo `package.json` é anterior à 4.1b.2) e não previa `--staged` para as remoções registradas no índice. O procedimento correto está agora na 17.7 do plano, que também passa a listar os quatro pontos publicados.

**Critérios que não pertencem a esta etapa:**
- **4.1b.5:** B1 nos READMEs e o comentário do `adapter.ts` com o novo SHA-256;
- **4.1b.6:** B12 (C3–C5) e B14 completo, ambos ainda **não executados nem concluídos**.

## 17. 4.1b.5 — Documentação e comentário do adaptador (2026-12-10)

Situação: **concluída; aguardando avaliação e aprovação formal do Israel.** Ponto de partida: `e231c56`. *Atualização de 2026-12-11: aprovada formalmente (ver "Auditoria e aprovação", no fim desta seção).* Escopo: plano, D8, B-D4 e revisão dirigida da 17.9.4.

**Revisão dirigida dos READMEs, linha a linha:**

| Arquivo e trecho | Antes | Depois |
| --- | --- | --- |
| `README.md`, árvore "Arquitetura" | `content/aws-global-infra/` com `nodes.ts`, `relations.ts` e `content.ts` | `knowledge/` e `tools/knowledge/` na raiz; `src/knowledge/` (`catalog.ts`, `catalog-core.ts`, `adapter.ts`); `registry.ts` descrito como registro do M01 vindo do catálogo |
| `README.md`, "Adicionar um novo universo" | Criar `src/content/redes/{…}.ts` "seguindo o módulo AWS" | Criar universo, entidades e módulo em `knowledge/` (ids no `ids-ledger.json`), validar com `npm run validate` e registrar em `registry.ts` com `adaptModule` (como manda a D8) |
| `tools/knowledge/README.md`, linha do `extract:m01` | "regrava a extração do M01" | "verifica, sem gravar" (0 íntegro, 1 divergente) |
| `tools/knowledge/README.md`, "Extração do M01" | Lia `src/content/aws-global-infra` via `read-legacy.mjs` e gravava `knowledge/`; testes "em relação ao M01 atual" | Só verificação desde a A3.4; `read-reference.mjs` lê a fotografia; o extrator compara sem gravar; a remoção do código antigo foi registrada; testes em relação à fotografia |
| `tools/knowledge/README.md`, "Adaptador" | "Ainda não é usado pelo app"; regenerar com `snapshot:m01 -- --force`; equivalência "com o M01 antigo" | Usado pelo app desde a A3.4; nenhuma ferramenta regenera a fotografia; equivalência com a fotografia |
| `knowledge/README.md`, linhas 3 a 5 | O conteúdo antigo "continua no repositório até a remoção"; arquivos "são gerados por" `extract-m01.mjs` | Removido na 4.1b.4, só no histórico do Git; gerados na A3.2, e desde a A3.4 o script só verifica |

**Adaptador (B-D4):** saiu "Ainda não é usado pelo app (a ligação é a A3.4)." e entrou "Usado pelo app desde a A3.4: src/content/registry.ts monta os módulos com o catálogo de catalog.ts.".
- **SHA-256:** de `dd88e4b8e51e78f2230500c0437a48830ddb25e6e39fa19460d7d1fec6c5b6f7` para **`302cce879dd9bc3a3ca55ba40f7716d88b802be117f4409b8b49855033c664d6`**.
- **Prova de que só o comentário mudou:** o `git diff --numstat` mostra 1 linha a mais e 1 a menos, dentro do bloco de comentário. As linhas fora de comentário são idênticas. O JavaScript gerado pelo `transpileModule` do TypeScript, sem comentários, é idêntico antes e depois (6.116 bytes).
- **Build:** o hash não muda, porque a minificação remove o comentário.

**Busca B1 completa** (17.9.4, inclusive os três READMEs): restam só as quatro exceções legítimas.

**Busca independente ampliada**, por "regrava", "ainda não é usado", "M01 atual", "legado", "código antigo", nomes dos arquivos removidos e "--force": não sobra nada obsoleto. Restam o arquivo real `src/graph/nodes.tsx`, o conceito "módulo legado" (`legacyId`) no adaptador e na classificação, e a frase nova que registra a remoção.

As citações de `dd88e4b8…` em documentos datados (A3.3, critérios da 4.1a e seções anteriores deste relatório) são registros históricos e continuam como estão.

**Ocorrência durante a etapa, corrigida dentro do escopo.** A primeira redação do comentário ("monta o M01") fez falhar o teste A5 ("o código do adaptador não tem nada específico do M01 ou da AWS"), que procura essas palavras no texto inteiro do arquivo, comentários incluídos. O teste estava certo e não foi alterado. A mesma linha de comentário passou a dizer "monta os módulos". O SHA-256 registrado é o da redação final.

**`knowledge/README.md` e a linha de base dos 198 arquivos:** a linha de base (`find knowledge -type f`) inclui o `knowledge/README.md`, que esta etapa altera por autorização (D8, linhas 3 a 5). Os outros 197 arquivos, todos de dados (JSON e `.gitkeep`), continuam com SHA-256 iguais à linha de base.

**Resultados finais:**

| Verificação | Node 24.20.0 | Node 22.23.5 |
| --- | --- | --- |
| `npm test` | 214/214 | 214/214 |
| `npm run validate` | VÁLIDO | VÁLIDO |
| `extract:m01` | íntegro, nada gravado | — |
| `tsc --noEmit` | sem erro | — |
| Build | `a6b3ef5a…7d1364`, 944.842 bytes, igual ao de `e231c56` | — |
| `openspec validate --all --strict` | 2/2 | — |
| `git diff --check` | limpo | — |

Fotografia: `cb796078…694e`. Dados, schemas, vocabulários, ids, componentes, estado (progresso v1), grafo, `registry.ts`, carregador, testes e ferramentas sem diferença.

**Auditoria e aprovação (2026-12-10 e 2026-12-11).** A auditoria independente foi só de leitura. **Aprovada formalmente pelo Israel em 2026-12-11.**
- **Escopo:** contra `e231c56` mudaram só os 8 arquivos previstos.
- **Adaptador:** uma linha de comentário. O JavaScript compilado sem comentários, as declarações de topo e as linhas de `export` são idênticos. SHA-256 final: `302cce879dd9bc3a3ca55ba40f7716d88b802be117f4409b8b49855033c664d6`.
- **A5:** teste idêntico ao da 4.1a, com a mesma lista de palavras proibidas. Simulações no comentário com "M01", "AWS" e "m01-infra-global" foram barradas.
- **Integridade:** fotografia `cb796078…694e`; os 197 arquivos de dados de `knowledge/` iguais à linha de base, sendo o `knowledge/README.md` a única alteração autorizada entre os 198; schemas, vocabulários, ids, progresso, componentes e ferramentas sem diferença; nenhuma referência ao legado reintroduzida.
- **Verificações reproduzidas:** 214/214 e VÁLIDO com Node 24.20.0 e com Node 22.23.5; `tsc` sem erro; build `a6b3ef5a…7d1364`; OpenSpec 2/2; `git diff --check` limpo.

**Ajustes documentais junto com a aprovação (2026-12-11):**
- a citação do SHA-256 intermediário do adaptador foi retirada da descrição da ocorrência do A5;
- `docs/REPOSITORIO.md`: o repositório é público; especificações, decisões e planejamento aprovado ficam nos documentos versionados do repositório, especialmente no OpenSpec.

**Contexto permanente do projeto** (aprovado pelo Israel em 2026-12-11), para que futuras sessões não percam a visão além da tarefa do momento:
- `docs/VISAO-E-ROADMAP.md` (novo): visão, arquitetura conceitual com a situação de cada conceito, governança, Skills Curator e Researcher (futuras), Universo Fiscal (futuro), roadmap e estado atual;
- `openspec/config.yaml`: resumo no campo `context`, que o OpenSpec inclui nas instruções de todos os artefatos.

O `openspec/project.md` não foi criado, porque no OpenSpec 2.2.0 ele é estrutura legada. Propostas e objetivos futuros (hierarquia de domínio, trilhas, Skills, Universo Fiscal) estão registrados como tal, não como funcionalidades existentes ou decisões aprovadas.

## 18. 4.1b.6 — Verificação completa (2026-12-11)

Situação: **executada, com todos os critérios verificados; aguardando avaliação e aprovação formal do Israel.** *Atualização de 2026-12-11: aprovada formalmente (ver "Auditoria e aprovação", no fim desta seção).* Ponto de partida: `9289ebd` (HEAD = `origin/integracao/a3-4`; `main` = `origin/main` = `d896c7c`). Máquina: Windows 11. As capturas e os resultados estão fora do repositório, no scratchpad da sessão (`a3-4-final/`).

**B12 e C3–C5.** Mesmo procedimento da 4.1a: Playwright 1.63.0 (chromium-1243), pixelmatch 7.2.0, limite de 0,05% por cena. Build do candidato com Node 24.20.0 (`a6b3ef5a…`, idêntico ao da 4.1a). As três séries de 17 cenas (candidato, publicado e `d896c7c`) foram capturadas na mesma sessão.

| Critério | Comparação | Resultado |
| --- | --- | --- |
| C3 | `interactions.mjs` no candidato | **20/20** |
| C4 | candidato × build publicado | **17/17 cenas**; máx. 0,0037% (`01-visao-inicial`, 56 px); 14 cenas com 0 px |
| C5 (forma da 4.1b) | candidato 4.1b × capturas do candidato 4.1a | **17/17**; máx. 0,0059% (`17-laptop-cloudfront`, 64 px); 14 cenas com 0 px |
| C5 (forma da 4.1a) | candidato × build de `d896c7c` (`400298c9…`) | **17/17**; máx. 0,0175% (`08-wavelength`, 266 px) |

O pacote do candidato é idêntico byte a byte ao da 4.1a. Por isso, as diferenças contra a 4.1a são só variação de renderização entre sessões (animação e antialiasing), da mesma natureza das já registradas na 4.1a.

**B14 e C10:**
- **`git diff 63240b6 HEAD`** (commit de planejamento da 4.1b): só arquivos da 17.5, mais três documentos de contexto que não estão nela, aprovados pelo Israel junto com a 4.1b.5 (`docs/VISAO-E-ROADMAP.md`, `docs/REPOSITORIO.md` e `openspec/config.yaml`). Nenhum deles é código ou dado.
- **Sem diferença contra a `main`:** `src/components`, `src/graph`, `src/state`, `src/icons`, `src/diagrams`, `src/domain`, `src/assets`, `App.tsx`, `main.tsx`, `index.css`, `vite.config.ts`, `index.html`, `package.json`, `package-lock.json`, `tsconfig.json`, `tests/baseline`, a fotografia e o `.sha256`, schemas, vocabulários, entidades, módulos, relações, claims, decisões, `ids-ledger.json`, `sources.json`, `universes.json`, `m01-classification.json` e o código do validador.
- **Sem diferença desde `63240b6`:** `registry.ts`, `catalog.ts`, `catalog-core.ts`, `catalog-cli.mjs` e `adapt-cli.mjs`.
- **`knowledge/`:** dos 198 arquivos, só o `README.md` difere da linha de base (D8).
- **Ids e progresso:** `ids-ledger.json` sem diferença; ids exibidos iguais aos da fotografia (A1/A2); chave `nexlabs.progress.v1` e `src/state` sem diferença.
- **Adaptador:** contra `63240b6` (`dd88e4b8…`), mudou 1 linha de comentário, e o JavaScript compilado sem comentários é idêntico. SHA-256 novo: `302cce879dd9bc3a3ca55ba40f7716d88b802be117f4409b8b49855033c664d6` (B-D4). O valor `dd88e4b8…` citado no C10 da 4.1a foi substituído por essa decisão.
- **C10:** `catalog.ts` e `catalog-core.ts` não citam `aws` nem `m01`. O único import não-tipo é `./catalog-core`, o estado aprovado na 4.1a.

**Demais critérios:**

| Critério | Resultado |
| --- | --- |
| B1 / C10 | A busca da 17.9.4 em todo o escopo operacional, READMEs incluídos, só encontra as 4 exceções legítimas |
| B2 | Comprovado antes da remoção (4.1b.1, seção 11). Não pode ser repetido agora, por desenho: o `read-legacy.mjs` foi removido |
| B3 | `extract:m01` íntegro depois da remoção, nos dois Nodes (175 arquivos) |
| B4, B16 | `m01.test.mjs` 36/36 (14 da forma da 17.3, P1 e P2) |
| B5 | Teste de ícones e diagramas (85 e 20) no `validator.test.mjs`, 127/127 |
| B6 / C1 | `adapter.test.mjs` 37/37, inclusive A1/A2 e o SHA-256 da fotografia (`cb796078…694e`, igual ao `.sha256`) |
| B7 / C2 | `catalog.test.mjs` 8/8, sem o código antigo |
| B8 / C9 | `npm test` **214/214** com Node 24.20.0 (npm 11.19.0) e com Node 22.23.5 (npm 10.9.9) |
| B9 / C9 | `validate` VÁLIDO nos dois Nodes; `tsc --noEmit` sem erro (Node 24); OpenSpec `--all --strict` 2/2 |
| B10 / C7 | Build `a6b3ef5a52d3eacbe9d5eb3aed5ad69c369ca2c79bef8c6572ac57b0837d1364`, igual ao da 4.1a |
| B11 / C6 | REPRODUZÍVEL: 4 builds com o mesmo SHA-256 (Node 24.20.0) |
| B13 / C8 | 944.842 bytes, igual à 4.1a. Contra `d896c7c`: +60.677 bytes bruto (limite +100.000) e +8.083 bytes gzip nível 9 (limite +15.000) |
| B15 | `extract:m01` não grava, nos dois Nodes; testes B15 no `m01.test.mjs` |

**O que não foi executado:** o Linux continua dispensado (seção 16). O C6 rodou só com Node 24.20.0, como na 4.1a. O `git diff --check` está limpo.

**Auditoria e aprovação (2026-12-11).** A auditoria independente foi só de leitura. **Aprovada formalmente pelo Israel em 2026-12-11.**

**Recálculo das capturas da execução,** com um script próprio que percorre os PNGs sem depender do manifesto: nenhuma cena em erro, as 17 cenas presentes em todas as séries, e os mesmos números da tabela acima.

**Reprodução numa sessão nova** (build `a6b3ef5a…`; Playwright 1.63.0; pixelmatch 7.2.0; mesma máquina e mesmo procedimento):

| Critério | Execução | Reprodução da auditoria | Limite |
| --- | --- | --- | --- |
| C3: interações | 20/20 | **20/20** | 20/20 |
| C4: × publicado | 0,0037% | **0,0089%** | 0,05% |
| C5: × capturas da 4.1a | 0,0059% | **0,0018%** | 0,05% |
| C5: × `d896c7c` | 0,0175% | **0,0015%** | 0,05% |

Os resultados variam entre sessões por diferenças de renderização e sempre ficaram abaixo do limite de 0,05%.

**Diferença exata de pixels.** Sem a tolerância de 0,1 do método aprovado (`compare.mjs`), a diferença chega a cerca de 0,46%. Ela não é o critério de aprovação. Também aparece entre dois pacotes idênticos byte a byte (4.1a × 4.1b), portanto não indica alteração funcional.

**Demais verificações reproduzidas na auditoria:**
- `npm test` 214/214, `validate` VÁLIDO e `extract:m01` íntegro, com Node 24.20.0 e com Node 22.23.5;
- `tsc --noEmit` sem erro, build `a6b3ef5a…` e REPRODUZÍVEL (4 builds), com Node 24.20.0;
- OpenSpec 2/2 e `git diff --check` limpo;
- B14: 31 caminhos protegidos sem diferença contra a `main`, e os três documentos de contexto confirmados como só documentais (plano, 17.5).

**Evidências visuais:**
- as capturas e os resultados detalhados ficaram no scratchpad das sessões de execução e de auditoria (`a3-4-final/` e `a3-4-auditoria/`), fora do repositório;
- os resultados numéricos e o procedimento estão registrados neste relatório;
- as imagens, cerca de 10 MB por série, não foram versionadas;
- **os arquivos do scratchpad não são armazenamento permanente nem evidência versionada.**

**Correções documentais junto com a aprovação:**
- plano, 17.5: os três documentos de contexto;
- plano, C10: nota histórica sobre o hash do adaptador.

**Estado da A3.4:** 4.1b.1 a 4.1b.6 aprovadas. A **avaliação final 4.1b-av ainda não foi iniciada**, e a A3.4 como um todo aguarda a avaliação final do Israel.

## 19. Avaliação final da A3.4 (4.1b-av) e encerramento técnico (2026-12-11)

Situação: **avaliação favorável, aprovada formalmente pelo Israel em 2026-12-11. A3.4 encerrada tecnicamente. A integração na `main` depende de autorização expressa e separada, ainda não concedida (tarefa 4.2, aberta).** *Atualização de 2026-12-11: integração autorizada e executada (seção 20).*

Ponto de partida: `8c05aa7` (= `origin/integracao/a3-4`); `main` = `origin/main` = `d896c7c`. A avaliação foi só de leitura. Os resultados ficaram no scratchpad da sessão (`a3-4-av/`, `av-build/`), que não é armazenamento permanente nem evidência versionada.

**Reproduzido na avaliação:**

| Verificação | Node 24.20.0 | Node 22.23.5 |
| --- | --- | --- |
| `npm test` | 214/214 | 214/214 |
| `validate` | VÁLIDO | VÁLIDO |
| `extract:m01` | íntegro; SHA-256 dos 198 arquivos de `knowledge/` igual antes e depois | íntegro |
| `tsc --noEmit` | sem erro | não executado |
| Build e C6 | `a6b3ef5a…7d1364`; REPRODUZÍVEL (4 builds) | não executado |
| B12 | C3 20/20; C4 0,0319%; C5 × 4.1a 0,0063%; C5 × `d896c7c` 0,0063%, todos ≤ 0,05% | não executado |
| OpenSpec `--all --strict` | 2/2 | — |

**C4 nesta sessão.** O máximo (0,0319%, cena `15-esc-volta-nivel`) veio de variação de renderização do **build publicado** entre sessões. A mesma cena do candidato deu 0 px entre as três sessões (execução, auditoria e avaliação). A margem ficou em 64% do limite.

**Verificações novas:**
- **Dados do M01**, conferidos por script próprio: 65 entidades `active` e 5 `sketch` sem aparição; 24 tópicos; 6 estruturas; 24 relações do catálogo; 36 arestas (15 `ref`, 7 com `represents`, 14 locais); 95 chaves antigas; nada `validated`.
- **Ledger:** os 70 ids de entidade estão no ledger, sem reutilizar id aposentado. As 24 relações do catálogo têm id derivado e, por desenho, não entram no ledger.
- **Entradas do build (spec `m01-referencia-visual`),** testadas numa cópia fora do repositório: mudar arquivos que não são entrada do build mantém o SHA-256; mudar uma entidade muda o SHA-256, e dois builds seguidos são iguais.
- **Independência de domínio:** o adaptador, `catalog.ts` e `catalog-core.ts` não citam `aws` nem `m01`; `'m01'` fica só no `registry.ts`.
- **Gravação de arquivos:** em `tools/knowledge`, só os testes gravam, e sempre em cópias temporárias.

**Correções documentais aplicadas com o encerramento** (notas datadas, sem reescrever o histórico):
- `tasks.md`: título da seção 4; 4.1, 4.1b e 4.1b-av fechadas; registro na 4.2, que continua aberta;
- `design.md`: estado real da 4.1b;
- plano: situação, referência a B1–B16 e total real de testes (214);
- este relatório: nota no cabeçalho e esta seção;
- `docs/VISAO-E-ROADMAP.md`: estado atual (seção 7).

**Limitações aceitas, mantidas:**
- Linux dispensado (seção 8 e plano, seção 16);
- C6 só com Node 24.20.0;
- B2 sem reexecução possível, porque o leitor antigo foi removido;
- evidências visuais fora do repositório;
- A3.5 obrigatória antes de um segundo módulo aparecer no app;
- entidade compartilhada ainda não exercitada com um segundo módulo.

## 20. Integração na `main` (tarefa 4.2, 2026-12-11)

Situação: **A3.4 integrada na `main` com autorização expressa do Israel.** Tarefa 4.2 concluída.

**Pré-verificações**, repetidas com o hash confirmado `56fe43362b4ac73c2c0eba02ba40391de3c073f5`:
- `integracao/a3-4` local, remota e no GitHub nesse commit;
- `main`, `origin/main` e a `main` do GitHub em `d896c7c`;
- árvore de trabalho limpa;
- os 8 pontos de restauração na ancestralidade;
- o intervalo `d896c7c..56fe433` com exatamente os 8 commits da A3.4, sem merge e com `d896c7c` como ancestral (fast-forward possível).

Na primeira autorização, o hash informado tinha 41 caracteres e não existia no repositório. A integração foi interrompida até o Israel confirmar o hash correto.

**Integração:**
- `git merge --ff-only` de `d896c7c` para `56fe433`, sem commit de merge e sem alterar os 8 commits;
- push da `main` (`d896c7c..56fe433`).

Este registro é o nono commit, só de documentos, feito na `integracao/a3-4` e levado à `main` também por fast-forward. A branch `integracao/a3-4` e os pontos de restauração foram mantidos.

**Pontos de restauração da A3.4:**

| Commit | Conteúdo |
| --- | --- |
| `13e2e92` | 4.1a |
| `63240b6` | planejamento da 4.1b |
| `4be0f00` | 4.1b.1 e 4.1b.2 |
| `790f7ee` | 4.1b.3 |
| `e231c56` | 4.1b.4 |
| `9289ebd` | 4.1b.5 |
| `8c05aa7` | 4.1b.6 |
| `56fe433` | encerramento técnico |

**Próxima etapa:** a A3.5 (progresso v2), que não foi iniciada e depende de autorização específica.
