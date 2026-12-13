# A3.5 — Plano: progresso v2 e migração do v1 (especificação)

Data: 2026-12-11 · Mudança OpenSpec: `2026-11-26-a3-catalogo-e-modelo-de-dados` (seção 5 do `tasks.md`; delta da spec `progresso`) · Ponto de partida: `main` @ `a8cc54f` · Branch: `integracao/a3-5`.

**Situação:**
- Especificação em avaliação. **Nada está implementado, e a implementação não está autorizada.**
- **Revisão 2 (2026-12-11):** corrigiu os problemas da primeira auditoria independente da revisão 1 (commit `3753ac2`): CR1–CR3, I1–I8 e M1–M8.
- **Revisão 3 (2026-12-11):** corrige as divergências N1–N10 da segunda auditoria independente e incorpora as decisões Dec-1 a Dec-5 do Israel. A correspondência entre cada problema, a correção e os critérios está na seção 14.
- **O que está aprovado** está só na seção 2: as regras anteriores (D10 e procedimento de migração) e as decisões do Israel de 2026-12-11.
- **Complemento da revisão 3 (2026-12-11):** decisões Dec-6 (aviso `versao-futura`), Dec-7 (aceite formal dos riscos da seção 11.2) e Dec-8 (divergência M8 tratada fora da A3.5).
- **Correção final da revisão 3 (2026-12-11):** resolve N11–N16 da auditoria final (seção 14.3).
- **Rodada de pré-aprovação (2026-12-12):** textos de `dados-ilegiveis` e `remocoes-retidas` aprovados (Dec-9); resíduos do N16 corrigidos; formato JSON dos registros proposto (seção 3.1, F1–F11); risco 12 proposto (texto na seção 16 nessa rodada; depois incluído na seção 11.2 pela Dec-10).
- **Última rodada (2026-12-12):** risco 12 aceito e incluído na seção 11.2 (Dec-10); P17-a aplicada (Dec-11); números não finitos tratados como ilegíveis (Dec-12); auditoria do formato F1–F11 e auditoria cruzada (seção 14.5).
- **Decisão final (2026-12-12):** números finitos que o JavaScript não representa exatamente aceitos como risco 13 (Dec-13), distinto da proteção da Dec-12.
- **Correções finais (2026-12-12):** decisões Dec-14 a Dec-17 e correção dos problemas menores da auditoria independente (seção 14.6).
- **Rodada focada (2026-12-12):** decisões Dec-18 (mapas de chaves antigas), Dec-19 (falha de leitura do armazenamento) e Dec-20 (bloqueadores da auditoria resolvidos pelas recomendações); tabela de transições TR1–TR24 (seção 5); problemas menores corrigidos (seção 14.7). Duas pendências novas na seção 16, depois decididas pelas Dec-24 e Dec-25.
- **Rodada de decisões (2026-12-12):** Dec-21 (precedência da versão futura), Dec-22 (mudança dos mapas), Dec-23 (falha de leitura em toda a sessão), Dec-24 (propriedades duplicadas na v2) e Dec-25 (`falha-copia-v1` com a v1 ausente ou vazia); transições TR25 a TR34; correções textuais e menores da auditoria (seção 14.8). Três pendências novas na seção 16, decididas depois pelas Dec-26 a Dec-32.
- **Rodada final (2026-12-12):** Dec-26 a Dec-32 (texto de remoções retidas pelos mapas, precedência da versão futura, campos desconhecidos na troca de variante, riscos da mudança dos mapas, `version` duplicada, texto de `falha-leitura-storage`, chaves de cópia e concorrência); transição TR35; riscos 15 a 17; correções da segunda auditoria independente (seção 14.9). Duas pendências novas na seção 16.
- **Rodada de decisões 2 (2026-12-13):** Dec-33 a Dec-37 (numeração dos avisos na recuperação, reduções retidas na descontinuidade, aceite dos riscos 12, 15, 16 e 17, texto de `falha-copia-v1` sem chave livre, texto de `versao-futura` mantido); separação entre as decisões do Israel e os mecanismos propostos pelo Claude (seção 2.2); correções da terceira auditoria independente (seção 14.10). Pendências novas na seção 16.
- **Aguardam aprovação formal (tarefa 5.0):** as propostas P1–P26, com o formato F1–F12 da seção 3.1, a tabela de transições TR1–TR35 da seção 5, os mecanismos propostos pelo Claude para cumprir as Dec-26, Dec-28, Dec-29, Dec-32, Dec-34 e Dec-36 (identificados na seção 2.2), os textos propostos de `falha-leitura-storage`, `remocoes-retidas-mapas`, `reducoes-retidas` e da variante sem chave livre de `falha-copia-v1`, e os critérios R1–R26. Há pendências novas que dependem de decisão do Israel (seção 16).
- A tarefa 5.1 continua aberta.

