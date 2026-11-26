# Testes de linha de base do M01

Isolados do app: têm `package.json` próprio e não alteram dependências nem o build do site.
Requisitos: Node 20+. As dependências têm versão exata (`playwright` 1.63.0, `pixelmatch` 7.2.0, `pngjs` 7.0.0) e estão travadas no `package-lock.json`.

```bash
cd tests && npm ci
npx playwright install chromium   # baixa o Chromium compatível com o Playwright declarado (uma vez por máquina)

# 1. build atual do app
(cd .. && npm ci && npm run build)

# 2. capturar o build atual e comparar com a referência (limite padrão 0,05%)
node baseline/capture.mjs output/candidato
node baseline/compare.mjs baseline/reference output/candidato 0.05 output/diff

# 3. roteiro de interações (a pasta de destino é criada automaticamente)
node baseline/interactions.mjs output/interacoes.json

# 4. prova de build reproduzível (duas cópias limpas + documentação e dist/ antigo alterados)
node baseline/build-reproducible.mjs
```

- `baseline/reference/` — 17 cenas geradas do build publicado (`baseline/build-publicado/index.html`). Não regenerar sem aprovação.
- `NEXLABS_DIST=<pasta>` troca a pasta servida (ex.: `NEXLABS_DIST=baseline/build-publicado`).
- As capturas de referência foram geradas em Chromium/Linux. Em outro sistema (ex.: Windows) a diferença de renderização de fontes faz a comparação contra a referência ser apenas informativa; para checar regressão, capture o build publicado e o candidato na mesma máquina e compare os dois:

```bash
NEXLABS_DIST=baseline/build-publicado node baseline/capture.mjs output/publicado-local
node baseline/capture.mjs output/candidato-local
node baseline/compare.mjs output/publicado-local output/candidato-local 0.05
```
