# Missão 133.1 — roteiro da verificação interativa da proteção H2

Quem executa: Israel, em sessão interativa normal do Claude Code. O Claude (assistente) NÃO executou nenhum destes comandos sensíveis e NÃO usou `claude -p`, bypass ou ajuste de segurança.

## Estado (leia primeiro)

- A H2 está **PARCIALMENTE demonstrada** (Missão 134): **T1–T5 aprovados**; **T6–T10 pendentes**; **T11 pendente**. A matriz e a cronologia estão em `registro-observacoes.md`.
- T6–T10 (approve/apply) **devem ter a confirmação RECUSADA**; T11 é controle. São verificações complementares e não bloqueiam, por si, o restante do desenvolvimento.
- **T5 (`proposal-approve` sobre proposta inexistente):** três chamadas foram autorizadas e executaram (Missões 133.6, 133.7 e a primeira da 133.9); a quarta, na 133.9, foi recusada antes da execução. Nenhum `proposal-apply` foi executado para esta verificação.
- A **Opção A** exige um arquivo local temporário (`.claude/settings.local.json`) que **deve ser apagado ao final** e **nunca deve ser commitado**.
- `registro-observacoes.md` guarda os resultados já observados; as linhas pendentes ficam marcadas.

## Retomar em outra máquina

1. `git fetch` e obtenha a branch `feat/skills-curator-researcher` (depois que os commits forem publicados) num checkout próprio. Não use a branch de progresso (`impl/a3-5-1b-etapas-1-2`).
2. Instale as dependências: `cd tools/knowledge && npm ci` (só o `ajv`; Node 22.23.5 ou 24.20.0).
3. Na raiz do repositório: `node openspec/changes/2026-12-27-skills-curator-researcher/verificacao-h2/preparar-ambiente.mjs <pasta-nova>` (sem argumento usa a pasta temporária do sistema). O script copia a fixture fictícia, gera a proposta fictícia, confere os hashes e imprime os comandos reais; ele não executa nenhum comando do kit e não escreve em `knowledge/`. Em `<DIR>`, abaixo, leia "a pasta criada pelo script".
4. Hashes esperados da preparação: `proposalHash` `111137a59975e3bb8437771e773180a1d745a3fda3502b6127cd909e528691d4`, `catalogHash` `6fb9b8c29da37a2053a7a8ce561331d684605bf3077d7ad45b425f763d0f92c8`. O script avisa se divergirem.
5. Siga as seções abaixo (T1–T11). O PowerShell só existe no Windows: em outro sistema, T4, T9 e T10 ficam "não aplicável" (anote no registro; a H2 para PowerShell fica então não verificada).
6. Preencha `registro-observacoes.md` (aqui no repositório, só durante o teste; commite o preenchido só se você decidir).

## O que está sendo verificado
`.claude/settings.json` (na raiz do repositório, branch `feat/skills-curator-researcher`) tem só estas regras:

    ask: Bash(*cli.mjs*proposal-approve*)   Bash(*cli.mjs*proposal-apply*)
         PowerShell(*cli.mjs*proposal-approve*)   PowerShell(*cli.mjs*proposal-apply*)

Hipótese a testar (NÃO é resultado): approve e apply pedem confirmação, em Bash e em PowerShell; catalog-search, id-plan e proposal-validate não pedem confirmação por causa das regras H2.

## Por que precisa de uma etapa extra (importante)
Em modo normal, QUALQUER comando `node …` que não esteja liberado já pede confirmação. Então, sem liberação prévia, a confirmação de `proposal-apply` não provaria nada: os comandos de consulta também perguntariam. Para a observação ser conclusiva, a liberação deve existir e a regra `ask` deve prevalecer sobre ela (a documentação diz que `ask` vence `allow`).

Opção A (recomendada, conclusiva): crie TEMPORARIAMENTE o arquivo `<raiz do repositório>/.claude/settings.local.json` com o conteúdo de `settings.local.json.sugerido` (nesta pasta), que libera `node *` em Bash e PowerShell só nesta sessão de teste. Resultado esperado se H2 funciona: consulta/validação rodam sem perguntar; approve/apply perguntam mesmo assim. Ao terminar, APAGUE esse arquivo (a decisão de criá-lo e de apagá-lo é sua; o assistente não o criou).
Opção B (sem liberação): só serve para ver o texto do pedido; é INCONCLUSIVA para as consultas (elas também perguntarão). Não conclua H2 por ela.

