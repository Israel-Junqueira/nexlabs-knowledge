# Tasks

Convenção: cada tarefa concluída registra a data de conclusão `(concluída AAAA-MM-DD)`; tarefas abertas registram o responsável.

## 1. Backup e cópia de trabalho

- [x] 1.1 Conferir que o zip da pasta testesite, a cópia de trabalho e o build publicado são o mesmo estado — verificação: `diff -rq` sem diferenças no código e SHA-256 idêntico do build (concluída 2026-11-25)
- [x] 1.2 Gerar `nexlabs-backup-fase1-2026-11-25.zip` com código, build publicado e `SHA256SUMS.txt`, gravar em `testesite\backups` e reler o arquivo do computador — verificação: SHA-256 `b14b771c…74a5` igual nos dois lados (concluída 2026-11-25)

## 2. Repositório e OpenSpec

- [x] 2.1 Criar `.gitignore` (dependências, builds, `.env`, chaves, credenciais) e `.gitattributes` — verificação: arquivos presentes na raiz (concluída 2026-11-25)
- [x] 2.2 Inicializar OpenSpec 2.2.0 em pt-BR e abrir a mudança datada `2026-11-25-a1-linha-de-base-m01` — verificação: `openspec validate` sem erros (concluída 2026-11-26)
- [x] 2.3 Varredura de segredos (chaves AWS, chaves privadas, tokens GitHub/Slack/OpenAI, senhas) — verificação: nenhuma ocorrência (concluída 2026-11-26)
- [x] 2.4 Confirmar que nenhum arquivo do app mudou — verificação: `diff -rq` contra o backup, excluindo apenas pastas novas (concluída 2026-11-26)

## 3. Capturas de referência

- [x] 3.1 Criar `tests/` isolado com captura, comparação e servidor estático — verificação: `node baseline/capture.mjs` termina com 17/17 (concluída 2026-11-25)
- [x] 3.2 Gerar as 17 cenas a partir do build publicado — verificação: `tests/baseline/reference/manifest.json` com 17 cenas e sem erros (concluída 2026-11-25)
- [x] 3.3 Medir o ruído capturando o mesmo build duas vezes e fixar o limite — verificação: maior diferença 0,0065%; limite 0,05% (concluída 2026-11-25)
- [x] 3.4 Comparar o build gerado a partir do repositório com a referência — verificação: aprovado, maior diferença 0,0065% (concluída 2026-11-26)

## 4. Interações

- [x] 4.1 Escrever o roteiro com 20 verificações — verificação: `node baseline/interactions.mjs` (concluída 2026-11-26)
- [x] 4.2 Executar no build publicado e no build do repositório — verificação: 20/20 nos dois (concluída 2026-11-26)
- [x] 4.3 Teste de mutação: build com textos trocados deve reprovar — verificação: I03 e I06 reprovadas, 18/20 (concluída 2026-11-26)
- [x] 4.4 Documentar em `docs/baseline/m01-interacoes.md` — verificação: tabela com resultados das duas execuções (concluída 2026-11-26)

## 5. Publicação no GitHub

- [x] 5.1 Gravar os arquivos de texto no clone local `testesite\nexlabs-knowledge` — verificação: amostra relida do computador com SHA-256 idêntico (concluída 2026-11-26)
- [ ] 5.1b Substituir os 72 SVG/PNG pelos originais do zip `nexlabs-a1-imagens-originais.zip` (responsável: Israel; a transferência para o computador acrescenta metadados C2PA às imagens) — verificação: Claude relê as imagens do computador e confere com `docs/baseline/checksums-a1.sha256`
- [ ] 5.2 Commit e push para `Israel-Junqueira/nexlabs-knowledge` (responsável: Israel, no computador dele) — verificação: `git log origin/main` mostra o commit da A1
- [ ] 5.3 Conferir o repositório remoto (responsável: Claude, depois do push) — verificação: arquivos e hashes conferem

## Workflow follow-up

- Arquivar esta mudança (`openspec archive 2026-11-25-a1-linha-de-base-m01`) somente depois da aprovação da A1 pelo Israel.
- A2 só começa com autorização explícita.
