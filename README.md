# NEXLABS KNOWLEDGE — Explore. Connect. Understand.

Plataforma visual de conhecimento em forma de grafo. Módulo 01: **AWS · Infraestrutura Global**.

## Rodar

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # gera dist/index.html (arquivo único, abre em qualquer hospedagem estática)
```

## Publicação

O site é publicado na Cloudflare como um Worker só de arquivos estáticos, `nexlabs-knowledge` (`wrangler.jsonc`), em
**https://conhecimento.nexlabs.com.br/**. A publicação é automática, pelo GitHub Actions, a partir da `main`. Registro da
implantação, decisões de segurança e pendências em [docs/infra/CLOUDFLARE.md](docs/infra/CLOUDFLARE.md).

### Build

Node na versão de `.node-version`.

```bash
npm ci
npm run build                        # gera dist/index.html e dist/_headers
npx wrangler dev                     # serve dist/ localmente, com os cabeçalhos de public/_headers
npx wrangler deploy --dry-run        # valida a configuração sem publicar
```

### Publicar

Cada push na `main` gera uma **tentativa automática** de publicação pelo GitHub Actions
(`.github/workflows/deploy.yml`), desde que o build, as validações e as verificações de segurança passem. A publicação
pode falhar por outros problemas de execução ou infraestrutura. Com uma instrução como `[skip ci]` na mensagem do commit,
o GitHub nem executa o workflow. Não há aprovação manual:
**o merge na `main` é a decisão de publicar**. O push na `main` é o único gatilho de publicação: não existe
`workflow_dispatch`, e pull requests só compilam e validam.

O job de build não recebe credencial. Antes de publicar, `node tools/infra/check-wrangler.mjs` confere o
`wrangler.jsonc`, o `package-lock.json` e os arquivos da raiz, e recusa o que foge da lista autorizada.

O GitHub ainda permite reexecutar, pela interface, uma execução antiga. Antes de publicar, o job de deploy confere se o
commit dela ainda é o HEAD da `main`; se foi superado, para sem publicar. Reexecutar a do HEAD atual publica de novo.

Não use `npx wrangler deploy` a partir de uma máquina local: publica o que estiver nela. Não conecte o Workers Builds:
o mesmo commit seria publicado por dois caminhos.

### Reverter

1. Rápido: no painel, **Workers & Pages → nexlabs-knowledge → Deployments**, escolha a versão anterior e **Rollback**.
2. Definitivo: `git revert` do commit com problema e merge na `main`, que gera uma nova tentativa de publicação. Sem isso, o próximo merge pode publicar o problema de novo.

Limites do rollback: na primeira publicação não há versão anterior do app; alcança as 100 versões mais recentes, que a Cloudflare sempre
mantém; a propagação não é instantânea.

## Stack

React 19 · TypeScript · Vite · Tailwind CSS 4 · @xyflow/react (React Flow 12) · Framer Motion · Lucide · cmdk (busca no estilo shadcn/ui)
Ícones oficiais: AWS Architecture Icons (versão 01/30/2026, via pacote `aws-icons`), em `src/assets/aws`.

> Por que Vite e não Next.js nesta fase: a aplicação é 100% client-side (sem backend), e o build em arquivo único
> permite publicar e abrir o site em qualquer lugar. A estrutura de pastas foi pensada para migrar para Next.js
> (App Router) sem reescrever componentes quando houver backend.

## Arquitetura

```
knowledge/                     catálogo canônico em JSON: universos, entidades, relações, módulos (ver knowledge/README.md)
tools/knowledge/               validador do catálogo, verificação do M01 e testes; fora do build (ver tools/knowledge/README.md)
src/
  domain/types.ts              modelo: KNode, KRelation, KContent, KnowledgeModule
  knowledge/
    catalog.ts                 embute no pacote os arquivos do catálogo usados em tempo de execução
    catalog-core.ts            carregador puro (lista permitida; falha alto em caso de divergência)
    adapter.ts                 catálogo → KnowledgeModule da interface
  content/
    published.ts               chaves dos módulos disponibilizados no build publicado
    registry.ts                módulos abríveis (vindos do catálogo pelo adaptador) + índices
  icons/                       ícones oficiais AWS + glyphs próprios (AZ, datacenter, anycast, 5G…)
  diagrams/                    diagramas técnicos animados em SVG (kit + 20 diagramas)
  graph/
    layout.ts                  layout radial "galáxia" com espaço proporcional às folhas visíveis
    useTween.ts                animação de posições na expansão/recolhimento
    nodes.tsx / edges.tsx      nós (raiz, grupo, tecnologia, conceito) e arestas (hierarquia, relação)
    KnowledgeGraph.tsx         canvas, foco/hover, agregação de relações, câmera
  state/store.tsx              navegação (expansão, seleção, histórico, filtros) + progresso (localStorage)
  components/                  barra lateral, topo, painel de detalhes, busca, legenda, popover, modal
```

### Adicionar um novo universo (ex.: Redes)
O conteúdo fica em `knowledge/`, não no código da interface:
1. Registre o universo em `knowledge/universes.json`, crie as entidades em `knowledge/entities/<universo>/` e o módulo em `knowledge/modules/<slug>/` (`module.json`, `appearances.json`, `topics.json`, `relations.json`, `content/`). Todo id novo entra em `knowledge/ids-ledger.json`.
2. Valide com `cd tools/knowledge && npm run validate`.
3. Para o módulo abrir no site, acrescente a chave dele em `src/content/published.ts`. Ele fica acessível em `?m=<chave>` e pelo seletor de universos. Os arquivos do módulo entram no pacote publicado mesmo antes disso, e o site é público.
4. Entidades e relações do catálogo são globais: o mesmo id (ex.: a entidade DNS) pode aparecer em AWS e em Redes. A interface só desenha relações entre itens presentes no mesmo módulo, e o progresso é separado por módulo.

## Fase 1 — entregue
- Knowledge Graph radial com expansão progressiva (Módulo → Grupo → Tecnologia → Conceito → Detalhamento)
- Hover com destaque de conexões e esmaecimento do resto; clique com câmera suave e painel contextual
- Relações agregadas quando um lado está recolhido; clique na conexão explica a relação
- Contrastes "não confundir" (seção 15 do resumo) ao focar um serviço
- Busca ⌘K, filtros por grupo, voltar/Esc, breadcrumbs, link direto `#id-do-no`, minimapa
- 20 diagramas animados (Region/AZ, CDN, DNS, delegação do lab, GA, Wavelength, Outposts, VPN×DX×Client VPN, SSM, Oracle…)
- Status de revisão por nó (Novo / Estudando / Dominado) salvo no navegador

## Próximas fases
My Labs, Tech Comparisons dedicadas, simulado das 6 questões, flashcards, histórico.
