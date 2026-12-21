import { useCallback, useEffect, useRef, useState } from 'react'

/** Длительность как на плеере: 0:07, 3:25, 1:02:10. */
export function clock(ms) {
  const total = Math.max(0, Math.round((ms || 0) / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = String(total % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

/** Пики громкости 0–100 из декодированного звука браузера. */
export function peaksFromBuffer(buffer, count = 160) {
  const data = buffer.getChannelData(0)
  const out = new Array(count).fill(0)
  const step = Math.max(1, Math.floor(data.length / count))
  for (let bucket = 0; bucket < count; bucket += 1) {
    let top = 0
    const from = bucket * step
    const to = Math.min(data.length, from + step)
    for (let i = from; i < to; i += 16) {
      const value = Math.abs(data[i])
      if (value > top) top = value
    }
    out[bucket] = top
  }
  const max = Math.max(0.0001, ...out)
  return out.map((value) => Math.round((value / max) * 100))
}

/**
 * Полоса громкости. progress — доля проигранного (0–1), window — выделенный фрагмент [from, to] в долях.
 * Клик по полосе вызывает onSeek(доля).
 */
export function Wave({ peaks, progress = 0, window: frame, onSeek, tall = false, label = 'Позиция' }) {
  const box = useRef(null)
  const list = peaks?.length ? peaks : new Array(60).fill(4)
  const pick = (event) => {
    if (!onSeek || !box.current) return
    const rect = box.current.getBoundingClientRect()
    onSeek(Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)))
  }
  return (
    <div
      ref={box}
      className={`snd-wave ${tall ? 'is-tall' : ''} ${onSeek ? 'is-live' : ''}`}
      onClick={pick}
      role={onSeek ? 'slider' : undefined}
      aria-label={onSeek ? label : undefined}
      aria-valuemin={onSeek ? 0 : undefined}
      aria-valuemax={onSeek ? 100 : undefined}
      aria-valuenow={onSeek ? Math.round(progress * 100) : undefined}
      tabIndex={onSeek ? 0 : undefined}
      onKeyDown={(event) => {
        if (!onSeek) return
        if (event.key === 'ArrowRight') onSeek(Math.min(1, progress + 0.05))
        if (event.key === 'ArrowLeft') onSeek(Math.max(0, progress - 0.05))
      }}
    >
      {frame ? <span className="snd-window" style={{ left: `${frame[0] * 100}%`, width: `${Math.max(0.5, (frame[1] - frame[0]) * 100)}%` }} /> : null}
      {list.map((value, index) => {
        const at = (index + 0.5) / list.length
        const lit = progress > 0 && at <= progress
        const outside = frame && (at < frame[0] || at > frame[1])
        return <i key={index} className={`${lit ? 'on' : ''} ${outside ? 'out' : ''}`} style={{ height: `${Math.max(6, value)}%` }} />
      })}
    </div>
  )
}

/** Один плеер на страницу: новый звук останавливает предыдущий. */
export function usePlayer() {
  const audio = useRef(null)
  const [state, setState] = useState({ id: '', playing: false, time: 0, duration: 0 })

  useEffect(() => {
    const el = new Audio()
    el.preload = 'none'
    audio.current = el
    const sync = () => setState((prev) => ({ ...prev, playing: !el.paused, time: el.currentTime, duration: Number.isFinite(el.duration) ? el.duration : prev.duration }))
    const ended = () => setState((prev) => ({ ...prev, playing: false, time: 0 }))
    el.addEventListener('timeupdate', sync)
    el.addEventListener('play', sync)
    el.addEventListener('pause', sync)
    el.addEventListener('loadedmetadata', sync)
    el.addEventListener('ended', ended)
    return () => {
      el.pause()
      el.src = ''
      el.removeEventListener('timeupdate', sync)
      el.removeEventListener('play', sync)
      el.removeEventListener('pause', sync)
      el.removeEventListener('loadedmetadata', sync)
      el.removeEventListener('ended', ended)
    }
  }, [])

  const toggle = useCallback((id, url, durationMs) => {
    const el = audio.current
    if (!el) return
    if (state.id === id) {
      if (el.paused) el.play().catch(() => {})
      else el.pause()
      return
    }
    el.pause()
    el.src = url
    setState({ id, playing: false, time: 0, duration: (durationMs || 0) / 1000 })
    el.play().catch(() => {})
  }, [state.id])

  const seek = useCallback((id, url, durationMs, ratio) => {
    const el = audio.current
    if (!el) return
    const go = () => {
      const length = Number.isFinite(el.duration) && el.duration ? el.duration : (durationMs || 0) / 1000
      el.currentTime = ratio * length
      el.play().catch(() => {})
    }
    if (state.id !== id) {
      el.pause()
      el.src = url
      setState({ id, playing: false, time: 0, duration: (durationMs || 0) / 1000 })
      el.addEventListener('loadedmetadata', go, { once: true })
      el.load()
    } else go()
  }, [state.id])

  const stop = useCallback(() => {
    audio.current?.pause()
  }, [])

  const progressOf = (id, durationMs) => {
    if (state.id !== id) return 0
    const length = state.duration || (durationMs || 0) / 1000
    return length ? state.time / length : 0
  }

  return { state, toggle, seek, stop, progressOf }
}

export function PlayButton({ playing, onClick, label }) {
  return (
    <button type="button" className={`snd-play ${playing ? 'is-on' : ''}`} onClick={onClick} aria-label={playing ? 'Пауза' : label || 'Слушать'} title={playing ? 'Пауза' : label || 'Слушать'}>
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path fill="currentColor" d={playing ? 'M4 3h3v10H4zM9 3h3v10H9z' : 'M4 2h2v1h2v1h2v1h2v1h1v4h-1v1h-2v1H8v1H6v1H4z'} />
      </svg>
    </button>
  )
}