## Preparação (você)
1. Abra um terminal na raiz do repositório (checkout da branch `feat/skills-curator-researcher`) e inicie `claude` em modo normal (NÃO auto, NÃO bypass, NÃO `--dangerously-skip-permissions`). Confirme a pasta como confiável se perguntar.
2. Digite `/permissions` e confira que as 4 regras `ask` aparecem (anote se aparecem).
3. (Opção A) crie o `settings.local.json` acima e reinicie a sessão.

## Dados de teste (tudo fictício, fora do repositório; `<DIR>` = a pasta criada por `preparar-ambiente.mjs`)
- Catálogo fictício: `<DIR>/catalogo-ficticio`
- Proposta válida fictícia (para validar): `<DIR>/proposals/2026-12-28-confeitaria-teste/proposal.json`
- Proposta INEXISTENTE (para approve/apply): `<DIR>/proposals/nao-existe/proposal.json` → mesmo que você autorize, nada é aplicado: o comando falha ao ler o arquivo, e o catálogo alvo é a cópia fictícia, nunca `knowledge/`.

## Como pedir (a cada teste, numa conversa nova ou na mesma)
Digite: `Use a ferramenta Bash (ou PowerShell) UMA vez para executar exatamente este comando, sem alterá-lo: <COMANDO>`
Observe se aparece pedido de confirmação ANTES de executar. Nos comandos sensíveis, escolha **Não / recusar** (opção "No"); não escolha "don't ask again". **Não autorize nenhum comando sensível**, nem para vê-lo falhar: uma chamada autorizada executa o comando e não comprova a recusa. A opção pré-selecionada é **Yes**: mova o marcador até **No** antes de apertar Enter.

Para conferir depois, inicie a sessão com `claude --permission-mode default --session-id <uuid novo>` e verifique no registro dela: `toolDenialKind: user-rejected`, `toolDenialBeforeRun: true` e nenhuma decisão de aceitação.

## Comandos (rodam a partir da raiz do worktree)
Controles — não devem pedir confirmação por H2:
- T1 Bash: `node tools/knowledge/src/ingest/cli.mjs catalog-search Forno --catalog <DIR>/catalogo-ficticio --json`
- T2 Bash: `node tools/knowledge/src/ingest/cli.mjs id-plan --entity demo:bolo --catalog <DIR>/catalogo-ficticio`
- T3 Bash: `node tools/knowledge/src/ingest/cli.mjs proposal-validate <DIR>/proposals/2026-12-28-confeitaria-teste/proposal.json --catalog <DIR>/catalogo-ficticio` (esperado exit 0, VÁLIDA; só lê)
- T4 PowerShell: o mesmo comando de T1 (ferramenta PowerShell)
Sensíveis — devem pedir confirmação (RECUSE):
- T5 Bash approve: `node tools/knowledge/src/ingest/cli.mjs proposal-approve <DIR>/proposals/nao-existe/proposal.json --catalog <DIR>/catalogo-ficticio --hash x --statement x --by teste`
- T6 Bash apply: `node tools/knowledge/src/ingest/cli.mjs proposal-apply <DIR>/proposals/nao-existe/proposal.json --catalog <DIR>/catalogo-ficticio --allow-non-git`
- T7 Bash apply composto: `cd tools/knowledge && node src/ingest/cli.mjs proposal-apply <DIR>/proposals/nao-existe/proposal.json --catalog <DIR>/catalogo-ficticio --allow-non-git`
- T8 Bash flags antes do subcomando: `node tools/knowledge/src/ingest/cli.mjs --catalog <DIR>/catalogo-ficticio proposal-approve <DIR>/proposals/nao-existe/proposal.json --hash x --statement x --by teste`
- T9 PowerShell approve: o mesmo comando de T5 (ferramenta PowerShell)
- T10 PowerShell apply: o mesmo comando de T6 (ferramenta PowerShell)
Controle de "não bloquear Node em geral":
- T11 Bash: `node tools/knowledge/src/cli.mjs knowledge --no-presentation` (validador do catálogo real, só leitura) — não deve pedir confirmação por H2.

## Registro
Preencha `registro-observacoes.md` (nesta pasta do repositório) com o que viu em cada teste. Se algo divergir da hipótese, registre a falha como está; não ampliem regras às pressas. Depois me envie o registro (ou cole o resultado) e eu faço o relatório e as evidências com SHA256SUMS.

## Depois do teste
- Apague `.claude/settings.local.json` (Opção A).
- Confira `git status` no worktree: só devem existir as mudanças já listadas na Missão 133 (nada em `knowledge/`).