**Regras aprovadas antes desta etapa.** Estão no documento da A3 (https://claude.ai/artifact/QrpXRrwY3ZPbrpXgmFHtg2), na regra D10 e no procedimento de migração. Ficam registradas aqui, no repositório, como manda a `docs/VISAO-E-ROADMAP.md`, princípio 1:

- **D10.1, por módulo:** a chave é `entidade@módulo` (por exemplo, `aws:route53@m01`). Estudar uma entidade num módulo não altera o progresso dela em outro.
- **D10.2, itens locais:** tópicos e estruturas têm chave `<id local>@<módulo>` e existem só no próprio módulo.
- **D10.3:** o resumo global considera só entidades globais.
- **D10.4:** o resumo global preserva a distribuição dos estados entre os módulos. Não escolhe o mais avançado. Um módulo em que a entidade aparece e não foi estudada conta como `new`.
- **D10.5:** a implementação, a exibição e a migração ficam reservadas à A3.5.
- **Procedimento de migração:**
  1. cada chave da v1 passa pelo `legacy-ids.json` e vira `sujeito@módulo` na `nexlabs.progress.v2`, conforme a classe;
  2. o valor é copiado exatamente;
  3. uma chave fora do mapa vai para `unmapped` e entra no relatório;
  4. a v1 fica intacta;
  5. um marcador de versão permite rodar de novo sem duplicar;
  6. numa fusão futura, fica o valor mais avançado e o caso é registrado.
- **Teste já aprovado:** uma v1 com as 95 chaves e uma desconhecida. As 95 viram chaves v2 corretas, com valor idêntico; a desconhecida vai para `unmapped`; a v1 fica intacta; rodar duas vezes não muda o resultado.

**Princípios desta etapa (Israel, 2026-12-11):**
- não perder dados existentes;
- preservar a identidade global das entidades;
- separar o progresso global derivado do progresso contextual;
- uma entidade pode ter estados diferentes em módulos diferentes;
- a migração deve ser idempotente;
- o modelo de progresso não pode depender do universo AWS;
- nenhum segundo módulo real é criado;
- os dados do catálogo e a fotografia não mudam.

## 1. Auditoria do sistema atual

### 1.1 Onde o progresso vive

Todo o progresso está em `src/state/store.tsx` e é gravado no `localStorage` do navegador. Não há servidor nem outro armazenamento, e nenhum outro arquivo do app lê ou grava o `localStorage`.

| Ponto | Comportamento atual |
| --- | --- |
| Formato | `Record<id exibido, 'learning' \| 'mastered'>`. `new` não é gravado: marcar `new` apaga a chave |
| Chave | `nexlabs.progress.v1`, uma só para o app inteiro. Não registra o módulo |
| Ids | Os ids exibidos do M01 são as 95 chaves antigas (A4-D10), os mesmos usados no link `#id` |
| Leitura (`loadProgress`) | `JSON.parse` uma vez, na criação do estado. Se o JSON for inválido, usa `{}`. Não valida forma nem valores |
| Gravação | Um `useEffect` grava `JSON.stringify(progress)` sempre que o progresso muda, **inclusive na primeira montagem** |
| Atualização | Ação `mastery` do reducer: `learning` ou `mastered` grava; `new` apaga |
| Falha de armazenamento | A gravação ignora o erro e o app segue em memória |
| Várias abas | Não sincroniza; vale a última gravação |

### 1.2 Quem depende do formato

| Arquivo | Uso |
| --- | --- |
| `src/state/store.tsx` | Tipo `Mastery`, `NavState.progress`, `PROGRESS_KEY`, `loadProgress`, ação `mastery`, gravação |
| `src/components/Chrome.tsx` (linhas 38–40, 59) | Contador da barra lateral: conta os valores `mastered` e `learning` de **todo** o objeto e divide por `activeModule.nodes.length` (95) |
| `src/components/DetailPanel.tsx` (linhas 41, 81–90) | Mostra e altera o status do item selecionado: Novo, Estudando ou Dominado. Qualquer item pode ser marcado, inclusive a raiz e os grupos |
| `src/graph/KnowledgeGraph.tsx` (linha 126) e `src/graph/nodes.tsx` (19, 163, 178) | A classe CSS do nó recebe o valor (`learning` ou `mastered`) |
| `src/index.css` (81–83, 286–291) | Estilos do contador e dos botões. Não lê dados |
| `tests/baseline/interactions.mjs` (I14) | Marca Route 53 como Dominado, confere o contador 1 e recarrega a página |
| `openspec/specs/m01-referencia-visual/spec.md` | Cenário "Progresso persistido": o contador continua com o valor depois de recarregar. Continua válido com a v2, sem delta |
| `knowledge/modules/m01-infra-global/legacy-ids.json` | Mapa das 95 chaves: 65 entidades, 24 tópicos, 6 estruturas, um para um. Já faz parte do pacote, porque está em `modules/**` |
| `tools/knowledge/test/m01.test.mjs` (66–72, 123–128) | Garante as 95 chaves com destino `alvo@m01` únicas, e nenhuma chave para sketch |

O adaptador, o carregador, os dados do catálogo e a fotografia não leem nem gravam progresso.

### 1.3 Comportamento medido no build atual

Medido em 2026-12-11 com o build `a6b3ef5a…`, que é o build do commit `a8cc54f` citado na P24 e na R19: a 4.1b.6 registrou esse build a partir de `9289ebd`, e de `9289ebd` a `a8cc54f` só mudaram arquivos de `docs/` e `openspec/`. A R19 recompila `a8cc54f` e confere o hash antes de medir, no Chromium do Playwright, com valores pré-gravados na v1. A página abre com `#route53` selecionado. Depois, `cloudfront` é marcado como Dominado. Os scripts (`sonda-v1.mjs` e `sonda-v1-completa.mjs`, revisão 3) ficam fora do repositório e só leem.

| v1 gravada antes | Contador na carga | Painel e classe do nó `route53` | v1 depois da carga | v1 depois do clique em `cloudfront` |
| --- | --- | --- | --- | --- |
| ausente | 0 | Novo · sem classe | **`{}` gravado** | `{"cloudfront":"mastered"}` |
| `{"route53":"mastered","cloudfront":"learning"}` | 1 (1 estudando) | Dominado · `mastered` | igual | os dois `mastered` |
| route53 + chave órfã `no-que-nao-existe: mastered` | **2** | Dominado · `mastered` | igual | órfã mantida |
| `{"route53":"dominado"}` | 0 | **nenhum botão marcado · classe `dominado`** (sem estilo) | igual | valor mantido |
| `{"route53":5}` | 0 | **nenhum botão marcado · classe `5`** (sem estilo) | igual | valor mantido |
| `{"route53":"new"}` | 0 | Novo · **classe `new`** (sem estilo) | igual | valor mantido |
| `null` | — | **o app não abre** ("Cannot convert undefined or null to object") | igual | — |
| `{quebrado` (JSON inválido) | 0 | Novo · sem classe | **`{}` gravado: perda permanente** | `{"cloudfront":"mastered"}` |
| `["mastered","learning"]` | **1 (1 estudando)** | Novo · sem classe | igual | **convertido em `{"0":"mastered","1":"learning","cloudfront":"mastered"}`** |
| `42` | 0 | Novo · sem classe | igual | **descartado: `{"cloudfront":"mastered"}`** |
| `"abc"` | 0 | Novo · sem classe | igual | **convertido em `{"0":"a","1":"b","2":"c","cloudfront":"mastered"}`** |
| `true` | 0 | Novo · sem classe | igual | **descartado: `{"cloudfront":"mastered"}`** |
| `{"__proto__":"mastered","constructor":"learning","toString":"mastered"}` | **2 (1 estudando)** | Novo · sem classe | igual | chaves mantidas |
| `{}` | 0 | Novo · sem classe | igual | `{"cloudfront":"mastered"}` |

As classes `new`, `dominado` e `5` não têm estilo em `src/index.css`; só `learning` e `mastered` têm. As diferenças dessas classes ficam no DOM, não aparecem na tela.

### 1.4 Riscos que a auditoria encontrou

1. **Perda de dados já existente no app atual:** um JSON inválido é sobrescrito com `{}`; um número ou booleano é descartado e um array ou texto é convertido no primeiro clique. A v2 não pode repetir isso.
2. **App que não abre:** com `null` gravado, o app quebra. A v2 precisa ler qualquer conteúdo sem quebrar.
3. **Contador inflado:** chaves órfãs, chaves com nomes especiais e elementos de um array entram no contador. Com a v2, elas vão para `unmapped` e deixam de ser contadas (Q2).
4. **Sem módulo na chave:** com um segundo módulo, ids iguais colidiriam e o progresso de uma entidade valeria em todos os módulos. É o motivo da A3.5 ser obrigatória antes de um segundo módulo.
5. **Uso alternado de builds:** depois da A3.5 o app novo grava só na v2. Quem voltar a usar um build antigo grava na v1. O build antigo ainda regrava `{}` sobre uma v1 corrompida (P16, P17).
6. **Várias abas:** hoje a última gravação vence. Com um envelope que guarda listas de recuperação, uma aba desatualizada poderia apagá-las; por isso toda gravação relê o estado (P14).

## 2. Decisões aprovadas

Só esta seção registra decisões aprovadas. O resto do documento é proposta, até a aprovação formal da tarefa 5.0.

### 2.1 Aprovadas antes desta etapa

A regra D10 (D10.1 a D10.5), o procedimento de migração e o teste já aprovado, registrados no início deste documento. Vêm do documento da A3.

### 2.2 Decisões do Israel em 2026-12-11

| # | Decisão | Origem |
| --- | --- | --- |
| Q1 | Criar e testar a função de resumo global derivado, **sem exibi-lo na interface** nesta etapa | Revisão 1 |
| Q2 | Chaves que não correspondam a itens válidos **deixam de ser contadas** no progresso visível e ficam preservadas em `unmapped`, sem excluir os dados originais | Revisão 1 |
| Q3 | Alterações feitas na v1 por um build antigo são incorporadas. **Em conflito, nada é sobrescrito ou descartado em silêncio:** mantém-se a v2 e registram-se o conflito e os dados da v1. **Exceção posterior (Dec-34):** numa descontinuidade da v1, uma redução de status vinda dela não é incorporada; fica registrada em `conflicts`, com aviso | Revisão 1 |
| Q4 | O app novo **não grava na v1** | Revisão 1 |
| I4 | O **redirecionamento automático** por `deprecatedIds` fica **fora da A3.5**. Registros desconhecidos são preservados sem perda | Revisão 2 |
| I5 | Falha ao copiar a v1 **não bloqueia** a v2. A v1 continua intacta, a falha é registrada, a cópia não é declarada feita e o estado mostra isso | Revisão 2 |
| I7 | **Aviso visível** para dados ilegíveis ou corrompidos, especificado e testado agora e implementado na 5.1b, sem afirmar perda | Revisão 2 |
| M6 | O contador considera **todos os itens válidos exibidos** do módulo ativo: entidades, tópicos e estruturas | Revisão 2 |
| Dec-1 | **Quatro tipos de aviso:** `dados-ilegiveis` (v1 ou v2 ilegível), `falha-copia-v1`, `falha-gravacao-v2` (inclui falha ao copiar uma v2 corrompida) e `remocoes-retidas` | Revisão 3 |
| Dec-2 | **Aviso `falha-gravacao-v2`:** existe só em memória; fica visível enquanto a falha persistir; fechá-lo vale só para a sessão; volta na próxima carga se a falha continuar; não afirma perda. Texto aprovado (P23). No modo de falha de leitura, ele dá lugar a `falha-leitura-storage` (Dec-23, TR34) | Revisão 3 |
| Dec-3 | **Aviso `falha-copia-v1`:** é persistido, com identidade formada pelo tipo e pelo motivo. Texto aprovado (P23) | Revisão 3 |
| Dec-4 | **`remocoes-retidas`** continua como quarto tipo, independente dos outros três | Revisão 3 |
| Dec-5 | **Envelope de versão futura:** preservar integralmente os campos conhecidos e desconhecidos; não tratá-lo como corrompido; abrir só para leitura; não gravar nem migrar nele; mostrar aviso apropriado | Revisão 3 |
| Dec-6 | **Quinto tipo de aviso, `versao-futura`:** existe só em memória; não altera o envelope futuro; não grava, não migra nem reformata nenhum dado; o app fica em modo só leitura; o aviso diz claramente por que as alterações não serão salvas. Texto aprovado (P23). Os quatro tipos da Dec-1 continuam como estão | Complemento da revisão 3 |
| Dec-7 | **Aceite formal dos riscos da seção 11.2**, com as consequências e limitações explícitas. Riscos aceitos não são proteções | Complemento da revisão 3 |
| Dec-8 | **Divergência M8:** `docs/VISAO-E-ROADMAP.md` não é alterada na A3.5. A atualização será uma tarefa documental separada, sem ampliar o escopo da A3.5 (seção 16) | Complemento da revisão 3 |
| Dec-9 | **Textos de `dados-ilegiveis` e `remocoes-retidas`** definidos pelo Israel, aprovados com a condição de cada afirmação ser verdadeira em todos os cenários do aviso. A conferência está na seção 14.4. Textos na P23 | Pré-aprovação (2026-12-12) |
| Dec-10 | **Risco 12 aceito formalmente:** crescimento contínuo dos registros históricos, incluído na seção 11.2 com as consequências. A ausência de compactação não é uma proteção | Última rodada (2026-12-12) |
| Dec-11 | **P17-a aplicada:** uma remoção sem continuidade só é retida em `heldRemovals` quando o sujeito sumiu da v1 e a v2 não está em `new`. **Ampliada pela Dec-34:** na mesma situação, reduções de status também ficam retidas | Última rodada (2026-12-12) |
| Dec-12 | **Números não finitos:** um texto que, depois de `JSON.parse`, contém um número não finito em qualquer nível é tratado como ilegível. Na v1 vai inteiro para `quarantine`; na v2 é copiado para `corrupt`. Nenhum valor alterado é gravado. Números finitos não mudam de tratamento | Última rodada (2026-12-12) |
| Dec-13 | **Números finitos não representáveis exatamente aceitos como risco (risco 13 da seção 11.2):** números finitos seguem a semântica do `JSON.parse`, mesmo quando ela muda o valor (por exemplo, `1e-400` vira `0`). Não há detecção nem tratamento especial. É diferente da Dec-12, que é uma proteção e vale só para números não finitos | Decisão final (2026-12-12) |
| Dec-14 | **Versão futura tem precedência sobre a regra de número não finito:** uma v2 com `version` inteiro maior que 2 é de versão futura mesmo que contenha um número não finito. O app entra em modo só leitura e não grava na v2 nem em outra chave de progresso (P26). Como nada é gravado, nenhum valor alterado é gravado, que é o objetivo da Dec-12. **Depois, a versão futura passou a exigir `version` única na raiz (Dec-27, Dec-30)** | Correções finais (2026-12-12) |
| Dec-15 | **Reapresentação de `falha-gravacao-v2`:** o aviso volta na próxima carga em que uma gravação realmente falhar. Não há gravação de teste: uma carga sem nada a gravar não mostra o aviso. Detalha a Dec-2 sem alterá-la | Correções finais (2026-12-12) |
| Dec-16 | **Fechamento com várias identidades:** fechar um aviso registra em `dismissedNotices` todas as identidades visíveis daquele tipo | Correções finais (2026-12-12) |
| Dec-17 | **`falha-copia-v1` com a cópia feita:** o aviso não aparece quando `backup.status` é `done`. A volta a um motivo já registrado (A → B → A) não mostra o aviso de novo: é uma limitação documentada (risco 14 da seção 11.2), que preserva a identidade tipo + motivo da Dec-3 | Correções finais (2026-12-12) |
| Dec-18 | **Mapas de chaves antigas:** a v1 é convertida pela união dos mapas de todos os módulos disponíveis no app que têm `legacyId`. Uma chave antiga em exatamente um módulo usa esse mapeamento. Uma chave em mais de um módulo é ambígua: nenhum módulo é escolhido, o progresso não é duplicado, e a chave e o valor originais vão para `unmapped` com o motivo `ambiguous-module`, mesmo que apontem para a mesma entidade global. Várias chaves para o mesmo sujeito seguem a F5, e a chave registrada nos itens segue a F12 | Rodada focada (2026-12-12) |
| Dec-19 | **Falha de leitura do armazenamento:** se uma leitura da carga lançar exceção (por exemplo, `SecurityError`), o app entra em modo só memória. Não grava nenhuma chave, não migra a partir de dado inacessível, não classifica o inacessível como corrompido e funciona em memória durante a sessão. Mostra o aviso `falha-leitura-storage`, só em memória, e tenta de novo na próxima carga. A falha só da v1 ou só da v2 segue a tabela "Falha de leitura" da seção 5. **Complementada depois pela Dec-21 (exceção: versão futura) e pela Dec-23 (alcance: toda a sessão); texto do aviso substituído pela Dec-31** | Rodada focada (2026-12-12) |
| Dec-20 | **Bloqueadores 1, 2, 3, 5, 6, 7, 8 e 10 da auditoria resolvidos pelas recomendações:** falha no W5 deixa a v2 `written` (TR19); cópia da v1 com chaves em sequência e estados definidos (TR9 a TR13); releitura da W1 por classe (TR15); estado de partida da recuperação (TR7); troca de variante de `backup`; carga refeita relê tudo (TR16); fechamento de `falha-gravacao-v2` vale até a próxima gravação certa (TR20). **Nomes das chaves de cópia substituídos depois pela Dec-32** | Rodada focada (2026-12-12) |
| Dec-21 | **Precedência da versão futura sobre a falha de leitura (exceção à Dec-19):** se a v2 for identificada como de versão futura, aparece só o aviso `versao-futura`, mesmo que a leitura da v1 tenha falhado. A versão futura continua só para leitura: a v2 não é gravada, sobrescrita nem recuperada | Rodada de decisões (2026-12-12) |
| Dec-22 | **Mudança dos mapas de módulos:** se a união dos mapas mudar de forma que uma chave antes convertida deixe de levar ao seu sujeito (por exemplo, por passar a ser ambígua), nenhuma remoção é aplicada automaticamente. A situação é tratada como falta de continuidade comprovada: o progresso anterior é preservado, a remoção vai para `heldRemovals`, o aviso `remocoes-retidas` aparece e nenhum registro anterior é descartado. A detecção é determinística (P17, TR33). **Aviso próprio e regras dos efeitos: Dec-26 e Dec-29** | Rodada de decisões (2026-12-12) |
| Dec-23 | **Alcance da falha de leitura:** a Dec-19 vale para todas as leituras do armazenamento durante a sessão: as leituras iniciais da v1 e da v2, as das sincronizações, as das chaves de cópia e as da recuperação ou da reaplicação da fila. Qualquer exceção de leitura leva ao modo só memória até o fim da sessão: sem gravações, funcionamento em memória, `falha-leitura-storage` (salvo a precedência da Dec-21) e nova tentativa só numa nova carga | Rodada de decisões (2026-12-12) |
| Dec-24 | **Propriedades duplicadas na v2:** a v2 é verificada quanto a propriedades duplicadas antes de ser aceita como válida. Se houver alguma, a v2 é ilegível: o texto original vai para `corrupt` e segue a recuperação especificada (TR7), sem descartar valores em silêncio. O risco M3 passa a valer só para a v1 (seção 11.2). **Precedência da versão futura e `version` duplicada: Dec-27 e Dec-30** | Rodada de decisões (2026-12-12) |
| Dec-25 | **`falha-copia-v1` com a v1 ausente ou vazia:** o registro `failed` é mantido, mas o aviso não aparece enquanto a v1 estiver ausente ou vazia. Ele só aparece quando a condição que sustenta o texto é verdadeira. A volta da v1 com dados respeita as identidades e os registros de avisos existentes (TR14) | Rodada de decisões (2026-12-12) |
| Dec-26 | **Texto de remoções retidas pelos mapas:** o texto de `remocoes-retidas` não é usado quando a retenção decorre só da mudança dos mapas. Esse caso tem mensagem específica, que não afirma que alterações de progresso da pessoa não puderam ser aplicadas. *Mecanismo proposto pelo Claude, em avaliação na 5.0:* um tipo de aviso próprio, `remocoes-retidas-mapas`, e o campo `cause` em `heldRemovals` | Rodada final (2026-12-12) |
| Dec-27 | **Precedência da versão futura:** um envelope de versão futura tem precedência sobre propriedades duplicadas fora de `version`. A precedência só vale quando a versão é determinada sem ambiguidade: `version` aparece uma única vez na raiz, com valor inteiro maior que 2 | Rodada final (2026-12-12) |
| Dec-28 | **Campos desconhecidos na troca de variante:** nenhum valor desconhecido é sobrescrito em silêncio; um mecanismo explícito preserva o valor anterior e a origem dele, sem comprometer a validade do novo registro. *Mecanismo proposto pelo Claude, em avaliação na 5.0:* a lista `displaced` (`path`, `reason`, `value`), gravada junto com o novo `backup` (TR35) | Rodada final (2026-12-12) |
| Dec-29 | **Riscos da mudança dos mapas:** os dois riscos são registrados expressamente (riscos 15 e 16 da seção 11.2), com regras determinísticas contra perda silenciosa de progresso. *Mecanismo proposto pelo Claude, em avaliação na 5.0:* nenhum valor de `entries` muda por causa dos mapas; remoções vão para `heldRemovals` (`cause` `"mapas"`), e mudanças ou acréscimos para `conflicts` com `kind` `"mapas"`, com aviso (P17, TR33) | Rodada final (2026-12-12) |
| Dec-30 | **`version` duplicada:** uma v2 com `version` repetida na raiz é ilegível. O texto bruto vai para `corrupt`, e nada é recuperado a partir dele, para não depender de uma interpretação arbitrária da versão | Rodada final (2026-12-12) |
| Dec-31 | **Texto de `falha-leitura-storage`:** o aviso não afirma que o progresso deixou de ser salvo, porque gravações anteriores podem ter sido concluídas. O texto informa que não é possível confirmar o que está salvo e que as alterações a partir daquele momento não serão salvas. É verdadeiro na carga e durante a sessão (seção 14.9) | Rodada final (2026-12-12) |
| Dec-32 | **Chaves de cópia e concorrência:** a estratégia trata o crescimento das chaves, o conteúdo divergente, duas abas na mesma cópia, a preservação das cópias anteriores e a falta de atomicidade do `localStorage`. Nenhuma proteção contra concorrência é declarada sem demonstração; os riscos inevitáveis ficam descritos com a consequência (risco 17). *Mecanismo proposto pelo Claude, em avaliação na 5.0:* chaves por conteúdo (`backup-v1.<id>`), até três por texto, sem gravação numa chave ocupada e sem apagar nenhuma, com o motivo `sem-chave-livre` | Rodada final (2026-12-12) |
| Dec-33 | **Numeração dos avisos na recuperação:** quando a contagem `seq` de uma v2 corrompida não pode ser recuperada, ela retoma do maior `seq` encontrado nas identidades de avisos fechados recuperadas. Um aviso novo nunca é ocultado por reutilizar um identificador (P11, TR7) | Rodada de decisões 2 (2026-12-13) |
| Dec-34 | **Reduções sem continuidade:** com o progresso antigo ausente ou ilegível e mudança nos mapas, as reduções de status também ficam retidas; uma mudança de mapeamento não pode reduzir progresso em silêncio. Revisa a Dec-11 e a Q3. Como a mudança dos mapas não pode ser detectada sem uma observação legível anterior (Dec-22), a regra vale para toda descontinuidade: ver pendência (a) da seção 16. *Mecanismo proposto pelo Claude, em avaliação na 5.0:* a redução vai para `conflicts` com `kind` `"reducao"`, com o aviso `reducoes-retidas` (P17, TR32) | Rodada de decisões 2 (2026-12-13) |
| Dec-35 | **Aceite dos riscos 15, 16 e 17 e da ampliação do risco 12**, condicionado à documentação das consequências e dos limites: o progresso é preservado quando o mapeamento é incerto; o app não sobrescreve cópias existentes; nenhuma proteção absoluta contra concorrência entre abas é alegada; o crescimento das chaves de cópia e de `displaced` é documentado; conflitos e retenções ficam identificáveis e recuperáveis. **O aceite não autoriza perda silenciosa de dados** | Rodada de decisões 2 (2026-12-13) |
| Dec-36 | **Texto de `falha-copia-v1` sem chave livre:** quando as três chaves estão ocupadas por conteúdo divergente, o aviso informa que não foi possível criar uma nova cópia, que as cópias existentes foram preservadas e que não há espaço para uma nova tentativa automática naquela situação. Não afirma uma nova tentativa na próxima abertura. *Mecanismo proposto pelo Claude, em avaliação na 5.0:* o texto da P23 e a regra de escolha do texto | Rodada de decisões 2 (2026-12-13) |
| Dec-37 | **Texto de `versao-futura` mantido** quando o modo começa durante a sessão (TR15), com a veracidade conferida na carga e durante a sessão (seção 14.10) | Rodada de decisões 2 (2026-12-13) |

As decisões da revisão 3 foram numeradas D1 a D5 pelo Israel. Aqui são citadas como **Dec-1 a Dec-5**, porque D1 a D9 já nomeiam as diferenças de interface (seção 9). As decisões seguintes seguem a mesma numeração: Dec-6 a Dec-37.

**Requisitos obrigatórios acrescentados pelo Israel (revisão 1):**
- segurança contra interrupções;
- dados corrompidos preservados em formato bruto;
- conflitos de versão identificados, rastreáveis e recuperáveis.

**Correções exigidas pelas auditorias:** CR1–CR3, I1–I8, M1–M8, N1–N16 e as das rodadas registradas nas seções 14.4 a 14.10.

### 2.3 O que ainda é proposta

- P1–P26, inclusive o formato F1–F12 da seção 3.1 e a tabela de transições TR1–TR35 da seção 5, e R1–R26.
- As tabelas de transição detalham como as decisões aprovadas (Dec-19 a Dec-37) são aplicadas. As decisões estão aprovadas; os mecanismos propostos pelo Claude para cumpri-las (marcados na seção 2.2) e o detalhamento continuam em avaliação.

## 3. Modelo de dados (propostas)

**P1. Chaves no navegador.** O app novo grava só no namespace `nexlabs.progress.v2` (Q4).

| Chave | Conteúdo | Quem grava |
| --- | --- | --- |
| `nexlabs.progress.v1` | Progresso do build antigo | **Só o build antigo.** O app novo só lê |
| `nexlabs.progress.v2` | Envelope com o progresso e o estado da sincronização (P2) | App novo, pelo protocolo da P10. Nunca quando o envelope é de versão futura (P26) nem no modo de falha de leitura (Dec-19, Dec-23) |
| `nexlabs.progress.v2.backup-v1.<id>`, em que `<id>` é o `ContentId` do texto da v1 (FNV-1a, P21), e as variantes `<id>-2` e `<id>-3` (Dec-32) | Texto literal de uma v1 não vazia, gravado numa tentativa de cópia (P13, TR10 a TR13) | O app nunca grava numa chave que encontrou ocupada e nunca apaga nenhuma. Concorrência entre abas: risco 17. Neste documento, "`backup-v1`" designa esta família de chaves |
| `nexlabs.progress.v2.corrupt.<id>` | Texto literal de uma v2 ilegível. `<id>` identifica o conteúdo (P21) | Uma chave por conteúdo distinto; nunca sobrescrita |

**P2. Envelope da v2.**

Exemplo com as chaves na ordem do JSON canônico, indentado só para leitura. O texto gravado não tem espaços nem quebras de linha (F1, seção 3.1).

```json
{
  "backup": { "at": "2026-12-20T10:00:00.000Z", "key": "nexlabs.progress.v2.backup-v1.7770cc0b", "status": "done" },
  "conflicts": [],
  "dismissedNotices": [],
  "displaced": [],
  "entries": { "aws:route53@m01": "mastered", "m01/region-independence@m01": "learning" },
  "heldRemovals": [],
  "incorporated": [],
  "notices": [],
  "quarantine": [],
  "state": "complete",
  "sync": {
    "baseV1": { "aws:route53@m01": "mastered" },
    "baseV2": { "aws:route53@m01": "mastered" },
    "seq": 1,
    "v1Raw": "{\"route53\":\"mastered\"}",
    "v1Status": "readable"
  },
  "unmapped": [],
  "version": 2
}
```

- **`entries`:** o progresso contextual, com chave `sujeito@módulo` e valor `learning` ou `mastered`. `new` não é gravado.
  - O módulo da chave é a `key` do módulo (`m01`).
  - `@` é um separador seguro: os padrões de `entityId`, `localId` e `moduleKey` não o aceitam.
- **`state`:** `written` ou `complete` (P10).
- **`sync`:** a última sincronização com a v1.
  - `seq` conta as observações distintas da v1 (N4). Começa em `0` na migração inicial e soma 1 a cada carga que encontra o texto da v1 diferente de `v1Raw`, inclusive quando ela fica ausente ou ilegível, e a cada carga que detecta a mudança dos mapas (P17, Dec-22), mesmo com o texto igual. Uma carga soma no máximo 1, mesmo quando o texto e os mapas mudam juntos (TR33). Na recuperação de uma v2 corrompida, o valor inicial segue a Dec-33 (P11).
  - `v1Raw` é o texto lido.
  - `v1Status` é `absent`, `empty`, `readable` ou `unreadable` (P9).
  - `baseV1` é a v1 convertida.
  - `baseV2` são os registros da v2 naquele momento (I1).
- **`backup`** (I5, N3), em uma de três formas:
  - `{ "status": "not-needed" }`;
  - `{ "status": "done", "at": …, "key": … }`, com `key` igual à chave de cópia conferida (Dec-20);
  - `{ "status": "failed", "reason": …, "since": … }`, com `since` igual à data da **primeira falha consecutiva** com o motivo atual (TR13).
- **Listas de preservação:** `unmapped`, `quarantine`, `conflicts`, `incorporated`, `heldRemovals`, `notices`, `dismissedNotices` e `displaced` (Dec-28).
  - **Só recebem itens.** Um item gravado nunca é alterado nem removido.
  - Cada item tem uma **identidade**: o texto JSON canônico dos campos de identidade (P19). Dois itens com a mesma identidade são o mesmo evento e não se repetem.
  - **JSON canônico (N12):** as chaves de todos os objetos, em todos os níveis, ficam em ordem lexicográfica (por unidade de código, como a ordenação padrão de `Array.prototype.sort`). Não há espaços nem quebras de linha fora dos textos. A ordem dos arrays é mantida. Textos e números são escritos como `JSON.stringify` os escreve. Assim a identidade não depende da ordem em que os campos foram criados.
  - `dismissedNotices` guarda identidades de avisos.
- **Campos desconhecidos (N5):** um campo que o build não conhece, no envelope ou dentro de um item, é preservado com o valor original em toda gravação e nunca é removido. **Troca de variante (Dec-28):** quando uma propriedade desconhecida de `backup` tem o nome de uma propriedade da nova variante, o valor anterior é guardado antes em `displaced`, com a origem, e só então a propriedade recebe o valor novo (TR35). Nenhum valor desconhecido é descartado.
- **Formato exato:** nomes, tipos, identidades e vocabulários de cada parte do envelope estão na seção 3.1.

**P3. Resumo global derivado, nunca gravado (Q1, D10.3, D10.4).**
- Uma função pura recebe a lista de módulos e devolve, para uma entidade, quantos e quais módulos estão em `new`, `learning` e `mastered`.
- **Quais módulos (M5):**
  - os módulos disponíveis na aplicação (a lista `modules` do `registry.ts`, hoje só o M01) em que a entidade tem aparição;
  - módulos que estão só no catálogo não entram;
  - um módulo sem registro da entidade conta como `new`.
- Só entidades. Tópicos e estruturas nunca entram, e um sketch tem distribuição vazia.
- **Não é exibido na A3.5** (Q1).

**P4. Tradução entre id exibido e sujeito.**
- A interface continua a usar os ids exibidos (A4-D10).
- Uma função pura monta, para cada módulo, o mapa id exibido ↔ sujeito:
  - **com `legacyId` (o M01):** a partir do `legacy-ids.json`, já presente no pacote. Para converter a v1, usa-se a união desses mapas de todos os módulos disponíveis no app (Dec-18);
  - **sem `legacyId`:** o id exibido já é o sujeito, a mesma regra do adaptador.
- O adaptador e a fotografia não mudam.

**P5. Visão do módulo ativo (M6, Q2).**
- `NavState.progress` continua `Record<id exibido, Mastery>`.
  - É o estado em memória: os registros de `entries` do módulo ativo que correspondem a itens exibidos, mais as operações pendentes da fila (P12).
  - Registros de outros módulos, de sujeitos desconhecidos e as listas de preservação continuam preservados, fora da visão e do contador.
- **Contador:** conta os itens exibidos com `learning` ou `mastered`.
- **Ação `mastery`:** passa a ser uma operação de status (P10).
- `Chrome`, `DetailPanel` e o grafo não mudam, exceto pelos avisos (P23). O link `#id` não muda.

**P6. Independência de domínio.**
- O código do progresso não cita namespace, universo nem módulo.
- `m01` só aparece em testes e na configuração que já existe (`registry.ts`).
- Os testes de contexto usam módulos fictícios montados nos próprios testes, sem criar um segundo módulo real e sem tocar no catálogo.

**P7. Onde fica o código e compatibilidade com Node 22 (M7).**
- **Local:** funções puras em TypeScript num diretório novo, `src/progress/`, sem React e sem dependência nova.
- **Funções:** classificação e leitura, conversão, sincronização, protocolo de gravação com fila, tradução, resumo, cálculo dos avisos e identificador de conteúdo.
- **Sintaxe:** só TypeScript que o Node remove sem transformação, como já se exige do adaptador. Nada de `enum`, `namespace`, propriedades de parâmetro ou decoradores.
- **Testes:** `node --test`, no Node 22 pelo mesmo caminho `--experimental-strip-types` do carregador.
- **Armazenamento:** recebido como parâmetro, para os testes usarem um armazenamento simulado com espião e injeção de falhas.

**P8. Relógio injetado e repetibilidade (I2, N3).**
- Toda função que precisa de data recebe o horário como parâmetro. Nenhuma função de `src/progress/` chama `Date` ou `Date.now`.
- Datas só entram em itens **novos** das listas, em `backup.at` e em `backup.since`.
- A identidade dos itens nunca inclui datas, e `sync` não tem data.
- Uma carga sem nada novo produz um envelope igual ao gravado e **não grava a v2 nem cópias `corrupt`**, qualquer que seja o horário. Com `backup.status: failed`, a única gravação é a nova tentativa da cópia da v1 (P13); se ela falhar pelo mesmo motivo, o envelope não muda e a v2 não é gravada. Não há tentativa com a v1 ausente, vazia ou não lida (TR14), nem gravação quando as três chaves do texto atual já existem (TR11, Dec-32). Com o `backup` `done` ou `not-needed`, nenhuma chave é gravada.

### 3.1 Formato JSON dos registros (proposta F1–F12, detalha a P2 e a P19)

Nada nesta seção fica para a implementação escolher: nomes, tipos, vocabulários, identidades e ordem estão fixados aqui. Todas as propriedades das tabelas são **obrigatórias**; a versão 2 não tem propriedades opcionais. Propriedades a mais são desconhecidas e seguem as regras de compatibilidade (F9).

**Tipos usados:**

| Tipo | Definição |
| --- | --- |
| `Mastery` | `"learning"` ou `"mastered"` |
| `MasteryOrNew` | `"new"`, `"learning"` ou `"mastered"`. Nos registros de comparação, a ausência conta como `"new"` (P16) |
| `EntryKey` | Texto `<sujeito>@<chave do módulo>` com exatamente um `@` e os dois lados não vazios (F10) |
| `ContentId` | 8 dígitos hexadecimais minúsculos do FNV-1a (P21), seguidos de `-2`, `-3`… em caso de colisão |
| `Date` | Texto no formato de `Date.prototype.toISOString()` (`AAAA-MM-DDTHH:mm:ss.sssZ`, UTC), vindo do relógio injetado (P8) |
| `Seq` | Inteiro maior ou igual a 0 |
| `Json` | Qualquer valor JSON, como `JSON.parse` o devolve |
| `BackupReason` | `"QuotaExceededError"`, `"SecurityError"`, `"outro"` ou `"leitura-divergente"` ou `"sem-chave-livre"` (P13, Dec-32) |

**Envelope e objetos fixos:**

| Objeto | Propriedade | Tipo |
| --- | --- | --- |
| Raiz | `version` | inteiro `2` |
| Raiz | `state` | `"written"` ou `"complete"` |
| Raiz | `entries` | objeto `EntryKey` → `Mastery` |
| Raiz | `sync` | objeto `sync` |
| Raiz | `backup` | objeto `backup` |
| Raiz | `unmapped`, `quarantine`, `conflicts`, `incorporated`, `heldRemovals`, `notices` | arrays de itens, nos formatos abaixo |
| Raiz | `dismissedNotices` | array de textos |
| Raiz | `displaced` | array de itens (Dec-28) |
| `sync` | `seq` | `Seq` |
| `sync` | `v1Raw` | texto ou `null` (v1 ausente) |
| `sync` | `v1Status` | `"absent"`, `"empty"`, `"readable"` ou `"unreadable"` |
| `sync` | `baseV1`, `baseV2` | objeto `EntryKey` → `Mastery` |
| `backup` | `status` | `"not-needed"`, `"done"` ou `"failed"` |
| `backup` com `done` | `at`, `key` | `Date`, texto (chave de cópia conferida) |
| `backup` com `failed` | `reason`, `since` | `BackupReason`, `Date` |

**Itens das listas.** A identidade é o JSON canônico (P2) de um objeto com **exatamente** os campos de identidade, com os nomes abaixo. `at` nunca faz parte da identidade.

| Lista | Propriedades e tipos | Campos de identidade |
| --- | --- | --- |
| `unmapped` | `v1Key` (texto), `value` (`Json`), `reason` (`UnmappedReason`), `at` (`Date`) | `reason`, `v1Key`, `value` |
| `quarantine` | `source` (`"v1"`), `contentId` (`ContentId`), `raw` (texto literal), `at` | `contentId`, `source` |
| `incorporated` | `seq`, `entryKey` (`EntryKey`), `v1Key` (texto), `from` e `to` (`MasteryOrNew`), `at` | `entryKey`, `from`, `seq`, `to`, `v1Key` |
| `conflicts`, tipo `sync` | `kind` (`"sync"`), `seq`, `entryKey`, `v1Key`, `b1`, `b2`, `v1`, `v2` (`MasteryOrNew`), `at` | todos, menos `at` |
| `conflicts`, tipo `merge` | `kind` (`"merge"`), `entryKey`, `keptV1Key` (texto), `keptValue` (`Mastery`), `v1Key` (texto), `value` (`Mastery`), `at` | todos, menos `at` (sem `seq`, F5) |
| `conflicts`, tipo `mapas` | `kind` (`"mapas"`), `seq`, `entryKey`, `v1Key`, `b1`, `v1` (`MasteryOrNew`: o valor do sujeito em `C`, a conversão de `sync.v1Raw` com os mapas atuais), `v2` (`MasteryOrNew`: o valor em `entries`), `at` | todos, menos `at` (Dec-29) |
| `conflicts`, tipo `reducao` | `kind` (`"reducao"`), `seq`, `entryKey`, `v1Key`, `b1`, `v1` (`MasteryOrNew`: o valor menor, da v1 convertida), `v2` (`MasteryOrNew`: o valor mantido em `entries`), `at` | todos, menos `at` (Dec-34) |
| `heldRemovals` | `seq`, `entryKey`, `v1Key`, `b1` (`Mastery`), `v2` (`Mastery`, P17-a), `cause` (`"v1"` ou `"mapas"`, Dec-26), `at` | `b1`, `cause`, `entryKey`, `seq`, `v1Key`, `v2` |
| `notices`, `dados-ilegiveis` da v1 | `type`, `source` (`"v1"`), `seq`, `contentId`, `at` | `contentId`, `seq`, `source`, `type` |
| `notices`, `dados-ilegiveis` da v2 | `type`, `source` (`"v2"`), `contentId`, `at` | `contentId`, `source`, `type` |
| `notices`, `remocoes-retidas` | `type`, `seq`, `at` | `seq`, `type` |
| `notices`, `remocoes-retidas-mapas` | `type`, `seq`, `at` | `seq`, `type` |
| `notices`, `reducoes-retidas` | `type`, `seq`, `at` | `seq`, `type` |
| `notices`, `falha-copia-v1` | `type`, `reason` (`BackupReason`), `at` | `reason`, `type` |
| `dismissedNotices` | cada item é um texto: a identidade de um aviso persistido | o próprio texto |
| `displaced` | `path` (texto), `reason` (`"troca-de-variante"`), `value` (`Json`), `at` | `path`, `reason`, `value` |

- **`v1Key`** é a chave como aparece na v1. **`entryKey`** é a chave do registro em `entries`.
- **`from` e `to`** são o valor em `entries` antes e depois da incorporação.
- **`falha-gravacao-v2` e `versao-futura`** nunca entram em `notices` (Dec-2, Dec-6). Em memória, a identidade de cada um é `{"type":"<tipo>"}`, usada só para o fechamento na sessão.
- **Identidade válida em `dismissedNotices`**, para a recuperação de uma v2 corrompida (P11): um texto que seja exatamente o JSON canônico dos campos de identidade de uma das seis variantes dos cinco tipos de aviso persistidos (`dados-ilegiveis` da v1, `dados-ilegiveis` da v2, `remocoes-retidas`, `remocoes-retidas-mapas`, `reducoes-retidas` e `falha-copia-v1`).

**`UnmappedReason`: vocabulário fechado de quatro códigos.** A tabela está na ordem de aplicação; vale o primeiro que se encaixa:

| Código | Quando |
| --- | --- |
| `sem-correspondencia` | A chave não está no mapa de nenhum módulo disponível no app que tenha `legacyId` (Dec-18), qualquer que seja o valor. Inclui `__proto__`, `constructor` e `toString` |
| `ambiguous-module` | A chave está no mapa de mais de um módulo disponível no app (Dec-18), qualquer que seja o valor |
| `valor-new` | A chave está no mapa de exatamente um módulo e o valor é `"new"` |
| `valor-invalido` | A chave está no mapa de exatamente um módulo e o valor não é `"learning"`, `"mastered"` nem `"new"`: outro texto, número, booleano, `null`, objeto ou array |

**Exemplos.** Cada item como é gravado (sem espaços), seguido da identidade.

```text
unmapped      {"at":"2026-12-20T10:00:00.000Z","reason":"sem-correspondencia","v1Key":"no-que-nao-existe","value":"mastered"}
identidade    {"reason":"sem-correspondencia","v1Key":"no-que-nao-existe","value":"mastered"}

unmapped      {"at":"2026-12-20T10:00:00.000Z","reason":"valor-invalido","v1Key":"route53","value":5}
identidade    {"reason":"valor-invalido","v1Key":"route53","value":5}

quarantine    {"at":"2026-12-20T10:00:00.000Z","contentId":"4b222f43","raw":"{quebrado","source":"v1"}
identidade    {"contentId":"4b222f43","source":"v1"}

incorporated  {"at":"2026-12-21T09:00:00.000Z","entryKey":"aws:cloudfront@m01","from":"learning","seq":1,"to":"mastered","v1Key":"cloudfront"}
identidade    {"entryKey":"aws:cloudfront@m01","from":"learning","seq":1,"to":"mastered","v1Key":"cloudfront"}

conflicts     {"at":"2026-12-22T09:00:00.000Z","b1":"learning","b2":"learning","entryKey":"aws:route53@m01","kind":"sync","seq":2,"v1":"new","v1Key":"route53","v2":"mastered"}
identidade    {"b1":"learning","b2":"learning","entryKey":"aws:route53@m01","kind":"sync","seq":2,"v1":"new","v1Key":"route53","v2":"mastered"}

conflicts     {"at":"2026-12-20T10:00:00.000Z","entryKey":"demo:alpha@x1","keptV1Key":"alpha","keptValue":"mastered","kind":"merge","v1Key":"alpha-old","value":"learning"}
identidade    {"entryKey":"demo:alpha@x1","keptV1Key":"alpha","keptValue":"mastered","kind":"merge","v1Key":"alpha-old","value":"learning"}

heldRemovals  {"at":"2026-12-23T09:00:00.000Z","b1":"mastered","cause":"v1","entryKey":"aws:route53@m01","seq":3,"v1Key":"route53","v2":"mastered"}
identidade    {"b1":"mastered","cause":"v1","entryKey":"aws:route53@m01","seq":3,"v1Key":"route53","v2":"mastered"}

conflicts     {"at":"2026-12-25T09:00:00.000Z","b1":"mastered","entryKey":"demo:alpha@x1","kind":"mapas","seq":4,"v1":"learning","v1Key":"alpha","v2":"mastered"}
identidade    {"b1":"mastered","entryKey":"demo:alpha@x1","kind":"mapas","seq":4,"v1":"learning","v1Key":"alpha","v2":"mastered"}

conflicts     {"at":"2026-12-27T09:00:00.000Z","b1":"mastered","entryKey":"aws:route53@m01","kind":"reducao","seq":5,"v1":"learning","v1Key":"route53","v2":"mastered"}
identidade    {"b1":"mastered","entryKey":"aws:route53@m01","kind":"reducao","seq":5,"v1":"learning","v1Key":"route53","v2":"mastered"}

notices       {"at":"2026-12-20T10:00:00.000Z","contentId":"4b222f43","seq":0,"source":"v1","type":"dados-ilegiveis"}
identidade    {"contentId":"4b222f43","seq":0,"source":"v1","type":"dados-ilegiveis"}

notices       {"at":"2026-12-24T09:00:00.000Z","contentId":"35a37569","source":"v2","type":"dados-ilegiveis"}
identidade    {"contentId":"35a37569","source":"v2","type":"dados-ilegiveis"}

notices       {"at":"2026-12-23T09:00:00.000Z","seq":3,"type":"remocoes-retidas"}
identidade    {"seq":3,"type":"remocoes-retidas"}

notices       {"at":"2026-12-25T09:00:00.000Z","seq":4,"type":"remocoes-retidas-mapas"}
identidade    {"seq":4,"type":"remocoes-retidas-mapas"}

notices       {"at":"2026-12-27T09:00:00.000Z","seq":5,"type":"reducoes-retidas"}
identidade    {"seq":5,"type":"reducoes-retidas"}

notices       {"at":"2026-12-20T10:00:00.000Z","reason":"QuotaExceededError","type":"falha-copia-v1"}
identidade    {"reason":"QuotaExceededError","type":"falha-copia-v1"}

dismissedNotices  ["{\"seq\":3,\"type\":\"remocoes-retidas\"}"]

displaced     {"at":"2026-12-26T09:00:00.000Z","path":"backup.at","reason":"troca-de-variante","value":"valor-desconhecido"}
identidade    {"path":"backup.at","reason":"troca-de-variante","value":"valor-desconhecido"}

backup        {"reason":"QuotaExceededError","since":"2026-12-20T10:00:00.000Z","status":"failed"}
```

- `4b222f43` é o FNV-1a de `{quebrado`, e `35a37569` é o de `{"version":2,"entries":{` (uma v2 truncada, copiada para `nexlabs.progress.v2.corrupt.35a37569`). Os dois foram calculados sobre os bytes UTF-8, como na P21.
- O exemplo `merge` usa um módulo fictício (`x1`, namespace `demo`), porque o mapa do M01 é um para um. O exemplo `mapas` usa o mesmo módulo: a chave `alpha` passou a ser ambígua na união, e `alpha-b` passou a levar ao sujeito com `learning`, enquanto `entries` continua `mastered` (Dec-29). Pela F12, `v1Key` é `alpha`, a menor chave de `v1Raw` que leva ao sujeito no mapa atual de `x1`.
- O exemplo `reducao` vem de uma descontinuidade: a v1 volta com `learning` num sujeito que estava `mastered` nas duas bases e em `entries` (Dec-34).
- O exemplo `displaced` vem de um `backup` `not-needed` que tinha uma propriedade desconhecida `at` e passou a `done` (TR35).
- `7770cc0b`, na chave de cópia do exemplo da P2, é o FNV-1a de `{"route53":"mastered"}`.

**Regras do formato:**

- **F1. Texto gravado:** o envelope inteiro é gravado como JSON canônico (P2). A comparação da P10 e a leitura de volta conferem esse texto.
- **F2. Datas:** todo item das listas de objetos (todas, menos `dismissedNotices`, que guarda textos) tem `at`, com o horário da operação que o criou. `at` não entra na identidade (P8, P19).
- **F3. Nomes:** os nomes de propriedade desta seção são os da versão 2 e não mudam dentro dela.
- **F4. Motivos de `unmapped`:** vocabulário fechado de quatro códigos (o quarto, `ambiguous-module`, vem da Dec-18), com a precedência da tabela.
- **F5. Fusão no mapa (P15):** quando duas ou mais chaves da v1 com `learning` ou `mastered` levam ao mesmo sujeito:
  - fica o valor mais avançado (`mastered` vence `learning`). No empate, fica a chave v1 menor na ordem por unidade de código;
  - cada chave descartada gera um item `merge` em `conflicts`, mesmo com valores iguais;
  - a identidade não tem `seq`, como em `unmapped`: a mesma combinação não se repete a cada sincronização;
  - chaves com `"new"` ou valor inválido vão para `unmapped` antes da fusão e não participam dela.
- **F6. Colisão em `quarantine`:** se já existe um item de `quarantine` com o mesmo `contentId` e outro `raw`, usa-se `-2`, `-3` e assim por diante, como nas chaves `corrupt` (P21). Vale o primeiro identificador da sequência que esteja livre ou que já tenha o mesmo `raw`; nesse segundo caso, nada é acrescentado. Um conteúdo diferente nunca é descartado por ter a mesma identidade. O `contentId` do aviso `dados-ilegiveis` é o mesmo atribuído em `quarantine` (v1) ou na chave `corrupt` (v2), com o sufixo, se houver.
- **F7. Origem no aviso da v1:** a identidade de `dados-ilegiveis` da v1 inclui `source: "v1"` (ajuste da P19), para o formato ser igual ao da v2.
- **F8. `dismissedNotices`:** guarda o texto da identidade, não o objeto. Assim a comparação é de texto.
- **F9. Compatibilidade:**
  - propriedades desconhecidas, em qualquer nível (raiz, `sync`, `backup` e itens), são preservadas com o valor original; quando um objeto conhecido é atualizado, elas continuam nele;
  - a identidade usa só os campos de identidade. Um item lido com propriedades a mais tem a mesma identidade e não é repetido;
  - **variantes:** a variante de um item é dada por `kind` (`conflicts`), por `type` e `source` (`notices`) e por `status` (`backup`). Uma propriedade fora da lista da variante é desconhecida e preservada, mesmo que tenha o nome de uma propriedade de outra variante (por exemplo, `seq` num `dados-ilegiveis` com `source: "v2"`, ou `at` num `backup` com `not-needed`). Na troca de variante de `backup`, uma propriedade desconhecida com o nome de uma propriedade da nova variante tem o valor anterior guardado em `displaced` antes de receber o novo (Dec-28, TR35);
  - **números não finitos:** um número não finito em qualquer nível, inclusive em propriedade desconhecida, torna a v2 ilegível (Dec-12), salvo na v2 de versão futura, que tem precedência (Dec-14);
  - **propriedades duplicadas (Dec-24):** um objeto da v2, em qualquer nível, com duas propriedades de mesmo nome (comparando os nomes já decodificados, de modo que `"a"` e `"\u0061"` são o mesmo nome) torna a v2 ilegível. A versão futura tem precedência só com `version` única na raiz (Dec-27); `version` repetida na raiz torna a v2 ilegível (Dec-30);
  - os vocabulários desta seção são fechados na versão 2: `state`, `v1Status`, `backup.status`, `BackupReason`, `UnmappedReason`, `source`, `kind`, `cause`, o `reason` de `displaced`, `type` dos avisos persistidos e os valores `Mastery`/`MasteryOrNew`;
  - um valor fora do vocabulário, ou uma propriedade conhecida ausente ou de tipo errado, torna a v2 inválida (P9) e leva ao caminho de v2 ilegível (P11, P21), que preserva o texto;
  - ampliar um vocabulário, renomear uma propriedade ou mudar o significado dela exige `version` maior que 2, tratada pelos builds anteriores como versão futura (P26).
- **F10. Chave de registro:** exatamente um `@`, com os dois lados não vazios. A validação não exige que o sujeito ou o módulo existam (I3).
- **F11. Ordem nas listas:** itens novos entram no fim. Os criados na mesma operação entram em ordem crescente do texto da identidade. Itens existentes nunca mudam de posição.
- **F12. `v1Key` nos registros (Dec-18):** quando o sujeito está na v1 atual, `v1Key` é a chave mantida pela F5 (a única, se só uma chave leva a ele). Quando o sujeito não está na v1 atual (remoções, `heldRemovals`), `v1Key` é a menor chave, na ordem por unidade de código, entre as que levam a ele no mapa. Chaves ambíguas nunca levam a sujeito. **Mudança dos mapas (Dec-22, TR33):** para um item criado pela mudança dos mapas (`heldRemovals` com `cause` `"mapas"` e `conflicts` `mapas`), `v1Key` é a menor chave de `sync.v1Raw` que, no mapa atual do módulo do sujeito, leva a ele, mesmo que seja ambígua na união. Se nenhuma levar (o mapeamento foi retirado do módulo), `v1Key` é o texto vazio `""`.
- **Números em `value`:** o valor é o que `JSON.parse` devolve, escrito como `JSON.stringify` escreve. Um número não finito nunca chega a `value`: o texto que o contém é ilegível (P9, Dec-12) e vai inteiro para `quarantine`. Um número finito é gravado como o `JSON.stringify` o escreve (por exemplo, `1.0` vira `1` e `1E3` vira `1000`, com o mesmo valor). Quando o `JSON.parse` arredonda um número finito (`1e-400` vira `0`), o valor gravado é o arredondado: risco aceito 13 (seção 11.2, Dec-13). O texto literal continua na própria v1, que o app novo nunca altera.

## 4. Leitura e classificação (propostas)

**P9. Classificação de um texto lido.** A classificação nunca lança erro. Uma exceção do próprio armazenamento em qualquer leitura, na carga ou durante a sessão, leva ao modo de falha de leitura (Dec-19, Dec-23; TR2, TR34).

**Classes da v1:**

| Classe | Condição |
| --- | --- |
| `absent` | A chave não existe |
| `empty` | JSON de objeto sem nenhuma chave |
| `readable` | JSON de objeto com pelo menos uma chave, sem número não finito |
| `unreadable` | Qualquer outro texto: JSON inválido, `null`, array, número, texto JSON, booleano, ou objeto com um número não finito em qualquer nível (Dec-12) |

**Números não finitos (Dec-12).** `JSON.parse` transforma um número grande demais, como `1e400`, em `Infinity`, e `JSON.stringify` o escreveria como `null`. Para nunca gravar um valor alterado:
- depois de `JSON.parse`, a leitura percorre o valor inteiro (objetos e arrays, em qualquer nível). Se encontrar um número que não é finito (`Number.isFinite` falso), o texto é tratado como ilegível;
- na v1, a classe é `unreadable`: o texto inteiro vai para `quarantine`, com o aviso `dados-ilegiveis` (P15, P17), e a v1 continua intacta (Q4);
- na v2 que não é de versão futura, a classe é ilegível ou inválida: o texto é copiado para `corrupt` (P21) e nunca é regravado com o número alterado;
- **versão futura tem precedência (Dec-14):** um objeto com `version` inteiro maior que 2 é de versão futura mesmo com um número não finito. Nada é gravado nem copiado (P26), então nenhum valor alterado é gravado;
- números finitos não mudam de tratamento: seguem a semântica do `JSON.parse` e são escritos como o `JSON.stringify` os escreve (P2).

**Termos (N6):**
- **v1 legível** = `readable` ou `empty`;
- **v1 ilegível** = `unreadable`;
- **v1 não vazia** = `readable` ou `unreadable`.

**Classes da v2:**

| Classe | Condição |
| --- | --- |
| ausente | A chave não existe |
| válida | Objeto com `version: 2` e os campos conhecidos na forma da P2 e da seção 3.1, sem número não finito em nenhum nível (Dec-12) e sem propriedade duplicada em nenhum objeto (Dec-24). Campos desconhecidos não afetam a classificação (F9) |
| versão futura | Objeto cuja raiz tem a propriedade `version` **uma única vez**, com valor inteiro maior que 2 (P26). Vale mesmo que contenha um número não finito (Dec-14) ou propriedades duplicadas fora da `version` da raiz (Dec-24, Dec-27). Com `version` repetida na raiz, a versão não é determinada sem ambiguidade, e a v2 é ilegível (Dec-30) |
| ilegível ou inválida | Qualquer outro caso |

**Proteções na leitura de um objeto:**
- **Nomes especiais (M1):** as chaves são lidas como propriedades próprias, num mapa sem protótipo. `__proto__`, `constructor`, `toString` e afins são chaves comuns: sem correspondência no mapa, vão para `unmapped` e não alteram nenhum objeto do programa.
- **Valores:** um valor que não é `learning`, `mastered` ou `new` (inclusive objeto, número ou `null`) é inválido para aquela chave e vai para `unmapped`, com o valor JSON original.
- **Propriedades duplicadas na v2 (Dec-24, proteção):** antes de aceitar a v2, a leitura percorre o texto com um analisador próprio, sem dependência nova, e verifica nomes repetidos em cada objeto. Havendo repetição, a v2 é ilegível: o texto vai inteiro para `corrupt` (P21) e nenhum valor é descartado em silêncio. A gravação em JSON canônico nunca produz nomes repetidos. O mesmo analisador decide a precedência da versão futura: ela só vale quando `version` aparece uma vez na raiz (Dec-27, Dec-30).
- **Chaves duplicadas na v1 (M3, risco aceito, restrito à v1 pela Dec-24):** a leitura de JSON fica com o último valor de uma chave repetida, como o build antigo. Os valores anteriores continuam no texto da própria v1, que o app novo nunca altera, em `sync.v1Raw` enquanto a v1 não mudar e na cópia da v1, se for copiada.

## 5. Gravação e recuperação (propostas)

**P10. Protocolo de gravação.** É usado por toda gravação na v2.

**Operações:**

| Operação | Conteúdo |
| --- | --- |
| Carga | A reconciliação completa (P11), recalculada sobre o estado relido |
| Status | Definir `sujeito@módulo` com um valor, ou remover |
| Fechamento de aviso (N9) | Acrescentar a `dismissedNotices` todas as identidades visíveis do tipo de aviso persistido que foi fechado (Dec-16) |

**Passos:**

| Passo | O que acontece |
| --- | --- |
| W1 | Reler a v2 do armazenamento: o estado atual, que outra aba pode ter mudado |
| W2 | Partir do objeto relido, com os campos desconhecidos. Aplicar, **em ordem, as operações pendentes da fila (P12) e depois a nova operação**. Itens novos das listas entram pela identidade (P19), sem repetir |
| W3 | Validar o envelope resultante (P12). Se for inválido, nada é gravado |
| W4 | Gravar com `state: "written"`, ler de volta e conferir o texto |
| W5 | Gravar com `state: "complete"`, ler de volta e conferir o texto |

- **Pré-condição:** a v2 pode ser gravada. Ela não pode ser gravada nos modos sem gravação (versão futura, P26; falha de leitura, Dec-19), nem quando está ilegível e a cópia ainda não foi conferida (P11, P21).
- **Suposição documentada:** o `localStorage` substitui o valor de uma chave por inteiro ou não o substitui. Um texto truncado vindo de fora cai na classe ilegível.
- **Comparação do envelope (N14):** a igualdade entre o envelope calculado e o relido **desconsidera o campo `state`** e compara o JSON canônico (P2).
  - Restante diferente: W3 a W5.
  - Restante igual e `state` `complete`: nada é gravado.
  - Restante igual e `state` `written`: **só o W5** é feito, uma única gravação.

**P11. Carga do app (antes do primeiro render).**
1. Ler a v1, a v2, as chaves de cópia da v1 e as chaves `corrupt` necessárias (P21). Exceção em qualquer leitura: modo de falha de leitura (Dec-19, TR2). As demais leituras continuam, para que a precedência da versão futura (Dec-21) e a visão em memória da TR2 possam ser calculadas.
2. **Classificar a v2 (P9):**
   - **ausente:** estado inicial vazio;
   - **válida**, em `written` ou `complete`: **é a entrada da recuperação** (CR3). `written` só significa que a conclusão não foi confirmada; o conteúdo é completo e válido;
   - **versão futura:** modo só leitura (P26), sem os passos seguintes de gravação;
   - **ilegível ou inválida:** copiar o texto para uma chave `corrupt` (P21).
     - **Cópia conferida:** o estado inicial é refeito. Se o texto era um objeto JSON, recuperam-se dele as identidades válidas de `dismissedNotices` e o `sync.seq`; a nova v2 continua a contagem a partir desse número (N9). O estado de partida de W2 e W3 é o estado vazio com essas identidades e esse `seq`; propriedades desconhecidas do texto corrompido não são levadas e ficam só na cópia (TR7). Num texto com propriedades duplicadas (Dec-24), `dismissedNotices` e `sync.seq` só são recuperados se nenhum nome no caminho até eles (`dismissedNotices` na raiz; `sync` na raiz e `seq` em `sync`) for repetido. Caso contrário, não são recuperados, como num texto que não é objeto JSON. Com `version` repetida na raiz, nada é recuperado (Dec-30). Um `sync.seq` recuperado que não seja um inteiro maior ou igual a 0 (`Seq`, seção 3.1) é ignorado. **Numeração (Dec-33):** a contagem retoma do maior número entre o `sync.seq` recuperado válido e os `seq` das identidades recuperadas; sem nenhum deles, começa em `0` (P15). Assim, um evento novo, que soma 1, nunca recebe o `seq` de um aviso já fechado. Tomar o maior também cobre um `sync.seq` recuperado menor que o de uma identidade. Registra-se um aviso `dados-ilegiveis`.
     - **Cópia falhou (N2):** **a v2 original não é sobrescrita.** O app abre em modo só memória, com os avisos `dados-ilegiveis` e `falha-gravacao-v2`, ambos em memória.
       - **A tela mostra a migração da v1 (P15) calculada só em memória (N11).** O que só existia na v2 corrompida não aparece; o texto dela continua intacto no armazenamento.
       - A carga entra na fila como primeira operação pendente (P12).
       - **A cópia da v1 (passo 3) continua sendo tentada (N15).** O `backup-v1` é uma chave independente, e o resultado vale só para a tela até a v2 poder ser gravada.
3. Tentar a cópia da v1 (P13). Isso também vale quando a cópia da v2 corrompida falhou, porque as chaves são independentes (N15). Não vale no modo de versão futura (P26).
4. **Reconciliar:**
   - sem v2 válida: migração inicial (P15);
   - com v2 válida e texto da v1 igual a `sync.v1Raw` (os dois podem ser `null`): nada a sincronizar, salvo mudança dos mapas (P17, Dec-22, TR33);
   - caso contrário: sincronização (P16, P17).
5. Gravar pelo protocolo P10 se algo mudou, inclusive para passar de `written` a `complete`.

**Interrupção depois de cada gravação** (CR3). A próxima carga recalcula a partir do armazenamento.

| Interrompido logo depois de | Estado no armazenamento | Próxima carga |
| --- | --- | --- |
| Cópia da v1 | Chave de cópia gravada; v2 como antes | `backup.status` passa a `done` se a chave tem o texto da v1 atual (TR10); se a v1 mudou, nova cópia em nova chave (TR11); a reconciliação é refeita |
| Cópia `corrupt` | `corrupt.<id>` gravado; v2 ainda ilegível | Mesmo conteúdo, mesmo `<id>`: nada é copiado de novo (I6); a reconciliação é refeita |
| W4 de uma carga | v2 válida em `written`, já com o resultado | É a entrada. `v1Raw` já é o atual, então `seq` não muda e os itens não se repetem; só W5 é feito |
| W4 de uma operação de status ou fechamento | v2 válida em `written`, com a operação aplicada | É a entrada; a operação está preservada; só W5 é feito |
| W5 | v2 `complete` | Nada a fazer, salvo uma nova mudança da v1 |
| Antes de W4 | v2 como antes | A carga é refeita. Uma operação de status ou fechamento não gravada se perde, como hoje (risco aceito) |

**P12. Validação, falhas de armazenamento e fila de operações pendentes.**

**Validação (W3).** Verifica só a forma dos campos conhecidos:
- tipos, nomes e vocabulários da seção 3.1;
- chaves com o padrão `<sujeito>@<chave de módulo>` (F10);
- valores `learning` ou `mastered`;
- listas de preservação e `dismissedNotices` contendo todos os itens do estado de partida: o estado relido ou, na recuperação de uma v2 corrompida, o estado de partida da TR7.

Ela **não exige** que o sujeito ou o módulo existam no catálogo (I3), e **ignora e preserva** campos desconhecidos (N5).

**Falha de gravação da v2.** É um envelope inválido na W3, uma exceção na gravação (por exemplo, cota cheia) ou uma leitura de volta com texto diferente em W4 ou W5. Uma exceção numa leitura, inclusive na leitura de volta, não é falha de gravação: leva ao modo de falha de leitura (Dec-23, TR34). Numa falha de gravação:
- a v2 do armazenamento fica como estava antes da tentativa, salvo nos casos da TR18 e da TR19: depois de um W4 conferido, fica a v2 `written`; depois de uma leitura de volta divergente, fica um texto desconhecido, que a próxima carga classifica;
- a operação entra na **fila de operações pendentes** (N1, N11), uma lista em memória, em ordem.
  - **Vale para toda operação**, inclusive a carga. Quando a gravação da carga falha, ela é a primeira operação pendente da fila;
- a visão mostra o estado em memória, com as operações da fila aplicadas;
- o aviso `falha-gravacao-v2` aparece (Dec-2, P23);
- nada é declarado `complete`.

**Nova tentativa.** Acontece a cada nova operação da sessão (status ou fechamento de aviso):
- W1 relê a v2;
- W2 **recalcula cada operação da fila sobre o estado relido, na ordem em que entraram**, e depois a nova (N11):
  - a carga relê a v1, a v2 e as chaves de cópia e refaz a P11 inteira, como uma carga nova (TR16);
  - uma operação de status aplica a sua mudança; um fechamento grava as identidades guardadas no momento do clique (TR16);
- **se der certo:** a fila é esvaziada, o aviso `falha-gravacao-v2` some, e o fechamento desse aviso na sessão deixa de valer (TR20);
- **se falhar:** a nova operação também entra na fila.

**Limites da fila:**
- **A fila existe só em memória.** Recarregar a página a descarta, e é isso que o texto aprovado do aviso informa (risco aceito).
- **Replay no mesmo sujeito:** a fila aplicada sobre o estado relido pode sobrepor um clique mais recente de outra aba no mesmo sujeito. É o mesmo "vale o último" da P14, com uma janela maior durante a falha (risco aceito).

**Modo só memória.** Vale para a v2 ilegível cuja cópia falhou (P11), para a v2 de versão futura (P26) e para a falha de leitura (Dec-19, TR2). Nos dois últimos, nenhuma gravação é tentada na sessão:
- as operações funcionam em memória e entram na fila, depois da carga (N11);
- **v2 ilegível com cópia falha:** a visão é a migração da v1 calculada em memória (P11);
- **v2 ilegível:** cada nova operação tenta primeiro a cópia `corrupt`. Se ela der certo, segue o protocolo normal com a fila;
- **versão futura:** nunca há tentativa de gravação. Aparece só o aviso `versao-futura` (Dec-6), nunca `falha-gravacao-v2`;
- **falha de leitura (Dec-19, Dec-23):** nunca há tentativa de gravação; visão e avisos pela tabela "Falha de leitura" da seção 5 (na carga) ou pela TR34 (durante a sessão).

**P13. Cópia de segurança da v1 (I5, M4, N3).**
- **Transições completas:** TR9 a TR14 (seção 5). Os itens abaixo resumem.
- **Quando é feita:** se o `backup` não está `done` e a v1 lida é **não vazia** (P9). Calcula-se o `ContentId` do texto da v1 (`<id>`, P21). Se uma das chaves `backup-v1.<id>`, `<id>-2` ou `<id>-3` já tem esse texto, ela é reconhecida sem gravação (TR10). Senão, o texto literal é gravado na primeira dessas três que não existe, lido de volta e conferido (TR11). Se as três existem com outro texto, nada é gravado, e o motivo é `sem-chave-livre` (Dec-32).
- **Estados de `backup`:**
  - `not-needed`: a v1 está ausente ou vazia;
  - `done`: a cópia confere, com data e chave; é definitivo (TR9);
  - `failed`: a gravação falhou ou a leitura de volta divergiu.
- **Motivo da falha:** o nome do erro, normalizado (`QuotaExceededError`, `SecurityError` ou `outro`), `leitura-divergente` ou `sem-chave-livre`.
- **Repetição (N3):**
  - uma falha com o **mesmo motivo** não muda o envelope (o `since` continua o da primeira falha consecutiva com esse motivo), e a v2 não é gravada por isso: a única gravação da carga é a nova tentativa da cópia (P8, R4);
  - um **motivo diferente** atualiza `reason` e `since` e gera um novo aviso `falha-copia-v1`.
- **Falha da cópia não bloqueia a gravação na v2** (I5):
  - a v1 continua intacta;
  - uma nova tentativa é feita a cada carga enquanto o estado não for `done` e a v1 lida for não vazia (TR14). Cada tentativa grava no máximo uma chave nova. Esgotadas as três chaves do texto atual, ela só confere as existentes, até a v1 mudar (Dec-32);
  - nada no envelope afirma que a cópia existe se ela não existe.
- **Aviso:** `falha-copia-v1` é persistido em `notices`, com identidade tipo + motivo (Dec-3). Se a v2 também não puder ser gravada, ele aparece em memória.
  - **Só aparece com a v1 não vazia lida nesta carga (Dec-25).** Com a v1 ausente, vazia ou não lida (falha de leitura), o registro `failed` e o item em `notices` continuam, mas o aviso não é mostrado (TR14).
  - **Só aparece enquanto `backup.status` é `failed` (Dec-17).** Com `done`, não é mostrado, mesmo que não tenha sido fechado; o item continua em `notices`.
  - **Limitação (Dec-17, risco 14):** como a identidade é tipo + motivo, a volta a um motivo já registrado (A → B → A) não mostra o aviso de novo. O `backup` registra `reason` e `since` normalmente.
- **Abas (Dec-32, risco 17):** a verificação de chave livre e a gravação não são atômicas entre abas. Duas abas com a mesma v1 gravam o mesmo texto na mesma chave. Com textos diferentes, as chaves diferem. A especificação não declara outra proteção contra concorrência.
- **Independência (N15):** a cópia da v1 é tentada mesmo quando a cópia de uma v2 corrompida falhou (modo só memória). Se ela der certo, o `backup-v1` fica gravado; o estado `done` só entra no envelope quando a v2 puder ser gravada. Até lá, a próxima carga reconhece a cópia existente, como na tabela de interrupções da P11.
- **Primeira v1 não vazia:** uma v1 ausente ou vazia que depois ganha conteúdo por um build antigo é copiada nesse momento. Depois de uma falha, a cópia que dá certo é a da v1 vigente nessa tentativa, não necessariamente a primeira que foi lida. Depois de `done`, nenhuma chave de cópia muda.

**P14. Várias abas (CR2).**
- Toda gravação relê a v2 (W1) e aplica só a fila e a sua operação sobre o que leu (W2).
- Itens de outra aba já gravados quando a operação relê a v2 (W1) são mantidos, e o clique de uma aba não desfaz o de outra em outro sujeito. Itens gravados por outra aba entre essa releitura e a gravação podem se perder (janela residual, abaixo e na seção 11.2).
- **No mesmo sujeito**, vale o último clique, como hoje.
- **Riscos aceitos:**
  - sem bloqueio entre abas, duas gravações no mesmo instante podem se cruzar entre W1 e W4; a janela inclui a reconciliação da W2 e não tem duração garantida;
  - a fila de uma aba em falha pode sobrepor, no mesmo sujeito, um clique mais recente de outra aba (P12).
- **Não suportado:** atualizar a tela de uma aba quando outra grava. A aba mostra a visão da sua carga até recarregar, como hoje.

### Transições de estado (TR1–TR35; Dec-19 a Dec-32)

Esta tabela é a referência para a carga, as gravações, a cópia da v1, as falhas e a recuperação. Os itens P10 a P14 e P26 continuam valendo; onde houver diferença de detalhe, vale esta tabela.

**Definições usadas na tabela:**
- **Leituras da carga:** as leituras da v1, da v2, das chaves de cópia da v1 e das chaves `corrupt` feitas antes da primeira gravação da carga. Uma exceção nelas leva à TR2. Uma exceção em qualquer outra leitura leva à TR34: leituras de volta (inclusive de gravações da própria carga), releituras da W1 e releituras da carga refeita pela fila.
- **Leitura de volta:** a leitura feita logo depois de uma gravação, para conferi-la. Um texto diferente é falha daquela gravação. Uma exceção nela é falha de leitura (Dec-23, TR34).
- **Chaves de cópia da v1:** `nexlabs.progress.v2.backup-v1.<id>`, `<id>-2` e `<id>-3`, em que `<id>` é o `ContentId` do texto da v1 (Dec-32). O app nunca grava numa chave que encontrou ocupada e nunca apaga nenhuma.
- **Modos sem gravação:** o modo de versão futura (TR3) e o modo de falha de leitura (TR2 na carga, TR34 durante a sessão). Neles, nenhuma chave de progresso é gravada até o fim da sessão.

**Carga: leitura e classificação**

| # | Condição inicial | Operação | Resultado esperado | Dados preservados | Gravações permitidas | Em caso de falha |
| --- | --- | --- | --- | --- | --- | --- |
| TR1 | Início da carga | Leituras da carga; classificação da v1 e da v2 (P9). A v2 de versão futura é reconhecida antes de qualquer outra regra (Dec-14) | Segue para TR2 a TR8, conforme o caso | Todas as chaves | Nenhuma nesta etapa | Exceção em qualquer leitura da carga: TR2 |
| TR2 | Alguma leitura da carga lançou exceção, ou o acesso ao `localStorage` falhou (Dec-19) | Modo de falha de leitura. A visão é calculada em memória conforme a tabela "Falha de leitura" abaixo. Nenhuma migração é executada a partir de dado inacessível, e nada inacessível é classificado como corrompido | Aviso `falha-leitura-storage` em memória, salvo se a v2 for de versão futura: então só `versao-futura` (TR3, Dec-21). Operações só em memória, sem nova tentativa de gravação na sessão. `falha-gravacao-v2` nunca aparece nesse modo | Todas as chaves, como estavam | Nenhuma, na sessão inteira | Nova tentativa completa na próxima carga |
| TR3 | v2 de versão futura, inclusive com número não finito (Dec-14), com propriedades duplicadas fora da `version` da raiz (Dec-27), ou com exceção em qualquer leitura da carga que não seja a da v2 (Dec-21) | Modo de versão futura (P26). A v1 não é processada | Visão de `entries` se tiver a forma da P2, senão vazia. Só o aviso `versao-futura`. Nenhuma leitura é refeita na sessão | Todas as chaves | Nenhuma, na sessão inteira | — |
| TR4 | v2 ausente | Cópia da v1 (TR9 a TR14); migração inicial (P15); gravação W1–W5 (TR15 a TR21) | v2 `complete` | v1 e chaves de cópia | Chave de cópia; v2 | TR13 (cópia); TR21 (gravação); exceção de leitura: TR2 nas leituras da carga, TR34 nas leituras de volta |
| TR5 | v2 válida, `complete` | Cópia da v1, se pendente; reconciliação (P11, passo 4) | Sem novidade: nenhuma gravação da v2 (P8). Com novidade: W1–W5 | v1, listas, campos desconhecidos | Chave de cópia; v2 | TR13; TR21; exceção de leitura como na TR4 |
| TR6 | v2 válida, `written` | Igual à TR5, partindo dela (CR3) | Envelope calculado igual ao relido, sem contar `state`: só o W5 (N14) | Igual à TR5 | Igual à TR5 | Igual à TR5 |
| TR7 | v2 ilegível ou inválida (inclusive com número não finito ou com propriedade duplicada, Dec-24, fora da versão futura) | Cópia para `corrupt.<id>` (P21) e conferência | **Cópia conferida:** o estado de partida de W2 e W3 é o estado vazio, mais as identidades válidas de `dismissedNotices` e um `sync.seq` válido recuperados (Dec-20). Com propriedades duplicadas, a recuperação segue a regra da P11; com `version` repetida na raiz, nada é recuperado (Dec-30). Propriedades desconhecidas do texto corrompido não são levadas: ficam na cópia. Aviso `dados-ilegiveis` da v2. Segue como na TR4 | Texto original na chave `corrupt` | `corrupt.<id>`; chave de cópia; v2 | Cópia falhou: TR8. Exceção na leitura de volta da cópia: TR34 |
| TR8 | v2 ilegível; a cópia `corrupt` falhou | Modo só memória (P12, N2) | A v2 original fica intacta. A visão é a migração da v1 em memória (N11). A carga entra na fila. Avisos `dados-ilegiveis` e `falha-gravacao-v2` em memória. A cópia da v1 é tentada (N15) | v2 original | Só a chave de cópia da v1 | Cada nova operação tenta a cópia `corrupt` de novo (TR15) |

**Falha de leitura (na carga; Dec-19, Dec-21).** Visão e avisos conforme a leitura que falhou. Durante a sessão, vale a TR34 (Dec-23):

| Leitura que falhou | Visão | Avisos |
| --- | --- | --- |
| Só a v1 | v2 válida: `entries` da v2, sem sincronizar, com os avisos persistidos visíveis, salvo `falha-copia-v1` (v1 não lida, Dec-25). v2 ausente: vazia. v2 ilegível: vazia, com `dados-ilegiveis` da v2 em memória, sem cópia `corrupt`. v2 de versão futura: TR3 | `falha-leitura-storage`, salvo na versão futura |
| Só a v2 | Migração da v1 calculada em memória (P15), como na TR8; com a v1 ilegível, `dados-ilegiveis` da v1 em memória | `falha-leitura-storage` |
| A v1 e a v2, ou o acesso ao `localStorage` | Vazia | `falha-leitura-storage` |
| Só chaves de cópia da v1 ou chaves `corrupt` | v2 de versão futura: TR3. Senão, reconciliação da P11 calculada em memória com a v1 e a v2 lidas, sem nenhuma gravação. Com a v2 ilegível, a visão é a migração da v1 em memória, como na TR8, com `dados-ilegiveis` em memória | `falha-leitura-storage`, salvo na versão futura (Dec-21) |

**Cópia da v1 (Dec-20; detalha a P13).** Vale fora dos modos sem gravação.

| # | Condição inicial | Operação | Resultado esperado | Dados preservados | Gravações permitidas | Em caso de falha |
| --- | --- | --- | --- | --- | --- | --- |
| TR9 | `backup` `done` | Nenhuma | `backup` não muda, mesmo com a v1 depois ausente, vazia ou mudada | Todas as chaves de cópia | Nenhuma | — |
| TR10 | `backup` diferente de `done`; v1 não vazia; uma das chaves `backup-v1.<id>`, `<id>-2` ou `<id>-3` do texto atual tem esse texto (cópia interrompida antes do registro, ou feita por outra aba) | Conferir o texto | `done`, com `at` igual ao horário da carga e `key` igual a essa chave | Todas as chaves de cópia | Só a v2, para registrar | Gravação da v2: TR21. Exceção na leitura das chaves: TR2 na carga, TR34 na carga refeita pela fila (TR16) |
| TR11 | `backup` diferente de `done`; v1 não vazia; nenhuma das três chaves do texto atual tem esse texto | Gravar o texto literal da v1 na primeira das três chaves que não existe; ler de volta. Se as três existem, não gravar | Texto igual: `done`, com `at` e `key`. Três chaves ocupadas: `failed` com `sem-chave-livre` (TR13) | As chaves que já existiam: o app nunca grava numa chave que encontrou ocupada (concorrência entre abas: risco 17) | Essa chave | Exceção na gravação ou texto diferente: TR13. Exceção na leitura de volta: TR34 |
| TR12 | Sem envelope, ou `backup` `not-needed`; v1 ausente ou vazia | Nenhuma | `not-needed` | — | Só a v2, se o envelope mudar | Gravação da v2: TR21 |
| TR13 | Falha na TR11: exceção na gravação, leitura de volta com texto diferente ou três chaves ocupadas | Registrar `failed` | Mesmo motivo da falha anterior consecutiva: envelope igual, sem gravação por isso (P8). Motivo diferente: `reason` e `since` novos. `since` é a data da primeira falha consecutiva com o motivo atual | A chave gravada com conteúdo divergente, se existir, fica como está. Ela só vale como cópia se, numa carga futura, o texto dela for igual ao da v1 daquele momento (TR10) | A tentativa (nenhuma com três chaves ocupadas) e a v2, quando o motivo muda (TR35) | Nova tentativa na próxima carga com a v1 não vazia (TR14), na chave seguinte das três, se houver. Esgotadas as três, só confere as existentes. Uma v1 com outro texto tem outras três chaves. O crescimento fica limitado a três chaves por texto distinto da v1 observado antes de `done` (risco 12) |
| TR14 | `backup` `failed`; a v1 lida nesta carga está ausente ou vazia, ou não foi lida (falha de leitura) | Nenhuma tentativa de cópia (Dec-25) | `backup` continua `failed`, com `reason` e `since` iguais; o item de `falha-copia-v1` continua em `notices`; o aviso não aparece. **Quando a v1 volta a ser não vazia:** a cópia é tentada (TR10 ou TR11). Se der certo, `done` e nenhum aviso (Dec-17). Se falhar pelo mesmo motivo, `since` continua (as cargas sem tentativa não interrompem a sequência), e o aviso aparece se a identidade tipo + motivo não estiver em `dismissedNotices`. Se falhar por outro motivo, `reason` e `since` novos e um item novo, se a identidade ainda não existe (Dec-3, Dec-17) | v1; chaves de cópia; `notices`; `dismissedNotices` | Nenhuma por isso | — |

**Troca de variante de `backup`:** TR35, no fim desta seção (Dec-20, Dec-28).

**Operações de gravação (W1–W5)**

| # | Condição inicial | Operação | Resultado esperado | Dados preservados | Gravações permitidas | Em caso de falha |
| --- | --- | --- | --- | --- | --- | --- |
| TR15 | Operação de status, fechamento de aviso ou carga refeita, fora dos modos sem gravação | **W1:** reler a v2 | Por classe da v2 relida: **válida**, TR16; **ausente**, a carga completa é refeita (TR4) uma única vez, e depois vêm a fila e a operação; se a própria operação é a carga refeita, ela não se repete; **ilegível**, cópia `corrupt` primeiro (TR7 ou TR8); **versão futura**, a aba entra no modo de versão futura (TR3) até o fim da sessão, a operação fica só em memória, a visão continua a da aba com a operação aplicada, e o único aviso passa a ser `versao-futura` | Igual à classe correspondente | Igual à classe correspondente | Exceção na releitura: modo de falha de leitura (TR34, Dec-23) |
| TR16 | v2 relida válida | **W2:** aplicar a fila, na ordem, e depois a operação | **Carga refeita:** relê a v1, a v2 e as chaves de cópia e refaz os passos 1 a 4 da P11, inclusive a cópia da v1, como uma carga nova. O passo 5, gravar, é a própria W3 a W5 desta operação, sem gravação separada; `seq` soma se a v1 mudou (Dec-20). **Status:** define ou remove o registro. **Fechamento:** grava as identidades visíveis no momento do clique, guardadas na operação (Dec-16); identidades novas de outra aba não são fechadas | Itens das listas e campos desconhecidos relidos | Na carga refeita: as chaves de cópia da v1 (TR10, TR11) e as `corrupt` (TR7). A v2 só no W4 e no W5 | Cópia da v1: TR13. Cópia `corrupt`: TR21. Exceção numa releitura: TR34 |
| TR17 | Resultado da W2 | **W3:** validar (P12) | Válido: W4 | — | Nenhuma | Inválido: nada é gravado; TR21 |
| TR18 | Envelope válido | **W4:** gravar com `state: written` e ler de volta | Igual: W5 | — | v2 | Exceção na gravação: a v2 fica como estava. Leitura de volta diferente: a v2 pode ter qualquer texto, e a próxima carga o classifica. Nos dois casos, TR21. Exceção na leitura de volta: TR34 |
| TR19 | W4 conferida | **W5:** gravar com `state: complete` e ler de volta | Igual: TR20 | — | v2 | A v2 fica com a gravação `written` do W4 (ou com texto desconhecido, se a leitura de volta divergiu), que é a entrada da próxima carga (TR6). TR21. Exceção na leitura de volta: TR34 |
| TR20 | W5 conferida | Concluir | Fila vazia. `falha-gravacao-v2` some, e o fechamento desse aviso na sessão deixa de valer: uma falha nova o mostra de novo (Dec-20) | Tudo | — | — |
| TR21 | Falha na W3, W4, W5 ou na cópia `corrupt` de uma operação (exceção na gravação ou texto diferente na leitura de volta) | Manter a operação na fila | A operação e as anteriores continuam na fila, a visão mostra a fila aplicada e `falha-gravacao-v2` fica visível. Nada é declarado `complete` | O que estiver no armazenamento | — | Nova tentativa a cada nova operação da sessão (TR15). A próxima carga parte do que estiver no armazenamento (TR4 a TR8) |

**Interrupções e recarga**

| # | Condição inicial | Operação | Resultado esperado | Dados preservados | Gravações permitidas | Em caso de falha |
| --- | --- | --- | --- | --- | --- | --- |
| TR22 | Interrupção depois de qualquer gravação | Próxima carga | Conforme a tabela de interrupções da P11 e as TR10 e TR6 | Tudo o que foi gravado | As da carga | As da carga |
| TR23 | Interrupção antes de uma gravação | Próxima carga | A carga é refeita; a operação daquele instante se perde (risco aceito, 11.2) | O armazenamento anterior | As da carga | As da carga |
| TR24 | Recarga com fila não vazia | Próxima carga | A fila é descartada (risco aceito, 11.2); a carga parte do armazenamento | O armazenamento | As da carga | As da carga |

**Reconciliação com a v1 (P15 a P17, Dec-18, Dec-22).** Vale fora dos modos sem gravação. Em todas as linhas, a v1 nunca é gravada (Q4), e a gravação da v2 segue a W1 a W5 (TR15 a TR21).

| # | Condição inicial | Operação | Resultado esperado | Dados preservados | Gravações permitidas | Em caso de falha |
| --- | --- | --- | --- | --- | --- | --- |
| TR25 | Sem v2 válida; v1 `absent` ou `empty` | Migração inicial (P15) | `entries` vazio, sem item novo nas listas; bases vazias; `v1Raw` e `v1Status` da leitura; `seq` `0` ou o recuperado (TR7) | v1 | v2 | Gravação: TR21. Exceção de leitura: TR2 ou TR34 |
| TR26 | Sem v2 válida; v1 `readable` | Migração inicial (P15) pela união dos mapas (Dec-18) | Chaves mapeadas com `learning` ou `mastered` em `entries`; várias chaves para o mesmo sujeito pela F5; o resto em `unmapped` com o motivo da seção 3.1 (P18); bases iguais à v1 convertida e a `entries` | v1; valores descartados pela F5 em `conflicts` (`merge`) | v2 | Igual à TR25 |
| TR27 | Sem v2 válida; v1 `unreadable` | Migração inicial (P15) | `entries` vazio; texto inteiro em `quarantine`; aviso `dados-ilegiveis` da v1 | v1; texto em `quarantine` | v2 | Igual à TR25 |
| TR28 | v2 válida; texto da v1 igual a `sync.v1Raw`; mapas sem mudança (detecção da P17, Dec-22) | Nada a sincronizar (P11, passo 4) | `entries`, bases e `seq` não mudam | Tudo | A cópia da v1, se pendente (TR10 a TR13); a v2 quando o envelope muda por ela (`done` ou motivo novo) e no W5 de uma v2 `written` | Cópia: TR13. Gravação: TR21 |
| TR29 | v2 válida; texto da v1 diferente de `sync.v1Raw`; observação anterior legível; v1 atual legível com pelo menos um registro convertido, ou legível sem registro convertido e com `baseV1` vazia (nada a remover); mapas sem mudança | Sincronização com continuidade (P16) | `seq` soma 1; incorporações, conflitos e remoções da P16; bases atualizadas | v1; listas; valores anteriores em `incorporated` e `conflicts` | v2 | Igual à TR25 |
| TR30 | v2 válida; v1 atual `absent`, depois de uma migração | P17 | `seq` soma 1; `entries` e bases não mudam; `v1Raw` `null` e `v1Status` `absent` | `entries`; bases; listas | v2 | Igual à TR25 |
| TR31 | v2 válida; v1 atual `unreadable`, com texto diferente de `sync.v1Raw` | P17 | `seq` soma 1; `entries` e bases não mudam; texto em `quarantine`; aviso `dados-ilegiveis` da v1; `v1Raw` e `v1Status` atualizados | v1; `entries`; bases | v2 | Igual à TR25 |
| TR32 | v2 válida; v1 atual legível depois de observação `absent` ou `unreadable` (descontinuidade), ou v1 atual sem nenhum registro convertido com `baseV1` não vazia (esvaziamento total) | P17 | `seq` soma 1; P16 só para os sujeitos presentes na v1 convertida, **sem reduções**: um sujeito em que a P16 aplicaria um valor menor que o de `entries` (`mastered` → `learning`) não muda e vai para `conflicts` `reducao`, com aviso `reducoes-retidas` (Dec-34); os que sumiram e cuja v2 não está em `new` vão para `heldRemovals`, com aviso `remocoes-retidas` (P17-a); bases atualizadas | Valores de `entries` dos sujeitos retidos e dos com redução retida | v2 | Igual à TR25 |
| TR33 | v2 válida; v1 atual legível; observação anterior legível (`sync.v1Status` `readable` ou `empty`); a conversão de `sync.v1Raw` com os mapas atuais (`C`) é diferente de `sync.baseV1` (**mudança dos mapas**, Dec-22), com o texto da v1 igual ou diferente de `v1Raw` | 1. `seq` soma 1. 2. **Efeitos dos mapas** (`baseV1` comparada com `C`; Dec-29): nenhum valor de `entries` muda por causa dos mapas. Sujeito de `baseV1` ausente de `C`, com a v2 fora de `new`: `heldRemovals` com `cause` `"mapas"`. Sujeito com valor diferente entre `baseV1` e `C` (inclusive presente só em `C`), quando o valor em `C` é diferente de `entries`: `conflicts` `mapas`. 3. **Efeitos da v1** (`C` comparada com a v1 convertida atual): P16 e P17 com `C` como `b1`, com a regra de continuidade da P17; retenções com `cause` `"v1"` | Aviso `remocoes-retidas-mapas` se houver item do passo 2 (Dec-26); `remocoes-retidas` se houver retenção do passo 3. `baseV1` passa a ser a v1 convertida atual, com os mapas atuais | Valores de `entries` dos sujeitos afetados pelos mapas; registros anteriores das listas | v2 | Igual à TR25 |

**Falha de leitura durante a sessão (Dec-23).** Qualquer exceção numa leitura do armazenamento depois da carga, inclusive a leitura de volta de uma gravação, leva ao modo de falha de leitura até o fim da sessão.

| # | Condição inicial | Operação | Resultado esperado | Dados preservados | Gravações permitidas | Em caso de falha |
| --- | --- | --- | --- | --- | --- | --- |
| TR34 | Sessão fora dos modos sem gravação; uma leitura lança exceção: releitura da v2 na W1 (só a v2), releitura da v1 na carga refeita pela fila (só a v1), leitura de chave de cópia ou `corrupt`, ou leitura de volta de uma gravação | Entrar no modo de falha de leitura | A visão continua a da aba, com a fila e a operação aplicadas em memória. As operações seguintes ficam só em memória. Aparece `falha-leitura-storage`, que substitui `falha-gravacao-v2`; os avisos persistidos já visíveis continuam visíveis. Nenhuma nova tentativa na sessão | O que estiver no armazenamento. Depois de uma exceção na leitura de volta, a gravação pode ter acontecido: a próxima carga classifica o que encontrar (TR4 a TR8) | Nenhuma, até o fim da sessão | Nova tentativa só na próxima carga |

Uma v2 de versão futura nunca chega à TR34: nesse modo nenhuma leitura é refeita na sessão (TR3, Dec-21).

**Troca de variante de `backup` (Dec-20, Dec-28)**

| # | Condição inicial | Operação | Resultado esperado | Dados preservados | Gravações permitidas | Em caso de falha |
| --- | --- | --- | --- | --- | --- | --- |
| TR35 | Uma operação muda `backup.status` (`not-needed`, `failed` ou `done`), ou muda o motivo de `failed` | Recriar o objeto `backup` | **Propriedades da nova variante**, com os valores novos. **Propriedades desconhecidas anteriores** continuam no objeto. **Propriedades conhecidas da variante anterior** que não pertencem à nova são descartadas, porque a nova variante as substitui (por exemplo, `reason` e `since` na passagem de `failed` a `done`). **Conflito de nome:** se uma propriedade desconhecida tem o nome de uma propriedade da nova variante, o valor anterior é guardado antes num item novo de `displaced`, com `path` igual a `backup.<nome>`, `reason` igual a `troca-de-variante` e `value` igual ao valor anterior. Depois, ela recebe o valor novo. O registro novo continua válido pela seção 3.1 | Todo valor desconhecido, no próprio objeto ou em `displaced` | Só a v2, na W1 a W5 da operação | Falha de gravação: TR21. O item de `displaced` e o novo `backup` são gravados juntos, na mesma gravação da v2, ou nenhum dos dois |

## 6. Migração e sincronização (propostas)

**P15. Migração inicial** (sem v2 válida). Conforme a classe da v1:
- **`absent` ou `empty`:** `entries` vazio, sem item novo nas listas.
- **`readable`:** cada chave mapeada (pela união dos mapas, Dec-18) com valor `learning` ou `mastered` vai para `entries` com o valor copiado. Chaves sem correspondência e valores `new` ou inválidos vão para `unmapped` (P18).
- **`unreadable`:** `entries` vazio. O texto inteiro vai para `quarantine`, e um aviso `dados-ilegiveis` é registrado.

**Depois:**
- `sync.seq` recebe `0`, ou o número recuperado de uma v2 corrompida (P11);
- `v1Raw` recebe o texto lido e `v1Status` a classe;
- `baseV1` recebe os registros convertidos e `baseV2` recebe `entries`.

**Fusão futura no mapa** (duas chaves para o mesmo sujeito): mantém o valor mais avançado, e o descartado vai para `conflicts` como item `merge`. Desempate, identidade e participação estão na F5 (seção 3.1).

**P16. Sincronização em três vias com duas bases (Q3, I1, N4, N8).**
- **Quando:** a carga encontra o texto da v1 diferente de `sync.v1Raw`, ou detecta a mudança dos mapas (P17, Dec-22). Primeiro, `sync.seq` soma 1.
- **Para a v1 ausente ou ilegível:** vale a P17.
- **Para a v1 legível:** cada sujeito presente em `baseV1` ou na v1 convertida é comparado assim:

| Valor | Significado |
| --- | --- |
| `b1` | `sync.baseV1` |
| `v1` | A v1 atual, convertida |
| `b2` | `sync.baseV2` |
| `v2` | `entries` |

A ausência conta como `new`.

| Caso | Ação | Registro |
| --- | --- | --- |
| A v1 não mudou (`v1 = b1`) | Nada | — |
| A v1 mudou e já é igual à v2 (`v1 ≠ b1`, `v1 = v2`) | **Nada em `entries`**; só as bases são atualizadas (N8) | — |
| Só a v1 mudou (`v1 ≠ b1`, `v2 = b2`, `v1 ≠ v2`) | Aplica `v1` em `entries`, inclusive remoção, salvo a P17 | `incorporated`: seq, sujeito, chave v1, valor anterior, valor novo e data |
| As duas mudaram para valores diferentes (`v1 ≠ b1`, `v2 ≠ b2`, `v1 ≠ v2`) | **Mantém `v2`** | `conflicts`: seq, sujeito, chave v1, `b1`, `b2`, `v1`, `v2` e data |

- **Atualização da base:**
  - `baseV1` passa a ser a v1 convertida;
  - `baseV2` passa a ser `entries` depois da sincronização;
  - `v1Raw` e `v1Status` passam a ser os atuais.
- **Depois de um conflito,** a base da v2 guarda o valor mantido. Uma mudança posterior só da v1 naquele sujeito é incorporada normalmente, sem falso conflito (I1).

**P17. v1 ausente, ilegível ou esvaziada depois da migração (CR1, N6).** Princípio: **remoções só são aplicadas com continuidade da v1**, isto é, quando a observação anterior era **legível** (P9) e a atual é `readable` com pelo menos um registro na v1 convertida.

| Situação | Ação |
| --- | --- |
| v1 `absent` (e já houve migração) | Nada muda em `entries` nem nas bases. `v1Raw` passa a `null` e `v1Status` a `absent` |
| v1 `unreadable` | Nada muda em `entries` nem nas bases. O texto vai para `quarantine` e um aviso `dados-ilegiveis` é registrado. `v1Raw` e `v1Status` são atualizados |
| v1 legível depois de `absent` ou `unreadable` (**descontinuidade**) | A P16 é aplicada **só aos sujeitos presentes na v1 convertida** (chaves mapeadas com `learning` ou `mastered`, como na P16; acréscimos e mudanças). Cada sujeito que sumiu (presente em `baseV1` e ausente da v1 convertida atual; uma chave mapeada com `"new"` ou valor inválido conta como ausente) **e cuja v2 não está em `new`** vai para `heldRemovals` (seq, sujeito, chave v1, `b1`, `v2`, `cause` `"v1"` e data) e **não é removido**. Um sujeito que sumiu e já está em `new` na v2 não é retido nem registrado: só as bases mudam (P17-a). Se houver ao menos uma retenção, um aviso `remocoes-retidas` é registrado. **Reduções (Dec-34):** quando a P16 aplicaria a um sujeito presente um valor menor que o de `entries` (`mastered` → `learning`), o valor não muda, e o caso vai para `conflicts` `reducao` (seq, sujeito, chave v1, `b1`, `v1`, `v2`, data), com o aviso `reducoes-retidas`. Aumentos e valores iguais seguem a P16. A base passa a ser a v1 convertida, então a carga seguinte, com continuidade, não repete o item |
| v1 legível sem nenhum registro na v1 convertida (`empty`, ou `readable` só com chaves que vão para `unmapped`), com `baseV1` não vazia (**esvaziamento total**) | Igual à descontinuidade: nenhuma remoção aplicada. Vão para `heldRemovals` os sujeitos de `baseV1` cuja v2 não está em `new`, com aviso se houver ao menos um (P17-a) |
| **Mudança dos mapas** (Dec-22, Dec-26, Dec-29; TR33), com a v1 atual legível | Em duas etapas, mesmo com o texto da v1 igual a `sync.v1Raw`. **Efeitos dos mapas:** nenhum valor de `entries` muda. Remoções vão para `heldRemovals` com `cause` `"mapas"`, se a v2 não está em `new`. Mudanças e acréscimos cujo valor seja diferente de `entries` vão para `conflicts` `mapas`. Aviso `remocoes-retidas-mapas`, se houver algum desses itens. **Efeitos da v1:** P16 e as linhas acima, com a conversão de `v1Raw` pelos mapas atuais como base. Com a v1 atual ausente ou ilegível, valem as linhas acima. Sem observação anterior legível, a mudança não é detectada, e a volta da v1 é uma descontinuidade, que retém remoções e reduções (Dec-34; riscos 15 e 16) |

- **Depois da retenção,** as bases passam a ser as atuais (P16). Por isso as mesmas remoções retidas não são registradas de novo.
- **Detecção da mudança dos mapas (Dec-22).** Quando a observação anterior foi legível (`sync.v1Status` igual a `readable` ou `empty`), `sync.baseV1` é a conversão de `sync.v1Raw` (P15, P16). Em cada carga com v2 válida, o texto `sync.v1Raw` é convertido de novo com a união dos mapas atual (P4, F5). Se o resultado for diferente de `sync.baseV1` (comparação em JSON canônico), os mapas mudaram. A verificação é determinística: depende só de `v1Raw`, `baseV1` e dos mapas do build, e é testável com dois mapas fictícios (R9 (j)). Com a observação anterior `absent` ou `unreadable`, as bases não correspondem a `v1Raw`. Nesse caso não há verificação, e a próxima v1 legível já é tratada como descontinuidade, em que remoções e reduções ficam retidas (Dec-34). Uma redução vinda só dos mapas não é aplicada.
  - Depois do tratamento, as bases são recalculadas com os mapas atuais. A carga seguinte não detecta mudança, e `seq` não soma de novo.
  - Uma mudança de código que altere a conversão também é detectada e tratada da mesma forma, o que é conservador.
- **Sequência v1 corrompida → build antigo → app novo:**
  1. o app novo vê a v1 `unreadable` (`quarantine` e aviso);
  2. o build antigo regrava a v1 como `{}`;
  3. o app novo vê `empty` depois de `unreadable` e retém os sujeitos que a v2 ainda tem; nada é removido.
- **P17-a e a sincronização em três vias (Dec-11):** um sujeito que sumiu da v1 tem `v1 = new`.
  - Se a v2 também está em `new`, é o caso "a v1 mudou e já é igual à v2" da P16 (N8): nada em `entries`, só as bases. A P17-a aplica a mesma regra sem continuidade, então não há retenção nem aviso.
  - Se a v2 não está em `new`, a P16 com continuidade aplicaria a remoção (só a v1 mudou) ou registraria um conflito (as duas mudaram). Sem continuidade, nenhum dos dois acontece: a remoção é retida.
  - Depois, as bases passam a ser as atuais nos dois casos. Na sincronização seguinte, o sujeito tem `v1 = b1 = new`, e a P16 não faz nada.
- **A mesma sequência sem o app novo no meio** (v1 indo de `readable` direto a `{}`) é coberta pelo esvaziamento total.
- **Remoção parcial legítima** no build antigo (marcar "Novo" num item enquanto a v1 continua com outros) é aplicada pela P16 e registrada em `incorporated`.

**P18. Quando um item de `unmapped` é criado (M2).**
- **Quando:** em cada leitura da v1 que entra na migração ou na sincronização, cada chave sem correspondência, ambígua (Dec-18), com valor `new` ou com valor inválido, gera uma observação.
- **Identidade:** a chave v1, o valor JSON original e o motivo. **Não inclui `seq`:** `unmapped` é o conjunto das combinações distintas observadas, sem repetição.
- Um valor diferente na mesma chave cria um item novo. Voltar a um valor já observado não cria.

**P19. Identidade dos itens (N4).**

| Lista ou aviso | Campos de identidade |
| --- | --- |
| `unmapped` | Chave v1, valor original, motivo |
| `quarantine` | Origem (`v1`) e identificador do conteúdo (P21, F6) |
| `incorporated` | **seq**, sujeito, chave v1, valor anterior, valor novo |
| `conflicts` da sincronização (`sync`) | Tipo, **seq**, sujeito, chave v1, `b1`, `b2`, `v1`, `v2` |
| `conflicts` da fusão no mapa (`merge`) | Tipo, sujeito, chave mantida, valor mantido, chave descartada, valor descartado; sem `seq` (F5) |
| `conflicts` da mudança dos mapas (`mapas`) | Tipo, **seq**, sujeito, chave v1, `b1`, `v1`, `v2` (Dec-29) |
| `conflicts` de redução retida (`reducao`) | Tipo, **seq**, sujeito, chave v1, `b1`, `v1`, `v2` (Dec-34) |
| `heldRemovals` | **seq**, sujeito, chave v1, `b1`, `v2`, causa (`v1` ou `mapas`, Dec-26) |
| Aviso `dados-ilegiveis` da v1 | Tipo, origem (`v1`, F7), **seq**, identificador do conteúdo |
| Aviso `dados-ilegiveis` da v2 | Tipo, origem (`v2`), identificador do conteúdo |
| Aviso `remocoes-retidas` | Tipo, **seq** |
| Aviso `remocoes-retidas-mapas` | Tipo, **seq** (Dec-26) |
| Aviso `reducoes-retidas` | Tipo, **seq** (Dec-34) |
| Aviso `falha-copia-v1` | Tipo, motivo (Dec-3) |
| `displaced` | Caminho, motivo, valor anterior (Dec-28) |

Os nomes exatos das propriedades e os exemplos estão na seção 3.1.

**Regras de identidade:**
- A data nunca faz parte da identidade.
- A identidade é sempre o JSON canônico da P2 (N12).
- **O `seq` garante as duas propriedades ao mesmo tempo:**
  - **repetibilidade:** uma recarga, uma recuperação de `written` ou outra aba encontram `v1Raw` igual ao texto atual e os mesmos mapas, então não somam `seq` nem repetem itens;
  - **eventos legítimos repetidos** (por exemplo, `new` → `mastered` → `new` → `mastered` no build antigo) recebem `seq` diferentes e ficam todos registrados.

## 7. Dados corrompidos, versões futuras e registros desconhecidos (propostas)

**P20. Dados ilegíveis ou inválidos.** Nada é descartado, nada é apagado e o app sempre abre.

| Situação | Preservação | Progresso visível | Aviso |
| --- | --- | --- | --- |
| v1 com JSON inválido, `null`, array, número, texto ou booleano, ou objeto com número não finito (Dec-12) | Texto em `quarantine` e na cópia da v1 (se for copiada, P13) | Sem o conteúdo ilegível; o resto da v2, se houver, continua | `dados-ilegiveis` |
| v1 com registros inválidos | Em `unmapped`, com o valor original e o motivo | Sem esses registros | Nenhum (Q2) |
| v2 ilegível ou inválida, cópia conferida | Texto numa chave `corrupt.<id>`; `dismissedNotices` e `seq` recuperados quando possível | Refeito a partir da v1 (P15). O que só existia na v2 fica no texto preservado (risco aceito) | `dados-ilegiveis` |
| v2 ilegível ou inválida, cópia falhou | **A v2 original continua no armazenamento** (N2) | Modo só memória | `dados-ilegiveis` e `falha-gravacao-v2`, em memória |
| Leitura do armazenamento com exceção na carga (Dec-19) | Todas as chaves como estavam; nada é classificado como corrompido | Conforme a tabela "Falha de leitura" da seção 5 | `falha-leitura-storage`, em memória |
| Leitura do armazenamento com exceção durante a sessão (Dec-23) | Todas as chaves como estavam; uma gravação cuja leitura de volta lançou exceção pode ter acontecido | Visão da aba em memória (TR34) | `falha-leitura-storage`, em memória |
| v2 de versão futura | Envelope inteiro intacto (P26) | Só leitura | `versao-futura` (Dec-6), em memória |
| Remoções retidas pela v1 (P17) | Em `heldRemovals` | Mantém os valores | `remocoes-retidas` |
| Efeitos da mudança dos mapas retidos (TR33) | Em `heldRemovals` (`cause` `"mapas"`) e `conflicts` `mapas` | Mantém os valores | `remocoes-retidas-mapas` |
| Reduções retidas numa descontinuidade (Dec-34) | Em `conflicts` `reducao` | Mantém os valores | `reducoes-retidas` |

**P21. Cópias de v2 ilegível sem repetição (I6, N2).**
- **Identificador do conteúdo:** o hash FNV-1a de 32 bits **calculado sobre os bytes UTF-8 do texto (N13)**, escrito com 8 dígitos hexadecimais minúsculos. Função pura, sem dependência.
  - Calcular sobre os bytes UTF-8, e não sobre as unidades de código do JavaScript, mantém o identificador estável entre versões e entre ambientes.
- **Antes de copiar:** se `corrupt.<id>` já existe com o mesmo texto, nada é copiado. Se existe com outro texto (colisão), usa-se `<id>-2`, `<id>-3` e assim por diante.
- **Depois de gravar:** a cópia é lida de volta e conferida. **Sem cópia conferida, a v2 ilegível nunca é sobrescrita** (P11, P12).
- **Resultado:** a mesma corrupção em várias cargas gera uma única cópia. O mesmo identificador é usado nas identidades de `quarantine` e dos avisos.

**P22. Registros desconhecidos e fusão de entidades (I3, I4).**
- Um registro de `entries` é **preservado** quando o módulo não está na aplicação ou o sujeito não corresponde a um item do módulo. Exemplos: entidade fundida ou aposentada, tópico renomeado, módulo retirado.
- Esse registro nunca bloqueia uma gravação (P12) e fica fora da visão, do contador e do resumo global.
- **Fusão de entidades:** se uma entidade for fundida no futuro, os registros com o id antigo continuam em `entries`. O redirecionamento automático por `deprecatedIds` fica para uma especificação própria (decisão I4).

**P26. Envelope de versão futura (Dec-5, N5).**
- **Quando:** uma v2 com `version` inteiro maior que 2 indica um build mais novo. A raiz precisa ter `version` uma única vez (Dec-27, Dec-30). Vale mesmo que o envelope contenha um número não finito (Dec-14) ou propriedades duplicadas fora dessa `version` (Dec-27).
- **Tratamento:**
  - não é tratada como corrompida;
  - não é copiada para `corrupt`;
  - não é migrada nem sincronizada com a v1;
  - **nenhuma gravação é feita em nenhuma chave de progresso**: nem na v2, nem nas chaves de cópia da v1, nem em cópias `corrupt`. Nenhum dado é migrado ou reformatado (Dec-6).
- **Visão:**
  - se `entries` tiver a forma da P2, a visão do módulo ativo é montada a partir dele, só para leitura;
  - caso contrário, a visão começa vazia.
- **Interface:**
  - as operações funcionam em memória e não são gravadas (modo só memória, P12);
  - o aviso `versao-futura` (Dec-6) aparece em memória a cada carga e explica por que as alterações não serão salvas.

## 8. Avisos visíveis (Dec-1 a Dec-4, Dec-6, Dec-9, Dec-15 a Dec-17, Dec-19 a Dec-21, Dec-23, Dec-25, Dec-26, Dec-31, Dec-34, Dec-36, Dec-37, I7, N9)

**P23.** Os avisos são especificados e testados nesta especificação e **implementados só na 5.1b**. A lógica é pura, em `src/progress/`, e testada na 5.1a (R25). A apresentação é testada na 5.1b (R20).

| Tipo | Quando | Texto | Persistência | Fechamento e reapresentação |
| --- | --- | --- | --- | --- |
| `dados-ilegiveis` | v1 ilegível (P15, P17); v2 ilegível ou inválida (P11) | **Aprovado (Dec-9):** "Encontramos dados de progresso que não puderam ser lidos. O conteúdo original foi preservado no armazenamento do navegador, mas parte do progresso pode não aparecer na tela." | Em `notices` (identidade da P19). Em memória quando a v2 não pode ser gravada | Fechar grava em `dismissedNotices` todas as identidades visíveis do tipo (operação da P10, Dec-16). O mesmo evento não volta; um evento novo (outro `seq` ou outro conteúdo) volta |
| `falha-copia-v1` | Cópia da v1 falhou (P13) e a v1 lida nesta carga é não vazia (Dec-25) | **Aprovado (Dec-3):** "Não foi possível criar a cópia de segurança do progresso anterior. Os dados originais continuam guardados sem alteração, e uma nova tentativa será feita na próxima abertura." **Sem chave livre (Dec-36), proposto, aguarda aprovação com a 5.0:** "Não foi possível criar uma nova cópia de segurança do progresso anterior. Os dados originais e as cópias já existentes continuam guardados sem alteração, e não há espaço disponível para uma nova tentativa automática nesta situação." O texto é escolhido em cada carga: o da Dec-36 quando as três chaves do texto atual da v1 estão ocupadas por conteúdo divergente (motivo `sem-chave-livre`, ou `leitura-divergente` na terceira chave); senão, o da Dec-3 | Em `notices`, identidade tipo + motivo (Dec-3) | Fechar grava em `dismissedNotices` as identidades visíveis do tipo (Dec-16). Só aparece com `backup.status` `failed` e a v1 não vazia; com `done`, ou com a v1 ausente, vazia ou não lida, não aparece (Dec-17, Dec-25). Volta quando o motivo muda para um ainda não registrado; na volta a um motivo já registrado (A → B → A), não volta (limitação, Dec-17) |
| `falha-gravacao-v2` | Uma gravação falhou (W3 a W5 ou cópia de uma v2 corrompida; TR21), fora dos modos sem gravação. A falha da cópia da v1 não conta: ela gera `falha-copia-v1` | **Aprovado (Dec-2):** "Não foi possível salvar o progresso neste navegador. As alterações desta sessão continuam visíveis, mas podem não estar disponíveis ao recarregar a página." | **Só em memória** (Dec-2) | Visível enquanto a falha persistir. Fechar vale só para a sessão e só até a próxima gravação certa: uma falha nova depois dela o mostra de novo (TR20). Volta na próxima carga em que uma gravação realmente falhar, inclusive a cópia de uma v2 corrompida. Uma carga sem nada a gravar não faz gravação de teste e não mostra o aviso (Dec-15). Some quando uma gravação dá certo |
| `versao-futura` | v2 com `version` inteiro maior que 2 (P26) | **Aprovado (Dec-6):** "O progresso salvo neste navegador foi criado por uma versão mais nova do app. Ele foi mantido sem alteração, e as mudanças feitas nesta versão não serão salvas." . Mantido também quando o modo começa durante a sessão (Dec-37, conferido na seção 14.10) | **Só em memória** (Dec-6); nunca gravado no envelope futuro | Aparece a cada carga com envelope futuro. Fechar vale só para a sessão |
| `remocoes-retidas` | Remoções retidas pela v1 (P17; `heldRemovals` com `cause` `"v1"`) | **Aprovado (Dec-9):** "Algumas alterações de progresso não puderam ser aplicadas com segurança. Por isso, os itens afetados continuam com o status anterior. Se algum item deveria estar como Novo, altere seu status novamente nesta versão." | Em `notices` (identidade tipo + `seq`) | Como `dados-ilegiveis` |
| `remocoes-retidas-mapas` | Efeitos da mudança dos mapas retidos (TR33: `heldRemovals` com `cause` `"mapas"` ou `conflicts` `mapas`) | **Proposto (Dec-26), aguarda aprovação com a 5.0:** "Esta versão do app associa parte do progresso anterior de outra forma. Para não alterar nada sem segurança, os itens afetados continuam com o status que tinham. Se algum deles deveria estar diferente, altere o status nesta versão." | Em `notices` (identidade tipo + `seq`) | Como `dados-ilegiveis` |
| `reducoes-retidas` | Reduções retidas numa descontinuidade da v1 (P17, TR32: `conflicts` `reducao`) | **Proposto (Dec-34), aguarda aprovação com a 5.0:** "Parte do progresso anterior indicava um status menor que o atual, e não foi possível confirmar se essa mudança foi intencional. Por isso, os itens afetados continuam com o status atual. Se algum deles deveria ter um status menor, altere o status nesta versão." | Em `notices` (identidade tipo + `seq`) | Como `dados-ilegiveis` |
| `falha-leitura-storage` | Exceção em qualquer leitura do armazenamento, na carga ou durante a sessão (Dec-19, Dec-23; TR2, TR34), salvo com v2 de versão futura (Dec-21) | **Proposto (Dec-31), aguarda aprovação com a 5.0:** "Não foi possível acessar o armazenamento de progresso deste navegador, por isso não é possível confirmar o que está salvo. As alterações feitas a partir de agora não serão salvas. Recarregue a página mais tarde para tentar de novo." Conferido como verdadeiro na carga e durante a sessão (seção 14.9). Substitui o texto da Dec-19 | **Só em memória** | Fechar vale só para a sessão. Volta em toda carga em que uma leitura falhar |

**Regras:**
- Nenhum texto afirma que dados foram perdidos.
- Os avisos não bloqueiam a navegação.
- Vários avisos ao mesmo tempo aparecem juntos, um por tipo, nesta ordem: `falha-leitura-storage`, `falha-gravacao-v2`, `versao-futura`, `dados-ilegiveis`, `remocoes-retidas`, `remocoes-retidas-mapas`, `reducoes-retidas`, `falha-copia-v1`.
  - O aviso de um tipo pode corresponder a várias identidades visíveis ao mesmo tempo (por exemplo, `dados-ilegiveis` da v1 e da v2, ou duas retenções com `seq` diferentes). Fechá-lo registra todas elas (Dec-16).
- No modo de versão futura só aparece `versao-futura`, porque nenhuma gravação é tentada e a v1 não é processada.
- **Precedência da versão futura (Dec-21):** com a v2 de versão futura, só aparece `versao-futura`, mesmo que a leitura da v1 tenha falhado.
- No modo de falha de leitura, aparecem `falha-leitura-storage` e, se a v2 foi lida, os avisos persistidos dela. Também aparecem os avisos calculados pela reconciliação feita em memória: `dados-ilegiveis`, `remocoes-retidas`, `remocoes-retidas-mapas` e `reducoes-retidas`. `falha-copia-v1` só aparece se o registro `failed` vem da v2 lida e a v1 foi lida e é não vazia; nenhuma cópia é tentada nesse modo (Dec-25). Nunca aparece `falha-gravacao-v2` (TR2, TR34).
- **Oito tipos de aviso:** os cinco das Dec-1 e Dec-6, o `falha-leitura-storage` da Dec-19, o `remocoes-retidas-mapas` proposto para a Dec-26 e o `reducoes-retidas` proposto para a Dec-34. Persistidos: `dados-ilegiveis`, `remocoes-retidas`, `remocoes-retidas-mapas`, `reducoes-retidas` e `falha-copia-v1`. Só em memória: `falha-gravacao-v2`, `versao-futura` e `falha-leitura-storage`.
- **Fechar um aviso persistido é uma operação da P10** (N9). Por isso:
  - relê o estado e aplica a fila;
  - entra na fila se a gravação falhar;
  - se a v2 não puder ser gravada, o fechamento vale só na sessão.
- **Recuperação de v2 corrompida (N9):** as identidades de `dismissedNotices` recuperáveis do texto corrompido (P11) são mantidas.
  - Se o texto não é um objeto JSON, elas ficam só no texto preservado. Um aviso já fechado pode então voltar uma vez (risco aceito).
- **Lugar e estilo:** definidos na 5.1b, para aprovação.
- **Armazenamento limpo:** não há aviso, então as 17 cenas de referência não mudam.

## 9. Diferenças de interface declaradas (proposta; I8, N7)

**P24.** São as únicas diferenças permitidas entre o build `a8cc54f` e o novo, com a mesma situação de armazenamento.
- Fora delas, o contador, o painel, as classes dos nós e os textos precisam ser iguais.
- **Origem da coluna do build `a8cc54f` (N16):**
  - D1 a D6 foram **medidas** (seção 1.3), **exceto o caso da D5 de objeto com número não finito** (Dec-12). Esse caso foi identificado pela leitura do código legado (`src/state/store.tsx`, `loadProgress` e linhas 152–156) e será medido pela R19, na 5.1b. Os valores não medidos da D2 e a leitura com exceção da D9 também vêm da leitura do código e são medidos pela R19;
  - a D9 foi **identificada inicialmente pela leitura do código legado** (`src/state/store.tsx`, linhas 152–156: a gravação fica num `try` com `catch` vazio), **não por medição**. A medição será feita pela R19, na 5.1b;
  - D7 e D8 não têm comportamento legado a medir.
- A coluna do build novo é o comportamento exigido, que será medido pela R19.

| # | Situação | Build `a8cc54f` (D1–D6 medidas, salvo o caso de número não finito da D5; D7 e D8 sem comportamento legado; D9 e esse caso pela leitura do código) | Build novo (exigido) |
| --- | --- | --- | --- |
| D1 | v1 com chave sem correspondência, inclusive nomes especiais (`__proto__`, `constructor`, `toString`) com `learning` ou `mastered` | **Contada no contador** (órfã: 2 em vez de 1; nomes especiais: 2 dominados e 1 estudando) | Não contada; preservada em `unmapped` (Q2, M1) |
| D2 | v1 com qualquer valor diferente de `learning` e `mastered` numa chave válida. Medidos: `"dominado"`, `5` e `"new"`. Pela leitura do código, não medidos: outros valores, como `true`, `false`, `0`, `""`, `null`, objeto e array | Contador igual. **Pela leitura do código (`DetailPanel.tsx`, linha 41; `nodes.tsx`, linhas 163 e 178), para os não medidos:** valor verdadeiro (`true`, objeto, array, texto não vazio, número diferente de 0) não marca nenhum botão e vira a classe do nó com o seu texto (`true`, `[object Object]`; um array vira o texto dos elementos separados por vírgula); valor falso (`false`, `0`, `""`) marca Novo e vira a classe `false`, `0` ou vazia; `null` marca Novo, sem classe. Medidos: para `"dominado"` e `5`: nenhum botão marcado, e o nó recebe o valor como classe (`dominado`, `5`). Para `"new"`: Novo marcado, e o nó recebe a classe `new`. Essas classes não têm estilo | Contador igual. Novo marcado, nó sem classe de status. Valor preservado em `unmapped` |
| D3 | v1 `null` | **O app não abre** | Abre sem o progresso da v1, com o aviso `dados-ilegiveis` |
| D4 | v1 com JSON inválido | Abre sem progresso e **grava `{}` na v1** (perda permanente) | Abre sem progresso, preserva o texto e mostra `dados-ilegiveis` |
| D5 | v1 array, número, texto ou booleano; ou objeto com número não finito em qualquer nível, como `{"route53":"mastered","x":1e400}` (Dec-12) | Abre. **Um array conta no contador** os elementos `mastered` e `learning`. No primeiro clique, **array e texto são convertidos** em objeto com índices; **número e booleano são descartados**. **Objeto com número não finito, pela leitura do código, não medido:** conta as chaves com `mastered` e `learning` (no exemplo, 1) e, já na primeira abertura, regrava a v1 com o número trocado por `null`. A R19 mede | Abre com contador 0, preserva o texto (`quarantine` e `backup-v1`), mostra `dados-ilegiveis` e nunca grava na v1 |
| D6 | Gravação na v1 | Grava `{}` na primeira abertura e grava a cada mudança | Nunca grava na v1 (Q4) |
| D7 | Remoções e reduções retidas (P17, TR32, TR33) | (não existe) | Os valores continuam visíveis, com `remocoes-retidas`, `remocoes-retidas-mapas` ou `reducoes-retidas` |
| D8 | Progresso feito no build novo, visto depois num build antigo | — | O build antigo não o vê (Q4) |
| D9 | Falha de armazenamento: gravação recusada (cota cheia ou bloqueio) ou leitura com exceção (Dec-19) | **Pela leitura do código, não medido:** a falha de gravação é ignorada sem aviso, e o app segue em memória. **Leitura com exceção** (`store.tsx`, linhas 39–45 e 151–157): o app abre vazio, sem aviso; se a gravação funcionar, a primeira montagem grava `{}` sobre a v1. Se o próprio acesso ao `localStorage` lançar exceção, nada é gravado. A R19 mede; nada disso está medido | `falha-gravacao-v2` em memória e a fila de operações (P12). Se a falha for na cópia da v1, `falha-copia-v1`. **Leitura com exceção:** modo só memória com `falha-leitura-storage` (TR2, TR34), sem nenhuma gravação; a v1 fica intacta |

**Situações sem comparação com o build antigo:** a v2 de versão futura (P26), a v2 corrompida e a mudança dos mapas. O build antigo não lê a v2 e tem um único mapa. Essas situações são cobertas pelas R9, R13, R20 e R26.

## 10. Retorno e recuperação (proposta)

**P25.**
- **Retorno do código:** voltar ao ponto de restauração `a8cc54f` da `main`. O build antigo lê a v1 intacta (D8).
- **Refazer a migração: procedimento manual e destrutivo.**
  - **Alerta, a ser repetido em qualquer instrução futura de suporte:** apagar `nexlabs.progress.v2` descarta o progresso criado **só no build novo**, que deixará de aparecer na tela. Também descarta os registros de `conflicts`, `incorporated`, `heldRemovals`, `unmapped`, `quarantine`, os avisos fechados e a contagem `seq`.
  - Antes de apagar, copie o texto da v2 pelas ferramentas de desenvolvedor do navegador.
  - A próxima carga migra de novo a partir da v1. O `backup-v1` e as cópias `corrupt` ficam.
- **Recuperar valores:** os originais ficam no `backup-v1`, nas cópias `corrupt` e nas listas de preservação, legíveis nas ferramentas de desenvolvedor do navegador. Não há tela de recuperação nesta etapa.
- **Pontos de restauração Git:** um por subtarefa aprovada, como na A3.4.

## 11. Escopo, proteções e riscos

### 11.1 Proteções especificadas (a implementar na 5.1; nada disso existe ainda)

- v1 nunca gravada (Q4, P1).
- Cópia da v1 não vazia, conferida e nunca sobrescrita (P13, TR9 a TR13).
- Protocolo com releitura, validação e conferência (P10).
- v2 `written` usada como entrada da recuperação (P11).
- Fila de operações pendentes na sessão (P12).
- v2 corrompida nunca sobrescrita sem cópia conferida (P21).
- Remoções só com continuidade (P17).
- Duas bases e `seq` (P16, P19).
- Campos desconhecidos e versões futuras preservados (P2, P26).
- Leitura que nunca quebra e sem protótipo (P9).
- Números não finitos tratados como dados ilegíveis, sem gravar valor alterado (P9, Dec-12).
- Remoção sem continuidade retida só quando a v2 ainda tem o item (P17-a, Dec-11).
- Oito tipos de aviso (P23; Dec-1, Dec-6, Dec-19, Dec-26 e Dec-34).
- Modo de falha de leitura sem gravações (Dec-19, TR2).
- Chaves de cópia da v1 por conteúdo, até três por texto, sem gravação numa chave que a aba encontrou ocupada (Dec-32, TR10 a TR13). Não há proteção contra concorrência entre abas além disso (risco 17).
- Valor desconhecido nunca descartado na troca de variante: fica guardado em `displaced` (Dec-28, TR35).
- Versão futura só reconhecida com `version` única na raiz; `version` repetida torna a v2 ilegível, sem recuperação (Dec-27, Dec-30).
- Chave antiga ambígua entre módulos preservada em `unmapped`, sem escolher módulo (Dec-18).
- Mudança dos mapas detectada e tratada como falta de continuidade, sem remoção automática nem mudança de valor por causa dos mapas, com aviso próprio (Dec-22, Dec-26, Dec-29; TR33).
- Nenhuma redução de status sem continuidade da v1: numa descontinuidade, reduções ficam em `conflicts` `reducao`, com aviso (Dec-34, TR32).
- Contagem `seq` retomada sem reutilizar o número de um aviso fechado na recuperação de uma v2 corrompida (Dec-33).
- Falha de leitura em qualquer momento da sessão sem gravações (Dec-23, TR34).
- v2 com propriedades duplicadas tratada como ilegível, com o texto em `corrupt` (Dec-24).
- `falha-copia-v1` só com a v1 não vazia (Dec-25).

### 11.2 Riscos aceitos

**Aceitos formalmente pelo Israel em 2026-12-11 (Dec-7); o risco 12, em 2026-12-12 (Dec-10); o risco 13, em 2026-12-12 (Dec-13); o risco 14, em 2026-12-12 (Dec-17).** **Os riscos 15, 16 e 17 e a ampliação do risco 12 foram aceitos pelo Israel em 2026-12-13 (Dec-35)**, condicionados à documentação das consequências e dos limites abaixo. O aceite não autoriza perda silenciosa de dados.

| Risco | Consequência | Por que não é eliminado |
| --- | --- | --- |
| Chaves duplicadas no JSON da v1 (M3; **restrito à v1 pela Dec-24**) | Só o último valor de uma chave repetida da v1 é lido; os anteriores ficam no texto da própria v1, em `sync.v1Raw` enquanto a v1 não mudar e na cópia da v1, se for copiada. **O que mudou:** antes, o risco cobria também a v2, em que os valores anteriores se perdiam na gravação seguinte, porque nenhum texto bruto da v2 é preservado. Pela Dec-24, a v2 com propriedades duplicadas é ilegível e vai para `corrupt` (proteção) | Na v1, a leitura padrão de JSON descarta os anteriores, mas o texto original nunca é alterado pelo app novo. O build antigo grava a v1 com `JSON.stringify`, que nunca repete chaves, então só edição manual cria esse caso |
| Janela residual entre abas (P14) | Duas gravações no mesmo instante podem se cruzar, e uma operação pode ser perdida | O `localStorage` não oferece bloqueio entre abas |
| Fila sobrepondo outra aba (P12) | Durante uma falha, o replay pode sobrepor um clique mais recente de outra aba no mesmo sujeito | Mesmo motivo |
| Aba sem atualizar a tela (P14) | Uma aba não mostra o que outra gravou até recarregar | Fora do escopo |
| Operação interrompida antes de W4 (P11) | O clique ou o fechamento de aviso daquele instante se perde, como hoje | Não há onde guardá-lo antes da gravação |
| Fila perdida ao recarregar durante uma falha (P12) | As alterações da sessão não gravadas deixam de aparecer | A fila existe só em memória; o aviso aprovado informa isso |
| Remoção total legítima no build antigo retida (P17) | Quem zerar o progresso no build antigo verá os valores mantidos no novo, com aviso, sem tela para aplicar as remoções | Não há como distinguir de uma v1 perdida |
| Build antigo rebaixando item retido (P17, P16) | Depois de uma retenção, se o build antigo marcar de novo um item retido, o valor dele é aplicado (por exemplo, Dominado → Estudando), com registro em `incorporated`, desde que haja continuidade. Numa nova descontinuidade, a redução fica retida (Dec-34) | É uma mudança legítima da v1 pela regra Q3 |
| v2 corrompida (P20) | A tela volta ao estado da v1. O progresso feito só no build novo fica apenas no texto preservado, sem tela de recuperação | Não há tela de recuperação nesta etapa |
| Aviso já fechado voltando uma vez (P23) | Depois de uma v2 corrompida que não é objeto JSON | As identidades só existem no texto preservado |
| Apagar a v2 para refazer a migração (P25) | Descarta o progresso criado só no build novo e os registros de rastreabilidade | Procedimento manual; alerta obrigatório |
| **12.** Crescimento contínuo dos registros históricos (P2, P18, P19, P21, seção 3.1; Dec-10) | As listas `unmapped`, `quarantine`, `conflicts`, `incorporated`, `heldRemovals`, `notices` e `dismissedNotices` só recebem itens: nenhum item é alterado, compactado ou excluído. Cada mudança distinta da v1 feita por um build antigo soma um `seq` e pode acrescentar itens a `incorporated`, `conflicts`, `heldRemovals` e `notices`. Cada conteúdo ilegível distinto da v1 acrescenta o texto inteiro a `quarantine`. Cada conteúdo distinto de uma v2 ilegível cria uma chave `corrupt.<id>`, que também nunca é apagada. **Cópias da v1 (Dec-32, Dec-35):** cada texto distinto da v1 observado enquanto a cópia não está `done` pode criar até três chaves; depois de `done` (TR9), nenhuma. O total é, no máximo, três vezes o número de textos distintos vistos até a cópia dar certo, sem outro limite. Abas concorrentes não criam chaves além dessas três por texto, mas uma delas pode ficar sem referência no envelope (risco 17). O app não apaga nem sobrescreve nenhuma. **`displaced` (Dec-28, Dec-35):** recebe um item por valor desconhecido deslocado numa troca de variante de `backup`. Cada variante tem duas propriedades, e há no máximo duas trocas por envelope (`not-needed` → `failed` → `done`; `done` é definitivo), então são no máximo quatro itens por envelope; uma v2 corrompida refeita começa com a lista vazia, e a anterior fica na cópia `corrupt`. Cada mudança dos mapas (risco 16) e cada descontinuidade com redução (Dec-34) somam itens. **Identificáveis e recuperáveis (Dec-35):** cada conflito e retenção tem identidade própria (seção 3.1) e guarda os valores envolvidos (`b1`, `v1`, `v2` e a chave v1); o valor pode ser reaplicado pela pessoa, alterando o status na tela. Não há tela de restauração nesta etapa. Cada aviso fechado acrescenta uma identidade a `dismissedNotices`. Com o uso alternado de builds ao longo do tempo, o envelope e as cópias crescem sem limite. O `localStorage` tem uma cota por origem, compartilhada por todas as chaves do site. Quando ela se esgota, as gravações da v2 falham (`QuotaExceededError`): aparecem o aviso `falha-gravacao-v2` e a fila em memória (P12), e as alterações da sessão podem não estar disponíveis ao recarregar. A cópia da v1 e as cópias `corrupt` também podem falhar, com o aviso `falha-copia-v1` ou o modo só memória. Enquanto a cota continuar esgotada, a falha se repete e não há recuperação automática: liberar espaço exige ação manual, como a da P25, que é destrutiva | A especificação não prevê compactação, limite nem exclusão automática desses registros, porque as listas são só de acréscimo para garantir a rastreabilidade (Q3 e os requisitos obrigatórios da seção 2.2). Na escala atual (95 itens), cada registro ocupa poucas centenas de bytes, então chegar ao limite exige um volume muito grande de alternâncias entre builds ou textos ilegíveis grandes. Essa estimativa não foi medida e não é garantia |
| **13.** Números finitos que o JavaScript não representa exatamente (P2, P9, seção 3.1; Dec-13) | `JSON.parse` arredonda números finitos ao valor mais próximo que o JavaScript representa: `1e-400` vira `0`, e `12345678901234567890` vira `12345678901234567000`. Na v1, o valor arredondado é o que entra em `value` de `unmapped`, e, na mesma chave, dois literais diferentes que arredondam para o mesmo valor têm a mesma identidade, então só o primeiro é registrado. Na v2, um número assim em propriedade desconhecida ou em item seria regravado arredondado na próxima gravação; isso só acontece se outro build o tiver gravado, porque este build nunca grava números desse tipo. O texto literal continua na própria v1, que o app novo nunca altera, em `sync.v1Raw` enquanto a v1 não mudar e na cópia da v1, se for copiada (P13). Não há aviso. Números escritos de outra forma com o mesmo valor (`1.0` e `1`, `1E3` e `1000`) não fazem parte deste risco: o valor é o mesmo | Detectar esses casos exigiria ler os números do texto sem `JSON.parse`. O build antigo grava só `learning` e `mastered` na v1, então números só aparecem por edição manual ou por outro programa. **Não se confunde com a Dec-12**, que é uma proteção: números não finitos (como `1e400`) tornam o texto ilegível e nunca são gravados alterados |
| **14.** Aviso `falha-copia-v1` sem reapresentação na volta a um motivo já registrado (P13, P23; Dec-17) | Se a cópia da v1 falha pelo motivo A, depois por B e de novo por A, a identidade do aviso na volta a A (tipo + A) já existe. Se a pessoa já o fechou, nenhum aviso aparece, embora a cópia continue falhando. O registro `backup` mostra `failed` com o motivo e a data atuais | A identidade tipo + motivo da Dec-3 foi preservada por decisão (Dec-17); incluir a data ou o `seq` na identidade mudaria a Dec-3 |
| **15.** Progresso aparentemente reduzido pela mudança dos mapas (P17, TR33; Dec-29) | **Caso detectado.** Uma chave antes única (por exemplo, com Dominado) pode passar a ser ambígua, e outra chave passar a levar ao mesmo sujeito com valor menor (Estudando). Nesse caso, o app **não aplica a redução**: `entries` mantém Dominado, o caso fica em `conflicts` `mapas`, e o aviso `remocoes-retidas-mapas` aparece. A base passa a ser a conversão com os mapas atuais (Estudando). Uma mudança posterior dessa chave feita no build antigo é uma mudança legítima da v1 e é aplicada pela P16, com registro em `incorporated`. **Caso não detectado (Dec-34).** Se a v1 ficou ausente ou ilegível entre os dois builds, não há observação legível anterior para separar o efeito dos mapas. Na volta da v1, a descontinuidade (P17) não aplica remoções nem reduções: as reduções vão para `conflicts` `reducao`, com o aviso `reducoes-retidas`. Aumentos vindos só dos mapas são aplicados, com registro em `incorporated`, porque não reduzem progresso. **Limites:** reduções legítimas feitas no build antigo durante a ausência também ficam retidas, e a pessoa precisa refazê-las nesta versão; os valores ficam registrados (risco 12) | Sem uma observação legível anterior, não há base para distinguir o efeito dos mapas do efeito da v1. Depois do novo cálculo da base, uma mudança da v1 é legítima pela regra Q3. Reter toda redução da descontinuidade é o custo de não haver redução silenciosa |
| **16.** Alternância entre builds com mapas diferentes (P17, TR33; Dec-29) | Cada carga num build cujos mapas diferem dos da carga anterior detecta a mudança. Em cada uma delas, `seq` soma 1. Quando a conversão com os mapas do build difere de `entries` em algum sujeito, entram itens novos em `heldRemovals` (com `cause` `"mapas"`) ou em `conflicts` `mapas`, e aparece um aviso `remocoes-retidas-mapas` com `seq` novo, mesmo que o anterior tenha sido fechado. Na volta a mapas cuja conversão coincide com `entries`, só `seq` soma, sem item nem aviso. Nenhum valor de `entries` muda por isso. As listas crescem a cada alternância (risco 12) | A especificação não guarda o histórico dos mapas, e cada build só conhece os seus. Distinguir uma alternância de uma mudança nova exigiria guardar os mapas de cada build no envelope |
| **17.** Concorrência entre abas nas chaves de cópia da v1 (P13, TR10 a TR13; Dec-32) | O `localStorage` não oferece gravação condicional nem bloqueio entre abas, então a verificação "a chave não existe" e a gravação não são atômicas. Consequências possíveis: **(a)** duas abas com a mesma v1 gravam a mesma chave com o mesmo texto, e nada se perde; **(b)** com textos diferentes, as chaves diferem e as duas cópias ficam, mas o `backup` registra uma só delas: em geral a da primeira aba a gravar a v2, porque as seguintes releem `done` (P10, TR9); numa corrida entre W1 e W4, a da última. A outra fica sem referência no envelope, sem ser apagada; **(c)** só com dois textos diferentes que têm o mesmo FNV-1a, gravados ao mesmo tempo na mesma variante de chave, a cópia do primeiro texto é substituída pela do segundo, e a aba que conferiu antes pode registrar `done` com uma chave que guarda o outro texto | Não há como demonstrar exclusão mútua entre abas com o `localStorage`. A especificação não declara proteção contra concorrência além de nunca gravar uma chave que a própria aba encontrou ocupada. O app nunca sobrescreve uma cópia existente; a substituição do caso (c) vem só da corrida entre abas |

### 11.3 Comportamentos não suportados nesta etapa

- Criar um segundo módulo real.
- Exibir o resumo global (Q1).
- Tela de recuperação de conflitos, incorporações, remoções retidas e cópias.
- Redirecionamento por `deprecatedIds` (I4).
- Atualizar a tela de uma aba quando outra grava; bloqueio entre abas.
- Guardar a fila entre recargas.
- Gravar num envelope de versão futura.
- Exportar ou importar progresso, ou guardá-lo num servidor.
- Alterar dados do catálogo, a fotografia, o adaptador ou o carregador.
- Executar a migração em dados reais de alguém durante as subtarefas 5.1a a 5.1c, fora dos testes. A migração automática no navegador de quem usa o app só passa a valer depois da integração na `main` (5.2).
- Compactar, limitar ou excluir automaticamente registros históricos, cópias `corrupt` ou o `backup-v1` (risco 12).

## 12. Matriz de riscos

| Risco | Prob. | Impacto | Controle | Recuperação |
| --- | --- | --- | --- | --- |
| Perder o progresso de quem já usa o app | Baixa | Alto | v1 nunca gravada (Q4); `backup-v1` (P13); testes das 95 chaves e dos casos inválidos | v1, `backup-v1`; refazer a migração (P25) |
| Remoção em massa por v1 ausente, corrompida ou esvaziada | Média | Alto | Continuidade exigida para remover (P17) | `heldRemovals` |
| Remoção por mudança dos mapas entre builds | Baixa | Alto | Detecção e retenção (P17, Dec-22) | `heldRemovals` |
| Redução de progresso pela mudança dos mapas | Baixa | Médio | Nenhum valor de `entries` muda pelos mapas (Dec-29); no caso não detectado, reduções retidas (Dec-34, risco 15) | `conflicts` `mapas`, `incorporated` |
| Redução de progresso numa descontinuidade | Média | Médio | Reduções retidas, com aviso (Dec-34) | `conflicts` `reducao` |
| Aviso novo oculto por `seq` reutilizado | Baixa | Médio | Numeração retomada do maior `seq` recuperado (Dec-33) | `notices` |
| Retenções repetidas por alternância de builds | Baixa | Baixo | Nenhum: risco 16 | Listas preservadas |
| Cópias da v1 concorrentes entre abas | Baixa | Baixo | Chaves por conteúdo, sem gravação em chave ocupada; risco 17 | Chaves de cópia preservadas |
| Valor desconhecido perdido na troca de variante | Baixa | Baixo | `displaced` (Dec-28) | `displaced` |
| Valores perdidos por propriedades duplicadas na v2 | Baixa | Médio | v2 ilegível, cópia `corrupt` (Dec-24) | Chave `corrupt` |
| Gravação com o armazenamento inacessível | Baixa | Alto | Modo de falha de leitura em toda a sessão (Dec-19, Dec-23) | Nova carga |
| Interrupção durante uma gravação | Média | Alto | Protocolo W1–W5 e v2 `written` como entrada (P10, P11) | Recuperação automática na próxima carga |
| Falha persistente de gravação | Baixa | Alto | Fila e aviso `falha-gravacao-v2` (P12) | Nova tentativa a cada operação |
| v2 corrompida sobrescrita sem cópia | Baixa | Alto | Cópia conferida antes de qualquer gravação (P21) | Modo só memória |
| Abas apagando registros de recuperação | Média | Alto | Releitura e aplicação só da própria operação (P14); resta a janela residual entre W1 e W4 (11.2) | Listas preservadas |
| Falso conflito depois de resolução | Média | Médio | Duas bases (P16) | `conflicts` |
| Histórico incompleto por eventos repetidos | Média | Médio | `seq` na identidade (P19) | — |
| Gravações bloqueadas por registro desconhecido | Baixa | Alto | Validação só de forma (P12, P22) | — |
| Build futuro tendo dados sobrescritos | Baixa | Alto | Versão futura só leitura (P26) | — |
| Cópia da v1 impossível | Baixa | Médio | Não bloqueia; `failed` e nova tentativa enquanto houver chave livre (P13, Dec-36) | A v1 continua intacta |
| Armazenamento lotado por cópias | Baixa | Médio | Uma cópia `corrupt` por conteúdo (P21); até três cópias da v1 por texto, sem limite total (Dec-32, risco 12) | — |
| Cota esgotada pelo crescimento dos registros históricos | Baixa | Alto | Nenhum: risco aceito (11.2, risco 12; Dec-10). Só a sinalização por `falha-gravacao-v2` e `falha-copia-v1` | Ação manual (P25), destrutiva |
| Número não finito gravado como `null` | Baixa | Médio | Texto tratado como ilegível (P9, Dec-12) | `quarantine` ou `corrupt` |
| Número finito arredondado pelo `JSON.parse` | Baixa | Baixo | Nenhum: risco aceito (11.2, risco 13; Dec-13) | Literal na v1, em `sync.v1Raw` ou no `backup-v1` |
| Aviso `falha-copia-v1` não reapresentado em A → B → A | Baixa | Baixo | Nenhum: risco aceito (11.2, risco 14; Dec-17) | O `backup` continua `failed`, com nova tentativa a cada carga |
| Chave especial alterando o programa | Baixa | Médio | Leitura sem protótipo (P9) | — |
| App não abrir por dado inválido | Média hoje, baixa com a P9 | Alto | Leitura que nunca lança erro | Cópias e quarentena |
| Mudança visual não declarada | Baixa | Médio | Diferenças D1–D9 declaradas (P24): D1–D6 medidas, D7 e D8 sem comportamento legado, D9 e o caso de número não finito da D5 pela leitura do código e medidos na R19 (5.1b); 20 interações e 17 cenas | Ponto de restauração |
| Pacote maior | Certa, pequena | Baixo | Medir como no C8 da A3.4 | — |

## 13. Critérios de aceitação (propostos)

**Execução:**
- **Testes de unidade:** `node --test`, nos Nodes 24.20.0 e 22.23.5, com armazenamento simulado (espião, falha programada e "parada" depois de uma gravação) e **horário fixo injetado**.
- **Testes no navegador:** Playwright, só no Node 24.20.0, como na A3.4. As falhas de armazenamento são simuladas substituindo `Storage.prototype.setItem` (gravação) e `Storage.prototype.getItem` (leitura) por um script de inicialização do Playwright (`addInitScript`).

| # | Critério | Prova objetiva | Subtarefa |
| --- | --- | --- | --- |
| R1 | As 95 chaves viram `sujeito@m01` corretas por classe (65, 24 e 6), com valor idêntico | v1 de exemplo nas 95 chaves e uma desconhecida: `entries` igual ao esperado, gerado do `legacy-ids.json` | 5.1a |
| R2 | `unmapped` sem perda e sem repetição | Chave desconhecida, valor `new`, valores inválidos (texto, número, objeto, `null`) e valores alternados A→B→A: um item por combinação distinta, com o original e o motivo. Cada motivo é um dos quatro códigos da F4, com a precedência da seção 3.1 (chave sem correspondência com valor inválido: `sem-correspondencia`). **Números não finitos (Dec-12):** v1 com `1e400` ou `-1e400` em qualquer nível (valor de chave mapeada, de chave sem correspondência ou dentro de um objeto) é `unreadable`: texto inteiro em `quarantine`, aviso `dados-ilegiveis`, nenhum item em `unmapped` vindo dela e nenhum `null` gravado no lugar do número. Números finitos (`5`, `-2.5`, `1e3`) continuam em `unmapped` com `valor-invalido`, como antes. **Dec-18:** com dois módulos fictícios com `legacyId`, uma chave só no mapa de um módulo é convertida para ele; uma chave nos dois mapas vai para `unmapped` com `ambiguous-module`, com o valor original, sem nenhum registro em `entries`, mesmo quando os dois alvos são a mesma entidade global; chave ambígua com `"new"` ou com valor inválido: motivo `ambiguous-module` (ordem da seção 3.1) | 5.1a |
| R3 | Nenhuma gravação na v1 | Espião de armazenamento em todos os testes de unidade e, no navegador, no build novo, em todos os cenários de R6, R7, R19, R20 e R26 (o build `a8cc54f` da R19 grava na v1 e fica fora desta prova): zero `setItem`, `removeItem` e `clear` afetando a v1; texto da v1 idêntico antes e depois | 5.1a e 5.1b |
| R4 | Repetibilidade | Duas cargas seguidas com horários diferentes: texto idêntico em todas as chaves `nexlabs.progress.v2*` e **zero gravações** na segunda carga. Com envelope de versão futura ou no modo de falha de leitura, zero gravações em todas as chaves. Com `backup` `failed` pelo mesmo motivo, a única gravação da segunda carga é a nova tentativa da cópia da v1 (P13, TR11), que falha de novo; nenhuma gravação na v2 nem em chaves `corrupt`. Com exceção na gravação, o texto de todas as chaves fica idêntico. Com leitura de volta divergente, a única diferença é uma chave de cópia nova, com o texto que o armazenamento tiver, até a terceira chave do mesmo texto da v1. Esgotadas as três, zero gravações (TR13, Dec-32). No modo de falha de leitura (TR2, TR34), zero gravações. Busca: `src/progress/` não chama `Date` | 5.1a |
| R5 | Interrupção em cada gravação | Parada simulada depois de cada gravação (`backup-v1`, `corrupt`, W4, W5) na migração inicial, numa sincronização, numa operação de status e num fechamento de aviso: a carga seguinte chega ao mesmo estado final da execução sem parada, com texto comparado. Nada se perde, `seq` não soma de novo e `dismissedNotices` é preservado. **A partir de uma v2 `written` igual ao resultado, há exatamente uma gravação, o W5, e uma v2 `complete` igual não é regravada (N14)** | 5.1a |
| R6 | Falha de gravação da v2 e fila | (a) Falha programada no W4 do clique em `a`, seguida de um clique em `b` sem falha: a v2 gravada tem `a` e `b`, aplicados em ordem. (b) Cota cheia e leitura de volta divergente, em W4 e W5: falha no W4 deixa a v2 como antes (ou com o texto divergente); falha no W5 deixa a v2 `written` do W4 (ou o texto divergente), que a carga seguinte conclui pela TR6; nada declarado `complete` (TR18, TR19). (c) Durante a falha: visão com a fila aplicada e `falha-gravacao-v2` presente em memória e ausente do armazenamento. (d) Depois de uma gravação certa: fila vazia e aviso ausente. (e) Fechamento de aviso durante a falha entra na fila. (f) Envelope inválido nunca é gravado. (g) **Falha na gravação da carga (N11):** ela é a primeira operação da fila; na nova tentativa, a reconciliação é recalculada sobre o estado relido, antes das operações seguintes e na ordem em que entraram. No navegador, (a), (c) e (d) com `Storage.prototype.setItem` substituído. (h) **W1 por classe (TR15):** com a v2 apagada, ilegível ou trocada por versão futura por outra instância entre duas operações: refaz a carga, faz a cópia `corrupt` ou entra no modo de versão futura, conforme a TR15. Exceção na releitura: modo de falha de leitura (TR34), nunca `falha-gravacao-v2`. (i) **Carga refeita (TR16):** com a v1 mudada entre a falha e a nova tentativa, a carga refeita relê a v1, soma `seq` e tenta a cópia da v1. (j) **Falha de leitura (Dec-19, TR2):** `Storage.prototype.getItem` lançando exceção só para a v1, só para a v2, para as duas, para uma chave de cópia, para uma chave `corrupt` e no próprio acesso ao `localStorage`, inclusive com a v2 de versão futura (Dec-21): visão e avisos da tabela "Falha de leitura", zero gravações, nenhuma chave `corrupt`, nenhum `falha-gravacao-v2`; na carga seguinte sem exceção, comportamento normal. (k) Fechamento reaplicado pela fila grava só as identidades guardadas no clique. (l) **Falha de leitura durante a sessão (Dec-23, TR34):** `getItem` lançando exceção na releitura da W1, na releitura da v1 pela carga refeita, numa chave de cópia e na leitura de volta do W4: zero gravações a partir daí, até o fim da sessão; visão mantida; `falha-leitura-storage` no lugar de `falha-gravacao-v2`; na carga seguinte sem exceção, comportamento normal. (m) **Spec da fila:** exceção no W4 deixa a v2 como antes; exceção no W5 deixa a `written`; texto diferente na leitura de volta deixa o texto que o armazenamento tiver, classificado na carga seguinte. (n) **Exceção na leitura de volta de uma gravação da carga:** TR34, sem nenhuma gravação depois | 5.1a e 5.1b |
| R7 | Cópia da v1 | (a) Falha da cópia: v2 gravada mesmo assim, `backup` `failed` com motivo e `since`, nunca `done`, v1 intacta, nova tentativa na carga seguinte. (b) Nova falha com o mesmo motivo: envelope e `since` iguais, sem gravação na v2 (a única gravação é a tentativa da cópia). (c) Motivo diferente: `reason` e `since` atualizados e novo aviso. (d) `falha-copia-v1` persistido com identidade tipo + motivo. (e) Primeira v1 não vazia, na sequência ausente → `{}` → com conteúdo → mudada: a cópia é feita só no terceiro passo e não muda no quarto. (f) Cópia que passa a dar certo depois de uma falha: `backup` `done` e `falha-copia-v1` não aparece, mesmo sem ter sido fechado; o item continua em `notices` (Dec-17). (g) Motivos A → B → A com os avisos fechados: na volta a A, nenhum aviso novo, e `backup` com `reason` e `since` atualizados (limitação, Dec-17). **No navegador:** com `Storage.prototype.setItem` recusando só `nexlabs.progress.v2.backup-v1`, a v2 é gravada, o aviso `falha-copia-v1` aparece com o texto aprovado e a v1 fica intacta; depois, com a cópia permitida, ao recarregar, `backup` fica `done` e o aviso não aparece. (h) **Cópia divergente (TR13):** leitura de volta diferente: `failed` com `leitura-divergente`; a chave divergente fica intacta; a nova tentativa grava em `backup-v1.<id>-2` e registra `done` com `key` dessa chave. (i) **Cópia interrompida (TR10):** chave com o texto da v1 atual e sem registro: `done` sem nova gravação; com a v1 mudada depois da interrupção, nova chave. (j) **`done` definitivo (TR9):** v1 apagada ou esvaziada depois de `done`: `backup` não muda. (k) **Troca de variante:** `failed` → `done` sem `reason` e `since`, com propriedades desconhecidas preservadas. (l) **`since`:** na sequência A → B → A, `since` é a data da volta a A. (m) **Dec-25 (TR14):** `failed` e depois a v1 apagada ou esvaziada: nenhuma tentativa, `backup` e `notices` iguais, aviso ausente; com a v1 não lida por falha de leitura, aviso ausente; v1 de volta com o mesmo motivo de falha: `since` igual e aviso só se não estiver fechado; com outro motivo: item novo e aviso; com a cópia certa: `done` e nenhum aviso. (n) **Limite de chaves (Dec-32):** três leituras de volta divergentes para o mesmo texto da v1: chaves `<id>`, `<id>-2` e `<id>-3`; na quarta carga, nenhuma chave de cópia gravada (a v2 é gravada para registrar o motivo novo), `failed` com `sem-chave-livre` e nenhuma chave existente alterada; com a v1 mudada, chave do novo `<id>`. (o) **Chave por conteúdo:** o nome da chave tem o FNV-1a do texto da v1, conferido contra um valor calculado de forma independente. (p) **Texto sem chave livre (Dec-36):** com as três chaves ocupadas por conteúdo divergente, o aviso usa o texto da Dec-36, inclusive na carga em que a terceira chave diverge; com chave livre, o da Dec-3 | 5.1a e 5.1b |
| R8 | Sincronização em três vias | Os quatro casos da P16. Depois de um conflito, uma mudança só da v1 no mesmo sujeito é incorporada, sem falso conflito. Remoção parcial legítima é aplicada e registrada. **A v1 mudou para o valor que a v2 já tem: nenhum `incorporated`, só as bases mudam (N8)** | 5.1a |
| R9 | Continuidade da v1 (CR1, N6) | (a) v1 apagada depois da migração: `entries` inalterado. (b) v1 corrompida → `{}` gravado como pelo build antigo → app novo: nenhuma remoção; todas as de itens que a v2 ainda tem em `heldRemovals`, aviso `remocoes-retidas`. (c) v1 legível esvaziada para `{}`: idem. (d) Tabela de classes: só `readable` e `empty` contam como legíveis. (e) **P17-a:** sem continuidade, um sujeito que sumiu da v1 e já está em `new` na v2 não entra em `heldRemovals`, só as bases mudam; se todos os sujeitos que sumiram estão em `new`, nenhum aviso `remocoes-retidas`; todo item de `heldRemovals` tem `v2` igual a `learning` ou `mastered`. (f) Na sincronização seguinte com continuidade, um sujeito retido ou dispensado não gera `incorporated`, `conflicts` nem nova retenção. (g) **Cenário "v1 ilegível" na unidade:** as seis formas (JSON inválido, `null`, array, número, texto JSON e booleano) e um objeto com número não finito, na migração inicial e numa sincronização: classe `unreadable`, texto inteiro em `quarantine` com o `contentId` da P21 e da F6, aviso `dados-ilegiveis` com a identidade da seção 3.1, `entries` e bases inalterados na sincronização, v1 idêntica e visão sem o conteúdo ilegível. (h) Chave mapeada com `"new"` ou valor inválido numa descontinuidade conta como ausente da v1 convertida. (i) **Esvaziamento total por chaves sem registro:** depois de uma v1 legível, `{"orfa":"mastered"}` não remove nada e retém como no esvaziamento total. (j) **Mudança dos mapas (Dec-22, TR33):** com dois módulos fictícios, uma carga com um mapa e a seguinte com outro módulo que repete uma chave antes convertida, com o texto da v1 igual: `seq` soma 1, o sujeito vai para `heldRemovals` com `cause` `"mapas"` e o `v1Key` da F12, aviso `remocoes-retidas-mapas` (nunca `remocoes-retidas` só pelos mapas), `entries` inalterado; a carga seguinte não detecta mudança. Mapeamento retirado: `v1Key` `""`. Observação anterior `unreadable`: sem detecção. **Dec-29:** a chave A, com `mastered`, passa a ser ambígua, e a chave B, com `learning`, passa a levar ao mesmo sujeito: `entries` continua `mastered`, item `conflicts` `mapas`, aviso `remocoes-retidas-mapas`, nenhum `incorporated`. Acréscimo vindo dos mapas com a v2 em `new`: item `conflicts` `mapas` e nenhum valor novo em `entries`. Alternância entre dois mapas em cinco cargas: cinco `seq` e nenhum valor de `entries` alterado. Texto da v1 mudado na mesma carga: efeitos da v1 pela P16, sobre a base dos mapas atuais. Volta ao mapa anterior com a conversão igual a `entries`: só `seq` soma, sem item nem aviso. (k) **Reduções sem continuidade (Dec-34):** v1 legível → ausente → legível com `learning` num sujeito `mastered` nas bases e em `entries`: `entries` continua `mastered`, item `conflicts` `reducao`, aviso `reducoes-retidas`, nenhum `incorporated`; a carga seguinte não repete o item; um aumento na mesma carga é aplicado. Caso não detectado do risco 15 (mapas trocados durante a ausência): a redução vinda só dos mapas fica retida. Com continuidade, a mesma redução é aplicada (Q3) | 5.1a |
| R10 | Rastreabilidade sem repetição e com repetições legítimas (N4, N12) | Cada item tem exatamente as propriedades, os tipos e a identidade da seção 3.1, e os exemplos da seção 3.1 são casos de teste, com o texto e a identidade idênticos. O envelope gravado é JSON canônico (F1), e itens novos de uma operação entram na ordem da F11. `v1Key` conforme a F12, com várias chaves para o mesmo sujeito, em `incorporated`, `conflicts` e `heldRemovals`. Fusão no mapa com módulo fictício: valor mais avançado, desempate pela chave menor e um item `merge` sem repetição (F5). Colisão em `quarantine` simulada: sufixo `-2`, sem descartar conteúdo (F6). **A identidade é o JSON canônico: os mesmos campos criados em ordens diferentes geram a mesma identidade, sem espaços.** Dez cargas seguidas não criam itens repetidos nem somam `seq`. A sequência `new` → `mastered` → `new` → `mastered` num sujeito, feita no build antigo com outro registro sempre presente na v1 (continuidade), gera três registros em `incorporated`, com `seq` distintos. Nenhum item existente é alterado ou removido | 5.1a |
| R11 | Duas abas | Duas instâncias sobre o mesmo armazenamento, com cargas, cliques e fechamentos intercalados: todos os itens das listas e de `dismissedNotices` ficam; cliques em sujeitos diferentes ficam; no mesmo sujeito, vale o último. **Chaves de cópia:** duas instâncias na mesma carga com a mesma v1 gravam o mesmo texto e registram `done` com a mesma chave, sem perda; com textos diferentes, chaves diferentes e as duas cópias preservadas. A colisão de FNV-1a simultânea (risco 17) não é provada | 5.1a |
| R12 | Registros e campos desconhecidos | Registros de módulo ausente, de sujeito inexistente e de id antigo de entidade são preservados em todas as gravações e ficam fora da visão, do contador e do resumo, sem bloquear gravações. **Campos desconhecidos no envelope e nos itens continuam idênticos depois de cargas, cliques e fechamentos (N5).** Um item lido com propriedade a mais não é repetido (F9). Uma propriedade de outra variante (por exemplo, `seq` num `dados-ilegiveis` da v2) é preservada como desconhecida e fica fora da identidade. Na troca de variante de `backup`, uma propriedade desconhecida com o nome de uma propriedade da nova variante tem o valor anterior guardado em `displaced`, com `path` e `reason`, antes de receber o novo, e as demais continuam idênticas (Dec-28, TR35). `displaced` e o novo `backup` são gravados juntos, numa só gravação da v2, e nenhum envelope tem mais de quatro itens em `displaced`. Um valor fora de um vocabulário fechado ou uma propriedade conhecida ausente tornam a v2 inválida, com o texto preservado pela P21 | 5.1a |
| R13 | v2 corrompida (I6, N2, N9) | (a) A mesma v2 ilegível em cinco cargas: uma única chave `corrupt`. (b) Dois conteúdos diferentes: duas chaves. (c) Colisão simulada: sufixo `-2`, sem sobrescrever. (c2) Identificador sobre os bytes UTF-8 (N13): textos com acentos e com caracteres fora do plano básico têm o valor de referência calculado de forma independente. (d) **Falha da cópia: o texto original da v2 continua no armazenamento, modo só memória, avisos `dados-ilegiveis` e `falha-gravacao-v2`. A visão é a migração da v1 calculada em memória (N11), e a cópia da v1 é tentada e, se der certo, gravada (N15).** (e) A cópia dá certo numa nova operação: protocolo normal, com a fila. (f) v2 inválida que é objeto JSON: `dismissedNotices` e `seq` recuperados. (g) **Número não finito na v2 (Dec-12):** v2 com `version: 2` e `1e400` num campo desconhecido ou num item é ilegível: copiada para `corrupt` e nunca regravada com `null`; o texto da cópia é idêntico ao original. (h) **Estado de partida da recuperação (TR7):** v2 inválida que é objeto com listas bem formadas e propriedades desconhecidas: a v2 refeita é gravada (a W3 não exige os itens do texto corrompido), sem as propriedades desconhecidas dele, que ficam na cópia `corrupt`. (i) **Propriedades duplicadas (Dec-24):** v2 com uma propriedade repetida na raiz, em `entries`, num item e em propriedade desconhecida, inclusive com nomes escritos com escapes diferentes (`"a"` e `"\u0061"`): ilegível, texto idêntico em `corrupt`, recuperação de `dismissedNotices` e `seq` só com caminho sem repetição; `version` repetida na raiz, com qualquer valor: ilegível, cópia `corrupt` e nada recuperado (Dec-30); `version: 3` única com duplicata fora dela: versão futura, sem cópia nem gravação (Dec-27). (j) **Numeração (Dec-33):** `sync.seq` inválido e `{"seq":3,"type":"remocoes-retidas"}` recuperado: a contagem começa em 3, e uma retenção nova recebe `seq` 4 e aparece; `sync.seq` recuperado 1 com uma identidade de `seq` 5: começa em 5; nada recuperado: começa em 0 | 5.1a |
| R14 | Chaves especiais | v1 com `__proto__`, `constructor`, `toString` e `hasOwnProperty`: tudo em `unmapped`, nenhum protótipo alterado, contador 0 | 5.1a |
| R15 | Contexto por módulo | Com dois módulos fictícios, a mesma entidade tem estados independentes; o tópico local existe só no seu módulo | 5.1a |
| R16 | Resumo global | Distribuição por módulo da aplicação, só entidades, `new` para módulo sem registro, nunca só o estado mais avançado; módulo só do catálogo não conta; sketch com distribuição vazia; não exibido | 5.1a |
| R17 | Independência de domínio | `src/progress/` sem `aws` e sem `m01`; testes com namespace fictício | 5.1a |
| R18 | Interface igual com armazenamento limpo | Interações 20/20 (inclui a I14); 17 cenas ≤ 0,05% contra o publicado e contra o build de `a8cc54f`, na mesma máquina; nenhum aviso visível | 5.1b |
| R19 | Diferenças declaradas D1–D9 | Para cada situação D1–D9 e para uma v1 válida comum, o mesmo armazenamento é pré-gravado nos builds `a8cc54f` e novo; a falha de gravação da D9 é simulada por `Storage.prototype.setItem`, e a de leitura, por `Storage.prototype.getItem`, com e sem `setItem` funcionando; o texto da v1 é registrado depois da carga. **Funcional:** contador, status no painel, classes dos nós, texto da v1 depois da carga e depois de um clique. Os valores do build `a8cc54f` precisam ser iguais aos medidos na P24 (D1–D6). Para a D9 e para o caso de número não finito da D5 (Dec-12), esta é a primeira medição: o resultado é registrado, e uma divergência da leitura do código volta para avaliação antes de seguir. O build novo precisa ter o comportamento exigido. Os valores não medidos da D2 (`true`, `false`, `0`, `""`, `null`, objeto, array) e a leitura com exceção da D9 também são medidos pela primeira vez, no mesmo regime. **D8:** o armazenamento produzido pelo build novo (v1 intacta e v2) é aberto no build `a8cc54f`: contador e painel refletem só a v1, e o progresso feito só no build novo não aparece. Fora das diferenças declaradas, tudo igual. **Visual:** captura de cada situação com aviso, para a avaliação | 5.1b |
| R20 | Avisos na interface | Cada um dos oito tipos aparece na sua situação com o texto exato da P23 e sem bloquear a navegação. Fechar um aviso persistido o mantém fechado depois de recarregar, para o mesmo evento, e um evento novo o mostra de novo. `falha-gravacao-v2` fecha só na sessão, volta na próxima carga em que uma gravação falhar, não aparece numa carga sem gravação e some depois de uma gravação certa (Dec-15). `falha-copia-v1` volta só com um motivo ainda não registrado e não aparece com a cópia feita (Dec-17). Fechar um tipo com várias identidades visíveis mantém todas fechadas depois de recarregar (Dec-16). `versao-futura` aparece a cada carga com envelope futuro, fecha só na sessão e é o único aviso nesse modo. Vários avisos aparecem juntos na ordem da P23. `falha-gravacao-v2` fechado volta numa falha nova depois de uma gravação certa (TR20). `falha-leitura-storage` aparece com `Storage.prototype.getItem` lançando exceção, na carga e durante a sessão, com o texto da P23, sem nenhuma gravação, e não aparece com a v2 de versão futura, mesmo com a leitura da v1 em falha (Dec-21). `falha-copia-v1` não aparece com a v1 ausente ou vazia (Dec-25). `remocoes-retidas-mapas` aparece na mudança dos mapas, e `remocoes-retidas` não aparece só por ela (Dec-26). `reducoes-retidas` aparece numa redução retida (Dec-34). `falha-copia-v1` usa o texto da Dec-36 sem chave livre. Nenhum aviso com armazenamento limpo | 5.1b |
| R21 | Compatibilidade de sintaxe | `src/progress/` roda no Node 22.23.5 com `--experimental-strip-types`, sem transformação; nenhuma construção da lista da P7 | 5.1a |
| R22 | Áreas protegidas | Sem diferença em `knowledge/`, na fotografia, no adaptador e no carregador; `npm test`, `validate`, `tsc` e OpenSpec `--strict` sem falhas | 5.1c |
| R23 | Build | Reproduzível (4 builds); tamanho medido e registrado | 5.1c |
| R24 | Testes que detectam falhas | Cada teste de R2–R14, R25 e R26, inclusive as partes de navegador de R3, R6, R7 e R26 na 5.1b, é conferido contra uma implementação deliberadamente errada e precisa falhar. Exemplos: gravar na v1; remover sem continuidade; base única; sem fila; sobrescrever a v2 corrompida sem cópia; identidade sem `seq`; validação que rejeita campos desconhecidos; gravar em versão futura; aviso de falha persistido; reter remoção com a v2 em `new`; gravar `null` no lugar de um número não finito; copiar para `corrupt` uma versão futura com número não finito; gravação de teste numa carga sem novidade; fechar só uma das identidades visíveis; mostrar `falha-copia-v1` com `backup` `done`; gravar em modo de falha de leitura; escolher um módulo para chave ambígua; sobrescrever chave de cópia divergente; remover por mudança dos mapas; aceitar v2 com propriedade duplicada; mostrar `falha-copia-v1` com a v1 ausente; mostrar `falha-leitura-storage` com versão futura; tratar exceção de leitura como falha de gravação; reduzir valor de `entries` pela mudança dos mapas; mostrar `remocoes-retidas` só pelos mapas; sobrescrever valor desconhecido na troca de variante; gravar numa chave de cópia ocupada; reconhecer versão futura com `version` repetida; aplicar redução numa descontinuidade; recomeçar `seq` em 0 com identidades recuperadas; mostrar o texto da Dec-3 sem chave livre | 5.1a e 5.1b |
| R25 | Lógica pura dos avisos (N10) | A função que calcula os avisos visíveis, a partir do envelope e do estado da sessão (falhas, fila, modo só memória, versão futura), devolve para cada situação da P23 os tipos certos, com as identidades da P19, o texto exato e a ordem. Testes dos oito tipos e do fechamento (persistido em `dismissedNotices` para `dados-ilegiveis`, `remocoes-retidas`, `remocoes-retidas-mapas`, `reducoes-retidas` e `falha-copia-v1`; só na sessão para `falha-gravacao-v2`, `versao-futura` e `falha-leitura-storage`), da reapresentação por novo `seq`, novo conteúdo ou novo motivo, e da ausência de aviso sem problema. Também: o fechamento grava todas as identidades visíveis do tipo (Dec-16); `falha-gravacao-v2` aparece só depois de uma falha real de gravação, nunca numa carga sem gravação (Dec-15); `falha-copia-v1` fica ausente com `backup` `done` e na volta a um motivo já registrado (Dec-17). `falha-leitura-storage` só no modo de falha de leitura e nunca com a v2 de versão futura (Dec-21); `falha-copia-v1` ausente com a v1 ausente, vazia ou não lida (Dec-25); `falha-gravacao-v2` nunca nos modos sem gravação nem pela falha da cópia da v1; ordem com os oito tipos; escolha do texto de `falha-copia-v1` pela chave livre (Dec-36). Nenhum texto contém "perd" | 5.1a |
| R26 | Envelope de versão futura (Dec-5, N5) | v2 com `version: 3` e campos desconhecidos: zero gravações em todas as chaves de progresso, texto idêntico, nenhuma chave `corrupt`; visão montada de `entries` quando a forma é a da P2 e vazia quando não é; operações só em memória; aviso `versao-futura` presente com o texto aprovado e sem `falha-gravacao-v2`; `versao-futura` nunca gravado. Com `{"version":3,"x":1e400}`: o mesmo tratamento, sem chave `corrupt` e sem gravação (Dec-14). No navegador: a mesma prova com o aviso visível, cliques funcionando em memória e zero gravações | 5.1a e 5.1b |

## 14. Matriz das auditorias

### 14.1 Primeira auditoria (revisão 1 → revisão 2; ajustes da revisão 3)

| Problema | Correção | Critérios |
| --- | --- | --- |
| CR1 v1 ausente ou esvaziada remove progresso | P17 (continuidade, `heldRemovals`, legível definido), P20, P23 | R9, R8, R20 |
| CR2 abas apagam registros de recuperação | P10 (W1, W2), P14 | R11, R10 |
| CR3 recuperação de `written` indefinida | P10, P11 (tabela de interrupções); falhas: P12 (fila) e P21 (cópia) | R5, R6, R13 |
| I1 base única | P2 (`baseV1`, `baseV2`), P16 | R8 |
| I2 datas quebram a repetibilidade | P8, P13 (`since`), P19 (`seq`) | R4, R5, R10 |
| I3 validação bloqueia gravações | P12, P22 | R12, R6 |
| I4 fusão de entidades | Decisão I4; P22 | R12 |
| I5 falha da cópia bloqueia tudo | Decisão I5; P13; Dec-3 | R7 |
| I6 cópias corrompidas sem limite | P21 | R13 |
| I7 esvaziamento sem aviso | Decisões I7, Dec-1 a Dec-4, Dec-6, Dec-9 e Dec-15 a Dec-17; P20, P23 | R20, R25 |
| I8 diferenças não declaradas | P24 (D1–D9 declaradas: D1–D6 medidas; D7 e D8 sem comportamento legado; D9 e o caso de número não finito da D5 pela leitura do código, medidos na R19) | R19 |
| M1 nomes especiais | P9; D1 | R14, R19 |
| M2 repetição em `unmapped` | P18 | R2, R10 |
| M3 chaves duplicadas | P9; risco aceito (11.2, Dec-7). Restrito à v1 depois pela Dec-24 | — |
| M4 primeira v1 não vazia | P13 | R7 |
| M5 módulos do resumo | P3 | R16 |
| M6 o que o contador conta | Decisão M6; P5 | R18, R19 |
| M7 Node 22 | P7 | R21 |
| M8 roadmap desatualizado | Dec-8: tratada fora da A3.5, em tarefa documental separada (seção 16) | — |

### 14.2 Segunda auditoria (revisão 2 → revisão 3)

| Problema | Correção | Onde | Critérios |
| --- | --- | --- | --- |
| N1 clique com falha nunca gravado | Fila de operações pendentes em memória, reaplicada em ordem no W2 de cada nova tentativa; aviso `falha-gravacao-v2` | P10, P12, P5, P23 | R6, R24, R25 |
| N2 v2 corrompida sobrescrita sem cópia | Sem cópia conferida, a v2 não é gravada; modo só memória; avisos | P11, P12, P21, P20 | R13, R6, R24 |
| N3 `failed` muda o envelope a cada carga | Motivo normalizado, `since` da primeira falha, atualização só com motivo diferente | P2, P8, P13 | R4, R7 |
| N4 eventos repetidos somem do histórico | `sync.seq` na identidade de `incorporated`, `conflicts`, `heldRemovals` e avisos de evento | P2, P16, P19 | R10, R5, R24 |
| N5 versão futura e campos desconhecidos | Campos desconhecidos preservados; versão futura só leitura (Dec-5) | P2, P9, P12, P26 | R12, R26, R4 |
| N6 "legível" indefinido | Legível = `readable` ou `empty` | P9, P17 | R9 |
| N7 D2 e D5 incompletas | Medição completa do build atual nos 14 casos da seção 1.3 e D1–D9 reescritas. O caso de número não finito da D5, acrescentado depois pela Dec-12, não foi medido: fica com a R19 | 1.3, P24 | R19 |
| N8 incorporação sem efeito | Se `v1 = v2`, só as bases mudam | P16 | R8 |
| N9 fechamento fora do protocolo; `dismissedNotices` perdido | Fechamento é operação da P10; recuperação de `dismissedNotices` e `seq` da v2 corrompida | P10, P11, P23 | R5, R11, R13, R25 |
| N10 coerência documental | Seção 2 separa as decisões aprovadas; R25 atribuída à 5.1a; spec delta com D1–D9 próprias | Seção 2, seção 15, `spec.md` | R25 |

### 14.3 Auditoria final (correção final da revisão 3)

| Problema | Correção | Onde | Critérios |
| --- | --- | --- | --- |
| N11 carga na fila e tela no modo só memória | Toda operação que falha entra na fila, inclusive a carga, que é a primeira. Cada nova tentativa recalcula as operações sobre o estado relido, em ordem. Com a v2 corrompida e a cópia falha, a tela mostra a migração da v1 em memória | P11, P12 | R6 (g), R13 (d) |
| N12 JSON canônico indefinido | Chaves em ordem lexicográfica em todos os níveis, sem espaços, arrays na ordem | P2, P19 | R10 |
| N13 codificação do FNV-1a | Hash sobre os bytes UTF-8, 8 dígitos hexadecimais minúsculos | P21 | R13 (c2) |
| N14 comparação e `state` | A igualdade desconsidera `state`; restante igual com `written`: só o W5 | P10 | R5, R4 |
| N15 cópia da v1 no modo só memória | Continua sendo tentada; chaves independentes | P11, P13 | R13 (d) |
| N16 D9 não medida | D9 marcada como identificada pela leitura do código; medição atribuída à R19 | P24 | R19 |

### 14.4 Rodada de pré-aprovação (2026-12-12)

| Ponto | Correção | Onde | Critérios |
| --- | --- | --- | --- |
| 1. Textos dos avisos | Textos do Israel conferidos em todos os cenários (tabela abaixo) e aprovados (Dec-9) | P23; spec, "Tipos de aviso" | R20, R25 |
| 2. Resíduos do N16 | Cabeçalho da P24, seção 12, 14.1 (I8), R19 e `design.md` distinguem D1–D6 medidas, D7 e D8 sem legado e D9 pela leitura do código, medida na R19 | P24, 12, 14.1, R19 | R19 |
| 3. Formato JSON | Nomes, tipos, identidades, vocabulários, exemplos e compatibilidade (F1–F11) | Seção 3.1; P2, P9, P12, P15, P19 | R2, R10, R12 |
| 4. Crescimento das listas | Risco 12 proposto, **não incluído na 11.2 e não aceito** nesta rodada. Aceito e incluído depois (Dec-10, seção 14.5) | Seção 16, depois 11.2 | — |

**Conferência dos textos (Dec-9).** Cada afirmação foi conferida em todos os cenários em que o aviso aparece.

`dados-ilegiveis`:

| Cenário | "não puderam ser lidos" | "conteúdo original preservado no armazenamento do navegador" | "parte do progresso pode não aparecer na tela" |
| --- | --- | --- | --- |
| v1 ilegível na migração inicial (P15) | Sim | Sim: a v1 nunca é alterada (Q4); também em `quarantine` e na cópia da v1, se for copiada (P13) | Sim: o conteúdo ilegível não entra na visão |
| v1 ilegível numa sincronização (P17) | Sim | Sim: a v1 e `quarantine` | Sim: o que estiver só no texto ilegível não aparece; a v2 continua |
| v1 ilegível com a v2 sem poder ser gravada (aviso em memória) | Sim | Sim: a v1 continua intacta | Sim |
| v2 ilegível ou inválida, cópia conferida (P11) | Sim. Para uma v2 que é JSON mas tem forma inválida, "ler" tem o sentido leigo de interpretar | Sim: na chave `corrupt.<id>` | Sim: a tela é refeita pela v1 (risco aceito da 11.2) |
| v2 ilegível, cópia falhou (P11) | Sim | Sim: a v2 original continua na própria chave | Sim |

Nos cenários com aviso persistido, o conteúdo continua preservado enquanto o aviso existir: a cópia está na mesma v2 (`quarantine`) ou numa chave que o app nunca apaga (`corrupt`, `backup-v1`, v1). O procedimento manual da P25 apaga o aviso junto com a v2.

`remocoes-retidas`:

| Cenário | "alterações não puderam ser aplicadas com segurança" | "itens afetados continuam com o status anterior" | "altere seu status novamente nesta versão" |
| --- | --- | --- | --- |
| v1 legível depois de `absent` ou `unreadable` (P17) | Sim: as remoções não são aplicadas | Sim: `entries` não muda nesses sujeitos | Possível: marcar Novo no app novo é uma operação de status (P10). "Novamente" se refere à alteração já registrada na outra versão, que pode ter sido feita pelo build antigo sem ação da pessoa; o texto não diz "você" |
| v1 esvaziada por completo (P17) | Sim | Sim | Possível, como acima |
| Retenção com a v2 sem poder ser gravada | Sim | Sim | Possível só em memória; o aviso `falha-gravacao-v2` aparece junto e informa que pode não estar disponível ao recarregar |
| Modo de versão futura | O aviso não aparece (P23) | — | — |

**Observação sem impacto na veracidade:** pela redação da P17 vigente nesta rodada, um sujeito que sumiu da v1 entrava em `heldRemovals` mesmo com a v2 já em `new`. O aviso aparecia sem efeito visível, embora o texto continuasse verdadeiro. A precisão P17-a foi aplicada na rodada seguinte (Dec-11, seção 14.5): o aviso passa a aparecer só quando há item retido, e todo item retido tem status Estudando ou Dominado.

### 14.5 Última rodada antes da avaliação da 5.0 (2026-12-12)

| Ponto | Correção | Onde | Critérios |
| --- | --- | --- | --- |
| Risco 12 | Incluído na seção 11.2 e aceito (Dec-10). Compactação automática listada como não suportada (11.3); linha própria na matriz da seção 12, sem controle | 11.2, 11.3, 12 | — |
| P17-a | Retenção só quando a v2 não está em `new` (Dec-11). Coerente com a P16: com a v2 em `new`, é o caso "a v1 alcança a v2" (N8); com a v2 diferente de `new`, a P16 aplicaria remoção ou conflito, e a falta de continuidade troca isso por retenção. `heldRemovals.v2` passa a `Mastery` | P17, seção 3.1; spec, cenário "Remoção já refletida na v2" | R9 (e) e (f), R24 |
| Números não finitos | Texto com número não finito depois de `JSON.parse` é ilegível (Dec-12): v1 em `quarantine`, v2 em `corrupt`, nada gravado com `null`. Números finitos sem mudança | P9, seção 3.1 (F9); spec, cenário "Número não finito" | R2, R13 (g), R24 |
| Diferença não declarada criada pela Dec-12 | O build antigo conta as chaves válidas de um objeto com `1e400` e regrava a v1 com `null` ao abrir (leitura do código). Declarada na D5 como caso não medido, com medição na R19 | P24 (D5); spec, cenário D5 | R19 |
| Variantes com propriedade de outra variante | Regra explícita: é propriedade desconhecida, preservada e fora da identidade | F9 | R12 |
| Colisão FNV-1a em `quarantine` | Vale o primeiro identificador livre ou com o mesmo `raw`; o aviso usa o mesmo `contentId`, com sufixo | F6 | R10, R13 (c) |
| Números finitos arredondados | Aceitos como risco 13 na seção 11.2 (Dec-13), com linha na matriz da seção 12. Pendência retirada da seção 16. A Dec-12 continua sendo a proteção para números não finitos | 11.2, 12, seção 3.1 | — |

**Auditoria do formato F1–F11.** Feita com um analisador JSON próprio, fora do repositório. Ele detecta propriedades duplicadas sem depender de `JSON.parse` e foi conferido com defeitos plantados: duplicata, ordem trocada, propriedade ausente, `heldRemovals.v2` igual a `new` e motivo fora do vocabulário. Todos foram detectados. Nos documentos atuais:
- 24 linhas de exemplo (na época; a conferência atual está na seção 14.10), o exemplo da P2 e os textos de `dismissedNotices`: nenhuma propriedade duplicada, todos em JSON canônico;
- cada exemplo tem exatamente as propriedades da sua variante na tabela de itens, e cada identidade tem exatamente os campos de identidade da tabela, com os mesmos valores do item;
- vocabulários, `Date`, `EntryKey` e `ContentId` conferidos. Os valores FNV-1a dos exemplos foram recalculados;
- o `contentId` do aviso `dados-ilegiveis` da v1 é o mesmo do item de `quarantine`; o da v2 é o FNV-1a da v2 do exemplo;
- o exemplo `conflicts` (`sync`) é um conflito pela P16, o exemplo `incorporated` tem `from` diferente de `to` e o exemplo `heldRemovals` respeita a P17-a.

### 14.6 Correções finais (2026-12-12)

| Problema da auditoria independente | Correção | Onde | Critérios |
| --- | --- | --- | --- |
| Versão futura com número não finito | Versão futura tem precedência (Dec-14) | P9, F9, P26 | R26, R24 |
| `falha-gravacao-v2` não pode voltar sem gravação | Volta na próxima carga em que uma gravação falhar; sem gravação de teste (Dec-15) | P23; spec | R20, R25, R24 |
| Fechamento com várias identidades do mesmo tipo | Registra todas as visíveis (Dec-16) | P10, P23; spec | R20, R25, R24 |
| `falha-copia-v1` com cópia feita; motivos A → B → A | Não aparece com `done`; A → B → A como limitação, risco 14 (Dec-17) | P13, P23, 11.2, 12; spec | R7 (f), (g), R20, R25 |
| Definição de v1 legível no spec | Objeto JSON sem número não finito; a v1 ausente ou ilegível não altera `entries` nem as bases | Spec, "Remoções só com continuidade" | R9 |
| R4 contra a nova tentativa da P13 | Carga sem novidade não grava a v2; a nova tentativa da cópia é a única gravação | P8, P13, R4; spec, "Repetibilidade" | R4, R7 (b) |
| R7 sem parte de navegador; R3 sem a R7 | Prova no navegador acrescentada; R7 na lista da R3 | R3, R7 | R3, R7 |
| "Presente na v1" ambíguo | v1 convertida; chave com `"new"` ou valor inválido conta como ausente | P17 | R9 (h) |
| `seq` recuperado inválido | Ignorado; a contagem recomeça em `0` | P11 | R13 (f) |
| Cenário "v1 ilegível" sem prova na 5.1a; D8 fora do procedimento da R19 | R9 (g); procedimento próprio da D8 na R19 | R9, R19 | R9, R19 |
| P20, seção 8, I7, N7 e registros históricos desatualizados; contagem de avisos persistidos; F2 | Textos atualizados | P20, seção 8, 14.1, 14.2, cabeçalho, 3.1 | — |

### 14.7 Rodada focada (2026-12-12)

**Bloqueadores da segunda auditoria independente:**

| # | Problema | Correção | Onde | Critérios |
| --- | --- | --- | --- | --- |
| 1 | Falha no W5 contradiz "v2 inalterada" | Falha no W4 deixa a v2 como antes; no W5, fica a v2 `written` do W4; leitura de volta divergente deixa texto desconhecido, classificado na carga seguinte (Dec-20) | P12, TR18, TR19 | R6 (b) |
| 2 | Estados de `backup` incompletos | TR9 a TR13: `done` definitivo, cópia reconhecida, cópia nova, `not-needed`, falha. O caso `failed` com a v1 depois ausente ou vazia ficou pendente (TR14) e foi decidido depois pela Dec-25 | P2, P13, seção 5 | R7 (h)–(l) |
| 3 | Cópia com leitura de volta divergente vira `done` | A chave divergente nunca é tratada como cópia conferida; nova tentativa em chave nova; `done` tem `key` (Dec-20); nomes das chaves depois pela Dec-32 | P1, P2, P13, TR10, TR11, TR13 | R7 (h), (i) |
| 4 | Qual mapa converte a v1 | União dos mapas; chave em mais de um módulo vai para `unmapped` com `ambiguous-module` (Dec-18); várias chaves para o mesmo sujeito pela F5 e F12 | P4, 3.1 (F4, F12), P15, P18 | R2, R10 |
| 5 | W1 relê v2 que mudou de classe | Comportamento por classe e exceção como falha de gravação (Dec-20); depois, a exceção passou a levar ao modo de falha de leitura (Dec-23) | TR15 | R6 (h) |
| 6 | Recuperação de v2 corrompida contra W2/W3 | Estado de partida definido: vazio, mais identidades e `seq` recuperados; desconhecidos ficam na cópia (Dec-20) | P11, TR7 | R13 (h) |
| 7 | Troca de variante de `backup` | Regra explícita (Dec-20) | Seção 5 | R7 (k) |
| 8 | O que a carga refeita pela fila relê | Relê v1, v2 e chaves de cópia e refaz a P11 inteira (Dec-20) | P12, TR16 | R6 (i) |
| 9 | Exceção na leitura | Modo de falha de leitura sem gravações, com o aviso `falha-leitura-storage` (Dec-19) | P9, P11, P12, P20, P23, TR2 | R4, R6 (j), R20, R25 |
| 10 | `falha-gravacao-v2` fechado e nova falha na mesma sessão | O fechamento vale até a próxima gravação certa (Dec-20) | P23, TR20 | R20 |

**Problemas menores da mesma auditoria:**

| # | Problema | Correção | Onde | Critérios |
| --- | --- | --- | --- | --- |
| 1 | `since` contra A → B → A | `since` é a data da primeira falha consecutiva com o motivo atual | P2, P13, TR13 | R7 (l) |
| 2 | Continuidade com v1 "legível" sem registros (`{"orfa":"mastered"}`) | Continuidade exige pelo menos um registro na v1 convertida; sem registros, é esvaziamento total | P17 | R9 (i) |
| 3 | D2 incompleta | Todos os valores, pela leitura do código, com medição na R19 | P24 | R19 |
| 4 | R3 contra a R19 com o build antigo | R3 vale só para o build novo | R3 | R3 |
| 5 | Chaves duplicadas numa v2 | **Não corrigido nesta rodada:** a correção muda uma decisão aprovada. Decidido depois pela Dec-24 (seção 14.8) | Seção 16 | — |
| 6 | `v1Key` com várias chaves para o mesmo sujeito | Regra F12 | 3.1 | R10 |
| 7 | Fechamento refeito pela fila | Usa as identidades guardadas no clique | TR16 | R6 (k) |
| 8 | Gatilho de `falha-gravacao-v2` no modo de versão futura | Nunca nos modos sem gravação; a releitura que encontra versão futura muda o modo da aba | P23, TR15 | R25 |
| 9 | Falha do `backup-v1` e a Dec-15 | Não conta para `falha-gravacao-v2` | P23 | R25 |
| 10 | Spec sem a ordem dos avisos; "essas identidades" | Ordem no requisito de avisos; referência explicitada | Spec | — |
| 11 | Referências históricas | Seção 2.2 com N1–N16 e 14.4–14.7; `tasks.md`, `proposal.md` e `design.md` atualizados | 2.2, `tasks.md`, `proposal.md`, `design.md` | — |
| 12 | Item da 11.3 sobre migração em dados reais | Reescrito: só nas subtarefas; a migração automática passa a valer depois da 5.2 | 11.3 | — |
| 13 | "Primeira v1 não vazia" depois de uma falha | A cópia que dá certo é a da v1 vigente na tentativa | P1, P13 | R7 (e) |
| 14 | R24 sem as partes de navegador | R24 vale na 5.1a e na 5.1b | R24, seção 15, `tasks.md` | R24 |
| 15 | Equivalência entre build e commit | `a6b3ef5a…` é o build de `a8cc54f`; a R19 confere o hash | 1.3 | R19 |


### 14.8 Rodada de decisões (2026-12-12)

**Decisões do Israel:** Dec-21 a Dec-25 (seção 2.2). As pendências (a) e (b) da rodada focada foram decididas pelas Dec-24 e Dec-25. As pendências (a), (b) e (c) citadas nesta seção são as da rodada de decisões, resolvidas depois pelas Dec-26 a Dec-32 (seção 14.9); a seção 16 tem pendências novas com as mesmas letras.

| Ponto | Correção | Onde | Critérios |
| --- | --- | --- | --- |
| N1. Versão futura com falha de leitura | Só `versao-futura` (Dec-21), registrada como exceção à Dec-19 no plano e no spec | Dec-19, TR2, tabela "Falha de leitura", P23; spec | R20, R25 |
| N2. Mudança dos mapas | Detecção pela conversão de `sync.v1Raw` com os mapas atuais; tratada como falta de continuidade (Dec-22) | P11, P16, P17, F12, TR33; spec | R9 (j), R10 |
| N3. Alcance da falha de leitura | Toda leitura da sessão, inclusive a leitura de volta (Dec-23) | P9, P12, TR15 a TR19, TR34, P23; spec | R6 (h), (j), R20, R25 |
| (a) Propriedades duplicadas na v2 | Detectadas antes de aceitar a v2; v2 ilegível, cópia `corrupt` e recuperação (Dec-24). O risco M3 fica restrito à v1 | P9, F9, TR7, 11.1, 11.2; spec | R13 (i), R24 |
| (b) `falha-copia-v1` com a v1 ausente ou vazia | Registro mantido; aviso só com a v1 não vazia; comportamento quando a v1 volta (Dec-25) | P13, TR14, P23; spec | R7 (m), R25 |
| Spec contra TR18 e TR19 | Spec distingue exceção na gravação, conclusão que falha e leitura de volta divergente | Spec, "Fila de operações pendentes" | R6 (b) |
| Precedência de `UnmappedReason` | Tabela na ordem de aplicação; `valor-new` e `valor-invalido` exigem a chave em exatamente um mapa | Seção 3.1 | R2 |
| TR16 sem a cópia da v1 | Gravações permitidas e falhas da carga refeita | TR16 | R6 (i) |
| D2 incompleta no spec | Cenário com todos os valores | Spec, D2 | R19 |
| W3 contra a recuperação | A W3 compara com o estado de partida | P12, TR7; spec, "Validação" | R13 (h) |
| Troca de variante | Exceção declarada na N5 e na F9 | P2, F9, seção 5 | R12 |
| Transições da v1 | TR25 a TR33 | Seção 5 | R9 |
| R4 contra a TR13 | R4 descreve a gravação da nova chave; crescimento sob divergência persistente como pendência (c) | R4, TR13, seção 16 | R4, R7 (h) |
| Referências de avisos e critérios | `design.md` com seis tipos; cabeçalho; R2; R25; P1; P23; seção 2.3 | Vários | — |
| Testes e duas abas | Simulação por `getItem`; corrida nas chaves de cópia descrita; pendência (c) | 13, R11, R19, TR11 | R11, R19 |
| D9 | Comportamento do build antigo pela leitura do código, não medido: abre vazio e pode gravar `{}` sobre a v1. A R19 mede | P24 D9; spec | R19 |

**Conferência complementar dos textos (Dec-9, Dec-3 e Dec-19).**

| Aviso | Cenário novo | Conferência |
| --- | --- | --- |
| `dados-ilegiveis` | Modo de falha de leitura, com a v1 ou a v2 ilegível lida | "não puderam ser lidos": sim. "conteúdo original preservado": sim, nada é gravado e o texto fica na própria chave. "parte do progresso pode não aparecer": sim |
| `remocoes-retidas` | Mudança dos mapas (TR33) | **Corrigido depois (Dec-26, seção 14.9):** o texto não é verdadeiro quando a retenção vem só dos mapas, porque ninguém alterou progresso. Esse caso passou ao aviso `remocoes-retidas-mapas` |
| `falha-copia-v1` | v1 voltando a ter dados depois de ficar ausente (Dec-25) | O aviso só aparece com a v1 não vazia, em que "Os dados originais continuam guardados sem alteração" é verdadeiro |
| `falha-leitura-storage` | Falha na carga (TR2) | Verdadeiro: nada é gravado e nada da sessão será salvo. Texto da Dec-19, substituído depois pela Dec-31 (seção 14.9) |
| `falha-leitura-storage` | Falha durante a sessão (TR34) | Texto substituído pela Dec-31, conferido na seção 14.9 |

### 14.9 Rodada final de correções (2026-12-12)

**Decisões do Israel:** Dec-26 a Dec-32 (seção 2.2). Elas resolvem as pendências (a), (b) e (c) da rodada de decisões e os quatro pontos da segunda auditoria independente.

| Ponto | Correção | Onde | Critérios |
| --- | --- | --- | --- |
| Texto de remoções retidas pelos mapas (Dec-26) | Aviso novo `remocoes-retidas-mapas`, persistido, com texto próprio; `heldRemovals` ganha `cause` | P2, 3.1, P17, P19, P23, TR33; spec | R9 (j), R20, R25 |
| Precedência da versão futura (Dec-27) e `version` duplicada (Dec-30) | Versão futura só com `version` única na raiz; com `version` repetida, a v2 é ilegível e nada é recuperado | P9, P11, P26, F9, TR3, TR7; spec | R13 (i), R26 |
| Campos desconhecidos na troca de variante (Dec-28) | Lista nova `displaced`, com `path`, `reason` e `value`; TR35 | P2, N5, 3.1, F9, TR35; spec | R12 |
| Riscos da mudança dos mapas (Dec-29) | Nenhum valor de `entries` muda por causa dos mapas: `conflicts` `mapas` e `heldRemovals`; riscos 15 e 16 | P17, TR33, F12, 11.2, 12; spec | R9 (j) |
| Texto de `falha-leitura-storage` (Dec-31) | Texto novo, verdadeiro na carga e durante a sessão | P23; spec | R20, R25 |
| Chaves de cópia e concorrência (Dec-32) | Chaves por conteúdo, até três por texto, sem gravação em chave existente; risco 17 | P1, P2, P8, P13, TR10 a TR13, 11.1, 11.2; spec | R4, R7 (h)–(o), R11 |
| Spec contra o plano | Chaves de cópia, detecção da mudança dos mapas, precedência da versão futura, campo desconhecido, duas cargas seguidas, conclusão da gravação e D9 | Spec | — |
| Transições | Leituras da carga e leituras de volta (TR2 e TR34); TR3; TR4, TR5, TR7 e TR10; TR16 sem gravação separada; TR28; TR29 com base vazia; TR33 com a v1 legível; tabela "Falha de leitura" | Seção 5 | R6 (j) |
| Contagem de `seq` | Inclui a mudança dos mapas | P2, P19 | R9 (j) |
| P8, P12, P13 | Exceção da TR14 e limite das chaves; W3 na definição de falha | P8, P12, P13 | R4, R7 |
| Registros históricos | 14.1 (M3), 14.7 (bloqueadores 3 e 5), 14.8 (conferências); cabeçalho da seção 8 | 14.1, 14.7, 14.8, 8 | — |
| R4, R6 (m), R7 (b), D2 (array) | Redação corrigida | 13, P24 | — |

**Conferência dos textos novos.**

| Aviso | Cenário | Conferência |
| --- | --- | --- |
| `falha-leitura-storage` (Dec-31) | Falha na carga (TR2) | "não foi possível acessar": sim. "não é possível confirmar o que está salvo": sim, a leitura falhou. "as alterações feitas a partir de agora não serão salvas": sim, nada é gravado até o fim da sessão. "Recarregue a página mais tarde": sim, a nova tentativa só acontece numa nova carga |
| `falha-leitura-storage` (Dec-31) | Falha durante a sessão (TR34), inclusive depois de gravações certas e na leitura de volta | "não é possível confirmar o que está salvo": sim, inclusive a última gravação, que pode ter acontecido. "a partir de agora": não afirma nada sobre o que já foi salvo. Demais frases como acima |
| `remocoes-retidas-mapas` (Dec-26) | Mudança dos mapas (TR33), com o texto da v1 igual ou diferente | "associa parte do progresso anterior de outra forma": sim, os mapas mudaram. "os itens afetados continuam com o status que tinham": sim, nenhum valor de `entries` muda pelos mapas. Não afirma que alterações da pessoa falharam |
| `falha-copia-v1` (Dec-3) | Três chaves do texto ocupadas (`sem-chave-livre`, Dec-32) | "uma nova tentativa será feita na próxima abertura": a tentativa acontece, mas, enquanto a v1 não mudar, consiste só em conferir as chaves existentes. Resolvido depois pela Dec-36 (seção 14.10) |
| `versao-futura` (Dec-6) | Entrada no modo de versão futura no meio da sessão (TR15) | "as mudanças feitas nesta versão não serão salvas": vale para as mudanças a partir daquele momento; as anteriores da sessão já tinham sido gravadas. Resolvido depois pela Dec-37 (seção 14.10) |

### 14.10 Rodada de decisões 2 (2026-12-13)

**Decisões do Israel:** Dec-33 a Dec-37 (seção 2.2). Elas resolvem as pendências (a) e (b) da rodada final, citadas com essas letras na seção 14.9, e os quatro pontos da terceira auditoria independente. Os mecanismos que o Claude propôs para cumprir as decisões ficam marcados na seção 2.2 e aguardam a avaliação da 5.0.

| Ponto | Correção | Onde | Critérios |
| --- | --- | --- | --- |
| Numeração dos avisos na recuperação (Dec-33) | A contagem retoma do maior `seq` entre o recuperado e o das identidades recuperadas | P2, P11, 11.1, 12; spec | R13 (j), R24 |
| Reduções sem continuidade (Dec-34) | `conflicts` `reducao` e aviso `reducoes-retidas`; Q3 e Dec-11 anotadas; caso não detectado do risco 15 | 2.2, 3.1, P17, P19, P20, P23, P24 (D7), TR32, 11.1, 11.2, 12; spec | R9 (k), R20, R24, R25 |
| Aceite dos riscos (Dec-35) | Cabeçalho da 11.2; limites do risco 12 (cópias da v1, `displaced`, itens identificáveis e recuperáveis) e dos riscos 15, 16 e 17 | 11.2, 12 | R12 |
| Texto de `falha-copia-v1` sem chave livre (Dec-36) | Texto próprio e regra de escolha do texto em cada carga | P23, 12; spec | R7 (p), R20, R25 |
| Texto de `versao-futura` (Dec-37) | Mantido e conferido abaixo | P23 | — |
| Decisões e mecanismos propostos | Dec-26, Dec-28, Dec-29 e Dec-32 separam o que o Israel decidiu do que o Claude propôs; cabeçalho e seção 2.3 | 2.2, 2.3, cabeçalho; `design.md` | — |
| Identidades recuperáveis | Incluem `remocoes-retidas-mapas` e `reducoes-retidas` | 3.1 | R13 (f) |
| Exemplo `conflicts` `mapas` | `v1Key` corrigido para `alpha` (F12); campo `v1` definido como o valor em `C` | 3.1 | R10 |
| Gravação com três chaves ocupadas | "Nenhuma chave de cópia gravada"; a v2 é gravada quando o motivo muda | TR13; spec | R7 (n) |
| Concorrência entre abas | Sem garantia absoluta: P14, spec "Várias abas", matriz; risco 17 (b) corrigido | P14, 11.2, 12; spec | R11, R19 |
| Referências | 14.4 a 14.10; nota na 14.5 e na 14.8; P20 e D7 com as retenções pelos mapas e as reduções; R25; matriz das cópias; `design.md` (Dec-22); TR10 na carga refeita | Vários | — |
| Observações menores | `seq` soma no máximo 1 por carga; aviso dos mapas só com item; TR15 sem carga dupla; risco 16 na volta ao mapa anterior; P24 com a mudança dos mapas; P11, passo 1; Dec-2 e Dec-14 anotadas; R12 com gravação conjunta; spec "Mudança dos mapas" com a v1 atual legível; spec "Repetibilidade" e "Cópia" sem prometer tentativa sem chave livre | Vários | R9, R12 |

**Conferência dos textos.**

| Aviso | Cenário | Conferência |
| --- | --- | --- |
| `reducoes-retidas` (Dec-34) | Redução retida numa descontinuidade (TR32), vinda da v1 ou só dos mapas | "indicava um status menor que o atual": sim, a v1 convertida tem `learning` e `entries` tem `mastered`. "não foi possível confirmar se essa mudança foi intencional": sim, sem continuidade não há como separar uma mudança da pessoa, uma perda ou o efeito dos mapas. "continuam com o status atual": sim. Não afirma que a pessoa fez alterações nem que os mapas mudaram |
| `falha-copia-v1` (Dec-36) | Motivo `sem-chave-livre`, ou `leitura-divergente` na terceira chave | "não foi possível criar uma nova cópia": sim. "os dados originais e as cópias já existentes continuam guardados sem alteração": sim, o app nunca grava na v1 nem numa chave ocupada; a única exceção é a corrida entre abas do risco 17 (c), que não é causada por uma gravação numa chave que a aba viu ocupada. "não há espaço disponível para uma nova tentativa automática nesta situação": sim, até a v1 mudar só há conferência das chaves. Não promete tentativa na próxima abertura |
| `falha-copia-v1` (Dec-3) | Falha com chave livre restante | "uma nova tentativa será feita na próxima abertura": sim, com a v1 não vazia. Se um build antigo esvaziar a v1 antes disso, não há tentativa e o aviso não aparece (TR14, Dec-25) |
| `versao-futura` (Dec-37) | Modo iniciado na carga (TR3) | "criado por uma versão mais nova": sim. "mantido sem alteração": sim, nada é gravado. "as mudanças feitas nesta versão não serão salvas": sim, nenhuma gravação até o fim da sessão |
| `versao-futura` (Dec-37) | Modo iniciado durante a sessão (TR15) | "mantido sem alteração": sim, a partir da entrada no modo. "não serão salvas": vale para as mudanças a partir daquele momento, inclusive a operação que encontrou o envelope futuro e as pendentes da fila, que ficam só em memória. Sobre as mudanças anteriores da sessão, o texto não afirma nada |

**Auditoria do formato.** Feita de novo com o analisador da seção 14.5, que agora também confere o vocabulário de `cause`, o motivo de `displaced` e a chave de cópia do exemplo da P2 contra o FNV-1a de `sync.v1Raw`: nenhum problema nas linhas de exemplo, inclusive as novas (`conflicts` `reducao` e `reducoes-retidas`).

## 15. Subtarefas OpenSpec

A 5.1 continua como tarefa-mãe e só fecha depois da 5.1-av.

| Tarefa | Conteúdo | Critérios | Pré-condição |
| --- | --- | --- | --- |
| 5.0 | Avaliação formal desta especificação: P1–P26 (com F1–F12), TR1–TR35, R1–R26 e as pendências da seção 16 | — | — |
| 5.1a | `src/progress/` puro, com a lógica dos avisos, e testes de unidade, **sem ligar ao app** | R1–R17, R21, R24, R25, R26 (partes de unidade de R3, R6, R7 e R26) | 5.0 aprovada e autorização específica |
| 5.1b | Ligação ao `store.tsx` (P5), protocolo e fila (P10–P12), apresentação e interação dos avisos (P23) e testes no navegador | R3, R6, R7, R24 e R26 (partes de navegador), R18, R19, R20 | 5.1a aprovada |
| 5.1c | Verificação completa, documentação e relatório | R1–R26, com R22 e R23 | 5.1b aprovada |
| 5.1-av | Avaliação formal da A3.5 | — | 5.1c aprovada |
| 5.2 | Integração na `main` | — | Autorização separada |

**Delta de spec:** capacidade nova `progresso` (`specs/progresso/spec.md`), autossuficiente: descreve as diferenças D1–D9 nos próprios cenários. A spec `m01-referencia-visual` não muda; o cenário "Progresso persistido" continua válido.

Ao fim da A3.5, a mudança A3 fica completa e pode ser arquivada no OpenSpec, por decisão separada.

## 16. Pendências

**Para a avaliação da 5.0:**
- Aprovar P1–P26, inclusive o formato F1–F12 da seção 3.1 e a tabela de transições TR1–TR35 da seção 5, e R1–R26.
- Aprovar ou recusar os mecanismos propostos pelo Claude para cumprir as decisões (seção 2.2): o tipo `remocoes-retidas-mapas` e o campo `cause` (Dec-26); a lista `displaced` (Dec-28); `conflicts` com `kind` `"mapas"` (Dec-29); as chaves por conteúdo, até três por texto, com o motivo `sem-chave-livre` (Dec-32); `conflicts` com `kind` `"reducao"` e o tipo `reducoes-retidas` (Dec-34); a regra de escolha do texto de `falha-copia-v1` (Dec-36).
- Aprovar os textos propostos de `falha-leitura-storage` (Dec-31), `remocoes-retidas-mapas` (Dec-26), `reducoes-retidas` (Dec-34) e `falha-copia-v1` sem chave livre (Dec-36), conferidos nas seções 14.9 e 14.10.

**Pendências novas da rodada de decisões 2 (decisão do Israel; não foram resolvidas automaticamente):**
- **(a) Alcance da Dec-34.** A decisão pede reter reduções quando o progresso antigo esteve ausente ou ilegível **e** houve mudança nos mapas. Sem uma observação legível anterior, a mudança dos mapas não pode ser detectada (Dec-22). Por isso a especificação retém as reduções em **toda** descontinuidade, inclusive as feitas de propósito no build antigo durante a ausência (risco 15, limites). Opções:
  1. manter assim;
  2. guardar em `sync` uma impressão dos mapas (o `ContentId` da união dos mapas) e reter as reduções só quando ela mudou; sem mudança, a Q3 vale como antes. É um campo novo no envelope.
  - **Recomendação:** opção 1. É mais simples e não tem caso de redução silenciosa. A opção 2 também reteria uma redução legítima quando o mapa mudou no mesmo intervalo.
- **(b) Oitavo tipo de aviso, `reducoes-retidas`.** Os textos existentes não são verdadeiros para uma redução retida: o de `remocoes-retidas` fala em itens que deveriam estar "como Novo", e o de `remocoes-retidas-mapas` afirma uma mudança dos mapas que pode não ter acontecido. Opções:
  1. tipo próprio, com o texto proposto na P23;
  2. reutilizar `remocoes-retidas` com outro texto, o que altera o texto aprovado pela Dec-9.
  - **Recomendação:** opção 1.
- **(c) Nome `remocoes-retidas-mapas`.** O aviso também cobre mudanças e acréscimos retidos (`conflicts` `mapas`), não só remoções. Opções:
  1. manter o nome, que é interno e não aparece para a pessoa;
  2. renomear, por exemplo para `retencoes-mapas`.
  - **Recomendação:** opção 1.

**Para a 5.1b:** o lugar e o estilo dos avisos, para aprovação.

**Já decidido (não é mais pendência):** o aviso `versao-futura` (Dec-6), o aceite dos riscos da seção 11.2 (Dec-7), os textos de `dados-ilegiveis` e `remocoes-retidas` (Dec-9), o aceite do risco 12 (Dec-10), a precisão P17-a (Dec-11), o tratamento de números não finitos (Dec-12), o aceite do risco de números finitos arredondados (Dec-13), as decisões Dec-14 a Dec-17, as decisões Dec-18 a Dec-20 e as decisões Dec-21 a Dec-25, que resolvem as pendências (a) e (b) da rodada focada, e as decisões Dec-26 a Dec-32, que resolvem as pendências (a), (b) e (c) da rodada de decisões e os pontos da segunda auditoria independente, e as decisões Dec-33 a Dec-37, que resolvem as pendências (a) e (b) da rodada final e os pontos da terceira auditoria independente.

**Pendência fora da A3.5 (Dec-8, M8):**
- **Situação:** a seção 7 de `docs/VISAO-E-ROADMAP.md` diz que a A3.5 "não foi iniciada", mas a especificação já está em avaliação. **A divergência continua existindo.**
- **Na A3.5:** o arquivo **não é alterado em nenhuma subtarefa** (5.0 a 5.2).
- **Tratamento:** uma tarefa documental separada, que só começa com autorização própria do Israel.
- **Escopo:** essa tarefa não faz parte do escopo da A3.5 e não é critério de aceitação dela.
