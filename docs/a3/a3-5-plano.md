# A3.5 — Plano: progresso v2 e migração do v1 (especificação)

Data: 2026-12-11 · Mudança OpenSpec: `2026-11-26-a3-catalogo-e-modelo-de-dados` (seção 5 do `tasks.md`; delta da spec `progresso`) · Ponto de partida: `main` @ `a8cc54f` · Branch: `integracao/a3-5`.

**Situação:**
- Especificação em avaliação.
- **Nada está implementado, e a implementação não está autorizada.**
- As direções Q1–Q4 foram decididas pelo Israel em 2026-12-11 (seção 10).
- As propostas P1–P15 e os critérios R1–R16 aguardam aprovação formal (tarefa 5.0).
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

Medido em 2026-12-11 com o build `a6b3ef5a…`, no Chromium do Playwright, com valores pré-gravados na v1. O script fica fora do repositório.

| v1 gravada antes | Resultado |
| --- | --- |
| ausente | O app grava `{}` na primeira abertura. A chave existir não significa que a pessoa tenha progresso |
| `{"route53":"mastered","cloudfront":"learning"}` | Contador 1, "1 dominados · 1 estudando"; v1 mantida |
| chave órfã `no-que-nao-existe: mastered` + route53 | **Contador 2.** A chave órfã é contada como dominada |
| `{"route53":"dominado"}` | Não contado; nenhum botão de status aparece marcado; o valor é mantido |
| `{"route53":"new"}` | Não contado; mantido |
| `{quebrado` (JSON inválido) | **Apagado: a v1 vira `{}` na primeira abertura.** Perda permanente |
| `null` | **O app não abre** ("Cannot convert undefined or null to object") até alguém limpar o armazenamento |
| `["route53"]` ou `42` | Não contado; mantido. Marcar um item depois mistura o array num objeto |

### 1.4 Riscos que a auditoria encontrou

1. **Perda de dados já existente no app atual:** um valor corrompido é sobrescrito com `{}`. A v2 não pode repetir isso.
2. **App que não abre:** com `null` gravado, o app quebra. A v2 precisa ler qualquer conteúdo sem quebrar.
3. **Contador inflado:** chaves órfãs entram no contador. Com a v2, elas vão para `unmapped` e deixam de ser contadas (Q2).
4. **Sem módulo na chave:** com um segundo módulo, ids iguais colidiriam e o progresso de uma entidade valeria em todos os módulos. É o motivo da A3.5 ser obrigatória antes de um segundo módulo.
5. **Uso alternado de builds:** depois da A3.5 o app novo grava só na v2. Quem voltar a usar um build antigo grava na v1 (P10 e P11).
6. **Várias abas:** a última gravação vence, hoje e na v2 (fora do escopo, seção 7).

## 2. Arquitetura do progresso v2

**P1. Chaves no navegador.** Todas no namespace `nexlabs.progress.v2`. O app novo não grava em nenhuma outra (Q4).

| Chave | Conteúdo | Quem grava |
| --- | --- | --- |
| `nexlabs.progress.v2` | Envelope com o progresso e o estado da migração | App novo |
| `nexlabs.progress.v2.backup-v1` | Cópia literal do texto da v1 lido na **primeira** migração | Só uma vez; nunca sobrescrita |
| `nexlabs.progress.v2.corrupt.<data ISO>` | Texto de uma v2 que não pôde ser lida | Uma chave nova por ocorrência; nunca sobrescrita |
| `nexlabs.progress.v1` | Progresso do build antigo | **Só o build antigo.** O app novo só lê |

**P2. Envelope.**

```json
{
  "version": 2,
  "state": "complete",
  "entries": { "aws:route53@m01": "mastered", "m01/region-independence@m01": "learning" },
  "unmapped": [
    { "v1Key": "no-que-nao-existe", "raw": "mastered", "reason": "chave fora do mapa", "seenAt": "2026-12-20T10:00:00.000Z" }
  ],
  "quarantine": [],
  "conflicts": [],
  "incorporated": [],
  "sync": {
    "v1Raw": "{\"route53\":\"mastered\",\"no-que-nao-existe\":\"mastered\"}",
    "base": { "aws:route53@m01": "mastered" },
    "at": "2026-12-20T10:00:00.000Z"
  }
}
```

