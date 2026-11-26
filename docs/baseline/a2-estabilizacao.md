# A2 — estabilização técnica (resultados)

Mudança OpenSpec: `openspec/changes/2026-11-26-a2-estabilizacao-tecnica`.
Ambiente da execução abaixo: Chromium headless 1.63.0 (Playwright) sobre Linux, o mesmo ambiente em que as referências foram geradas.

## Build reproduzível

`node tests/baseline/build-reproducible.mjs` monta duas cópias limpas (`npm ci`), gera o build, suja uma das cópias com documentação e um `dist/` antigo cheios de nomes de utilitários do Tailwind, e gera de novo.

| Situação | Resultado |
| --- | --- |
| `src/index.css` da A1 (detecção automática de fontes) | **não reproduzível**: cópias limpas `196e7a7a…`, cópia com documentação alterada `c8c4f3b5…` |
| `src/index.css` da A2 (`source(none)` + `@source`) | **reproduzível**: os 4 builds com `400298c9c7c4a73408718a79b22b6788afe094f1f6705e9b067236b07bf326a2` |

## Comparação visual (mesmo ambiente da referência)

Build da A2 × 17 cenas de referência: todas aprovadas, maior diferença 0,0030% (limite 0,05%; ruído medido na A1: 0,0065%). Referências não foram regeneradas.

## Interações

| Build | Resultado | Código de saída | JSON gravado em pasta nova |
| --- | --- | --- | --- |
| Repositório (A2) | 20/20 | 0 | sim |
| Publicado (Fase 1) | 20/20 | 0 | sim |

## Instalação limpa

`npm ci` na raiz e `npm ci` em `tests/` (sem `--no-save` nem pacotes extras); o Chromium vem do Playwright declarado.

## Observação sobre os checksums da A1

`docs/baseline/checksums-a1.sha256` é a fotografia do commit `c26b0f2`. Depois disso, o `tasks.md` da A1 foi atualizado (`c117792`), e o arquivamento da mudança da A1 moveu os arquivos dela para `openspec/changes/archive/`. Para conferir o manifesto, use um checkout do `c26b0f2`.
