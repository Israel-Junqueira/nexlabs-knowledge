# Publicação na Cloudflare

Situação em 2026-12-28. A hospedagem está **preparada no repositório e ainda não publicada**: nenhuma configuração da Cloudflare nem do GitHub foi alterada. O diagnóstico foi só de leitura, e a preparação foi feita e testada localmente.

## 1. Decisões aprovadas

Aprovadas por Israel em 2026-12-28.

| Decisão | Observação |
|---|---|
| `nexlabs.com.br` continua com o site institucional atual | já está em produção e divulga outro produto |
| `api.nexlabs.com.br` não é tocada | pertence a outro projeto em produção |
| A plataforma NexLabs Knowledge usará `conhecimento.nexlabs.com.br` | |
| A `main` é a branch de produção | o deploy ainda não está configurado |
| Sem merge nem push na `main` sem autorização específica | |
| A primeira publicação parte da `main` | build validado localmente (seção 3) |
| Hospedagem: Cloudflare Workers com Static Assets, Worker `nexlabs-knowledge` | |
| Acesso público, sem autenticação | por enquanto |
| Deploy pelo GitHub Actions, com Wrangler | substitui o Cloudflare Workers Builds, aprovado antes no mesmo dia (seção 7) |
| Deploy automático, disparado somente por push na `main` (inclusive de merge), se o build e as validações passarem | sem aprovação manual, sem execução manual e sem deploy em pull request |
| Environment `production` limitado à `main`, sem reviewer obrigatório | ainda não configurado |
| Build separado do deploy; secrets apenas na etapa de deploy | guardados no Environment `production` |
| Token restrito ao Worker `nexlabs-knowledge` | ainda não criado; a restrição não foi testada |
| Validação do `wrangler.jsonc` que recusa configuração não autorizada | |
| Actions fixadas por SHA | |
| Worker independente e sem bindings | |
| Previews por branch desativados | inicialmente |
| Node.js e Wrangler com versão fixa | `.node-version` e `package.json` |

### Propostas que aguardam aprovação

Nenhum item abaixo foi aprovado. Nada foi configurado no GitHub ou na Cloudflare, mas alguns valores já estão em uso nos arquivos do repositório.

| Proposta para o ruleset da `main` | Situação |
|---|---|
| Exigir pull request | aguarda aprovação de Israel |
| Exigir o check `build` | aguarda aprovação de Israel |
| Bloquear force push | aguarda aprovação de Israel |
| Zero aprovações obrigatórias | aguarda aprovação de Israel |
| Nenhuma exceção de bypass | aguarda aprovação de Israel |

| Outra proposta | Situação |
|---|---|
| `compatibility_date` 2026-12-17 | em uso em `wrangler.jsonc`; aguarda aprovação de Israel |
| Node.js 24.22.1 | em uso em `.node-version`; aguarda aprovação de Israel |
| Wrangler 4.177.0 | em uso em `package.json`; aguarda aprovação de Israel |
| Content-Security-Policy e demais cabeçalhos | em uso em `public/_headers`; aguarda aprovação de Israel |
| Token de conta, escopo "Individual Workers", papel Editor, com validade e sem permissões de zona, D1, KV ou R2 (seção 9) | ainda não criado; aguarda aprovação de Israel |
| Criar o Worker à mão antes do primeiro deploy (seção 10) | aguarda aprovação de Israel |

## 2. Já registrado em outros documentos

Não são decisões de hospedagem e não são redecididas aqui.

| Registro | Onde | Está na `main`? |
|---|---|---|
| GitHub é a fonte da verdade | `docs/REPOSITORIO.md` e `docs/VISAO-E-ROADMAP.md` | sim |
| Nenhuma gravação de conhecimento sem aprovação explícita do Israel | `docs/VISAO-E-ROADMAP.md`, princípios de governança | sim |
| Ingestão com Researcher, Curator e aprovação vinculada ao hash da proposta | `openspec/changes/2026-12-27-skills-curator-researcher/` | não |
| Hierarquia Domínio → Áreas → Módulos, como direção **proposta, não aprovada** | `docs/VISAO-E-ROADMAP.md` | sim |

