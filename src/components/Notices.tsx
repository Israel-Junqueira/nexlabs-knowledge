import { X } from 'lucide-react'
import { useNav } from '../state/store'

/**
 * Avisos do progresso v2 (A3.5, P23, R20). Um cartão por tipo, na ordem da P23, com o texto aprovado, sem bloquear a
 * navegação: só os cartões recebem cliques. Fechar usa as identidades visíveis do tipo (Dec-16).
 * Lugar e estilo: proposta da 5.1b, sujeita à aprovação do Israel (P23, "Lugar e estilo"). Sem aviso, não renderiza nada.
 */
export function Notices() {
  const { state, dispatch } = useNav()
  if (state.notices.length === 0) return null
  return (
    <section className="notices" aria-label="Avisos do progresso">
      {state.notices.map((n) => (
        <div key={n.type} className="notice" role="status" data-notice={n.type}>
          <p>{n.text}</p>
          <button className="icon-btn" aria-label="Fechar aviso" onClick={() => dispatch({ type: 'dismissNotice', noticeType: n.type, ids: n.ids })}>
            <X size={16} />
          </button>
        </div>
      ))}
    </section>
  )
}