- `entries` guarda só o progresso contextual. A chave é `sujeito@módulo` e o valor é `learning` ou `mastered`. `new` não é gravado, como na v1.
- O módulo da chave é a `key` do módulo (`m01`): curta, imutável e registrada no ledger.
- O `@` é um separador seguro, porque os padrões de `entityId`, `localId` e `moduleKey` não o aceitam.
- `unmapped`, `quarantine`, `conflicts` e `incorporated` só recebem itens: nenhum item é removido ou alterado depois de gravado. A interface não os lê.
- `sync` é a última sincronização com a v1 (P10): o texto da v1 lido (`v1Raw`) e os valores convertidos daquele momento (`base`).
- `state` é `written` enquanto a migração não foi confirmada e `complete` depois (P8).

**P3. Progresso global derivado, nunca gravado (Q1).** Uma função pura calcula o resumo global de uma entidade (D10.3 e D10.4):
- para cada módulo do catálogo em que a entidade tem aparição, lê `entidade@módulo`; sem registro, conta `new`;
- devolve a distribuição: quantos e quais módulos estão em `new`, `learning` e `mastered`;
- usa só entidades, nunca tópicos ou estruturas.

Como é sempre recalculado a partir de `entries`, ele não pode divergir do progresso contextual. **Ele não é exibido na interface na A3.5.** A apresentação fica para a futura navegação entre universos e módulos.

**P4. Tradução entre id exibido e sujeito.** A interface continua a usar os ids exibidos (A4-D10). Uma função pura monta, para o módulo ativo, o mapa id exibido ↔ sujeito:
- módulo com `legacyId` (o M01): a partir do `legacy-ids.json`, já presente no pacote;
- módulo sem `legacyId`: o id exibido já é o sujeito (mesma regra do adaptador), então o mapa é a identidade.

O adaptador e a fotografia não mudam.

**P5. Store com a mesma forma para a interface.**
- `NavState.progress` continua `Record<id exibido, Mastery>`, mas passa a ser a visão do módulo ativo, derivada de `entries`.
- A ação `mastery` grava em `entries`, na chave `sujeito@módulo`.
- `Chrome`, `DetailPanel` e o grafo não mudam.
- O link `#id` não muda.
- Só os registros de `entries` do módulo ativo entram na visão. Chaves sem correspondência ficam em `unmapped` e não aparecem no contador (Q2).

**P6. Independência de domínio.** O código do progresso não cita namespace, universo nem módulo. `m01` só aparece em testes e na configuração que já existe (`registry.ts`). Os testes de contexto usam módulos fictícios montados nos próprios testes, sem criar um segundo módulo real e sem tocar no catálogo.

**P7. Onde fica o código.** Funções puras em TypeScript num diretório novo, `src/progress/`:
- chaves;
- leitura que não quebra;
- validação do envelope;
- migração e sincronização;
- tradução de ids;
- resumo global.

Sem React e sem dependência nova. Ficam testáveis pelo mesmo caminho do carregador (`node --test`, com `--experimental-strip-types` no Node 22). Uma camada fina de armazenamento faz as gravações (P8), e o `store.tsx` só chama essas funções.

## 3. Migração v1 → v2

**P8. Gravação segura contra interrupções.** Na carga do app, antes do primeiro render, nesta ordem:

1. **Preservar o original.** Se `backup-v1` não existe e a v1 existe, gravar `backup-v1` com o texto literal da v1. Ler de volta e conferir. Se a gravação falhar, parar: nada mais é gravado nesta carga.
2. **Calcular em memória** o novo envelope, a partir da v1, da v2 atual e do mapa. A função é pura: o mesmo estado de entrada dá o mesmo envelope.
3. **Validar** o envelope antes de gravar:
   - forma e tipos;
   - chaves `sujeito@módulo` válidas e de um módulo conhecido;
   - valores `learning` ou `mastered`;
   - listas de preservação sem itens perdidos em relação ao envelope anterior.

   Se a validação falhar, nada é gravado; o problema é registrado e o app segue com a última v2 válida, ou em memória.
4. **Gravar a v2** com `state: "written"`. Ler de volta e conferir que o texto é igual.
5. **Registrar a conclusão:** gravar de novo com `state: "complete"` e conferir.

Interrupção ou falha em qualquer passo:
- a v1 e o `backup-v1` continuam intactos;
- na próxima carga, uma v2 ausente ou em `state: "written"` faz a migração recomeçar do passo 2;
- como o cálculo é puro, o resultado da nova tentativa é o mesmo.

Armazenamento cheio ou indisponível: o app abre e funciona em memória, como hoje, e tenta de novo na próxima carga.