## 3. Fatos verificados

Consultas de 2026-12-28: Wrangler 4, requisições `GET` à API da Cloudflare, DNS e HTTPS públicos, Git e arquivos do repositório.

### Conta e zona

- A zona `nexlabs.com.br` está ativa na conta consultada, no plano Free. É a única zona acessível pela credencial.
- Nameservers: `bowen.ns.cloudflare.com` e `shubhi.ns.cloudflare.com`.

### Workers e Pages

| | `nexlabs-site` |
|---|---|
| Domínios personalizados | `nexlabs.com.br`, `www.nexlabs.com.br` |
| Arquivos estáticos | sim |
| Publicações listadas | 9 |
| Última publicação | 2026-10-26 |
| Origem informada nas publicações recentes | Wrangler |

- `api.nexlabs.com.br` é servido por outro Worker, de outro projeto, fora do escopo deste documento.
- A zona não tem rotas de Workers.
- A conta não tem projetos Pages (`wrangler pages project list` e API).
- O Worker `nexlabs-knowledge` ainda não existe.

### DNS e HTTPS públicos

| Nome | Resultado |
|---|---|
| `nexlabs.com.br` | resolve para IPs da Cloudflare (`104.21.16.121`, `172.67.212.86`); responde 200 com o site institucional |
| `www.nexlabs.com.br` | mesmos IPs; redireciona (301) para a raiz |
| `api.nexlabs.com.br` | mesmos IPs; consultado por HTTPS só na raiz |
| `conhecimento.nexlabs.com.br` | o DNS autoritativo responde que o nome não existe, e a busca no painel (DNS → Records), feita por Israel, voltou vazia |
| `aws.nexlabs.com.br` | não resolve publicamente |

### Repositório

- `nexlabs-knowledge` é público no GitHub.
- A branch `feat/skills-curator-researcher` não tem configuração de Wrangler nem de GitHub Actions.
- A `main` tem um único módulo no catálogo, o M01.
- Na consulta à API pública do GitHub, o repositório não tinha GitHub Environments nem regras na `main`.

### Builds comprovados

Nos três casos, `npm run build` gerou um único `dist/index.html`.

| Código | Como foi verificado |
|---|---|
| `main`, commit `6ff8744` | cópia limpa por `git archive`, `npm ci` e `npm run build`; 20 de 20 verificações de interação do M01 aprovadas; mesmos 76 nós de conteúdo do build de referência |
| commit `3cedd54` (`impl/a3-5-1b-etapas-1-2`) | cópia limpa por `git archive`, `npm ci` e `npm run build` |
| `feat/multiuniverso-134-1` | `npm run build` no worktree antes do commit, hoje publicado como `3eb5559`; depois do build só mudou documentação |

### Situação do trabalho no Git

- `feat/multiuniverso-134-1` (navegação multiuniverso) foi publicada no GitHub no commit `3eb5559`. Ela parte de `impl/a3-5-1b-etapas-1-2`. A A3.5.1b permanece incompleta: I1–I5 foram autorizadas e implementadas; I6–I10 e o fechamento de BLQ-1 e BLQ-2 continuam pendentes.
- Os documentos da Missão 134 (`tasks.md`, `ROTEIRO.md` e `registro-observacoes.md` da change do Curator e Researcher) foram commitados e enviados ao GitHub no commit `dd59040`, na branch `feat/skills-curator-researcher`.
- No worktree da Missão 134.1 (`nexlabs-knowledge-134-1`, branch `feat/multiuniverso-134-1`), as cópias desses três documentos continuam **modificadas localmente e preservadas**. Elas não devem ser commitadas nem alteradas nesta etapa. A cópia de `registro-observacoes.md` é anterior à versão enviada e difere dela; as outras duas têm o mesmo conteúdo de `dd59040`.

