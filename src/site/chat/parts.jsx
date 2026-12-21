import { useEffect, useRef } from 'react'
import { Loading } from '../ui/kit'
import { useLive } from '../lib/state'

/** What the feed shows instead of lines: loading, load error, or nothing yet. */
export function FeedState({ status, error, onRetry, empty }) {
  if (status === 'loading') return <div className="cm-state"><Loading /></div>
  if (status === 'error') {
    return (
      <div className="cm-state" role="alert">
        <b>{error?.message || 'Не удалось загрузить'}</b>
        <button type="button" className="btn sm" onClick={onRetry}>Повторить</button>
      </div>
    )
  }
  return <div className="cm-state">{empty}</div>
}

/** Thin strip above the feed when the live stream dropped. */
export function LinkLost() {
  const { lost } = useLive()
  if (!lost) return null
  return <div className="cm-banner" role="status">Нет связи, переподключаемся…</div>
}

/** Runs `fn` again each time the live stream comes back, to fetch what was missed. */
export function useOnReconnect(fn) {
  const { lost } = useLive()
  const was = useRef(false)
  const saved = useRef(fn)
  saved.current = fn
  useEffect(() => {
    if (lost) was.current = true
    else if (was.current) {
      was.current = false
      saved.current()
    }
  }, [lost])
}

