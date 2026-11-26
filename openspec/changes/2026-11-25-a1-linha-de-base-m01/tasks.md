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
- [x] 5.1b Substituir os 72 SVG/PNG pelos originais do zip `nexlabs-a1-imagens-originais.zip` (responsável: Israel; a transferência para o computador acrescenta metadados C2PA às imagens) — verificação: Claude relê as imagens do computador e confere com `docs/baseline/checksums-a1.sha256`. Evidência: zip conferido (SHA-256 `c465876e…348d`); `sha256sum -c docs/baseline/checksums-a1.sha256` no clone local → 138/138 OK, incluindo as 55 SVG de `src/assets/aws/` e os 17 PNG de `tests/baseline/reference/`; `grep -rli c2pa src/assets/aws tests/baseline/reference` → vazio; `diff -rq src` contra o backup → idêntico (concluída 2026-11-26)
- [x] 5.2 Commit e push para `Israel-Junqueira/nexlabs-knowledge` (responsável: Israel, no computador dele) — verificação: `git log origin/main` mostra o commit da A1. Evidência: depois de `git fetch origin`, `origin/main` = HEAD local = `c26b0f240bedfa5b702bd87011ece302b69cf86f` ("A1: linha de base do M01 (backup, OpenSpec, capturas e interações)"); `git status` limpo (concluída 2026-11-26)
- [x] 5.3 Conferir o repositório remoto (responsável: Claude, depois do push) — verificação: arquivos e hashes conferem. Evidência: em um `git clone` limpo de `origin/main` (`c26b0f2`) numa pasta temporária: `sha256sum -c` → 138/138 OK; build publicado `tests/baseline/build-publicado/index.html` = `ea4cf901…d6d1`; nenhuma ocorrência de `c2pa`; todos os entregáveis presentes; `git ls-files` sem `node_modules/`, `dist/`, `.env`, chaves ou credenciais; varredura `AKIA`/`BEGIN PRIVATE KEY`/`ghp_`/`github_pat_`/`aws_secret_access_key` sem ocorrências; `openspec validate` válido. Reexecução no Windows 11 (Node 24.20, Chromium do Playwright): `interactions.mjs` → 20/20 no build do repositório (`npm ci && npm run build`) e 20/20 no build publicado. Comparação de pixels contra a referência Linux → até 2,24% (diferença de renderização de fontes entre sistemas, não é regressão); controle no mesmo ambiente (publicado × repositório, ambos capturados no Windows) → maior diferença 0,0053%, aprovado. Referências não foram regeneradas (concluída 2026-11-26)

## Observações da verificação final (para a A2, sem alteração agora)

- `docs/baseline/checksums-a1.sha256` registra o estado do commit `c26b0f2`. Este `tasks.md` foi atualizado depois, só para registrar a verificação final, e por isso é o único arquivo que diverge no `sha256sum -c` a partir do commit seguinte (137/138 OK + `tasks.md`). Os demais 137 arquivos, incluindo as 72 imagens e todo o app, continuam conferindo. O checksums não foi regenerado.

- `tests/package.json` não declara `playwright`; na verificação ele foi instalado com `npm install --no-save playwright`.
- `interactions.mjs` não cria a pasta de saída (`tests/output/`) e encerra com `ENOENT` ao gravar o JSON quando a pasta não existe (o resultado 20/20 é impresso antes do erro).

## Workflow follow-up

- Arquivar esta mudança (`openspec archive 2026-11-25-a1-linha-de-base-m01`) somente depois da aprovação da A1 pelo Israel.
- A2 só começa com autorização explícita.
