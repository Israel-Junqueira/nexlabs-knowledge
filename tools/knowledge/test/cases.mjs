// Casos de teste sobre a fixture base (test/fixtures/base).
// mutations: cada caso quebra uma regra e TEM QUE ser recusado com o código esperado.
// nonBlocking: cada caso é legítimo e TEM QUE passar sem erro e sem pendência.
// pendingCases: cada caso TEM QUE gerar pendência de decisão, sem erro.

const M = 'modules/d01-cozinha-teste'
const FORNO = 'entities/demo-cozinha/demo-forno.json'
const LENHA = 'entities/demo-cozinha/demo-forno-a-lenha.json'
const FERM_C = 'entities/demo-fundamentos/concept-fermentacao.json'
const CLAIMS = 'claims/demo.json'
const LEDGER = 'ids-ledger.json'
const CAT = 'relations/catalog.json'
const EVO = 'demo:forno-eletrico>evolved-from>demo:forno-a-lenha'
const D = '2026-11-26'
const issue = (id, type) => ({ op: 'push', file: LEDGER, path: ['issued'], value: { id, type, issuedOn: D } })
const claim = (id) => ['claims', { id }]
const LEVAIN_DISPLAY = ['appearances', { entity: 'concept:levain' }, 'display']

export const mutations = [
  // Contratos (JSON Schema)
  { name: 'id com maiúsculas', expect: 'SCHEMA', ops: [{ op: 'set', file: FORNO, path: ['id'], value: 'Demo:Forno' }] },
  { name: 'sketch sem mentionedIn', expect: 'SCHEMA', ops: [{ op: 'delete', file: 'entities/_sketches/concept-levain.json', path: ['mentionedIn'] }] },
  { name: 'entidade active sem resumo', expect: 'SCHEMA', ops: [{ op: 'delete', file: FORNO, path: ['summary'] }] },
  { name: 'presença fora dos valores aprovados', expect: 'SCHEMA', ops: [{ op: 'set', file: FORNO, path: ['presence'], value: 'esboco' }] },
  { name: 'validação fora dos valores aprovados', expect: 'SCHEMA', ops: [{ op: 'set', file: FORNO, path: ['validation'], value: 'revisado' }] },
  { name: 'qualidade de evidência fora dos valores aprovados', expect: 'SCHEMA', ops: [{ op: 'set', file: CLAIMS, path: [...claim('claim:demo-forno-temperatura'), 'evidence', 0, 'quality'], value: 'documentado' }] },
  { name: 'campo desconhecido na entidade', expect: 'SCHEMA', ops: [{ op: 'set', file: FORNO, path: ['nota'], value: 'x' }] },
  { name: 'JSON inválido', expect: 'JSON_PARSE', ops: [{ op: 'addFile', file: 'sources.json', value: { __parseError: 'Unexpected token' } }] },
  { name: 'arquivo fora da estrutura', expect: 'UNKNOWN_FILE', ops: [{ op: 'addFile', file: 'outros/notas.json', value: {} }] },

  // Identificadores (D7)
  { name: 'tópico com o mesmo id de uma estrutura', expect: 'ID_DUPLICATE', ops: [{ op: 'set', file: `${M}/topics.json`, path: ['topics', 0, 'id'], value: 'd01/g-tecnicas' }] },
  {
    name: 'segundo módulo com a mesma chave',
    expect: 'MODULE_KEY_DUPLICATE',
    ops: [
      { op: 'addFile', file: 'modules/d01-outro/module.json', value: { id: 'nx:module/d01-outro', key: 'd01', universe: 'nx:universe/demo-cozinha', title: 'Outro', tagline: 'Outro', root: 'd01/raiz2', area: { id: 'demo', label: 'D', icon: 'info' }, structure: [{ id: 'd01/raiz2', kind: 'root', label: 'R', icon: 'info', summary: 'R', order: 0 }] } },
    ],
  },
  { name: 'id local reutilizado depois de aposentado', expect: 'ID_RETIRED_REUSED', ops: [{ op: 'push', file: LEDGER, path: ['retired'], value: { id: 'd01/dica-preaquecer', type: 'local', retiredOn: D, reason: 'teste' } }] },
  { name: 'chave de módulo reutilizada depois de aposentada', expect: 'ID_RETIRED_REUSED', ops: [{ op: 'push', file: LEDGER, path: ['retired'], value: { id: 'd01', type: 'module-key', retiredOn: D, reason: 'teste' } }] },
  { name: 'entidade aposentada voltando a existir', expect: 'ID_RETIRED_REUSED', ops: [{ op: 'addFile', file: 'entities/demo-cozinha/demo-forno-de-barro.json', value: { id: 'demo:forno-de-barro', kind: 'technology', name: 'Forno de barro', presence: 'active', validation: 'proposed', primaryUniverse: 'nx:universe/demo-cozinha', summary: 'x', icon: 'power' } }] },
  { name: 'afirmação fora do registro de ids', expect: 'ID_NOT_IN_LEDGER', ops: [{ op: 'delete', file: LEDGER, path: ['issued', { id: 'claim:demo-forno-temperatura' }] }] },
  { name: 'id emitido que sumiu sem ser aposentado', expect: 'ID_REMOVED_WITHOUT_RETIREMENT', ops: [issue('demo:batedeira', 'entity')] },
  { name: 'id registrado com outro tipo', expect: 'LEDGER_TYPE_MISMATCH', ops: [{ op: 'set', file: LEDGER, path: ['issued', { id: 'd01/root' }, 'type'], value: 'entity' }] },
  { name: 'id emitido duas vezes no registro', expect: 'LEDGER_DUPLICATE', ops: [issue('demo:forno', 'entity')] },
  { name: 'aposentado sem ter sido emitido', expect: 'RETIRED_NOT_ISSUED', ops: [{ op: 'push', file: LEDGER, path: ['retired'], value: { id: 'demo:nunca', type: 'entity', retiredOn: D, reason: 'teste' } }] },
  { name: 'deprecatedIds sem aposentadoria correspondente', expect: 'DEPRECATED_NOT_RETIRED', ops: [{ op: 'set', file: FORNO, path: ['deprecatedIds'], value: ['demo:forno-antigo'] }] },
  { name: 'id local sem o prefixo do módulo', expect: 'LOCAL_ID_PREFIX', ops: [{ op: 'set', file: `${M}/topics.json`, path: ['topics', 0, 'id'], value: 'd02/dica-preaquecer' }] },

  // Namespaces (D4)
  { name: 'entidade usando o namespace nx', expect: 'ENTITY_NAMESPACE_NOT_ALLOWED', ops: [{ op: 'addFile', file: 'entities/demo-cozinha/nx-panela.json', value: { id: 'nx:panela', kind: 'technology', name: 'Panela', presence: 'active', validation: 'proposed', primaryUniverse: 'nx:universe/demo-cozinha', summary: 'x', icon: 'info' } }, issue('nx:panela', 'entity')] },
  { name: 'namespace não declarado', expect: 'NAMESPACE_UNKNOWN', ops: [{ op: 'addFile', file: 'entities/demo-cozinha/azure-vm.json', value: { id: 'azure:vm', kind: 'service', name: 'Máquina virtual', presence: 'active', validation: 'proposed', primaryUniverse: 'nx:universe/demo-cozinha', summary: 'x', icon: 'info' } }, issue('azure:vm', 'entity')] },
  { name: 'tipo nx não declarado', expect: 'NX_TYPE_UNKNOWN', ops: [{ op: 'set', file: 'vocab/namespaces.json', path: ['namespaces', { id: 'nx' }, 'types'], value: ['module', 'trail', 'lab'] }] },
  { name: 'tipo de entidade fora do vocabulário', expect: 'KIND_UNKNOWN', ops: [{ op: 'set', file: FORNO, path: ['kind'], value: 'eletrodomestico' }] },
  { name: 'tipo de fonte fora do vocabulário', expect: 'SOURCE_KIND_UNKNOWN', ops: [{ op: 'set', file: 'sources.json', path: ['sources', 0, 'kind'], value: 'blog' }] },

  // Localização dos arquivos
  { name: 'entidade na pasta de outro universo', expect: 'ENTITY_LOCATION', ops: [{ op: 'set', file: FORNO, path: ['primaryUniverse'], value: 'nx:universe/demo-fundamentos' }] },
  { name: 'nome de arquivo diferente do id', expect: 'ENTITY_FILENAME', ops: [{ op: 'set', file: FORNO, path: ['id'], value: 'demo:forninho' }, issue('demo:forninho', 'entity')] },

  // Referências
  { name: 'universo inexistente', expect: 'REF_MISSING', ops: [{ op: 'set', file: FORNO, path: ['primaryUniverse'], value: 'nx:universe/inexistente' }] },
  { name: 'fonte inexistente numa evidência', expect: 'REF_MISSING', ops: [{ op: 'set', file: CLAIMS, path: [...claim('claim:demo-forno-temperatura'), 'evidence', 0, 'source'], value: 'src:sumiu' }] },
  { name: 'aparição de entidade que não existe', expect: 'REF_MISSING', ops: [{ op: 'push', file: `${M}/appearances.json`, path: ['appearances'], value: { entity: 'demo:batedeira', role: 'support', parent: 'demo:forno', order: 9, display: { nodeKind: 'detail' } } }] },

  // Estrutura do módulo
  {
    name: 'tópico de outro módulo apontando para id local do d01',
    expect: 'LOCAL_REF_FOREIGN',
    ops: [
      { op: 'addFile', file: 'modules/d02-teste/module.json', value: { id: 'nx:module/d02-teste', key: 'd02', universe: 'nx:universe/demo-cozinha', title: 'D02', tagline: 'D02', root: 'd02/root', area: { id: 'demo', label: 'D', icon: 'info' }, structure: [{ id: 'd02/root', kind: 'root', label: 'R', icon: 'info', summary: 'R', order: 0 }] } },
      { op: 'addFile', file: 'modules/d02-teste/topics.json', value: { module: 'd02', topics: [{ id: 'd02/emprestado', parent: 'd01/dica-preaquecer', label: 'X', summary: 'X', icon: 'info', order: 1, nodeKind: 'detail' }] } },
      issue('nx:module/d02-teste', 'module'), issue('d02', 'module-key'), issue('d02/root', 'local'), issue('d02/emprestado', 'local'),
    ],
  },
  { name: 'duas raízes', expect: 'HIERARCHY_ROOT', ops: [{ op: 'push', file: `${M}/module.json`, path: ['structure'], value: { id: 'd01/root2', kind: 'root', label: 'R2', icon: 'info', summary: 'R2', order: 0 } }, issue('d01/root2', 'local')] },
  { name: 'ciclo na hierarquia', expect: 'HIERARCHY_CYCLE', ops: [{ op: 'set', file: `${M}/module.json`, path: ['structure', { id: 'd01/g-equipamentos' }, 'parent'], value: 'd01/dica-preaquecer' }] },
  { name: 'pai que não está no módulo', expect: 'PARENT_MISSING', ops: [{ op: 'set', file: `${M}/topics.json`, path: ['topics', 0, 'parent'], value: 'demo:ponto-de-fumaca' }] },
  { name: 'irmãos com a mesma ordem', expect: 'ORDER_DUPLICATE', ops: [{ op: 'set', file: `${M}/appearances.json`, path: ['appearances', { entity: 'demo:forno-eletrico' }, 'order'], value: 1 }] },
  { name: 'grupo que não é grupo', expect: 'GROUP_INVALID', ops: [{ op: 'set', file: `${M}/appearances.json`, path: ['appearances', { entity: 'demo:forno' }, 'group'], value: 'd01/root' }] },
  { name: 'entidade aparecendo duas vezes no módulo', expect: 'APPEARANCE_DUPLICATE', ops: [{ op: 'push', file: `${M}/appearances.json`, path: ['appearances'], value: { entity: 'demo:forno', role: 'support', parent: 'd01/g-tecnicas', order: 7, display: { nodeKind: 'detail' } } }] },
  { name: 'arquivo do módulo com outra chave', expect: 'MODULE_MISMATCH', ops: [{ op: 'set', file: `${M}/topics.json`, path: ['module'], value: 'd09' }] },
  { name: 'arquivo de módulo sem module.json', expect: 'MODULE_MISSING', ops: [{ op: 'addFile', file: 'modules/d03-orfao/topics.json', value: { module: 'd03', topics: [] } }] },
  { name: 'pasta do módulo diferente do id', expect: 'MODULE_LOCATION', ops: [{ op: 'set', file: `${M}/module.json`, path: ['id'], value: 'nx:module/d01-outra-pasta' }, issue('nx:module/d01-outra-pasta', 'module'), { op: 'push', file: LEDGER, path: ['retired'], value: { id: 'nx:module/d01-cozinha-teste', type: 'module', retiredOn: D, reason: 'teste' } }] },

  // Conteúdo e sketch
  { name: 'sketch com conteúdo de ensino', expect: 'SKETCH_HAS_CONTENT', ops: [{ op: 'addFile', file: `${M}/content/concept-levain.json`, value: { module: 'd01', subject: 'concept:levain', validation: 'proposed', essence: 'x' } }] },
  // Aparição de sketch (tarefa 3.8): display.icon e display.summary obrigatórios na própria aparição
  { name: 'aparição de sketch sem display.icon', expect: 'SKETCH_APPEARANCE_DISPLAY_MISSING', ops: [{ op: 'delete', file: `${M}/appearances.json`, path: [...LEVAIN_DISPLAY, 'icon'] }] },
  { name: 'aparição de sketch sem display.summary', expect: 'SKETCH_APPEARANCE_DISPLAY_MISSING', ops: [{ op: 'delete', file: `${M}/appearances.json`, path: [...LEVAIN_DISPLAY, 'summary'] }] },
  { name: 'aparição de sketch sem display.icon e sem display.summary', expect: 'SKETCH_APPEARANCE_DISPLAY_MISSING', ops: [{ op: 'delete', file: `${M}/appearances.json`, path: [...LEVAIN_DISPLAY, 'icon'] }, { op: 'delete', file: `${M}/appearances.json`, path: [...LEVAIN_DISPLAY, 'summary'] }] },
  // nulo e vazio já são recusados pelo contrato (fase de schema, que interrompe antes das regras semânticas)
  { name: 'aparição de sketch com display.icon nulo (contrato)', expect: 'SCHEMA', ops: [{ op: 'set', file: `${M}/appearances.json`, path: [...LEVAIN_DISPLAY, 'icon'], value: null }] },
  { name: 'aparição de sketch com display.summary vazio (contrato)', expect: 'SCHEMA', ops: [{ op: 'set', file: `${M}/appearances.json`, path: [...LEVAIN_DISPLAY, 'summary'], value: '' }] },
  { name: 'aparição de sketch com display.summary só com espaços', expect: 'SKETCH_APPEARANCE_DISPLAY_MISSING', ops: [{ op: 'set', file: `${M}/appearances.json`, path: [...LEVAIN_DISPLAY, 'summary'], value: '   ' }] },
  {
    name: 'sketch com ícone e resumo só na entidade, não na aparição',
    expect: 'SKETCH_APPEARANCE_DISPLAY_MISSING',
    ops: [
      { op: 'set', file: 'entities/_sketches/concept-levain.json', path: ['icon'], value: 'info' },
      { op: 'set', file: 'entities/_sketches/concept-levain.json', path: ['summary'], value: 'Fermento natural.' },
      { op: 'delete', file: `${M}/appearances.json`, path: [...LEVAIN_DISPLAY, 'icon'] },
      { op: 'delete', file: `${M}/appearances.json`, path: [...LEVAIN_DISPLAY, 'summary'] },
    ],
  },
  { name: 'dois conteúdos para o mesmo assunto', expect: 'CONTENT_DUPLICATE', ops: [{ op: 'addFile', file: `${M}/content/demo-forno-2.json`, value: { module: 'd01', subject: 'demo:forno', validation: 'proposed', essence: 'x' } }] },
  { name: 'conteúdo de algo fora do módulo', expect: 'CONTENT_SUBJECT_MISSING', ops: [{ op: 'addFile', file: `${M}/content/demo-ponto.json`, value: { module: 'd01', subject: 'demo:ponto-de-fumaca', validation: 'proposed', essence: 'x' } }] },
  { name: 'conteúdo citando afirmação sobre outro assunto', expect: 'CLAIM_SUBJECT_MISMATCH', ops: [{ op: 'push', file: `${M}/content/demo-pao-frances.json`, path: ['claims'], value: 'claim:demo-forno-temperatura' }] },
  { name: 'ícone que o app não tem', expect: 'ICON_UNKNOWN', ops: [{ op: 'set', file: FORNO, path: ['icon'], value: 'nao-existe' }] },
  { name: 'diagrama que o app não tem', expect: 'DIAGRAM_UNKNOWN', ops: [{ op: 'set', file: `${M}/content/demo-forno.json`, path: ['diagram'], value: 'nao-existe' }] },

  // Atributos com prefixo
  { name: 'atributo não declarado', expect: 'ATTRIBUTE_UNKNOWN', ops: [{ op: 'set', file: FORNO, path: ['attributes', 'demo.cor'], value: 'preto' }] },
  { name: 'atributo com tipo errado', expect: 'ATTRIBUTE_TYPE', ops: [{ op: 'set', file: FORNO, path: ['attributes', 'demo.temperatura-maxima'], value: '300' }] },
  { name: 'atributo fora do enum', expect: 'ATTRIBUTE_TYPE', ops: [{ op: 'set', file: FORNO, path: ['attributes', 'demo.tipo'], value: 'utensilio' }] },
  { name: 'atributo de namespace sem vocabulário', expect: 'ATTRIBUTE_NAMESPACE_UNKNOWN', ops: [{ op: 'set', file: FORNO, path: ['attributes', 'gcp.tier'], value: 'x' }] },
  { name: 'afirmação sobre atributo inexistente', expect: 'CLAIM_ATTRIBUTE_MISSING', ops: [{ op: 'set', file: CLAIMS, path: [...claim('claim:demo-forno-temperatura'), 'subject', 'field'], value: 'demo.tipo-inexistente' }] },

  // Relações
  { name: 'verbo fora do vocabulário', expect: 'VERB_UNKNOWN', ops: [{ op: 'set', file: CAT, path: ['relations', 0], value: { id: 'demo:forno-a-lenha>inspired-by>concept:fermentacao', source: 'demo:forno-a-lenha', target: 'concept:fermentacao', verb: 'inspired-by', label: 'x', explain: 'x', validation: 'proposed' } }] },
  { name: 'id de relação não determinístico', expect: 'RELATION_ID_MISMATCH', ops: [{ op: 'set', file: CAT, path: ['relations', 0, 'id'], value: 'demo:forno-a-lenha>uses>demo:forno' }] },
  { name: 'relação do catálogo com ponta local', expect: 'RELATION_ENDPOINT_NOT_ENTITY', ops: [{ op: 'push', file: CAT, path: ['relations'], value: { id: 'demo:forno>uses>d01/dica-preaquecer', source: 'demo:forno', target: 'd01/dica-preaquecer', verb: 'uses', label: 'x', explain: 'x', validation: 'proposed' } }] },
  { name: 'relação local com ponta fora do módulo', expect: 'RELATION_ENDPOINT_NOT_IN_MODULE', ops: [{ op: 'push', file: `${M}/relations.json`, path: ['relations'], value: { id: 'demo:forno>contrast>demo:ponto-de-fumaca', source: 'demo:forno', target: 'demo:ponto-de-fumaca', verb: 'contrast', label: 'x', explain: 'x', validation: 'proposed' } }] },

  // Evidências (D8) e validação (D9)
  { name: 'laboratório sem as condições testadas', expect: 'LAB_EVIDENCE_WITHOUT_CONDITIONS', ops: [{ op: 'delete', file: CLAIMS, path: [...claim('claim:demo-pao-tempo-de-forno'), 'evidence', 0, 'conditions'] }] },
  { name: 'validated só com evidência secondary', expect: 'VALIDATED_WITHOUT_STRONG_EVIDENCE', ops: [{ op: 'set', file: CLAIMS, path: [...claim('claim:demo-fermentacao-definicao'), 'validation'], value: 'validated' }] },
  { name: 'validated com evidência official que contradiz (sem apoio forte)', expect: 'VALIDATED_WITHOUT_STRONG_EVIDENCE', ops: [{ op: 'set', file: CLAIMS, path: [...claim('claim:demo-forno-temperatura'), 'evidence', 0, 'stance'], value: 'contradicts' }] },
  { name: 'validated com contradição não resolvida', expect: 'VALIDATED_WITH_UNRESOLVED_CONTRADICTION', ops: [{ op: 'delete', file: CLAIMS, path: [...claim('claim:demo-pao-tempo-de-forno'), 'evidence', 2, 'resolution'] }] },
  { name: 'resolução em evidência que apoia', expect: 'SCHEMA', ops: [{ op: 'set', file: CLAIMS, path: [...claim('claim:demo-pao-tempo-de-forno'), 'evidence', 1, 'resolution'], value: { resolvedOn: D, note: 'x' } }] },
  { name: 'entidade validated sem afirmações', expect: 'VALIDATED_WITHOUT_CLAIMS', ops: [{ op: 'set', file: LENHA, path: ['validation'], value: 'validated' }] },
  { name: 'conteúdo validated sem afirmações', expect: 'VALIDATED_WITHOUT_CLAIMS', ops: [{ op: 'set', file: `${M}/content/demo-forno.json`, path: ['validation'], value: 'validated' }] },
  { name: 'relação validated sem afirmações', expect: 'VALIDATED_WITHOUT_CLAIMS', ops: [{ op: 'set', file: CAT, path: ['relations', 0, 'validation'], value: 'validated' }] },
  { name: 'entidade validated com afirmação ainda proposed', expect: 'VALIDATED_WITH_UNVALIDATED_CLAIM', ops: [{ op: 'set', file: FERM_C, path: ['validation'], value: 'validated' }] },
  { name: 'evolved-from sem linhagem declarada', expect: 'EVOLVED_FROM_WITHOUT_LINEAGE_CLAIM', ops: [{ op: 'delete', file: CLAIMS, path: [...claim('claim:demo-forno-eletrico-linhagem'), 'lineage'] }] },
  { name: 'evolved-from com afirmação de linhagem só proposed', expect: 'EVOLVED_FROM_WITHOUT_LINEAGE_CLAIM', ops: [{ op: 'set', file: CLAIMS, path: [...claim('claim:demo-forno-eletrico-linhagem'), 'validation'], value: 'proposed' }, { op: 'set', file: CAT, path: ['relations', 1, 'validation'], value: 'proposed' }] },
  { name: 'evolved-from sustentado só por laboratório', expect: 'LINEAGE_EVIDENCE_INSUFFICIENT', ops: [{ op: 'set', file: CLAIMS, path: [...claim('claim:demo-forno-eletrico-linhagem'), 'evidence', 0], value: { source: 'src:demo-lab-pao', locator: 'passo 1', quality: 'primary', stance: 'supports', accessedOn: D, conditions: 'teste' } }] },
  { name: 'evolved-from sustentado por artigo primary que não é registro histórico', expect: 'LINEAGE_EVIDENCE_INSUFFICIENT', ops: [{ op: 'set', file: CLAIMS, path: [...claim('claim:demo-forno-eletrico-linhagem'), 'evidence', 0, 'source'], value: 'src:demo-artigo-pesquisa' }] },
  { name: 'linhagem invertida', expect: 'LINEAGE_MISMATCH', ops: [{ op: 'set', file: CLAIMS, path: [...claim('claim:demo-forno-eletrico-linhagem'), 'lineage'], value: { descendant: 'demo:forno-a-lenha', ancestor: 'demo:forno-eletrico' } }] },
  { name: 'linhagem em afirmação que não é sobre evolved-from', expect: 'LINEAGE_ON_NON_EVOLVED', ops: [{ op: 'set', file: CLAIMS, path: [...claim('claim:demo-forno-temperatura'), 'lineage'], value: { descendant: 'demo:forno', ancestor: 'demo:forno-a-lenha' } }] },

  // E1: tipo visual do nó e id legado do módulo
  // Contrato do adaptador (Missão 134.1): nodeKind em toda aparição e tópico, e area em todo módulo
  { name: 'aparição sem nodeKind', expect: 'SCHEMA', ops: [{ op: 'delete', file: `${M}/appearances.json`, path: ['appearances', { entity: 'demo:forno' }, 'display', 'nodeKind'] }] },
  { name: 'aparição sem display', expect: 'SCHEMA', ops: [{ op: 'delete', file: `${M}/appearances.json`, path: ['appearances', { entity: 'demo:forno' }, 'display'] }] },
  { name: 'tópico sem nodeKind', expect: 'SCHEMA', ops: [{ op: 'delete', file: `${M}/topics.json`, path: ['topics', 0, 'nodeKind'] }] },
  { name: 'módulo sem area', expect: 'SCHEMA', ops: [{ op: 'delete', file: `${M}/module.json`, path: ['area'] }] },
  { name: 'nodeKind com valor de estrutura (root)', expect: 'SCHEMA', ops: [{ op: 'set', file: `${M}/appearances.json`, path: ['appearances', { entity: 'demo:forno' }, 'display', 'nodeKind'], value: 'root' }] },
  { name: 'nodeKind com valor de estrutura (group) em tópico', expect: 'SCHEMA', ops: [{ op: 'set', file: `${M}/topics.json`, path: ['topics', 0, 'nodeKind'], value: 'group' }] },
  { name: 'módulo com legacyId e aparição sem nodeKind', expect: 'SCHEMA', ops: [{ op: 'set', file: `${M}/module.json`, path: ['legacyId'], value: 'cozinha-antiga' }, { op: 'delete', file: `${M}/appearances.json`, path: ['appearances', { entity: 'demo:forno' }, 'display'] }] },
  { name: 'módulo com legacyId e tópico sem nodeKind', expect: 'SCHEMA', ops: [{ op: 'set', file: `${M}/module.json`, path: ['legacyId'], value: 'cozinha-antiga' }, { op: 'delete', file: `${M}/topics.json`, path: ['topics', 0, 'nodeKind'] }] },
  { name: 'legacyId fora do formato', expect: 'SCHEMA', ops: [{ op: 'set', file: `${M}/module.json`, path: ['legacyId'], value: 'Cozinha Antiga' }] },

  // E9a: arestas exibidas pelo módulo
  { name: 'aresta ref para relação que não existe', expect: 'REF_MISSING', ops: [{ op: 'push', file: `${M}/relations.json`, path: ['relations'], value: { ref: 'demo:forno>uses>demo:pao-frances' } }] },
  { name: 'aresta ref com ponta fora do módulo', expect: 'RELATION_ENDPOINT_NOT_IN_MODULE', ops: [{ op: 'push', file: `${M}/relations.json`, path: ['relations'], value: { ref: 'demo:forno-a-lenha>uses>concept:fermentacao' } }] },
  { name: 'mesma aresta ref exibida duas vezes', expect: 'ID_DUPLICATE', ops: [{ op: 'push', file: `${M}/relations.json`, path: ['relations'], value: { ref: EVO } }] },
  { name: 'aresta ref com campos extras', expect: 'SCHEMA', ops: [{ op: 'set', file: `${M}/relations.json`, path: ['relations', 0], value: { ref: EVO, label: 'outro rótulo' } }] },
  { name: 'represents para relação que não existe', expect: 'REF_MISSING', ops: [{ op: 'set', file: `${M}/relations.json`, path: ['relations', 2, 'represents'], value: ['demo:forno>uses>demo:pao-frances'] }] },
  { name: 'represents apontando para id local', expect: 'SCHEMA', ops: [{ op: 'set', file: `${M}/relations.json`, path: ['relations', 2, 'represents'], value: ['d01'] }] },
  { name: 'aresta com pendência visual marcada como validated', expect: 'PRESENTATION_ISSUE_VALIDATED', ops: [{ op: 'set', file: `${M}/relations.json`, path: ['relations', 2, 'validation'], value: 'validated' }] },
  { name: 'aresta local validated sem afirmações próprias (represents não valida)', expect: 'VALIDATED_WITHOUT_CLAIMS', ops: [{ op: 'delete', file: `${M}/relations.json`, path: ['relations', 2, 'presentationIssue'] }, { op: 'set', file: `${M}/relations.json`, path: ['relations', 2, 'validation'], value: 'validated' }] },

  // E9b: relatedEntities
  { name: 'relatedEntities para entidade inexistente', expect: 'REF_MISSING', ops: [{ op: 'set', file: `${M}/topics.json`, path: ['topics', 0, 'relatedEntities'], value: ['demo:batedeira'] }] },
  { name: 'relatedEntities com id local', expect: 'SCHEMA', ops: [{ op: 'set', file: `${M}/topics.json`, path: ['topics', 0, 'relatedEntities'], value: ['d01/root'] }] },
  { name: 'relatedEntities vazio', expect: 'SCHEMA', ops: [{ op: 'set', file: `${M}/topics.json`, path: ['topics', 0, 'relatedEntities'], value: [] }] },

  // E9c: verbos novos
  { name: 'serves-as fora do vocabulário', expect: 'VERB_UNKNOWN', ops: [{ op: 'delete', file: 'vocab/relation-verbs.json', path: ['verbs', { id: 'serves-as' }] }] },
  { name: 'points-to fora do vocabulário', expect: 'VERB_UNKNOWN', ops: [{ op: 'delete', file: 'vocab/relation-verbs.json', path: ['verbs', { id: 'points-to' }] }] },

  // Mapa de chaves antigas
  { name: 'chave antiga sem entrada no mapa', expect: 'LEGACY_UNCOVERED', ops: [{ op: 'delete', file: `${M}/legacy-ids.json`, path: ['entries', { legacyKey: 'pao' }] }] },
  { name: 'mapa com quantidade diferente da exigida', expect: 'LEGACY_COUNT', ops: [{ op: 'set', file: `${M}/module.json`, path: ['legacyExpectedCount'], value: 95 }] },
  { name: 'chave antiga repetida no mapa', expect: 'LEGACY_DUPLICATE', ops: [{ op: 'push', file: `${M}/legacy-ids.json`, path: ['entries'], value: { legacyKey: 'pao', class: 'entity', target: 'demo:forno' } }] },
  { name: 'mapa com classe errada', expect: 'LEGACY_CLASS_MISMATCH', ops: [{ op: 'set', file: `${M}/legacy-ids.json`, path: ['entries', { legacyKey: 'dica-preaquecer' }, 'class'], value: 'structure' }] },
  { name: 'mapa apontando para algo fora do módulo', expect: 'LEGACY_TARGET_MISSING', ops: [{ op: 'set', file: `${M}/legacy-ids.json`, path: ['entries', { legacyKey: 'pao' }, 'target'], value: 'demo:ponto-de-fumaca' }] },

  // Duplicação (bloqueia só o inequívoco)
  { name: 'duas entidades indistinguíveis na tela', expect: 'DISPLAY_INDISTINGUISHABLE', ops: [{ op: 'addFile', file: 'entities/demo-cozinha/demo-fermentacao-lenta.json', value: { id: 'demo:fermentacao-lenta', kind: 'feature', name: 'Fermentação', qualifier: 'função do Forno Demo', presence: 'active', validation: 'proposed', primaryUniverse: 'nx:universe/demo-cozinha', summary: 'x', icon: 'pulse' } }, issue('demo:fermentacao-lenta', 'entity')] },
  { name: 'decisão same com as duas entidades ainda existindo', expect: 'HOMONYM_DECIDED_SAME_NOT_MERGED', ops: [{ op: 'set', file: 'decisions/homonyms.json', path: ['decisions', 0, 'decision'], value: 'same' }] },
  { name: 'decisão sobre entidade que não existe', expect: 'REF_MISSING', ops: [{ op: 'push', file: 'decisions/homonyms.json', path: ['decisions'], value: { pair: ['demo:forno', 'demo:nunca-existiu'], decision: 'distinct', reason: 'x', decidedOn: D } }] },
  { name: 'mesmo par decidido duas vezes', expect: 'DECISION_DUPLICATE', ops: [{ op: 'push', file: 'decisions/homonyms.json', path: ['decisions'], value: { pair: ['demo:fermentacao', 'concept:fermentacao'], decision: 'distinct', reason: 'x', decidedOn: D } }] },
]