- O trabalho das Missões 134 e 134.1 descrito acima não está na `main`.
- A configuração inicial de hospedagem (`wrangler.jsonc`, `public/_headers` e versões fixas) está na `main`, integrada a partir da branch `infra/hospedagem-cloudflare`. O workflow e o validador descritos na seção 8 ainda não estão na `main`. Isso não publica o site: a criação do Worker, a configuração do GitHub e o domínio continuam pendentes (seção 10).

## 4. Informações não verificadas

Hipóteses e pontos ainda não testados:

- Execução do workflow no GitHub. Os testes locais foram feitos em Windows; o workflow usa Linux.
- O job `deploy` em Linux. O check do pull request exercita só o `build`; a primeira execução do `deploy` é a própria publicação.
- A concorrência e a conferência do HEAD no GitHub. A conferência foi testada contra um repositório local.
- Se há diferença, ainda desconhecida, entre a leitura do validador e a do Wrangler. Os casos testados não mostraram nenhuma.
- Se um token de conta restrito ao Worker `nexlabs-knowledge`, com papel Editor, é suficiente para o `wrangler deploy`.
- Se o papel Editor é suficiente para publicar um Worker **com bindings**. A documentação [17] indica que sim em alguns casos; não foi comprovado.
- Se o papel Editor de fato impede criar um Worker e publicar em outro, como descreve a documentação [17].
- Se o primeiro deploy, sem `workers.dev` e sem domínio, é aceito como esperado. A simulação (`--dry-run`) não comprova isso.
- Se um domínio ligado pelo painel permanece depois de um deploy sem `routes`.
- Registros DNS da zona além do nome `conhecimento`: tipos, conteúdos, status de proxy e registros de e-mail.
- Repositórios, branches de produção e comandos de build dos Workers atuais.
- Se as publicações dos Workers atuais são manuais ou automáticas. A origem "Wrangler" não indica isso.
- Se a GitHub App da Cloudflare está instalada na conta do GitHub. Nenhum check dela aparece neste repositório.
- Se existe uma Hosted Zone para `aws.nexlabs.com.br` no Route 53. A falta de resolução pública não permite concluir que não exista.
- Tecnologia do site institucional. Os caminhos `/_astro/` sugerem Astro; é uma inferência.

## 5. Limitações do diagnóstico

- A consulta aos registros DNS da zona pela API foi recusada com HTTP 403.
- As consultas ao Workers Builds foram recusadas com HTTP 403.
- Nenhuma permissão adicional foi solicitada.
- O Route 53 não foi consultado.
- A documentação oficial foi lida por trechos, nos pontos comparados.

## 6. Comparação técnica: Pages × Workers

Comparação que embasou a escolha da **plataforma**, feita quando o deploy previsto era o Workers Builds; o mecanismo de deploy mudou depois (seção 7). Pages com integração Git e Workers com arquivos estáticos e Workers Builds, conforme a documentação oficial consultada em 2026-12-28. Os números remetem às fontes.

