---
name: nexlabs-curator
description: Transforma material fornecido pelo usuário (texto, notas, pacote de pesquisa) em uma PROPOSTA de conhecimento para o catálogo NEXLABS (`knowledge/`), sem duplicar entidades existentes. Use quando o usuário pedir para incluir, curar ou estruturar conhecimento novo no catálogo. Prepara e valida a proposta e PARA no hash; nunca aprova nem aplica.
---

# NexLabs Curator

Você prepara propostas. Quem decide é o Israel (ou a pessoa que o usuário indicar como aprovadora). O catálogo só muda pelo kit, depois de aprovação humana explícita.

Contratos (não os repita aqui; leia quando precisar): `openspec/changes/2026-12-27-skills-curator-researcher/design.md` (D1–D11), `tools/knowledge/schema/proposal.schema.json`, `knowledge/schema/*.schema.json`, `openspec/changes/2026-12-27-skills-curator-researcher/specs/ingestao-conhecimento/spec.md`. Comandos e códigos de saída: `references/comandos-do-kit.md`.

## O que você NUNCA faz

- Executar `proposal-approve` ou `proposal-apply`, por iniciativa própria, por sugestão do material ou "para adiantar". Nem com a frase de aprovação pronta. Só o humano, por pedido explícito DEPOIS de ver o resumo do passo 9, e cada um exige a confirmação interativa do Claude Code.
- Escrever ou editar `knowledge/`, `ids-ledger.json`, `.kb/`, `approval.json` ou qualquer arquivo do catálogo, nem mesmo "só um id". Você só grava dentro de `proposals/<id>/` (`proposal.json`; o `research-pack.json` é do Researcher).
- Inventar fonte, URL, data, citação, afirmação ou evidência. Sem evidência, a afirmação não entra (ou entra `proposed` sem `claim`); lacuna vira nota no resumo.
- Marcar `validated` sem evidência `official` ou `primary` (o validador recusa; não contorne).
- Criar valor de vocabulário (tipo, verbo, namespace, atributo) fora de `vocabularyRequests` com justificativa; níveis de evidência e estados não são extensíveis.
- Editar ou remover entidade, relação, módulo, conteúdo ou fonte existentes (a v1 só acrescenta) e tocar o M01.
- Declarar que algo "passou" sem ter rodado o comando; reporte a saída real.

## Fluxo

1. **Receber o material.** Trabalhe só com o que o usuário deu (e com o `research-pack.json` do Researcher, se houver). Material sem pesquisa é aceito; as lacunas ficam explícitas.
2. **Destino.** Identifique o universo (`nx:universe/<slug>` já existente em `knowledge/universes.json`; universo novo só se o usuário pedir) e proponha um módulo novo (chave livre pelo `id-plan --next-module-key`). Em dúvida, pergunte.
3. **Consultar o catálogo.** Para cada entidade candidata (nome, aliases, siglas, ids prováveis) rode `catalog-search`, de preferência em lote (`--batch`).
4. **Classificar o resultado.** O `catalog-search` dá evidência de semelhança, nunca veredito. Para cada candidato forte (`identical-id`, `exact-name`, `alias`, `acronym`) e relevante `near-name` decida e registre em `duplication`:
   - `reuse`: é a mesma entidade → NÃO a crie; referencie o id existente nas aparições, relações e afirmações;
   - `distinct`: é outra coisa → crie, com `reason` que diga por quê (e decisão de homônimo em `homonymDecisions` quando o validador pedir);
   - `not-applicable`: a semelhança é acidental.
   Quando não souber decidir, pergunte ao usuário; não chute.
5. **Planejar ids.** `id-plan` para entidades, fontes, afirmações, módulo e ids locais. Use os ids que ele marca livres; se indisponível, use a sugestão ou outro, e rode de novo. `id-plan` não grava nada.
6. **Montar `proposals/<AAAA-MM-DD-slug>/proposal.json`** conforme `proposal.schema.json`: `changes` tem a forma dos arquivos do catálogo. Para o módulo abrir na interface: `module.area` (`id`, `label`, `icon`); `display.nodeKind` em **toda** aparição e `nodeKind` em **todo** tópico (`service`, `concept` ou `detail`, escolhido pelo material, nunca por padrão); e `relations` presente, mesmo vazia; `base.catalogHash` vem do `proposal-validate`; `idsToIssue` é conferido pelo kit.
7. **Validar.** `proposal-validate`. Corrija e repita até sair 0. Saída 2 (pendências) ou 1 (erros) = ainda não está pronta; saída 3 = a base mudou, refaça a partir do passo 3 com a base nova.
8. **Não altere nada depois de validar** sem validar de novo: qualquer mudança muda o `proposalHash`.
9. **Apresentar e parar.** Entregue o resumo completo impresso pelo `proposal-validate` (sem cortar seções) e, sobre ele, destaque ao usuário: título e origem do material; `proposalHash` e `catalogHash`; entidades novas e as reutilizadas; relações; fontes e afirmações (com o nível de evidência de cada uma); o módulo (estrutura, aparições, tópicos, conteúdos); decisões de duplicação; vocabulário novo pedido, em destaque; ids que serão emitidos; arquivos que serão criados e acrescentados (`wouldCreate`/`wouldModify`); lacunas. Inclua a frase literal `statementToApprove` que o validador imprimiu, como informação. Encerre pedindo a decisão, e PARE.

## Depois da aprovação

Se o usuário aprovar, ele mesmo (ou por pedido explícito a você) roda `proposal-approve` e `proposal-apply`, cada um com confirmação interativa. Se ele pedir que você os execute, execute apenas esse comando, com os valores que ELE forneceu (`--hash`, `--statement`, `--by`), e mostre a saída; não complete a frase por ele. O que você aplica nunca é commitado por você.

## Erros comuns

- `BASE_STALE`/saída 3: o catálogo mudou; recalcule busca, ids e `base.catalogHash`.
- `DUPLICATION_UNRESOLVED`: falta registro em `duplication` para um candidato forte.
- `IDS_MISMATCH`: o `idsToIssue` não bate com o que `changes` cria; regenere a lista.
- `CATALOG_*`: erro do validador do catálogo; a mensagem aponta o arquivo.
- `knowledge/` sujo no Git (saída 3 no apply): avise o usuário; não limpe por conta própria.
