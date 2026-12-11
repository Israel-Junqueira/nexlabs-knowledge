# NEXLABS KNOWLEDGE — Visão, princípios e roadmap

Contexto permanente do projeto. Este documento orienta; ele não substitui as especificações.

| Assunto | Onde fica |
| --- | --- |
| Visão, princípios e roadmap | Aqui. O resumo está no `context` de `openspec/config.yaml` |
| Requisitos normativos | `openspec/specs/` e os deltas em `openspec/changes/<mudança>/specs/` |
| Decisões e desenho de cada mudança | `openspec/changes/<mudança>/design.md` e `docs/a3/` |
| Tarefas e estado de execução | `openspec/changes/<mudança>/tasks.md`; o estado real do código está no Git |

Em caso de conflito, prevalecem as specs e as decisões aprovadas. Este documento deve ser corrigido para acompanhá-las.

Registrado em 2026-12-10, a pedido do Israel, para que o desenvolvimento não fique restrito à tarefa do momento.

## 1. Visão

A NEXLABS KNOWLEDGE é uma plataforma de conhecimento visual, interativa e explorável, feita para organizar **vários universos de conhecimento**.

- **AWS é o primeiro universo de validação, não a finalidade da plataforma.** O Módulo 01 (AWS · Infraestrutura Global) prova o modelo.
- A arquitetura precisa receber novos universos sem reconstruir a fundação. Um novo universo entra como dados no catálogo, validados pelas ferramentas, e não como código novo na interface.
- O objetivo atual é a **Plataforma Base Multiuniverso v1.0**.

## 2. Arquitetura conceitual

| Conceito | Situação em 2026-12-10 | Referência |
| --- | --- | --- |
| Catálogo global de entidades com ids estáveis, nunca reutilizados | Implementado (`knowledge/`, `ids-ledger.json`, validador) | Spec `catalogo-conhecimento` (mudança A3) |
| Universos independentes | Implementado como dados (`universes.json`) | Idem |
| Módulos com estrutura local própria | Implementado (`knowledge/modules/`); a interface exibe um módulo | Idem; adaptador `src/knowledge/adapter.ts` |
| Entidades, relações, conteúdos, afirmações (claims), evidências e fontes | Implementado nos contratos e no validador | Idem |
| Conteúdo didático separado da identidade global da entidade | Implementado (entidade global; conteúdo e aparição no módulo) | Idem |
| Entidade compartilhada entre módulos sem duplicação | Implementado no modelo (o mesmo id aparece em vários módulos); ainda não exercitado com um segundo módulo | Idem |
| Entidade `sketch`, antes de ser estudada | Implementado | Idem |
| Relações globais (catálogo) e locais (arestas exibidas pelo módulo) | Implementado | Idem |
| Validação do conteúdo separada da qualidade das evidências | Implementado (quatro dimensões; o tipo da fonte não define a qualidade) | Idem |
| Progresso por entidade e contexto de módulo (`entidade@módulo`) | **Aprovado (D10), não implementado.** Vem na A3.5; hoje vale o progresso v1 | `docs/a3/a3-4-plano.md`, seção 10 |
| Trilhas de aprendizagem que referenciam o catálogo sem duplicar conteúdo | **Objetivo futuro**, sem modelo definido | — |
| Hierarquia Domínio → Áreas de conhecimento → Módulos | **Direção arquitetural proposta, não aprovada nem implementada** (orientação preliminar de 2026-12-09) | `docs/a3/a3-4-plano.md`, seção 12 |
| Experiência visual e interativa para explorar o conhecimento | Implementada para o M01 (grafo radial, painel, diagramas, busca), protegida pela referência visual | Spec `m01-referencia-visual` |

## 3. Princípios de governança

