# Publicação na Cloudflare

Situação em 2026-12-28. A hospedagem está **preparada no repositório e ainda não publicada**: nenhuma configuração da Cloudflare foi alterada. O diagnóstico foi só de leitura, e a preparação foi feita e testada localmente.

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
| Deploy pelo Cloudflare Workers Builds, com Wrangler | |
| Previews por branch desativados | inicialmente |
| Node.js e Wrangler com versão fixa | `.node-version` e `package.json` |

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

### DNS e HTTPS públicos

| Nome | Resultado |
|---|---|
| `nexlabs.com.br` | resolve para IPs da Cloudflare (`104.21.16.121`, `172.67.212.86`); responde 200 com o site institucional |
| `www.nexlabs.com.br` | mesmos IPs; redireciona (301) para a raiz |
| `api.nexlabs.com.br` | mesmos IPs; consultado por HTTPS só na raiz |
| `conhecimento.nexlabs.com.br` | não existe publicamente |
| `aws.nexlabs.com.br` | não resolve publicamente |

### Repositório

- `nexlabs-knowledge` é público no GitHub.
- A branch `feat/skills-curator-researcher` não tem configuração de Wrangler nem de GitHub Actions.
- A `main` tem um único módulo no catálogo, o M01.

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
- A configuração de hospedagem (seção 8) está na `main`, integrada a partir da branch `infra/hospedagem-cloudflare`. Isso não publica o site: a criação do Worker, a conexão com o Workers Builds e o domínio continuam pendentes (seção 10).

## 4. Informações não verificadas

- Build e publicação no ambiente da Cloudflare. Os testes locais foram feitos em Windows; o Workers Builds usa Linux.
- Se o primeiro deploy, sem `workers.dev` e sem domínio, é aceito como esperado. A simulação (`--dry-run`) não comprova isso.
- Registros DNS da zona: tipos, conteúdos, status de proxy e registros de e-mail.
- Repositórios, branches de produção e comandos de build dos Workers atuais.
- Se as publicações dos Workers atuais são manuais ou automáticas. A origem "Wrangler" não indica isso.
- Se existe uma Hosted Zone para `aws.nexlabs.com.br` no Route 53. A falta de resolução pública não permite concluir que não exista.
- Tecnologia do site institucional. Os caminhos `/_astro/` sugerem Astro; é uma inferência.

## 5. Limitações do diagnóstico

- A consulta aos registros DNS da zona foi recusada com HTTP 403.
- A consulta às configurações do Workers Builds foi recusada com HTTP 403 para os dois Workers.
- Nenhuma permissão adicional foi solicitada.
- O Route 53 não foi consultado.
- A documentação oficial foi lida por trechos, nos pontos comparados.

## 6. Comparação técnica: Pages × Workers

Pages com integração Git e Workers com arquivos estáticos e Workers Builds, conforme a documentação oficial consultada em 2026-12-28. Os números remetem às fontes.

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

## 7. Escolha da plataforma

**Workers com Static Assets**, aprovado em 2026-12-28. Razões da recomendação: a documentação da Cloudflare indica Workers para sites estáticos novos [14]; segue o modelo dos serviços que já existem na conta; a configuração fica versionada; e, se um dia o acesso for restrito, o Cloudflare Access se aplica por Worker ou hostname [10]. Em troca, o Pages é mais simples nos previews.

## 8. Arquitetura

As decisões da seção 1 estão aprovadas. O que está marcado como **proposto** foi definido na preparação e aguarda revisão.

| Item | Definição |
|---|---|
| Worker | `nexlabs-knowledge`, novo e independente, só com arquivos estáticos; sem código de servidor |
| Configuração | `wrangler.jsonc`, com `workers_dev: false` e `preview_urls: false`, sem rotas; `compatibility_date` 2026-12-17 (**proposto**) |
| Arquivos | `dist/index.html` e `dist/_headers` |
| Build e deploy | `npm run build` e `npx wrangler deploy`, pelo Workers Builds, a partir da `main` |
| Node.js | 24.22.1, o padrão atual do Workers Builds (versão **proposta**) |
| Wrangler | 4.177.0, versão exata em `devDependencies` (versão **proposta**) |
| Domínio | `conhecimento.nexlabs.com.br`, em etapa posterior |
| Dados | sem API própria; o progresso fica no navegador (`localStorage`) |
| Cabeçalhos | `public/_headers`: Content-Security-Policy e outros de proteção (**proposto**) |

### Validação local da configuração

Feita em cópia isolada, com Node 24.22.1 e sem credencial da Cloudflare:

- `npm ci` sem vulnerabilidades apontadas pelo `npm audit`, e `npm run build` sem erros;
- o `index.html` é idêntico, byte a byte, ao do build do commit `6ff8744`, anterior a estas mudanças;
- `wrangler deploy --dry-run` sem erros;
- com `wrangler dev`: os cabeçalhos são enviados, `/_headers` responde 404, as 20 verificações do M01 passam e nenhuma violação da Content-Security-Policy ocorre.

## 9. Segurança e operação

- **Depois de conectado o Workers Builds, o merge na `main` passará a publicar.** Ele continua exigindo autorização específica.
- **Token do Workers Builds:** o token criado automaticamente pode editar Workers, KV e R2 da conta inteira e as rotas de todas as zonas, não só o que este Worker usa [15]. Revisar as permissões ao conectar e tratar dependências novas com cuidado.
- **Nome do Worker:** um `name` errado em `wrangler.jsonc` publica por cima de outro Worker.
- **Domínio:** usar exatamente `conhecimento.nexlabs.com.br`, depois de conferir que não há registro DNS para esse nome. O Wrangler pode substituir um CNAME existente [6].
- **Site público:** qualquer pessoa acessa o conteúdo. O hostname também aparece nos registros públicos de certificados.
- **Content-Security-Policy:** usa `'unsafe-inline'`, porque o build embute script e estilo no HTML. Recurso externo novo precisa ser liberado em `public/_headers`.
- **Fontes:** são carregadas do Google Fonts, um serviço de terceiro.
- **Progresso do usuário:** fica no navegador e por endereço. Não passa para outro domínio nem há exportação na interface. A `main` grava no formato v1; integrar a A3.5.1b exigirá testar a migração.
- **Reversão:** rollback pelo painel para resposta rápida e `git revert` na `main` para corrigir de vez. Não há rollback na primeira publicação; ele alcança as 100 versões mais recentes, que a Cloudflare sempre mantém, e a propagação não é instantânea [16].
- **Rollback depois da A3.5.1b:** voltar do formato de progresso v2 para o v1 pode fazer o app ignorar o que foi gravado em v2.

## 10. Pendências

Publicação, na ordem. Cada passo que altera a `main` ou a Cloudflare precisa de autorização.

1. Conferir no painel que não existe registro DNS para `conhecimento.nexlabs.com.br`.
2. Conectar o repositório ao Workers Builds: acesso só a este repositório; branch de produção `main`; build `npm run build`; deploy `npx wrangler deploy`; preview builds desligados; permissões do token revisadas.
3. Conferir o log do build e a versão listada no painel. Sem `workers.dev` e sem domínio não há endereço para abrir o app, que só pode ser verificado depois do passo 4.
4. Ativar o domínio, com a rota `custom_domain` em `wrangler.jsonc`.
5. Conferir o site publicado e confirmar que `nexlabs.com.br` e `api.nexlabs.com.br` seguem iguais.

Outras pendências:

- Conferir no painel os registros DNS e as configurações de build dos Workers atuais.
- Decidir quando e como integrar a navegação multiuniverso.
- Executar T6–T11 da verificação H2.
