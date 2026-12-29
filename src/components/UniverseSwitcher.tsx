import { Globe, X } from 'lucide-react'
import { useEffect, useState, type CSSProperties } from 'react'
import { registry } from '../content/registry'
import { KIcon } from '../icons'
import { useModule } from '../state/module'

const STATUS: Record<string, string> = { ativo: 'ativo', 'em-formacao': 'em formação' }

/** Seletor de universo e módulo: todos os universos cadastrados; só os módulos disponibilizados abrem. */
export function UniverseSwitcher() {
  const { entry, openModule } = useModule()
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    // captura: Esc fecha só o seletor, sem voltar um nível no mapa
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setOpen(false)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open])

  return (
    <>
      <button className={`rail-btn universes-btn ${open ? 'on' : ''}`} data-tip="Universos e módulos" aria-label="Universos e módulos" onClick={() => setOpen((o) => !o)}>
        <Globe size={18} />
      </button>
      {open && (
        <div className="universes-overlay" onClick={() => setOpen(false)}>
          <div className="universes" role="dialog" aria-label="Universos e módulos" onClick={(e) => e.stopPropagation()}>
            <div className="universes-head">
              <h2>Universos e módulos</h2>
              <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Fechar seletor">
                <X size={16} />
              </button>
            </div>
            <ul>
              {registry.universes.map((u) => {
                const modules = registry.modules.filter((m) => m.universeId === u.id)
                return (
                  <li key={u.id} className="universe" data-universe={u.id} style={{ '--c': u.color } as CSSProperties}>
                    <div className="universe-title">
                      <KIcon icon={u.icon} size={18} color={u.color} />
                      <strong>{u.name}</strong>
                      <span className="universe-status">{STATUS[u.status] ?? u.status}</span>
                    </div>
                    <p>{u.description}</p>
                    {modules.map((m) => (
                      <button key={m.key} className={`universe-module ${m.key === entry.key ? 'on' : ''}`} data-module={m.key}
                        aria-current={m.key === entry.key} onClick={() => (m.key === entry.key ? setOpen(false) : openModule(m.key))}>
                        {m.module.title}
                        <span>{m.module.tagline}</span>
                      </button>
                    ))}
                    {modules.length === 0 && <em>Nenhum módulo disponível</em>}
                  </li>
                )
              })}
            </ul>
          </div>
        </div>
      )}
    </>
  )
}
