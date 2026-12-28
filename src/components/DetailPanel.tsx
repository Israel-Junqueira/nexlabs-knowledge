import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowUpRight, BookOpenCheck, CheckCircle2, ChevronRight, CircleDashed, FlaskConical, Info, Maximize2, ScanSearch, Sparkles, X,
} from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { DIAGRAMS } from '../diagrams'
import { VERB_STYLE } from '../graph/edges'
import { KIcon, isTile } from '../icons'
import { useModule } from '../state/module'
import { useNav, type Mastery } from '../state/store'
import { PANEL_W } from '../graph/KnowledgeGraph'

const KIND: Record<string, string> = { root: 'Módulo', group: 'Grupo', service: 'Tecnologia', concept: 'Conceito', detail: 'Detalhamento' }
const LEVEL: Record<string, number> = { root: 1, group: 2, service: 3, concept: 4, detail: 5 }

function Section({ letter, title, children }: { letter: string; title: string; children: ReactNode }) {
  return (
    <section className="dp-section">
      <h3>
        <span className="dp-letter">{letter}</span>
        {title}
      </h3>
      {children}
    </section>
  )
}

export function DetailPanel() {
  const { state, dispatch } = useNav()
  const { activeModule, index } = useModule()
  const id = state.selected
  const k = id ? index.byId.get(id) : undefined
  const c = id ? activeModule.content[id] : undefined
  const g = id ? index.groupOf.get(id) : undefined
  const color = g?.color ?? '#7DD3FC'

  const kids = id ? (index.children.get(id) ?? []).map((x) => index.byId.get(x)!) : []
  const rels = id ? index.relationsOf(id) : []
  const links = rels.filter((r) => r.verb !== 'contrast')
  const contrasts = rels.filter((r) => r.verb === 'contrast')
  const diagram = c?.diagram ? DIAGRAMS[c.diagram] : undefined
  const mastery: Mastery = (id && state.progress[id]) || 'new'

  return (
    <AnimatePresence>
      {k && (
        <motion.aside
          key="panel"
          className="detail-panel"
          style={{ width: PANEL_W, '--c': color } as CSSProperties}
          initial={{ x: PANEL_W + 20, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: PANEL_W + 20, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 30 }}
          aria-label={`Detalhes de ${k.label}`}
        >
          <motion.div key={k.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="dp-scroll">
            {/* Cabeçalho */}
            <header className="dp-head">
              <div className={`dp-icon ${isTile(k.icon) ? 'tile' : ''}`}>
                <KIcon icon={k.icon} size={isTile(k.icon) ? 56 : 30} color={color} />
              </div>
              <div className="dp-head-text">
                <div className="dp-chips">
                  <span className="chip" style={{ color }}>{KIND[k.kind]}</span>
                  <span className="chip muted">Nível {LEVEL[k.kind]}</span>
                  {k.lab && (
                    <span className={`chip lab ${k.lab}`}>
                      <FlaskConical size={11} /> {k.lab === 'done' ? 'Lab realizado' : 'Estudado'}
                    </span>
                  )}
                </div>
                <h2>{k.label}</h2>
                {g && k.kind !== 'group' && <div className="dp-group">{g.label}</div>}
              </div>
              <button className="icon-btn" onClick={() => dispatch({ type: 'select', id: null })} aria-label="Fechar painel">
                <X size={16} />
              </button>
            </header>

            {/* Status de revisão */}
            <div className="mastery" role="radiogroup" aria-label="Status de revisão">
              {(
                [
                  ['new', 'Novo', CircleDashed],
                  ['learning', 'Estudando', BookOpenCheck],
                  ['mastered', 'Dominado', CheckCircle2],
                ] as const
              ).map(([v, label, Icon]) => (
                <button key={v} role="radio" aria-checked={mastery === v} className={`mastery-opt ${v} ${mastery === v ? 'on' : ''}`}
                  onClick={() => dispatch({ type: 'mastery', id: k.id, value: v })}>
                  <Icon size={13} /> {label}
                </button>
              ))}
            </div>

            {/* A. Essência */}
            <p className="dp-essence">{c?.essence ?? k.summary}</p>

            {c?.depthNote && (
              <div className="note depth">
                <ScanSearch size={15} />
                <div>
                  <strong>Precisa de aprofundamento</strong>
                  <span>{c.depthNote}</span>
                </div>
              </div>
            )}

            {/* B. Finalidade */}
            {c?.purpose && (
              <Section letter="B" title="Para que serve">
                <div className="purpose">
                  {c.purpose.map((p) => (
                    <div key={p.text} className="purpose-item">
                      <KIcon icon={p.icon} size={18} color={color} />
                      <span>{p.text}</span>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* C. Funcionamento */}
            {(diagram || c?.steps) && (
              <Section letter="C" title="Como funciona">
                {diagram && c?.diagram && (
                  <button className="diagram-card" onClick={() => dispatch({ type: 'diagram', key: c.diagram! })} aria-label={`Ampliar diagrama ${diagram.title}`}>
                    <div className="diagram-title">
                      {diagram.title}
                      <Maximize2 size={13} />
                    </div>
                    <diagram.C />
                  </button>
                )}
                {c?.steps && (
                  <ol className="steps">
                    {c.steps.map((s, i) => (
                      <li key={s}>
                        <span className="step-n">{i + 1}</span>
                        <span>{s}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </Section>
            )}

            {c?.table && (
              <div className="kv">
                {c.table.map((r) => (
                  <div key={r.key} className="kv-row">
                    {r.icon && <KIcon icon={r.icon} size={18} color={color} />}
                    <code>{r.key}</code>
                    <span>{r.value}</span>
                  </div>
                ))}
              </div>
            )}

            {/* D. Componentes */}
            {kids.length > 0 && (
              <Section letter="D" title={k.kind === 'group' || k.kind === 'root' ? 'O que tem aqui' : 'Componentes'}>
                <div className="kid-grid">
                  {kids.map((x) => (
                    <button key={x.id} className="kid" onClick={() => dispatch({ type: 'select', id: x.id })}>
                      <KIcon icon={x.icon} size={isTile(x.icon) ? 22 : 16} color={index.groupOf.get(x.id)?.color ?? color} />
                      <span>{x.label}</span>
                      {x.needsDepth && <span className="mini-depth" title="Precisa de aprofundamento">!</span>}
                      <ChevronRight size={13} className="kid-arrow" />
                    </button>
                  ))}
                </div>
              </Section>
            )}

            {/* E. Casos de uso */}
            {c?.useCases && (
              <Section letter="E" title="Quando usar">
                <div className="usecases">
                  {c.useCases.map((u) => (
                    <div key={u.text} className="usecase">
                      <KIcon icon={u.icon} size={20} color={color} />
                      <span>{u.text}</span>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* F. Relações */}
            {links.length > 0 && (
              <Section letter="F" title="Conexões">
                <div className="rels">
                  {links.map((r) => {
                    const other = index.byId.get(r.source === k.id ? r.target : r.source)!
                    const vs = VERB_STYLE[r.verb]
                    return (
                      <button key={r.id} className="rel" onClick={() => dispatch({ type: 'select', id: other.id })} title={r.explain}>
                        <span className="rel-verb" style={{ color: vs.color, borderColor: vs.color }}>
                          {r.source === k.id ? r.label : `← ${r.label}`}
                        </span>
                        <KIcon icon={other.icon} size={isTile(other.icon) ? 20 : 15} color={index.groupOf.get(other.id)?.color} />
                        <span className="rel-name">{other.label}</span>
                        <ArrowUpRight size={13} className="kid-arrow" />
                      </button>
                    )
                  })}
                </div>
              </Section>
            )}
            {contrasts.length > 0 && (
              <div className="contrasts">
                <div className="contrast-title">Não confundir com</div>
                {contrasts.map((r) => {
                  const other = index.byId.get(r.source === k.id ? r.target : r.source)!
                  return (
                    <button key={r.id} className="contrast" onClick={() => dispatch({ type: 'select', id: other.id })}>
                      <div className="contrast-pair">
                        <KIcon icon={k.icon} size={22} color={color} />
                        <span className="neq">≠</span>
                        <KIcon icon={other.icon} size={22} color={index.groupOf.get(other.id)?.color} />
                        <strong>{other.label}</strong>
                      </div>
                      <span>{r.explain}</span>
                    </button>
                  )
                })}
              </div>
            )}

            {/* G. Na prática */}
            {c?.practice && (
              <Section letter="G" title="Na prática">
                <div className={`practice ${c.practice.status}`}>
                  <div className="practice-head">
                    <FlaskConical size={15} />
                    <strong>{c.practice.title}</strong>
                    <span className="practice-status">{c.practice.status === 'done' ? 'Realizado' : 'Estudado / discutido'}</span>
                  </div>
                  <ul>
                    {c.practice.items.map((i) => (
                      <li key={i}>
                        {c.practice!.status === 'done' ? <CheckCircle2 size={13} /> : <CircleDashed size={13} />}
                        {i}
                      </li>
                    ))}
                  </ul>
                </div>
              </Section>
            )}

            {c?.faq && (
              <Section letter="?" title="Dúvidas esclarecidas">
                <div className="faq">
                  {c.faq.map((f) => (
                    <details key={f.q}>
                      <summary>{f.q}</summary>
                      <p>{f.a}</p>
                    </details>
                  ))}
                </div>
              </Section>
            )}

            {/* H. Revisão */}
            {c?.review && (
              <Section letter="H" title="Para lembrar na prova">
                <ul className="review">
                  {c.review.map((r) => (
                    <li key={r}>
                      <Sparkles size={13} />
                      {r}
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {c?.officialNote && (
              <div className="note official">
                <Info size={15} />
                <div>
                  <strong>{`Complemento da documentação oficial ${activeModule.area.id.toUpperCase()}`}</strong>
                  <span>{c.officialNote}</span>
                </div>
              </div>
            )}
            <div className="dp-foot" />
          </motion.div>
        </motion.aside>
      )}
    </AnimatePresence>
  )
}