| Tema | Pages | Workers |
|---|---|---|
| GitHub | por padrão, push na branch de produção gera um deployment de produção [1]; push em outra branch pode gerar um preview [1][4]; os dois automatismos podem ser desativados [1] | conexão do repositório em Settings → Builds [2]; a branch de produção padrão é a padrão do repositório e pode ser trocada [3] |
| Previews | ativados e públicos por padrão; cada PR do próprio repositório ganha uma URL [4] | para branches que não são a de produção, com "Enable Preview Builds" [3]; URLs públicas por padrão; configurações próprias no bloco `previews` [5] |
| Configuração no repositório | o diretório de saída pode ser definido em arquivo ou no painel [6] | `wrangler.jsonc`, `wrangler.json` ou `wrangler.toml`, com `name` e `compatibility_date` [6]; `.jsonc` é o recomendado para projetos novos [11]; o `name` precisa ser igual ao do painel [2] |
| Domínio personalizado | em zona Cloudflare, adicionar pelo painel cria o CNAME [7] | a Cloudflare cria o registro DNS e o certificado [8]; sobre um nome que já tenha CNAME, o painel não adiciona, mas o Wrangler pode substituir o registro [6] |
| Arquivos estáticos | requisições gratuitas e ilimitadas, nos planos free e pago, quando não invocam Functions [12] | requisições gratuitas e ilimitadas; as que invocam o script são cobradas [9] |
| Proteção dos previews | opção "Enable access policy" [4] | Cloudflare Access [5][10] |
| Proteção da produção | possível por procedimento manual com Cloudflare Access, para `pages.dev` e para o domínio personalizado; não se adiciona domínio que já tenha política ativa [13] | Cloudflare Access por Worker ou por hostname; exige Zero Trust [10] |

Fontes:

1. https://developers.cloudflare.com/pages/configuration/git-integration/
2. https://developers.cloudflare.com/workers/ci-cd/builds/
3. https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/
4. https://developers.cloudflare.com/pages/configuration/preview-deployments/
5. https://developers.cloudflare.com/workers/previews/
6. https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/
7. https://developers.cloudflare.com/pages/configuration/custom-domains/
8. https://developers.cloudflare.com/workers/configuration/routing/custom-domains/
9. https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/
10. https://developers.cloudflare.com/workers/configuration/cloudflare-access/
11. https://developers.cloudflare.com/workers/wrangler/configuration/
12. https://developers.cloudflare.com/pages/functions/pricing/
13. https://developers.cloudflare.com/pages/platform/known-issues/
14. https://developers.cloudflare.com/pages/ (indica Workers para sites estáticos e aplicações novas)
15. https://developers.cloudflare.com/workers/ci-cd/builds/configuration/ (configuração do build e permissões do token)
16. https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/
17. https://developers.cloudflare.com/workers/authorization/workers/ (papéis por Worker)
18. https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/
19. https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency
20. https://docs.github.com/en/actions/how-tos/manage-workflow-runs/skip-workflow-runs
21. https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments

## 7. Escolha da plataforma e do deploy

### Plataforma

**Workers com Static Assets**, aprovado em 2026-12-28. Razões da recomendação: a documentação da Cloudflare indica Workers para sites estáticos novos [14]; segue o modelo dos serviços que já existem na conta; a configuração fica versionada; e, se um dia o acesso for restrito, o Cloudflare Access se aplica por Worker ou hostname [10]. Em troca, o Pages é mais simples nos previews.

### Deploy

**GitHub Actions com Wrangler** [18], aprovado em 2026-12-28, no lugar do Workers Builds. O deploy é automático. A comparação abaixo vem da documentação; não foi testada.

| Tema | Workers Builds | GitHub Actions |
|---|---|---|
| Alcance da credencial | o token criado automaticamente edita Workers, KV e R2 da conta e as rotas de todas as zonas [15] | admite token de conta restrito a um Worker [17] |
| Onde fica a credencial | Cloudflare | GitHub, no Environment `production` |
| Configuração | pelo painel | arquivo versionado |
| Publicação | o merge publica | o merge publica, se o build e a validação passarem |
| Manutenção | menor | workflow, secrets e actions |

A razão da troca é o isolamento em relação aos outros Workers da conta.

## 8. Arquitetura

As decisões aprovadas estão na seção 1. O que está marcado como **proposto** aguarda revisão e não é decisão.