const newEntity = (id, name, extra = {}) => [
  { op: 'addFile', file: `entities/demo-cozinha/${id.replace(':', '-')}.json`, value: { id, kind: 'concept', name, presence: 'active', validation: 'proposed', primaryUniverse: 'nx:universe/demo-cozinha', summary: 'x', icon: 'info', ...extra } },
  issue(id, 'entity'),
]
const decide = (a, b) => ({ op: 'push', file: 'decisions/homonyms.json', path: ['decisions'], value: { pair: [a, b], decision: 'distinct', reason: 'teste', decidedOn: D } })

export const nonBlocking = [
  { name: 'fixture base (homônimos e sigla PF já decididos)', ops: [] },
  { name: 'mesmo nome em namespaces diferentes, com decisão', ops: [...newEntity('concept:forno', 'Forno'), decide('concept:forno', 'demo:forno')] },
  { name: 'mesmo nome no mesmo namespace, com qualificadores diferentes e decisão', ops: [...newEntity('demo:fermentacao-lenta', 'Fermentação', { qualifier: 'técnica de panificação' }), decide('demo:fermentacao-lenta', 'demo:fermentacao'), decide('demo:fermentacao-lenta', 'concept:fermentacao')] },
  { name: 'sigla compartilhada por três entidades, com decisões', ops: [...newEntity('demo:panela-de-ferro', 'Panela de ferro', { acronyms: ['PF'] }), decide('demo:panela-de-ferro', 'demo:pao-frances'), decide('demo:panela-de-ferro', 'demo:ponto-de-fumaca')] },
  { name: 'artigo como secondary (o tipo não fixa a qualidade)', ops: [{ op: 'set', file: CLAIMS, path: [...claim('claim:demo-ponto-fumaca-faixa'), 'evidence', 0, 'quality'], value: 'secondary' }] },
  { name: 'documentação do fornecedor marcada como insufficient para uma afirmação', ops: [{ op: 'push', file: CLAIMS, path: [...claim('claim:demo-ponto-fumaca-faixa'), 'evidence'], value: { source: 'src:demo-manual-forno', locator: 'seção 9', quality: 'insufficient', stance: 'supports', accessedOn: D } }] },
  { name: 'evidência contrária pendente em afirmação proposed', ops: [{ op: 'push', file: CLAIMS, path: [...claim('claim:demo-ponto-fumaca-faixa'), 'evidence'], value: { source: 'src:demo-artigo-sintese', locator: 'p. 2', quality: 'secondary', stance: 'contradicts', accessedOn: D } }] },
  { name: 'relação do catálogo validated representada por aresta local proposed (represents não propaga)', ops: [] },
  { name: 'relatedEntities apontando para sketch', ops: [{ op: 'set', file: `${M}/topics.json`, path: ['topics', 0, 'relatedEntities'], value: ['concept:levain'] }] },
  { name: 'módulo com legacyId e nodeKind em todas as aparições e tópicos', ops: [{ op: 'set', file: `${M}/module.json`, path: ['legacyId'], value: 'cozinha-antiga' }] },
  { name: 'evolved-from sustentado por documentação official', ops: [{ op: 'set', file: CLAIMS, path: [...claim('claim:demo-forno-eletrico-linhagem'), 'evidence', 0], value: { source: 'src:demo-manual-forno', locator: 'histórico', quality: 'official', stance: 'supports', accessedOn: D } }] },
]

export const pendingCases = [
  { name: 'mesmo nome em namespaces diferentes, sem decisão', ops: [{ op: 'delete', file: 'decisions/homonyms.json', path: ['decisions', 0] }] },
  { name: 'sigla compartilhada, sem decisão', ops: [{ op: 'delete', file: 'decisions/homonyms.json', path: ['decisions', 1] }] },
  { name: 'diferença de plural (Forno × Fornos)', ops: [...newEntity('demo:fornos', 'Fornos')] },
  { name: 'alias igual ao nome de outra entidade', ops: [...newEntity('concept:massa-madre', 'Massa madre', { aliases: ['Ponto de fumaça'] })] },
  { name: 'prefixo AWS/Amazon e acento não escondem a semelhança', ops: [...newEntity('concept:pao-frances-classico', 'Amazon Pão Frances')] },
]
