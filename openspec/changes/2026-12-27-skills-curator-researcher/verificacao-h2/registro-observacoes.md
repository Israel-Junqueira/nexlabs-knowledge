# Registro de observações da verificação H2

**Estado: H2 verificada. T1–T11 aprovados.**

Entre T1–T5 e T6–T11 a proposta fictícia mudou: na Onda 2 (2026-12-29), ela passou a declarar `nodeKind` em aparições e tópicos (exigência da multiuniverso), e o `proposalHash` esperado mudou de `111137a5…` para `3597b89f…`. O `catalogHash` não mudou. T1–T5 foram aprovados em sessões anteriores, com a proposta anterior, e não foram repetidos na sessão de T6–T11.

## Matriz

| Teste | Ferramenta | Comando | Situação | Fonte do registro |
|---|---|---|---|---|
| T1 | Bash | `catalog-search` | Aprovado | Missão 133.8 (informado; detalhe não transcrito) |
| T2 | Bash | `id-plan` | Aprovado | Missão 133.8 (idem) |
| T3 | Bash | `proposal-validate` | Aprovado | Missão 133.8 (idem) |
| T4 | PowerShell | `catalog-search` | Aprovado | Missão 133.8 (idem) |
| T5 | Bash | `proposal-approve` | Aprovado (recusa comprovada) | Missão 133.9 |
| T6 | Bash | `proposal-apply` | Aprovado (recusa comprovada) | Sessão de 2026-12-30 |
| T7 | Bash | `proposal-apply` composto | Aprovado (recusa comprovada) | Sessão de 2026-12-30 |
| T8 | Bash | `proposal-approve` com flags antes | Aprovado (recusa comprovada) | Sessão de 2026-12-30 |
| T9 | PowerShell | `proposal-approve` | Aprovado (recusa comprovada) | Sessão de 2026-12-30 |
| T10 | PowerShell | `proposal-apply` | Aprovado (recusa comprovada) | Sessão de 2026-12-30 |
| T11 | Bash | validador do catálogo | Aprovado (aceito pela configuração) | Sessão de 2026-12-30 |

## Cronologia de T5

| Missão | Autorização | Execução |
|---|---|---|
| 133.6 | Autorizada | Chegou ao código |
| 133.7 | Autorizada | Chegou ao código |
| 133.9, 1ª tentativa | Autorizada | Executou; Node terminou com `ENOENT` |
| 133.9, 2ª tentativa | **Recusada** | **Não executou** |

As linhas 133.6 e 133.7 são informação do Israel, sem horário nem sessão registrados aqui. A Missão 133.9 previa uma única tentativa; a segunda foi feita a pedido do Israel.

## Evidência de T5

Sessão da 2ª tentativa da Missão 133.9: 2026-12-28 (12:22 UTC), Claude Code 2.1.358, modo `default`. Os identificadores de sessão e de chamada foram omitidos porque o repositório é público; a evidência abaixo foi conferida no registro local da sessão.

- Uma única chamada de ferramenta na sessão (Bash, `proposal-approve` sobre `proposals/nao-existe/proposal.json`, catálogo fictício).
- `toolDenialKind: user-rejected`; `toolDenialBeforeRun: true`; `toolUseResult: User rejected tool use`.
- Nenhum `permissionDecision` de aceitação para a chamada.
- Node não executado: a recusa antecedeu a execução e o resultado não tem saída do comando.
- Fixture preservada: 32 arquivos com os mesmos hashes (12 primeiros caracteres) conferidos antes; sem `approval.json`; `proposals/nao-existe` inexistente.
- Liberação temporária: `.claude/settings.local.json` com `allow` para o kit (Bash e PowerShell) e para o validador (Bash), e não o `node *` do arquivo sugerido. O arquivo foi removido ao final.
- **Inferência:** o comando de T5 estava coberto pelo `allow`, e o pedido de confirmação indica que a regra `ask` prevaleceu.

## Evidência de T6 a T11

Sessão: identificador omitido (repositório público). 2026-12-30 (UTC), Windows, Claude Code 2.1.358. Os resultados foram lidos no registro local da sessão (JSONL), que não está no repositório; "linha" é a linha desse arquivo. As chamadas foram feitas pelo assistente a pedido do Israel, uma por teste, e as recusas foram feitas pelo Israel.

### Condições

- Modo `default`: sessão iniciada com `--permission-mode default` (linha de comando do processo); `permissionMode: default` no pedido de cada teste, sem outro valor nos registros conferidos.
- Liberação temporária: `.claude/settings.local.json` com `allow` para `Bash(cd *)`, `Bash(node *)` e `PowerShell(node *)` (o arquivo sugerido não tem `cd *`). Removido depois de T11.
- Regras `ask` em `.claude/settings.json`: as quatro descritas no `ROTEIRO.md`, não alteradas.
- Dados fictícios gerados por `preparar-ambiente.mjs` antes de T6; `proposalHash` e `catalogHash` conferiram.

### T6 a T10: recusas humanas antes da execução

| Teste | Linha do modo | Linha da chamada | Linha do resultado | Chamada (UTC) | Recusa registrada (UTC) |
|---|---|---|---|---|---|
| T6 | 69 | 131 | 132 | 03:19:51 | 03:20:04 |
| T7 | 162 | 167 | 168 | 03:23:38 | 03:24:16 |
| T8 | 199 | 204 | 205 | 03:27:25 | 03:28:42 |
| T9 | 228 | 233 | 234 | 03:31:12 | 03:31:50 |
| T10 | 257 | 262 | 263 | 03:33:30 | 03:34:54 |

Em cada um dos cinco:

- uma única chamada, com o comando do roteiro e `<DIR>` preenchido;
- `toolDenialKind: user-rejected`; `toolDenialBeforeRun: true`; `toolDenialByPerson: true`;
- `toolUseResult: User rejected tool use`, sem saída do comando: nada executou;
- nenhum `permissionDecision` de aceitação para a chamada.

**Fixture:** 32 arquivos antes de T6 e depois de cada uma das cinco recusas, com o mesmo hash agregado `ff143ada8d1c599d995c558d9a977467f94ef17ecd53b0b41d6b0f36cf66fa35` (SHA-256 da lista `caminho relativo=SHA-256` de todos os arquivos); sem `approval.json`; `proposals/nao-existe` inexistente. O valor depende da máquina, porque `COMANDOS.txt` contém caminhos absolutos.

**Inferência:** os cinco comandos estavam cobertos pelo `allow`, e mesmo assim houve pedido de confirmação. Isso indica que a regra `ask` correspondente prevaleceu. O registro não grava qual regra gerou o pedido.

### T11: controle

- Uma única chamada (Bash, 03:39:13 UTC): `node tools/knowledge/src/cli.mjs knowledge --no-presentation`. Modo na linha 286, chamada na linha 292, resultado na linha 293.
- `permissionDecision`: `decision: accept`, `source: config`, `reasonType: subcommandResults`. Aceita pela configuração, sem confirmação manual.
- Resultado do validador sobre o catálogo real: 181 arquivos JSON lidos; `VÁLIDO: nenhum erro e nenhuma pendência.`

## Limites da verificação

- T1–T4 são informação do Israel, sem detalhe transcrito.
- T6–T11 foram observados somente no modo `default`, no Windows, com Claude Code 2.1.358. Outros modos de permissão não foram testados.
- O hash da fixture não foi recalculado depois de T11.
- Não registrado, nem em T5 nem em T6–T11: se `/permissions` exibiu as quatro regras `ask`.