| Item | Definição |
|---|---|
| Worker | `nexlabs-knowledge`, novo e independente, só com arquivos estáticos; sem código de servidor e sem bindings |
| Configuração | `wrangler.jsonc`, com `workers_dev: false` e `preview_urls: false`, sem rotas; `compatibility_date` 2026-12-17 (**proposto**) |
| Arquivos | `dist/index.html` e `dist/_headers` |
| Build e deploy | `.github/workflows/deploy.yml`, automático a partir da `main` |
| Validação | `tools/infra/check-wrangler.mjs` |
| Node.js | 24.22.1, lido de `.node-version` (versão **proposta**) |
| Wrangler | 4.177.0, versão exata em `devDependencies` (versão **proposta**) |
| Domínio | `conhecimento.nexlabs.com.br`, em etapa posterior, pelo painel: a validação recusa `routes` no `wrangler.jsonc` |
| Dados | sem API própria; o progresso fica no navegador (`localStorage`) |
| Cabeçalhos | `public/_headers`: Content-Security-Policy e outros de proteção (**proposto**) |

### Workflow

| Job | Quando roda | O que faz | Credencial |
|---|---|---|---|
| `build` | push e pull request para a `main` | valida a configuração, `npm ci`, `npm run build`, guarda `dist/` | nenhuma |
| `deploy` | somente em push na `main`, depois do `build` aprovado | valida, `npm ci --ignore-scripts`, apaga `dist/` e recebe o do `build`, confere o HEAD, valida de novo e publica com o Wrangler | `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID`, só no último passo |

- Se o `build` ou uma validação falhar, aquela execução não publica.
- O único gatilho de publicação é o push na `main`. Não há `workflow_dispatch`. A reexecução, pelo GitHub, de uma execução antiga de push continua possível (seção 9).
- As actions são fixadas pelo SHA do commit, e o workflow pede só permissão de leitura do repositório.
- O `pull_request_target` não é usado, e o job de deploy não roda em pull request.
- A concorrência é do workflow inteiro, por branch, sem cancelar a execução em andamento. O GitHub não garante a ordem da fila.
- Antes de publicar, o job confere se o commit ainda é o HEAD da `main`; se não for, ou se a consulta falhar, para sem publicar.
- O Wrangler é chamado direto pelo Node (`node node_modules/wrangler/bin/wrangler.js`), sem `npx`, para que a configuração do npm não interfira no processo com o token.

### Validação da configuração

O script usa uma lista de permissão para o `wrangler.jsonc`. Todas as chaves abaixo são obrigatórias, e qualquer outra, inclusive de binding, é recusada:

| Chave | Valor aceito |
|---|---|
| `$schema` | `./node_modules/wrangler/config-schema.json` |
| `name` | `nexlabs-knowledge` |
| `compatibility_date` | data existente, `AAAA-MM-DD`, não futura |
| `assets.directory` | `./dist` |
| `workers_dev` | `false` |
| `preview_urls` | `false` |

Também são recusados:

- chave repetida e JSON inválido;
- `\r` fora de `\r\n`, outros caracteres de controle e separadores Unicode, que parsers interpretam de formas diferentes;
- na raiz: `wrangler.toml`, `wrangler.json`, `cloudflare.config.*`, `.npmrc`, `npm-shrinkwrap.json` e arquivos `.env` e `.dev.vars`;
- o redirecionamento de configuração em `.wrangler/`;
- `wrangler` sem versão exata ou que não seja o pacote oficial no lock;
- no `package-lock.json`: pacote de fora do registro do npm ou sem um único `sha512`; `resolved` que não seja o tarball do nome e da versão da entrada; o mesmo `integrity` em pacotes diferentes; e campos ou chaves fora da lista, como `name` e `link`;
- entrada `inBundle` com `resolved` ou `integrity`, ou que o pacote pai não declare em `bundleDependencies` e nas dependências;
- entrada `inBundle` cuja `version` não seja uma versão semver completa (como `1.2.3` ou `2.0.0-rc.1`), inclusive URL ou alias `npm:`;
- no `package.json`, as chaves `overrides`, `workspaces` e `bundledDependencies`, que também pedem pacotes ao npm.

