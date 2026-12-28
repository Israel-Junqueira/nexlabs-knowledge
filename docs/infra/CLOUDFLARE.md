# Publicação na Cloudflare

Situação em 2026-12-28. O diagnóstico foi só de leitura: nenhuma configuração da Cloudflare foi alterada.

## 1. Decisões aprovadas

Aprovadas por Israel em 2026-12-28.

| Decisão | Observação |
|---|---|
| `nexlabs.com.br` continua com o site institucional atual | já está em produção e divulga outro produto |
| `api.nexlabs.com.br` não é tocada | pertence a outro projeto em produção |
| A plataforma NexLabs Knowledge usará `conhecimento.nexlabs.com.br` | |
| A `main` é a branch destinada à produção | decisão de arquitetura; não aprova nem comprova configuração de deploy na Cloudflare |
| Sem merge nem push na `main` sem autorização específica | |
| A primeira publicação está prevista para partir da `main` | a configuração concreta ainda precisa ser validada |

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

Nos dois casos, `npm run build` gerou um único `dist/index.html`.

| Código | Como foi verificado |
|---|---|
| commit `3cedd54` (`impl/a3-5-1b-etapas-1-2`) | cópia limpa por `git archive`, `npm ci` e `npm run build` |
| `feat/multiuniverso-134-1` | `npm run build` no worktree antes do commit `86fc4d0`; depois disso só mudou documentação |

### Situação do trabalho no Git

- `feat/multiuniverso-134-1` (navegação multiuniverso) existe **somente localmente**; não foi enviada ao GitHub. Ela parte de `impl/a3-5-1b-etapas-1-2`. A A3.5.1b permanece incompleta: I1–I5 foram autorizadas e implementadas; I6–I10 e o fechamento de BLQ-1 e BLQ-2 continuam pendentes.
- Os documentos da Missão 134 (`tasks.md`, `ROTEIRO.md` e `registro-observacoes.md` da change do Curator e Researcher) foram commitados e enviados ao GitHub no commit `dd59040`, na branch `feat/skills-curator-researcher`.
- No worktree da Missão 134.1 (`nexlabs-knowledge-134-1`, branch `feat/multiuniverso-134-1`), as cópias desses três documentos continuam **modificadas localmente e preservadas**. Elas não devem ser commitadas nem alteradas nesta etapa. A cópia de `registro-observacoes.md` é anterior à versão enviada e difere dela; as outras duas têm o mesmo conteúdo de `dd59040`.

- Nada disso está na `main`.

## 4. Informações não verificadas

- Build e configuração de publicação da `main`, localmente ou na Cloudflare.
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

## 7. Recomendação (não aprovada)

Preferência por Worker com arquivos estáticos. Os dois permitem proteção com Cloudflare Access; conforme a documentação consultada, o Pages exige um procedimento manual adicional para proteger a produção [13]. A favor do Worker pesa também seguir o modelo dos serviços que já existem na conta. Em troca, ele pede um arquivo de configuração no repositório, e o Pages é mais simples nos previews.

Essa preferência é uma **avaliação arquitetural**, baseada em documentação. Não é resultado de teste prático: nenhuma das duas opções foi configurada ou publicada. A escolha não foi feita.

## 8. Arquitetura em avaliação (não aprovada)

Uma alternativa, que muda se a escolha for Pages:

- um Worker novo e independente, `nexlabs-knowledge`, só com os arquivos estáticos de `dist/`;
- Workers Builds conectado ao GitHub, com o comando `npm run build`;
- sem API própria, porque o app é estático e o progresso fica no navegador (`localStorage`).

## 9. Pendências

- Escolher entre Pages e Worker.
- Decidir se o acesso à plataforma será público ou restrito.
- Validar o build e a configuração de publicação da `main`.
- Conferir no painel os registros DNS e as configurações de build dos Workers atuais.
- Preservar no GitHub o trabalho local (seção 3).
- Decidir quando e como integrar a navegação multiuniverso.
- Executar T6–T11 da verificação H2.
