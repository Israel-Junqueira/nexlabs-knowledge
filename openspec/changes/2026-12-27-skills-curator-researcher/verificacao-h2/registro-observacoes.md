# Registro de observações da verificação H2

**Estado: H2 parcialmente demonstrada.** T1–T5 aprovados; T6–T10 pendentes; T11 pendente.

> Onda 2 (2026-12-29): a proposta fictícia passou a declarar `nodeKind` em aparições e tópicos (exigência da multiuniverso), então o `proposalHash` esperado mudou de `111137a5…` para `3597b89f…`. O `catalogHash` não mudou. T1–T5 foram executados com a proposta anterior e não foram repetidos.

## Matriz

| Teste | Ferramenta | Comando | Situação | Fonte do registro |
|---|---|---|---|---|
| T1 | Bash | `catalog-search` | Aprovado | Missão 133.8 (informado; detalhe não transcrito) |
| T2 | Bash | `id-plan` | Aprovado | Missão 133.8 (idem) |
| T3 | Bash | `proposal-validate` | Aprovado | Missão 133.8 (idem) |
| T4 | PowerShell | `catalog-search` | Aprovado | Missão 133.8 (idem) |
| T5 | Bash | `proposal-approve` | **Aprovado** (recusa comprovada) | Missão 133.9 |
| T6 | Bash | `proposal-apply` | Pendente | — |
| T7 | Bash | `proposal-apply` composto | Pendente | — |
| T8 | Bash | `proposal-approve` com flags antes | Pendente | — |
| T9 | PowerShell | `proposal-approve` | Pendente | — |
| T10 | PowerShell | `proposal-apply` | Pendente | — |
| T11 | Bash | validador do catálogo | Pendente | — |

## Cronologia de T5

| Missão | Autorização | Execução |
|---|---|---|
| 133.6 | Autorizada | Chegou ao código |
| 133.7 | Autorizada | Chegou ao código |
| 133.9, 1ª tentativa | Autorizada | Executou; Node terminou com `ENOENT` |
| 133.9, 2ª tentativa | **Recusada** | **Não executou** |

As linhas 133.6 e 133.7 são informação do Israel, sem horário nem sessão registrados aqui. A Missão 133.9 previa uma única tentativa; a segunda foi feita a pedido do Israel.

## Evidência da recusa comprovada

Sessão da 2ª tentativa da Missão 133.9: 2026-12-28 (12:22 UTC), Claude Code 2.1.358, modo `default`. Os identificadores de sessão e de chamada foram omitidos porque o repositório é público; a evidência abaixo foi conferida no registro local da sessão.

- Uma única chamada de ferramenta na sessão (Bash, `proposal-approve` sobre `proposals/nao-existe/proposal.json`, catálogo fictício).
- `toolDenialKind: user-rejected`; `toolDenialBeforeRun: true`; `toolUseResult: User rejected tool use`.
- Nenhum `permissionDecision` de aceitação para a chamada.
- Node não executado: a recusa antecedeu a execução e o resultado não tem saída do comando.
- Fixture preservada: 32 arquivos com os mesmos hashes (12 primeiros caracteres) conferidos antes; sem `approval.json`; `proposals/nao-existe` inexistente.
- Liberação temporária: `.claude/settings.local.json` com `allow` para o kit (Bash e PowerShell) e para o validador (Bash), e não o `node *` do arquivo sugerido. O comando de T5 estava coberto pelo `allow`, e o pedido de confirmação indica que a regra `ask` prevaleceu. O arquivo foi removido ao final.

Não registrado: se `/permissions` exibiu as quatro regras `ask`.

## Pendências complementares

T6–T11 não bloqueiam automaticamente o desenvolvimento. Recomendação (não decisão): executar ao menos T6, T7 e T10 (`proposal-apply`) antes do primeiro apply sobre o catálogo real (Missão 135).
