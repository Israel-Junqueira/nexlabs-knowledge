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

## Critério visual no Windows (decisão de Israel, Missão 134.1, 2026-12-28)

- **Critério oficial desta validação:** candidato × build publicado original (`baseline/build-publicado`), capturados na mesma máquina, limite 0,05% por cena.
- **Por que não a referência original:** ela foi gerada em Linux. Nesta máquina, o próprio build publicado original difere dela entre 0,30% e 2,25%, com a diferença no contorno dos textos (renderização de fontes).
- **Mudança visual aceita no M01:** o botão "Universos e módulos" (globo) na barra lateral, necessário para abrir o seletor.
- O critério não altera a referência, que continua sem ser regenerada. Resultados e limitações: [`multiuniverso/VERIFICACAO.md`](multiuniverso/VERIFICACAO.md).

# Testes do progresso v2 (A3.5)

Testes de unidade das funções puras de `src/progress/`, em `tests/progress/unit/`, com `node --test` e sem dependência nova (Dec-91). Os testes importam diretamente os módulos `.ts`: o Node 24 remove os tipos sozinho; o Node 22 precisa de `--experimental-strip-types` (Dec-94). Rodam da raiz do repositório, sem `npm ci`.

```bash
# Node 24.20.0
node --test tests/progress/unit/*.test.mjs

# Node 22.23.5
node --experimental-strip-types --no-warnings --test tests/progress/unit/*.test.mjs

# R24: verificação por mutantes (cada implementação deliberadamente errada precisa derrubar os testes)
node tests/progress/mutants.mjs
node --experimental-strip-types --no-warnings tests/progress/mutants.mjs   # Node 22
```

- O armazenamento é simulado (`unit/helpers.mjs`): espião de leituras e gravações, falhas programadas por chave, nomes divergentes em `key(i)` e "parada" depois da n-ésima gravação. Toda tentativa de gravação na v1, `removeItem` ou `clear` é registrada antes de lançar erro, e o arquivo de teste falha no fim mesmo que o código engula a exceção (R3). O auxiliar `types()` confere o texto de cada aviso visível com o texto do tipo lido da tabela da P23 da especificação (R25). O horário é fixo e injetado.
- Os módulos fictícios usam o namespace `demo`; só os testes leem o `legacy-ids.json` do M01 (R1).
- `mutants.mjs` copia `src/progress/`, os testes, o `legacy-ids.json` do M01 e o plano (para os textos aprovados dos avisos) para `tests/output/mutants/` (não versionado), aplica um mutante por vez e roda todos os arquivos de `tests/progress/unit/`. Um mutante só conta como detectado quando a falha vem do comportamento: uma asserção, sem linha de erro de execução (`TypeError`, `ReferenceError`, `RangeError`, `SyntaxError` ou `Error` comum) impressa pelo executor; o espião da R3; o erro de ligação da Dec-95; ou, nos mutantes cujo comportamento errado é lançar exceção, uma asserção `doesNotThrow`. Os demais aparecem como `INDIRETO`. `MUTANT_DEBUG=<parte do nome>` mostra os erros de execução de um mutante. Nada fora de `tests/output/` é alterado.
- Os testes no navegador (`tests/progress/browser/`) são da 5.1b.
- **Avisos no navegador e família `held-v1e.` (A3.5.1b, I6)**: `node tests/progress/browser/avisos.mjs [saida.json]` (exige `npm run build`; só Chromium). Os cenários da cópia preservada injetam a falha no padrão `held-v1e.*` e **provam que ela disparou**, na chave exata (`expectInjected` e `expectKeys`), no navegador e na lógica pura; sem isso o cenário reprova. O cenário «I6, controle negativo» usa o padrão antigo `held-v1.*` e só passa se a conferência o reprovar.
- **Mutantes `held-v1e:` (I7)**: `MUTANT_ONLY='held-v1e:' node tests/progress/mutants.mjs` (Node 24; no Node 22, `node --experimental-strip-types --no-warnings`). Os casos que eles exigiram estão em `tests/progress/unit/held-v1e-i7.test.mjs`.
- **`r27-encerramento.test.mjs` e o relógio**: o teste «worker vivo e `taskkill` com código 0» usa relógio controlado (`mock.method(performance, 'now', …)`) em vez do relógio e do `sleep` reais. O módulo `tests/progress/r27/encerramento.mjs` (congelado) não foi alterado.
- **Teste real do encerramento (etapa 8, Windows)**: `tests/progress/real/r27-encerramento-real.test.mjs` (11 testes) exercita o `taskkill` e a consulta de processos de verdade, só com processos que ele mesmo cria (árvore de três níveis, órfãos e auxiliares que travam, todos com um marcador único e com proteção de limpeza própria). Fica **fora** da suíte de unidade e dos mutantes (que só percorrem `tests/progress/unit/`) e **não** roda em `node --test tests/progress/unit/*.test.mjs`: rode-o à parte, uma vez em cada Node (no Node 22, com as mesmas flags da suíte): `node --test tests/progress/real/r27-encerramento-real.test.mjs`. Fora do Windows ele é pulado ("teste real só no Windows").
- **Camada de resultados da R27 (etapa 8b)**: `tests/progress/r27/eventos.mjs`, `classes.mjs`, `resultados.mjs` e `relatorio.mjs` (funções puras, sem E/S) têm os testes `unit/r27-eventos.test.mjs`, `r27-classes.test.mjs`, `r27-resultados.test.mjs` e `r27-relatorio.test.mjs` (91 testes), que montam registros no formato de `runExecution` (alguns com o driver falso e worker real). Os 198 mutantes `R27 etapa 8b, …` de `mutants.mjs` trazem um 6º campo opcional, `[[arquivo, trecho do nome do teste]]`: o executor roda só esses testes e exige a detecção por asserção; os mutantes sem o campo rodam a suíte inteira, como antes.
- `tests/progress/browser/held-v1e-motores.mjs`: I8, validação da família `held-v1e.` em navegador real (`--engine chromium|firefox|webkit --out <pasta>`), com fechamento e reabertura do contexto; não é a R27 (Dec-201).
- `tests/multiuniverso/diagnostico-visual*.mjs`: diagnóstico da instabilidade visual (só diagnóstico; não alteram limite, referências nem verificações).
