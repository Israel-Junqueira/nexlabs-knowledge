import { copyNoticeId } from './backup.ts'
import { identity } from './items.ts'
import { canonical } from './json.ts'
import type { Session } from './session.ts'
import type { JsonObject, NoticeType } from './types.ts'

/** Ordem da P23. */
export const NOTICE_ORDER: readonly NoticeType[] = [
  'falha-leitura-storage',
  'falha-gravacao-v2',
  'versao-futura',
  'limite-sequencia',
  'dados-ilegiveis',
  'remocoes-retidas',
  'remocoes-retidas-mapas',
  'reducoes-retidas',
  'falha-copia-v1',
  'falha-preservacao-v1',
]

/** Textos da P23 (Dec-2, Dec-3, Dec-6, Dec-9, Dec-26, Dec-31, Dec-36, Dec-39, Dec-42, Dec-46, Dec-61). */
export const TEXTS = {
  'falha-leitura-storage':
    'Não foi possível acessar o armazenamento de progresso deste navegador, por isso não é possível confirmar o que está salvo. As alterações feitas a partir de agora não serão salvas. Recarregue a página mais tarde para tentar de novo.',
  'falha-gravacao-v2':
    'Não foi possível salvar o progresso neste navegador. As alterações desta sessão continuam visíveis, mas podem não estar disponíveis ao recarregar a página.',
  'versao-futura':
    'O progresso salvo neste navegador foi criado por uma versão mais nova do app. Ele foi mantido sem alteração, e as mudanças feitas nesta versão não serão salvas.',
  'limite-sequencia':
    'Este navegador atingiu o limite de registros do progresso. Por isso, algumas diferenças em relação ao progresso anterior não foram registradas nem aplicadas, e o progresso atual foi mantido.',
  'dados-ilegiveis':
    'Encontramos dados de progresso que não puderam ser lidos. O conteúdo original foi preservado no armazenamento do navegador, mas parte do progresso pode não aparecer na tela.',
  'remocoes-retidas':
    'Algumas alterações de progresso não puderam ser aplicadas com segurança. Por isso, os itens afetados continuam com o status anterior. Se algum item deveria estar como Novo, altere seu status novamente nesta versão.',
  'remocoes-retidas-neutro':
    'Algumas diferenças em relação ao progresso anterior não puderam ser aplicadas com segurança. Por isso, os itens afetados continuam com o status que tinham. Se algum deles deveria estar como Novo, altere o status nesta versão.',
  'remocoes-retidas-mapas':
    'Esta versão do app associa parte do progresso anterior de outra forma. Para não alterar nada sem segurança, os itens afetados continuam com o status que tinham. Se algum deles deveria estar diferente, altere o status nesta versão.',
  'reducoes-retidas':
    'Algumas reduções de status vindas do progresso anterior não foram aplicadas, porque não foi possível compará-las com segurança. Os itens afetados continuam com o status atual. Se algum deles deveria ter um status menor, altere o status nesta versão.',
  'falha-copia-v1':
    'Não foi possível criar a cópia de segurança do progresso anterior. Os dados originais continuam guardados sem alteração, e uma nova tentativa será feita na próxima abertura.',
  'falha-copia-v1-sem-chave':
    'Não foi possível criar uma nova cópia de segurança do progresso anterior. Os dados originais e as cópias já existentes continuam guardados sem alteração, e não há espaço disponível para uma nova tentativa automática nesta situação.',
  'falha-preservacao-v1':
    'Não foi possível guardar uma cópia do progresso anterior que não pôde ser registrado. A tentativa não alterou os dados originais, mas eles poderão deixar de estar disponíveis se forem modificados antes da próxima tentativa. Uma nova tentativa será feita na próxima abertura.',
} as const

export interface VisibleNotice {
  type: NoticeType
  text: string
  /** Identidades visíveis do tipo (P19); para os tipos só em memória, `{"type":"<tipo>"}`. */
  ids: string[]
}

/** Avisos visíveis, na ordem da P23, a partir do envelope e do estado da sessão (R25, N10). */
export function visibleNotices(s: Session): VisibleNotice[] {
  const out: VisibleNotice[] = []
  const mem = (type: NoticeType, on: boolean) => {
    if (on && !s.closedTypes.has(type)) out.push({ type, text: TEXTS[type as keyof typeof TEXTS], ids: [canonical({ type })] })
  }
  if (s.mode === 'future') {
    mem('versao-futura', true)
    return out
  }
  const env = s.env
  const dismissed = new Set(Array.isArray(env.dismissedNotices) ? (env.dismissedNotices as string[]) : [])
  const notices = Array.isArray(env.notices) ? (env.notices as JsonObject[]) : []
  const open = (type: string) => notices.filter((n) => n.type === type).map((n) => identity('notices', n)).filter((id) => !dismissed.has(id))

  mem('falha-leitura-storage', s.mode === 'read-fail' && s.readFailNotice)
  mem('falha-gravacao-v2', s.mode !== 'read-fail' && s.writeFailed)
  mem('limite-sequencia', s.limitNotice)

  const illegible = [...open('dados-ilegiveis'), ...s.memIllegible.filter((i) => !s.closedIds.has(i) && !dismissed.has(i))]
  if (illegible.length) out.push({ type: 'dados-ilegiveis', text: TEXTS['dados-ilegiveis'], ids: [...new Set(illegible)] })

  const held = open('remocoes-retidas')
  if (held.length) {
    const seqs = new Set(held.map((id) => JSON.parse(id).seq as number))
    const causes = ((env.heldRemovals as JsonObject[]) ?? []).filter((h) => seqs.has(h.seq as number) && h.cause !== 'mapas').map((h) => h.cause)
    const text = causes.some((c) => c === 'indeterminada') ? TEXTS['remocoes-retidas-neutro'] : TEXTS['remocoes-retidas']
    out.push({ type: 'remocoes-retidas', text, ids: held })
  }
  const maps = open('remocoes-retidas-mapas')
  if (maps.length) out.push({ type: 'remocoes-retidas-mapas', text: TEXTS['remocoes-retidas-mapas'], ids: maps })
  const red = open('reducoes-retidas')
  if (red.length) out.push({ type: 'reducoes-retidas', text: TEXTS['reducoes-retidas'], ids: red })

  // falha-copia-v1 (P13, Dec-17, Dec-25, Dec-36, Dec-43 a Dec-45)
  const b = env.backup as JsonObject | undefined
  const raw = s.v1RawLoaded
  if (b && b.status === 'failed' && s.copyAttempted && raw !== null) {
    const id = canonical({ contentId: copyNoticeId(env, raw), reason: b.reason, type: 'falha-copia-v1' })
    const exists = notices.some((n) => n.type === 'falha-copia-v1' && identity('notices', n) === id)
    if (exists && !dismissed.has(id)) out.push({ type: 'falha-copia-v1', text: s.copyExhausted ? TEXTS['falha-copia-v1-sem-chave'] : TEXTS['falha-copia-v1'], ids: [id] })
  }
  mem('falha-preservacao-v1', s.heldNotice)
  return out.sort((a, c) => NOTICE_ORDER.indexOf(a.type) - NOTICE_ORDER.indexOf(c.type))
}
