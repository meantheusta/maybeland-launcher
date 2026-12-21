import { gateCaption } from '../lib/opensAt.js'
import { useLive } from '../lib/state'
import './gate.css'

export { gateCaption }

/** Перечёркивание живых данных, пока сервер закрыт. Ссылки и кнопки под лентой остаются рабочими. */
export function Gate({ closed, className = '', compact = false, caption, children }) {
  if (!closed) return children
  return (
    <div className={`gate${compact ? ' is-compact' : ''}${className ? ` ${className}` : ''}`}>
      <div className="gate-dim">{children}</div>
      <span className="gate-tape" aria-hidden="true" />
      <span className="gate-plate">{caption || 'Появится после открытия'}</span>
    </div>
  )
}

/** Состояние «сервер закрыт» из живого потока. */
export function useGate() {
  const live = useLive()
  const closed = live.open === false
  return { closed, opensAt: closed ? live.opensAt || null : null, caption: gateCaption(closed ? live.opensAt : null) }
}