1. **O GitHub é a fonte da verdade.** O que não está no repositório não está decidido. Decisões registradas só fora dele (por exemplo, a proposta D1–D10 da A3) devem ser trazidas ao OpenSpec quando a etapa correspondente começar.
2. **Nenhuma gravação de conhecimento sem aprovação explícita do Israel.**
3. **Ids são estáveis e nunca reutilizados.** Um id que sai é aposentado.
4. **Evidências não podem ser inventadas.**
5. **Afirmação `validated` precisa de sustentação documental adequada** (apoio `official` ou `primary`, sem contradição pendente).
6. **Curator e Researcher têm responsabilidades distintas** (seção 4).
7. **Toda mudança arquitetural é registrada no OpenSpec**, com proposta, decisões e tarefas, antes de ser implementada.
8. **Condução:**
   - uma etapa por vez, com escopo, arquivos, riscos e critérios apresentados antes;
   - aprovação de plano não autoriza implementação;
   - aprovação de implementação não autoriza commit, push ou merge.

## 4. Skills permanentes (objetivo futuro, não implementado)

Duas Skills independentes, versionadas no repositório com instruções e referências operacionais. A localização prevista é `.claude/skills/`, numa mudança OpenSpec própria (plano da A3.4, seção 12).

**Curator:**
- interpreta os materiais recebidos e identifica o universo correspondente;
- consulta o catálogo global e identifica entidades existentes e possíveis duplicações;
- propõe novas entidades, módulos, relações e conteúdos;
- **pede aprovação humana antes de gravar.**

**Researcher:**
- pesquisa fontes confiáveis;
- investiga história, fundamentos e relações;
- produz afirmações e evidências rastreáveis;
- **não incorpora conhecimento diretamente ao catálogo.** O que ele produz passa pelo Curator e pela aprovação humana.

## 5. Segundo universo: Universo Fiscal (objetivo futuro)

Serve para validar a arquitetura com um domínio completamente diferente da AWS. Futuramente deve cobrir:
- empresas e dinheiro;
- documentos fiscais e impostos;
- obrigações tributárias e órgãos governamentais;
- legislação;
- as relações entre esses elementos.

**Nada fiscal deve ser criado agora:** nenhuma entidade, módulo ou conteúdo. Pré-requisitos:
- a A3.5 concluída, porque nenhum segundo módulo aparece na aplicação antes do progresso por módulo;
- o modelo de domínio formalizado;
- as correções para outros domínios (rótulos, ícones genéricos, verbos) da frente de navegação multiuniverso.

## 6. Roadmap global

Esta é a ordem planejada hoje. Mudar a ordem exige justificativa e registro no OpenSpec.

1. **A3.4** — integração do catálogo à aplicação e remoção do legado.
2. **A3.5** — progresso v2 (por entidade e módulo) e migração do v1. Conclui a mudança A3.
3. **Formalização do modelo de domínio, áreas e módulos**, com a navegação multiuniverso (mudança OpenSpec nova).
4. **Criação e testes das Skills Curator e Researcher** (mudança OpenSpec própria; testes com material fictício).
5. **Validação da plataforma com um segundo universo** (Universo Fiscal).
6. **Avaliação e conclusão da Plataforma Base Multiuniverso v1.0.**

## 7. Estado atual e próximos passos (2026-12-11)

Este estado é transitório. Confira sempre o `tasks.md` da mudança ativa e o Git, que prevalecem sobre este texto.

A execução está na **A3.4**, na branch `integracao/a3-4`:
- as subtarefas 4.1b.1 a 4.1b.5 estão aprovadas;
- a **4.1b.6 (verificação completa)** foi aprovada em 2026-12-11;
- a **avaliação final da A3.4 (4.1b-av)** foi favorável e aprovada pelo Israel em 2026-12-11. A A3.4 está encerrada tecnicamente.

Sequência imediata:
1. publicar o ponto de restauração do encerramento, quando autorizado;
2. decidir a integração da A3.4 na `main`, que depende de autorização expressa do Israel.

Depois disso, segue o roadmap da seção 6.
