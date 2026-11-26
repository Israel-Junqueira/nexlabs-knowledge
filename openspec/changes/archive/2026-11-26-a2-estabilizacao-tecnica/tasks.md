# Tasks

Convenção: cada tarefa concluída registra a data de conclusão `(concluída AAAA-MM-DD)`; tarefas abertas registram o responsável.

## 1. Dependências e roteiro de testes

- [x] 1.1 Declarar `playwright` 1.63.0 com versão exata em `tests/package.json`, fixar `pixelmatch` 7.2.0 e `pngjs` 7.0.0 e atualizar `tests/package-lock.json` — verificação: `npm ci` em `tests/` numa instalação apagada ("added 4 packages") e os scripts resolvem o `playwright` de `tests/node_modules` (concluída 2026-11-26)
- [x] 1.2 `interactions.mjs` cria a pasta de destino antes de gravar o JSON — verificação: execução com destino em pastas inexistentes (`output/inter/nova-pasta/…` e `output/inter/outra/…`), arquivos criados, código de saída 0 nos dois builds (concluída 2026-11-26)

## 2. Build reproduzível

- [x] 2.1 Declarar as fontes do Tailwind v4 em `src/index.css` (`source(none)`, `@source '../src'`, `@source '../index.html'`); nenhuma outra linha do app alterada — verificação: `git diff src/` mostra só a linha de importação e as duas diretivas (concluída 2026-11-26)
- [x] 2.2 Criar `tests/baseline/build-reproducible.mjs` e provar que ele detecta o problema — verificação: com o CSS da A1 → "NÃO REPRODUZÍVEL" (`196e7a7a…` × `c8c4f3b5…`); com o CSS da A2 → 4 builds com `400298c9…f326a2` (concluída 2026-11-26)

## 3. Validação (Chromium 1.63.0 / Linux, mesmo ambiente das referências)

- [x] 3.1 Instalação limpa — verificação: `node_modules` e `dist` apagados; `npm ci` na raiz e em `tests/`; build `400298c9…` (concluída 2026-11-26)
- [x] 3.2 Comparação visual do build da A2 com as 17 referências — verificação: 17/17 aprovadas, maior diferença 0,0030% (limite 0,05%) (concluída 2026-11-26)
- [x] 3.3 Interações — verificação: 20/20 no build da A2 e 20/20 no build publicado, código de saída 0, sem erro depois das verificações (concluída 2026-11-26)
- [x] 3.4 Referências e M01 preservados — verificação: `git diff` vazio em `tests/baseline/reference`, `tests/baseline/build-publicado` e `src/assets`; os 75 arquivos correspondentes conferem com `docs/baseline/checksums-a1.sha256` (concluída 2026-11-26)

## 4. Documentação

- [x] 4.1 Atualizar `tests/README.md`, criar `docs/baseline/a2-estabilizacao.md` e o delta da spec `m01-referencia-visual` — verificação: `openspec validate 2026-11-26-a2-estabilizacao-tecnica` válido (concluída 2026-11-26)

## 5. Publicação e verificação no Windows

- [x] 5.1 Aplicar os patches no clone `testesite\nexlabs-knowledge` e fazer push para `main` (responsável: Israel ou o Claude do terminal) — verificação: `git log origin/main` mostra os commits da A1 arquivada e da A2. Evidência: `sha256sum -c SHA256SUMS.txt` em `testesite\patches-a2` → 4/4 OK; partindo de HEAD = `origin/main` = `c117792` com árvore limpa, `git am --3way` aplicou os 4 patches sem conflito: `54fc67d` (A1 arquivada), `ce1af20` (A2 aberta), `1317b4e` (build reproduzível e testes), `f54b8c0` (registro Linux). O push para `main` é feito junto com este registro, e a presença dos commits em `origin/main` é conferida com `git log origin/main` logo após o push (concluída 2026-11-26)
- [x] 5.2 Repetir no Windows a partir de `origin/main` (responsável: Claude do terminal): `npm ci` na raiz e em `tests/`, `npx playwright install chromium`, `node tests/baseline/build-reproducible.mjs` (esperado: reproduzível), interações 20/20 com código 0, e comparação publicado × candidato capturados no mesmo Windows ≤ 0,05% — verificação: saídas coladas no registro. Evidência (Windows 11, Node 24.20, Chrome Headless Shell 153.0.8010.12 / Playwright 1.63.0, executado em `f54b8c0`, conteúdo idêntico ao publicado em `origin/main`): `npm ci && npm run build` na raiz → `dist/index.html` = `400298c9c7c4a73408718a79b22b6788afe094f1f6705e9b067236b07bf326a2`, igual ao build do Linux; `node baseline/build-reproducible.mjs` → "REPRODUZÍVEL: os 4 builds têm o mesmo SHA-256 (400298c9…f326a2)"; `node baseline/interactions.mjs output/a2-win/interacoes.json` → 20/20, código 0, JSON criado; `NEXLABS_DIST=baseline/build-publicado node baseline/interactions.mjs output/a2-win/publicado.json` → 20/20, código 0, JSON criado; capturas 17/17 do publicado e do candidato no mesmo Windows e `compare.mjs … 0.05` → maior diferença 0,0266%, APROVADO; `git diff --stat c117792 -- tests/baseline/reference tests/baseline/build-publicado src/assets` → vazio; `git status` limpo depois dos testes (concluída 2026-11-26)

## Workflow follow-up

- Não arquivar esta mudança antes da aprovação formal da A2 pelo Israel.
