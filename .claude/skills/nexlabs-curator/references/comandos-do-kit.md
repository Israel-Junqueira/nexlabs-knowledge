# Comandos do kit de ingestão (referência operacional)

Executar a partir de `tools/knowledge/`. Saída `--json` é determinística. Contrato completo: `design.md` D7 e o delta de spec `ingestao-conhecimento`; código: `tools/knowledge/src/ingest/`.

Opções comuns: `--catalog <pasta>` (padrão `../../knowledge`), `--repo <raiz>`, `--json`, `--date AAAA-MM-DD`.

| Comando | Para quê | Grava? | Confirmação interativa |
|---|---|---|---|
| `node src/ingest/cli.mjs catalog-search <termo>… [--batch arq.json] [--kind k] [--universe u]` | candidatos a duplicação (`identical-id`, `exact-name`, `alias`, `acronym`, `near-name`) | não | não |
| `node src/ingest/cli.mjs id-plan --entity <id> --source <id> --claim <id> --module <id> --local <id> --next-module-key [--proposal <proposal.json>]` | ids livres/ocupados e sugestão | não | não |
| `node src/ingest/cli.mjs proposal-validate <proposal.json>` | schema + invariantes + validador sobre a árvore candidata em memória; imprime o resumo completo da proposta, `proposalHash`, `catalogHash` e `statementToApprove` | não | não |
| `node src/ingest/cli.mjs proposal-approve <proposal.json> --hash <proposalHash> --statement "<frase>" --by <nome>` | mostra o mesmo resumo e cria `approval.json` | só `approval.json` | **sim** (humano) |
| `node src/ingest/cli.mjs proposal-apply <proposal.json>` | aplica no catálogo, transacional | `knowledge/` e ledger | **sim** (humano) |

Códigos de saída: 0 ok · 1 conteúdo inválido · 2 pendências · 3 base incompatível, `knowledge/` sujo ou trava ocupada · 4 aprovação ausente/inválida/outro hash · 5 falha na aplicação com restauração · 64 uso incorreto.

`catalog-search --batch`: arquivo JSON com lista de strings ou de `{ "term", "kind"?, "universe"? }`.

A confirmação interativa vem de regras `ask` em `.claude/settings.json` (Missão 133, tarefa 3.2). Ela é uma camada de proteção, não prova de identidade humana.