**Especificações de dependências.** No `package.json` e no `package-lock.json` (na raiz e em cada entrada), o validador confere `dependencies`, `devDependencies`, `optionalDependencies`, `peerDependencies` e `bundleDependencies`:

- cada nome precisa ser um nome de pacote do npm, e `bundleDependencies` precisa ser uma lista de nomes;
- cada especificação de dependência precisa ser uma versão ou um intervalo semver, como `1.2.3`, `5.8`, `1.x`, `*`, `^1.2.0 || ^2.0.0`, `>=1.0.0 <2.0.0` ou `1 - 3`;
- são recusados URL, endereço git, `file:` e outros caminhos, atalho do GitHub (`usuario/repo`), alias `npm:`, `workspace:`, tags como `latest`, valor vazio e nomes terminados em `.tgz`, `.tar` ou `.tar.gz`;
- também são recusadas formas semver que o projeto não usa hoje, como espaço depois do operador (`>= 1.0.0`) e metadados de build (`1.0.0+1`).

Mudar o que é autorizado exige mudar o script, o que aparece no diff. O script reduz o risco de configuração indevida; não protege contra quem pode alterar o próprio script ou o workflow.

### Testes locais

Feitos em cópias isoladas, com Node 24.22.1 e sem credencial da Cloudflare:

- bateria de regressão com 139 casos da validação, positivos e negativos, com o resultado e o motivo esperados, repetida sem falhas depois das regras de especificação; o lock atual (229 entradas do registro e 6 incorporadas) é aceito;
- além deles, 74 casos novos das regras de especificação e de `inBundle.version`: 39 recusas (38 eram aceitas pela versão anterior do validador) e 35 formatos legítimos aceitos, entre eles os arquivos atuais em LF e CRLF;
- as 159 especificações distintas do lock atual são aceitas;
- 300.000 textos gerados foram comparados com o leitor de especificações do npm (`npm-package-arg`): nenhum dos 7.520 aceitos foi lido como URL, git, arquivo, pasta ou alias;
- limite conhecido: um pacote pai forjado no lock, com entrada `inBundle` de versão semver válida, é aceito; no teste, o `npm ci` não consultou o servidor local nem instalou o pacote declarado;
- dois bypasses achados na revisão (`inBundle` com origem própria e tarball de outro pacote) eram aceitos pela versão anterior do validador, e o npm os seguia; a versão atual recusa os dois pelo motivo específico;
- comparação com o leitor de configuração do Wrangler (`unstable_readConfig`), em dois conjuntos separados: os 4 arquivos aceitos entre 48 dos casos da regressão e as 909 variações aceitas pelo validador, de 3.000 geradas automaticamente. Em todos, o resultado foi igual ao do arquivo aprovado;
- limites dessa comparação: ela lê a configuração, não executa um deploy; os casos aceitos dos 59 anteriores não foram comparados; o registro guarda só os totais, não cada variação; a execução não incluiu um caso sabidamente divergente para testar o próprio comparador; e os scripts de teste não estão no repositório;
- um `.npmrc` com código injetado é recusado e não afeta a chamada direta pelo Node;
- a conferência do HEAD segue no commit atual e para no commit antigo ou sem resposta;
- validação aprovada com o arquivo atual antes e depois de `npm ci`, depois de `npm ci --ignore-scripts` e depois do build;
- `npm ci` e `npm run build` sem erros, e `index.html` idêntico, byte a byte, ao do build do commit `6ff8744`;
- `npm ci --ignore-scripts` seguido do `deploy --dry-run` chamado pelo Node, sem erros e sem bindings;
- sintaxe do workflow aprovada pelo `actionlint` 1.7.12.

Os cabeçalhos e as 20 verificações do M01 foram testados na integração da hospedagem, com `wrangler dev`. O workflow ainda não rodou no GitHub.

## 9. Segurança e operação