**P9. Conversão de cada chave da v1** (primeira migração e sincronizações):
- chave no mapa e valor `learning` ou `mastered`: vai para `entries`, com o valor copiado;
- valor `new`: é igual a "sem registro"; fica no relatório e o valor bruto vai para `unmapped` com o motivo "valor new";
- chave fora do mapa ou valor inválido: vai para `unmapped`, com o valor original e o motivo;
- duas chaves no mesmo sujeito (fusão futura; hoje o mapa é um para um): fica o mais avançado (`mastered` > `learning`), e o valor descartado vai para `conflicts`, com as duas chaves.

**P10. Alterações na v1 depois da migração.**
- **Como identificar:** a cada carga, o texto atual da v1 é comparado com `sync.v1Raw`.
  - **Igual:** nada a fazer. É o caso normal e é o que torna a migração idempotente.
  - **Diferente:** alguém gravou na v1 com um build antigo depois da última sincronização.
- **Como incorporar** (Q3): para cada sujeito, compara-se em três vias. A ausência de registro conta como `new`.
  - `base`: valor em `sync.base` (a v1 convertida na última sincronização);
  - `v1`: valor da v1 atual, convertido;
  - `v2`: valor atual em `entries`.

| Caso | Ação | Registro |
| --- | --- | --- |
| `v1 = base` | Nada: a v1 não mudou nesse sujeito | — |
| `v1 ≠ base` e `v2 = base` | Aplica `v1` em `entries`: só a v1 mudou | `incorporated`, com o valor anterior da v2 (`base`) |
| `v1 ≠ base` e `v2 = v1` | Nada: as duas mudaram para o mesmo valor | — |
| `v1 ≠ base`, `v2 ≠ base` e `v2 ≠ v1` | **Conflito: mantém `v2`** | `conflicts`, com `base`, o valor da v1, o valor da v2, a chave v1 e a data |

Depois de processar todos os sujeitos, `sync.v1Raw` e `sync.base` passam a ser os da v1 atual. Se a carga se repetir sem nova mudança na v1, não há incorporação nem conflito novo, e nada é duplicado.

Se a v1 atual não puder ser lida (JSON inválido, `null` ou outro tipo), **não** é tratada como "todas as chaves removidas":
- `entries` não muda;
- o texto vai para `quarantine`;
- `sync` não muda.

Uma chave sem correspondência que muda de valor ganha um item novo em `unmapped`; o anterior é mantido.

**P11. A v1 nunca é gravada pelo app novo (Q4).** A v2 é a fonte de escrita. A v1 fica preservada para compatibilidade com builds antigos e para recuperação. Consequência aceita: um build antigo não vê o que foi marcado na v2.

**P12. Recuperação de conflitos e incorporações.** Cada item de `conflicts` e de `incorporated` guarda os valores das duas versões, então qualquer decisão pode ser desfeita à mão. Na A3.5 não há tela para isso, porque a interface não muda. A recuperação é por inspeção do `localStorage` (seção 6), e uma tela fica para etapa futura.

## 4. Dados antigos, incompletos, inválidos ou corrompidos

**P13.** Princípio: nada é descartado sem registro, nada é apagado e nada impede o app de abrir.

| Situação | v2 | Interface | Outros armazenamentos |
| --- | --- | --- | --- |
| v1 ausente | Criada vazia, com `sync.v1Raw: null` | Sem progresso | Sem `backup-v1`. A v1 não é criada (hoje o app grava `{}`) |
| v1 válida | Migrada (P8, P9) | Igual à de hoje | v1 intacta; `backup-v1` com o original |
| Chave fora do mapa | Em `unmapped`, com o valor bruto | **Não contada** (Q2) | v1 intacta |
| Valor desconhecido (`"dominado"`) | Em `unmapped`, com o valor bruto e o motivo | Sem status, como hoje | v1 intacta |
| Valor `new` | Fora de `entries`; valor bruto em `unmapped` | Novo, como hoje | v1 intacta |
| JSON inválido, `null`, array, número ou outro tipo | `entries` vazio na primeira migração; o texto bruto inteiro em `quarantine`; `sync.v1Raw` com esse texto e `sync.base` vazio | O app abre sem progresso | **v1 intacta** (hoje é apagada ou quebra o app); `backup-v1` com o texto bruto |
| v2 que não pode ser lida ou validada | O texto vai para `nexlabs.progress.v2.corrupt.<data ISO>`; a v2 é recalculada a partir da v1 e do `backup-v1` | Abre normalmente | v1 intacta |
| Armazenamento indisponível ou cheio | Segue em memória; nova tentativa na próxima carga | Abre normalmente | Nada é apagado |

