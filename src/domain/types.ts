/**
 * Modelo de domínio do NEXLABS KNOWLEDGE.
 * O conhecimento é um GRAFO: a hierarquia (parent) organiza a exploração,
 * e as relações (KRelation) ligam conhecimentos entre si — inclusive entre módulos.
 */

export type NodeKind = 'root' | 'group' | 'service' | 'concept' | 'detail'

/** Verbos de relação aceitos no grafo. Cada um tem estilo e legenda próprios. */
export type RelationVerb =
  | 'contains'
  | 'uses'
  | 'connects'
  | 'routes'
  | 'origin'
  | 'accelerates'
  | 'runs-in'
  | 'manages'
  | 'protects'
  | 'part-of'
  | 'alternative'
  | 'contrast'
  | 'serves-as'
  | 'points-to'
  | 'evolved-from'

export type IconKey = string

export interface KNode {
  id: string
  label: string
  kind: NodeKind
  parent?: string
  icon: IconKey
  /** Linha curta exibida no tooltip e no nó. */
  summary: string
  /** Texto mono pequeno (ex.: código de região, IP). */
  mono?: string
  /** Assunto citado no resumo mas sem explicação suficiente. */
  needsDepth?: boolean
  /** Indica experiência prática ligada ao nó. */
  lab?: LabStatus
}

export type LabStatus = 'done' | 'studied'

export interface KRelation {
  id: string
  source: string
  target: string
  verb: RelationVerb
  /** Rótulo curto exibido na linha. */
  label: string
  /** Explicação da relação (aparece ao clicar na conexão). */
  explain: string
  /** Mostra partículas de fluxo de tráfego. */
  flow?: boolean
}

export interface VisualPoint {
  icon: IconKey
  text: string
}

export interface KContent {
  /** A. Essência — uma frase. */
  essence: string
  /** B. Finalidade. */
  purpose?: VisualPoint[]
  /** C. Funcionamento — passos curtos (acompanham o diagrama). */
  steps?: string[]
  /** Diagrama técnico animado. */
  diagram?: string
  /** E. Casos de uso. */
  useCases?: VisualPoint[]
  /** G. Na prática. */
  practice?: { status: LabStatus; title: string; items: string[] }
  /** H. Revisão — pontos para a certificação. */
  review?: string[]
  /** Dúvidas esclarecidas em aula (pergunta → resposta). */
  faq?: { q: string; a: string }[]
  /** Itens em formato de tabela visual (ex.: registros DNS). */
  table?: { key: string; value: string; icon?: IconKey }[]
  /** Por que o tema foi sinalizado para aprofundamento. */
  depthNote?: string
  /** Informação complementada pela documentação oficial da AWS. */
  officialNote?: string
}

export interface KGroup {
  id: string
  label: string
  short: string
  color: string
  icon: IconKey
}

export interface KnowledgeModule {
  id: string
  /** Área do universo (ex.: AWS Cloud). */
  area: { id: string; label: string; icon: IconKey }
  title: string
  tagline: string
  rootId: string
  groups: KGroup[]
  nodes: KNode[]
  relations: KRelation[]
  content: Record<string, KContent>
}
