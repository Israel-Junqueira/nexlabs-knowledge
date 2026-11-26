# Design

## Context

Desenho aprovado em 2026-11-26 (documento da A3, revisão 3). A A3.1 entrega a base sobre a qual a A3.2 vai extrair o M01: se o contrato e o validador estiverem certos, os dados do M01 entram já verificados.

## Goals / Non-Goals

**Goals:**
- Um contrato verificável para cada tipo de arquivo do catálogo.
- Um validador que recusa o que é inequivocamente errado e transforma semelhanças em decisões registradas, sem bloquear conceitos distintos.
- Testes que provem as duas coisas: cada regra recusa o caso errado e não recusa o caso legítimo.

**Non-Goals:**
- Migrar dados do M01, criar universos reais ou alterar o app.
- Exibir dimensões, afirmações ou evidências na interface.

## Decisions

- **JSON + JSON Schema 2020-12, validado com `ajv` 8.20.0 (D1).** Contratos em `knowledge/schema/`, um por tipo de arquivo, com definições comuns em `common.schema.json`. O `ajv` roda em modo estrito (exceto `strictRequired`, que não aceita `required` dentro de `if/then`).
- **Validador fora do app.** `tools/knowledge/` tem `package.json` e lockfile próprios, como `tests/`. Assim o `package.json` do app e o build não mudam. O `.gitignore` atual (`node_modules/`) já cobre a nova pasta.
- **Duas camadas de regra.** Primeiro o contrato de cada arquivo; só sem erro de contrato rodam as regras entre arquivos (referências, hierarquia, dimensões, ids, homônimos). Isso evita erros em cascata sobre dados malformados.
- **Registro de ids (`ids-ledger.json`) para D7.** A regra "nunca reutilizar" não pode ser verificada só olhando o estado atual. O registro lista tudo o que já foi emitido e o que foi aposentado; o validador exige que todo id em uso esteja registrado, que id emitido e ausente esteja aposentado e que id aposentado não volte. Relações não entram no registro: o id delas é a própria tripla `origem>verbo>destino`, então recriá-la significa a mesma relação.
- **Ids locais `<chave>/<slug>` (D7).** Únicos somando estruturas e tópicos, prefixados pela chave do módulo e só referenciáveis de dentro dele.
- **`nx` com tipos declarados (D4).** `nx:<tipo>/<slug>`, com os tipos permitidos em `vocab/namespaces.json` (`universe`, `module`, `trail`, `lab`). Entidade com namespace de finalidade `nexlabs` é recusada.
- **Evidência separada da afirmação e da fonte (D8).** A qualidade fica na evidência; o tipo, na fonte; o validador nunca deduz um do outro. Fonte `lab-record` exige `conditions` na evidência.
- **Validação (D9).** `validated` exige evidência de apoio `official` ou `primary` e nenhuma evidência contrária sem `resolution`. Objeto `validated` sem afirmações é recusado. `evolved-from` exige afirmação `validated` com `lineage` explícito igual às pontas da relação e evidência `official` ou `primary` de fonte `historical-record`.
- **Homônimos.** Erro só para duas entidades no mesmo namespace com mesmo nome e mesmo qualificador (indistinguíveis na tela). Nome ou alias igual, sigla compartilhada e nomes muito parecidos (distância de edição 1 para nomes de 4 a 7 letras, até 2 a partir de 8) viram pendência até haver decisão `distinct` ou `same`. A normalização tira acentos, pontuação e os prefixos "AWS" e "Amazon".
- **Ícones e diagramas checados contra o app.** O validador lê (sem alterar) `src/assets/aws`, `src/icons/index.tsx` e `src/diagrams/index.tsx`. Um teste prova que todos os ícones e os 20 diagramas usados hoje pelo M01 seriam aceitos.
- **Fixture fictícia fora da AWS.** `tools/knowledge/test/fixtures/base` (cozinha, namespace `demo`) exercita todos os contratos e prova que o modelo não depende da AWS. Nunca é publicada.

## Risks / Trade-offs

- [Leitura dos ícones e diagramas por expressão regular no código do app] → Coberta por teste que compara com tudo o que o M01 usa hoje; se o formato de `src/icons/index.tsx` mudar, o teste falha.
- [O registro de ids só vale se for mantido junto com os dados] → O validador recusa qualquer id em uso fora do registro, então esquecer de registrar não passa despercebido. A garantia contra apagar uma linha do registro virá com a verificação no GitHub Actions (D5, depois da A3).
- [Nomes parecidos geram pendências que exigem decisão] → É intencional (C10 da proposta); a decisão fica registrada e não precisa ser repetida.
