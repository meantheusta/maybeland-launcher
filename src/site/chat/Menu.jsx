import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export const QUICK = ['👍', '❤️', '😂', '😮', '😢', '🔥', '🎉', '👎']
export const MORE = [
  '😀', '😁', '😅', '🤣', '😊', '😍', '🥰', '😘', '😎', '🤔', '🤨', '😐', '🙄', '😏', '😴', '🤯',
  '😱', '😡', '🥺', '😭', '🤡', '💀', '👻', '🤝', '🙏', '👏', '💪', '👀', '🫡', '✅', '❌', '⚡',
  '💎', '⛏️', '🗡️', '🛡️', '🏹', '🧱', '🌲', '🔥', '💯', '🎯', '🏆', '🍕', '🍺', '☕', '🐐', '🫠',
]

/**
 * Menu of one message. On a mouse it opens at the cursor, on a phone as a sheet from the bottom.
 * `items`: [{ id, label, onSelect, danger? }]; `onReact(emoji)` draws the emoji row.
 */
export function MessageMenu({ at, onClose, items, onReact, mine = [] }) {
  const box = useRef(null)
  const [pos, setPos] = useState({ left: at.x, top: at.y })
  const [more, setMore] = useState(false)
  const sheet = at.touch || (typeof matchMedia === 'function' && matchMedia('(max-width: 640px)').matches)

  useLayoutEffect(() => {
    if (sheet || !box.current) return
    const r = box.current.getBoundingClientRect()
    const left = Math.max(8, Math.min(at.x, window.innerWidth - r.width - 8))
    const top = Math.max(8, Math.min(at.y, window.innerHeight - r.height - 8))
    setPos({ left, top })
  }, [at, sheet, more])

  useEffect(() => {
    const away = (event) => {
      if (!box.current?.contains(event.target)) onClose()
    }
    const key = (event) => event.key === 'Escape' && onClose()
    const t = setTimeout(() => document.addEventListener('pointerdown', away), 0)
    document.addEventListener('keydown', key)
    window.addEventListener('resize', onClose)
    return () => {
      clearTimeout(t)
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', key)
      window.removeEventListener('resize', onClose)
    }
  }, [onClose])

  useEffect(() => {
    box.current?.querySelector('button')?.focus({ preventScroll: true })
  }, [])

  const onKey = (event) => {
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return
    event.preventDefault()
    const list = [...box.current.querySelectorAll('.cmenu-item')]
    const i = list.indexOf(document.activeElement)
    const next = event.key === 'ArrowDown' ? (i + 1) % list.length : (i - 1 + list.length) % list.length
    list[next]?.focus()
  }

  const react = (emoji) => {
    onReact(emoji)
    onClose()
  }

  const body = (
    <div
      ref={box}
      className={sheet ? 'cmenu is-sheet' : 'cmenu'}
      style={sheet ? undefined : { left: pos.left, top: pos.top }}
      role="menu"
      aria-label="Действия с сообщением"
      onKeyDown={onKey}
      onContextMenu={(event) => event.preventDefault()}
    >
      {onReact ? (
        <div className="cmenu-react" role="group" aria-label="Реакции">
          {QUICK.map((emoji) => (
            <button key={emoji} type="button" className={mine.includes(emoji) ? 'is-on' : ''} onClick={() => react(emoji)} aria-label={`Реакция ${emoji}`}>
              {emoji}
            </button>
          ))}
          <button type="button" className="cmenu-more" aria-expanded={more} onClick={() => setMore((v) => !v)} aria-label="Другие реакции">
            {more ? '−' : '+'}
          </button>
        </div>
      ) : null}
      {more && onReact ? (
        <div className="cmenu-grid" role="group" aria-label="Все реакции">
          {MORE.map((emoji) => (
            <button key={emoji} type="button" className={mine.includes(emoji) ? 'is-on' : ''} onClick={() => react(emoji)}>
              {emoji}
            </button>
          ))}
        </div>
      ) : null}
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="menuitem"
          className={item.danger ? 'cmenu-item is-danger' : 'cmenu-item'}
          onClick={() => {
            if (!item.keep) onClose()
            item.onSelect()
          }}
        >
          {item.label}
        </button>
      ))}
    </div>
  )

  return createPortal(
    sheet ? (
      <div
        className="cmenu-scrim"
        onPointerDown={(event) => {
          event.stopPropagation()
          if (event.target === event.currentTarget) onClose()
        }}
        onClick={(event) => event.stopPropagation()}
        onContextMenu={(event) => {
          event.preventDefault()
          event.stopPropagation()
        }}
      >
        {body}
      </div>
    ) : (
      body
    ),
    document.body,
  )
}

/** Chips under a message: emoji and count, highlighted when the reader is among them. */
export function Reactions({ list, me, onToggle }) {
  if (!list?.length) return null
  return (
    <div className="creacts">
      {list.map((r) => {
        const mine = r.users.some((u) => u.toLowerCase() === String(me || '').toLowerCase())
        return (
          <button
            key={r.emoji}
            type="button"
            className={mine ? 'creact is-mine' : 'creact'}
            onClick={onToggle ? () => onToggle(r.emoji) : undefined}
            disabled={!onToggle}
            title={r.users.join(', ')}
            aria-pressed={mine}
          >
            <span>{r.emoji}</span>
            <b>{r.users.length}</b>
          </button>
        )
      })}
    </div>
  )
}

/** Opens the menu after a finger rests on the message; a move or lift cancels it. */
export function useLongPress(open, ms = 450) {
  const timer = useRef(0)
  const start = useRef(null)
  const cancel = () => {
    clearTimeout(timer.current)
    start.current = null
  }
  return {
    onPointerDown(event) {
      if (event.pointerType === 'mouse') return
      if (event.target.closest('a, button, input, textarea, video, audio')) return
      start.current = { x: event.clientX, y: event.clientY }
      timer.current = setTimeout(() => {
        navigator.vibrate?.(12)
        open({ x: start.current?.x || 0, y: start.current?.y || 0, touch: true })
        start.current = null
      }, ms)
    },
    onPointerMove(event) {
      if (start.current && Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y) > 10) cancel()
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
  }
}
