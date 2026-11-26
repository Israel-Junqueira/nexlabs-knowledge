import type { KnowledgeModule } from '../../domain/types'
import { content } from './content'
import { groups, nodes } from './nodes'
import { relations } from './relations'

export const awsGlobalInfra: KnowledgeModule = {
  id: 'aws-global-infra',
  area: { id: 'aws', label: 'AWS Cloud', icon: 'aws-cloud' },
  title: 'Infraestrutura Global',
  tagline: 'Regiões, borda, distribuição e conectividade híbrida',
  rootId: 'infra-global',
  groups,
  nodes,
  relations,
  content,
}