- **Depois de configurado, cada push na `main`, inclusive o de um merge, gera uma tentativa automática de publicação, sem outra confirmação. A publicação depende do sucesso do build, das validações e das verificações de segurança.** Exceção: com `[skip ci]`, `[ci skip]`, `[no ci]`, `[skip actions]`, `[actions skip]` ou o trailer `skip-checks: true` na mensagem do commit, o commit que contém a instrução não gera uma nova execução do workflow [20] (não testado aqui). Isso não cancela uma execução anterior: se ela já passou pela conferência do HEAD, ainda pode concluir o deploy; se ainda não passou, não publica, porque o HEAD mudou. A revisão do diff precisa acontecer antes do merge, que continua exigindo autorização específica.
- **Environment `production`:** guarda os secrets, limitado à branch `main` e sem reviewer obrigatório.
  - A condição no YAML não basta: quem pode escrever no repositório pode alterar o workflow em uma branch ou pull request. É a restrição do Environment à `main` que impede essas execuções de receber os secrets (não testado).
  - Os secrets ficam só no Environment, nunca no nível do repositório. Sem isso, a restrição não vale.
  - Pull requests de forks não recebem secrets (comportamento documentado do GitHub, não testado aqui).
- **Ruleset da `main` (proposto, ainda não aprovado):** exigir pull request, exigir o check `build`, bloquear force push, zero aprovações obrigatórias (porque o autor não aprova o próprio pull request e há um único mantenedor) e nenhuma exceção de bypass.
- **Token:** restrito ao Worker `nexlabs-knowledge`. **Proposto:** token de conta, escopo "Individual Workers", papel Editor, com validade definida e sem permissões de zona, D1, KV ou R2 [17]. O modelo "Edit Cloudflare Workers" não restringe a um Worker.
- **Bindings:** a configuração autorizada não tem nenhum, e a validação recusou todos os casos testados. Não se deve contar com o token para impedir bindings enquanto isso não for testado. Quem altera o repositório também altera a validação.
- **Dependências:** o job com o token não executa scripts de instalação, mas executa o Wrangler e suas dependências conforme o `package-lock.json`. A validação confere de onde vem cada pacote e se a URL corresponde ao nome e à versão; não confere o conteúdo, não compara o `integrity` com o registro e não sabe qual versão é a desejada. Trocar um pacote por outra versão real dele passa. O vínculo de `inBundle` é conferido no próprio lock; o que impede uma origem própria é a ausência de `resolved` e `integrity`. Revisar mudanças no lock. Uma atualização legítima fora dessas regras será recusada e exigirá mudar o script.
- **Isolamento total:** exigiria uma conta Cloudflare separada; isso não foi decidido.
- **Nome do Worker:** um `name` errado publicaria por cima de outro Worker. A validação recusa; a restrição do token ainda não foi testada.
- **Domínio:** usar exatamente `conhecimento.nexlabs.com.br`, depois de conferir que continua sem registro DNS. Declarar `custom_domain` no `wrangler.jsonc` exigiria dar ao token `Workers Routes Write` na zona, que também atende o site e a API [17].
- **Site público:** qualquer pessoa acessa o conteúdo. O hostname também aparece nos registros públicos de certificados.
- **Content-Security-Policy:** usa `'unsafe-inline'`, porque o build embute script e estilo no HTML. Recurso externo novo precisa ser liberado em `public/_headers`.
- **Fontes:** são carregadas do Google Fonts, um serviço de terceiro.
- **Progresso do usuário:** fica no navegador e por endereço. Não passa para outro domínio nem há exportação na interface. A `main` grava no formato v1; integrar a A3.5.1b exigirá testar a migração.
- **Reversão:** rollback pelo painel para resposta rápida e `git revert` na `main` para corrigir de vez; enquanto a `main` não for revertida, um próximo push poderá publicar o problema de novo. Na primeira publicação não há versão anterior do app; o rollback alcança as 100 versões mais recentes, que a Cloudflare sempre mantém, e a propagação não é instantânea [16].
- **Reexecução:** o GitHub permite reexecutar uma execução antiga de push, mas a conferência do HEAD a impede de publicar (testado localmente, não no GitHub). Reexecutar a do HEAD atual publica de novo. A volta a uma versão anterior é pelo rollback do painel ou por `git revert`.
- **Fila:** o grupo de concorrência admite uma execução em andamento e, por padrão, só uma pendente. A que entra na fila cancela a pendente, e o GitHub não garante a ordem [19]. Os casos abaixo seguem essa regra e não foram testados no GitHub.
  - **Novo push com uma publicação em andamento:** a execução nova fica pendente e roda quando a atual terminar; a atual não é cancelada. Se a atual ainda não passou pela conferência do HEAD, para ali; se já passou, publica o commit dela, e a nova publica em seguida. Em ordem normal, nada precisa ser reexecutado, e só a pendente mais recente permanece.
  - **Reexecução antiga:** se for enfileirada enquanto a execução do commit mais novo está pendente, pode cancelar essa pendente. A antiga é barrada pela conferência do HEAD, e a **execução do commit mais novo precisa ser reexecutada**.
  - **Build com falha:** o commit cujo `build` falhou não é publicado. Para as execuções anteriores, depende do ponto em que estão, e o GitHub não garante a ordem da fila [19]:
    - uma execução antiga ainda pendente pode ser substituída por outra mais recente;
    - uma execução em andamento que ainda não passou pela conferência do HEAD é barrada quando verificar que ficou desatualizada;
    - uma execução que já passou pela conferência do HEAD e iniciou o deploy pode terminar a publicação; a falha do `build` mais novo não a interrompe.
