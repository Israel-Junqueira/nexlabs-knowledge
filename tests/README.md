# Testes de linha de base do M01

Isolados do app: têm `package.json` próprio e não alteram dependências nem o build do site.
Requisitos: Node 20+ e o Chromium do Playwright (`npx playwright install chromium` se ainda não tiver).

```bash
cd tests && npm install

# 1. build atual do app
(cd .. && npm install && npm run build)

# 2. capturar o build atual e comparar com a referência (limite padrão 0,05%)
node baseline/capture.mjs output/candidato
node baseline/compare.mjs baseline/reference output/candidato 0.05 output/diff

# 3. roteiro de interações
node baseline/interactions.mjs output/interacoes.json
```

- `baseline/reference/` — 17 cenas geradas do build publicado (`baseline/build-publicado/index.html`). Não regenerar sem aprovação.
- `NEXLABS_DIST=<pasta>` troca a pasta servida (ex.: `NEXLABS_DIST=baseline/build-publicado`).
- As capturas de referência foram geradas em Chromium/Linux; compare sempre no mesmo tipo de ambiente.