**Interface:** a única mudança visível em relação ao build atual é que chaves sem correspondência deixam de ser contadas (Q2). O app passa a abrir nos casos em que hoje quebra.

**Limite de recuperação:** se uma v2 corrompida tiver progresso que só existia nela, ele é preservado só no texto bruto da chave `corrupt`, e não volta automaticamente para `entries`.

## 5. Garantias contra perda

- O texto original da v1 fica em dois lugares: na própria v1, que o app novo nunca grava, e no `backup-v1`, gravado uma vez.
- Todo valor que não pode entrar em `entries` fica em `unmapped`, `quarantine`, `conflicts`, `incorporated` ou numa chave `corrupt`, com o original.
- Em todos os casos o app abre.

## 6. Retorno e recuperação

**P14:**
- **Retorno do código:** voltar ao ponto de restauração `a8cc54f` da `main`. O build antigo lê a v1 intacta.
- **Refazer a migração:** apagar só `nexlabs.progress.v2`. A próxima carga migra de novo a partir da v1, sem tocar no `backup-v1`.
- **Recuperar um valor:** os originais ficam em `backup-v1`, `unmapped`, `quarantine`, `conflicts`, `incorporated` e nas chaves `corrupt`, legíveis nas ferramentas de desenvolvedor do navegador.
- **Pontos de restauração Git:** um por subtarefa aprovada, como na A3.4.

## 7. Fora do escopo

- Criar um segundo módulo real.
- Exibir o resumo global (Q1) ou uma tela de conflitos (P12).
- Sincronizar várias abas, exportar ou importar progresso, guardar progresso num servidor.
- Alterar dados do catálogo, a fotografia, o adaptador ou o carregador.
- Executar migração em dados reais de alguém fora dos testes.

## 8. Matriz de riscos

| Risco | Prob. | Impacto | Controle | Recuperação |
| --- | --- | --- | --- | --- |
| Perder o progresso de quem já usa o app | Baixa | Alto | v1 nunca gravada (P11); `backup-v1` (P8); testes das 95 chaves e dos casos inválidos | v1 e `backup-v1`; refazer a migração (P14) |
| Interrupção no meio da migração | Média | Alto | Ordem segura e estado `written`/`complete` (P8); teste de falha em cada passo | Nova tentativa automática |
| App não abrir por dado inválido | Média hoje, baixa com P13 | Alto | Leitura que não quebra; testes com `null`, array, número, JSON inválido e v2 corrompida | Chave `corrupt`; refazer a migração |
| Sobrescrever mudanças em conflito | Baixa | Alto | Comparação em três vias; conflito mantém a v2 e registra a v1 (P10) | `conflicts` e `incorporated` |
| Migração duplicada ou divergente | Baixa | Médio | Comparação com `sync.v1Raw`; cálculo puro; teste de idempotência por igualdade de texto | Apagar a v2 |
| Progresso de um módulo valer em outro | Baixa | Alto | Chave `sujeito@módulo`; teste com dois módulos fictícios | — |
| Mudança visual ou de comportamento | Baixa | Médio | Store com a mesma forma (P5); 20 interações e 17 cenas; equivalência com v1 pré-gravada | Ponto de restauração |
| Dependência da AWS no modelo | Baixa | Médio | Busca por `aws` e `m01` em `src/progress/`; teste com namespace fictício | — |
| Armazenamento cheio pelas cópias | Baixa | Baixo | O progresso do M01 tem no máximo 95 chaves; as listas só crescem quando a v1 muda | Abre em memória |
| Pacote maior | Certa, pequena | Baixo | Medir como no C8 da A3.4 | — |
| Várias abas sobrescrevendo | Média | Baixo | Igual a hoje; registrado como limitação | — |

## 9. Critérios de aceitação

