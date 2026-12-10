# A3.4 — Relatório da tarefa 4.1a (catálogo ligado à aplicação, legado presente)

Data: 2026-12-09 · Branch local `integracao/a3-4` sobre `main` @ `d896c7c` · Especificação: `docs/a3/a3-4-plano.md` · Situação: **implementada e verificada no Windows; validação Linux dispensada em 2026-12-10 (seção 8); aguardando a avaliação formal do Israel (tarefa 4.1a-av)**. **Atualização de 2026-12-10: aprovada formalmente pelo Israel (seção 9).** Sem commit, sem merge e sem push. A 4.1b não foi iniciada.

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