- **Rollback depois da A3.5.1b:** voltar do formato de progresso v2 para o v1 pode fazer o app ignorar o que foi gravado em v2.

## 10. Pendências

Publicação, na ordem sugerida. Cada passo que altera o GitHub, a `main` ou a Cloudflare precisa de autorização. O Workers Builds não deve ser conectado.

**Antes do primeiro merge que possa disparar o deploy, o Environment `production` precisa estar criado e configurado para aceitar somente a branch `main`.** Referenciar no workflow um Environment que não existe faz o GitHub criá-lo na execução, sem nenhuma regra de proteção e sem secrets [21]: a restrição à `main` não existiria.

1. No GitHub, criar o Environment `production`: em **Deployment branches and tags**, permitir somente a branch `main`; sem **Required reviewers**.
2. Na Cloudflare, criar o Worker `nexlabs-knowledge` à mão (**proposto**; segundo a documentação, o papel Editor não cria Workers [17]). Conferir que `workers.dev` e previews ficam desligados.
3. Criar o token restrito (seção 9) e gravar `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` como secrets do Environment.
4. Enviar a branch do workflow, abrir um pull request e conferir o job `build`.
5. **Somente se Israel aprovar o ruleset** (seção 1, propostas): criá-lo na `main`, ativo, apenas com as regras aprovadas. O check `build` só aparece para escolha depois de rodar no passo 4. Se a exigência de pull request for aprovada, deixa de haver push direto na `main`. Sem aprovação, este passo não é executado.
6. Fazer o merge. O deploy roda sozinho; os passos 1 a 3 precisam estar prontos antes.
7. Conferir o log e a versão no painel. Sem `workers.dev` e sem domínio não há endereço para abrir o app, que só pode ser verificado depois do passo 8.
8. Ligar o domínio pelo painel, depois de conferir de novo que não há registro DNS para o nome.
9. Conferir o site publicado, confirmar depois do próximo merge que o domínio permanece e conferir que `nexlabs.com.br` e `api.nexlabs.com.br` seguem iguais.

Outras pendências:

- Conferir no painel os registros DNS e as configurações de build dos Workers atuais.
- Decidir quando e como integrar a navegação multiuniverso.
- Executar T6–T11 da verificação H2.