| # | Critério | Como provar |
| --- | --- | --- |
| R1 | As 95 chaves viram `sujeito@m01` corretas por classe, com valor idêntico | Teste com v1 de exemplo nas 95 chaves e uma desconhecida (teste aprovado na A3) |
| R2 | Chave sem correspondência, valor inválido e valor `new` ficam em `unmapped`, com o original e o motivo | Teste |
| R3 | A v1 nunca é gravada | O texto da v1 é idêntico antes e depois, nos testes e no navegador; nenhuma chamada grava em `nexlabs.progress.v1` |
| R4 | Idempotência | Duas cargas seguidas com as mesmas entradas produzem o mesmo texto em todas as chaves `nexlabs.progress.v2*` |
| R5 | Interrupção | Falha simulada em cada passo de P8: nada se perde, e a nova tentativa chega ao mesmo envelope |
| R6 | Gravação validada | Um envelope inválido não é gravado; a última v2 válida continua |
| R7 | Dados corrompidos | `null`, array, número, JSON inválido e v2 corrompida não quebram, não apagam e ficam preservados em formato bruto |
| R8 | Mudanças na v1 depois da migração | Os quatro casos da tabela de P10, com registro em `incorporated` e `conflicts` e sem sobrescrever a v2 em conflito |
| R9 | Rastreabilidade | Cada conflito e cada incorporação guardam a chave v1, os valores das duas versões, a base e a data; nenhum item das listas de preservação é removido |
| R10 | Contexto por módulo | Com dois módulos fictícios, a mesma entidade tem estados independentes; o tópico local existe só no seu módulo |
| R11 | Resumo global | Distribuição por módulo, só entidades, `new` para módulo não estudado, nunca só o mais avançado; não exibido na interface |
| R12 | Independência de domínio | `src/progress/` sem `aws` e sem `m01`; teste com namespace fictício |
| R13 | Interface igual | Interações 20/20 (inclui a I14); 17 cenas ≤ 0,05% contra o publicado e contra `a8cc54f`, na mesma máquina |
| R14 | Equivalência com v1 pré-gravada | Mesma v1 no build `a8cc54f` e no novo: mesmo contador, mesmos status no painel e nos nós. Única diferença permitida: chaves sem correspondência não contadas (Q2). Nos casos em que o build antigo quebra ou apaga, o novo abre e preserva |
| R15 | Áreas protegidas | Sem diferença em `knowledge/`, na fotografia, no adaptador e no carregador; `npm test`, `validate`, `tsc` e OpenSpec `--strict` sem falhas, nos Nodes 24 e 22 |
| R16 | Build | Reproduzível (4 builds); tamanho medido e registrado |

## 10. Decisões do Israel (2026-12-11)

| # | Decisão |
| --- | --- |
| Q1 | Criar e testar a função de resumo global derivado, **sem exibi-lo na interface** nesta etapa. A apresentação fica para a futura navegação entre universos e módulos |
| Q2 | Chaves que não correspondam a itens válidos **deixam de ser contadas** no progresso visível e ficam preservadas em `unmapped`, sem excluir os dados originais |
| Q3 | Permitida a incorporação das alterações feitas na v1 enquanto alguém usou um build antigo. **Política de conflito exigida:** se o mesmo registro mudou na v1 e na v2, nada é sobrescrito ou descartado em silêncio; mantém-se a v2 e registram-se o conflito e os dados da v1 para recuperação (P10, P12) |
| Q4 | O app novo **não grava na v1**. A v2 é a fonte de escrita; a v1 fica preservada para compatibilidade e recuperação (P11) |

Requisitos acrescentados pelo Israel na mesma data:
- **segurança contra interrupções** (P8);
- **preservação de dados corrompidos em formato bruto** (P13);
- **identificação e incorporação de alterações na v1, com conflitos rastreáveis e recuperáveis** (P10, P12).

## 11. Subtarefas OpenSpec

A 5.1 continua como tarefa-mãe e só fecha depois da 5.1-av.

| Tarefa | Conteúdo | Pré-condição |
| --- | --- | --- |
| 5.0 | Avaliação formal desta especificação: P1–P15 e R1–R16 | — |
| 5.1a | `src/progress/` puro e testes R1–R12, **sem ligar ao app** | 5.0 aprovada e autorização específica |
| 5.1b | Ligar ao `store.tsx` (P5) e à camada de armazenamento (P8); testes no navegador R13 e R14 | 5.1a aprovada |
| 5.1c | Verificação completa R1–R16, documentação e relatório | 5.1b aprovada |
| 5.1-av | Avaliação formal da A3.5 | 5.1c aprovada |
| 5.2 | Integração na `main` | Autorização separada |

**Delta de spec:** nova capacidade `progresso` (`specs/progresso/spec.md`), com os requisitos desta especificação. A spec `m01-referencia-visual` não muda: o cenário "Progresso persistido" continua válido.

**P15.** Ao fim da A3.5 a mudança A3 fica completa e pode ser arquivada no OpenSpec, por decisão separada.
