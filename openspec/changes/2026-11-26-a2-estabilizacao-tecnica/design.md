# Design

## Context

Achados da verificação final da A1 (ver proposal.md). O app usa Tailwind CSS v4 pelo plugin do Vite; quase todo o visual vem de CSS próprio em `src/index.css`, e o Tailwind contribui com o reset (preflight) e alguns utilitários. No v4, sem configuração, o Tailwind detecta fontes automaticamente: varre o projeto inteiro, respeitando o `.gitignore`. Por isso, palavras em arquivos `.md` de `docs/` e `openspec/`, ou um `dist/` antigo fora do `.gitignore`, viram utilitários no CSS final.

## Goals / Non-Goals

**Goals:**
- `dist/index.html` com o mesmo SHA-256 para o mesmo código, independentemente de documentação, testes ou builds anteriores.
- Testes instaláveis com `npm ci` e sem dependências implícitas.
- Roteiro de interações que termina com código 0 quando tudo passa.

**Non-Goals:**
- Alterar regras visuais, conteúdo ou comportamento do M01.
- Regenerar as referências ou mudar o limite de 0,05%.
- Corrigir a diferença de fontes entre sistemas operacionais (é uma característica do ambiente, não um defeito).

## Decisions

- **`@import 'tailwindcss' source(none)` + `@source '../src'` + `@source '../index.html'`.** Desliga a detecção automática e lista só o que é app. Alternativas descartadas: (a) adicionar `docs/` e `openspec/` ao `.gitignore`, o que é impossível porque eles precisam ser versionados; (b) `@source not` para cada pasta, que é frágil porque toda pasta nova exigiria lembrar de excluí-la.
- **Prova automatizada, não só um hash anotado.** `tests/baseline/build-reproducible.mjs` monta duas cópias limpas, roda `npm ci` e build em cada uma, suja uma delas com `.md` e um `dist/` antigo cheios de nomes de utilitários e exige o mesmo SHA-256 nos quatro builds. Ele foi executado com o CSS antigo (reprovou) e com o novo (aprovou), o que mostra que o teste detecta o problema.
- **Versões exatas nos testes** (`playwright` 1.63.0, `pixelmatch` 7.2.0, `pngjs` 7.0.0) e lockfile atualizado. O Playwright fixo também fixa a revisão do Chromium, o que reduz a variação das capturas entre máquinas.
- **`mkdirSync(dirname(out), { recursive: true })`** antes de gravar o JSON de interações.
- **A spec passa a nomear o ambiente da comparação**, registrando o que a verificação no Windows mostrou: entre sistemas operacionais a comparação é informativa; para regressão, compara-se publicado × candidato no mesmo ambiente.

## Risks / Trade-offs

- [O CSS gerado muda em relação ao build publicado, porque perde utilitários que vinham de textos fora de `src/`] → Sem efeito visível: comparação das 17 cenas contra a referência no mesmo ambiente (Linux): maior diferença 0,0030%, dentro do ruído de 0,0065% medido na A1.
- [Um utilitário usado só em arquivo fora de `src/` deixaria de existir] → Hoje não há nenhum; se um dia houver, ele precisa entrar num `@source` explícito, o que torna a dependência visível.
- [O manifesto `docs/baseline/checksums-a1.sha256` referencia caminhos da mudança da A1 que o arquivamento moveu para `openspec/changes/archive/`] → O manifesto é a fotografia do commit `c26b0f2` e deve ser conferido contra esse commit; ele não é regenerado.
