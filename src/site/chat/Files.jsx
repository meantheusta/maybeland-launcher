import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { fileSize } from '../lib/format'
import { useSession } from '../lib/state'
import { StarIcon, useGifFavorites } from './gifFavs'
import { Icon } from '../ui/kit'

const visual = (a) => a.type === 'image' || a.type === 'gif'

/** Files of a message: pictures and GIFs in a grid, video and audio players, the rest as cards. */
function GifStar({ gif }) {
  const { isFav, toggle } = useGifFavorites()
  const on = isFav(gif)
  return (
    <button
      type="button"
      className={on ? 'cfile-star is-on' : 'cfile-star'}
      onClick={(event) => {
        event.stopPropagation()
        toggle({ url: gif.url, preview: gif.preview, width: gif.width, height: gif.height, title: gif.name })
      }}
      onPointerDown={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.stopPropagation()}
      aria-label={on ? 'Убрать из избранного' : 'В избранное'}
      aria-pressed={on}
      title={on ? 'Убрать из избранного' : 'В избранное'}
    >
      <StarIcon filled={on} size={15} />
    </button>
  )
}

export function MessageFiles({ items }) {
  const [view, setView] = useState(-1)
  const { user } = useSession() || {}
  const canFav = Boolean(user?.approved)
  if (!items?.length) return null
  const pictures = items.filter(visual)
  const rest = items.filter((a) => !visual(a))
  return (
    <div className="cfiles">
      {pictures.length ? (
        <div className={`cfiles-grid n${Math.min(pictures.length, 4)}`}>
          {pictures.map((a, i) => (
            <div key={a.url} className={a.type === 'gif' ? 'cfile-cell is-gif' : 'cfile-cell'}>
              <button type="button" className={a.type === 'gif' ? 'cfile-pic is-gif' : 'cfile-pic'} onClick={() => setView(i)} aria-label={a.name || 'Открыть картинку'}>
                <img
                  src={a.url}
                  alt={a.name || ''}
                  loading="lazy"
                  width={a.width || undefined}
                  height={a.height || undefined}
                  style={a.width && a.height ? { aspectRatio: `${a.width} / ${a.height}` } : undefined}
                />
                {a.type === 'gif' ? <span className="cfile-gif">GIF</span> : null}
              </button>
              {a.type === 'gif' && canFav ? <GifStar gif={a} /> : null}
            </div>
          ))}
        </div>
      ) : null}
      {rest.map((a) =>
        a.type === 'video' ? (
          <video key={a.url} className="cfile-video" src={a.url} controls preload="metadata" />
        ) : a.type === 'audio' ? (
          <div key={a.url} className="cfile-audio">
            <span className="cfile-name">{a.name}</span>
            <audio src={a.url} controls preload="none" />
          </div>
        ) : (
          <a key={a.url} className="cfile-card" href={a.url} download={a.name || true}>
            <span className="cfile-ext">{(/\.([a-z0-9]+)$/i.exec(a.name || a.url)?.[1] || 'файл').slice(0, 5)}</span>
            <span className="cfile-meta">
              <b>{a.name || 'Файл'}</b>
              {a.size ? <small>{fileSize(a.size)}</small> : null}
            </span>
            <Icon name="download" size={16} />
          </a>
        ),
      )}
      {view >= 0 ? <Viewer items={pictures} index={view} onIndex={setView} onClose={() => setView(-1)} /> : null}
    </div>
  )
}

/** Full-screen viewer with arrows, Esc and a download link. */
export function Viewer({ items, index, onIndex, onClose }) {
  const item = items[index]
  const step = useCallback((d) => onIndex((i) => (i + d + items.length) % items.length), [items.length, onIndex])
  useEffect(() => {
    const key = (event) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'ArrowRight') step(1)
      if (event.key === 'ArrowLeft') step(-1)
    }
    document.addEventListener('keydown', key)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', key)
      document.body.style.overflow = prev
    }
  }, [onClose, step])
  if (!item) return null
  return createPortal(
    <div className="cview" role="dialog" aria-modal="true" aria-label={item.name || 'Картинка'} onClick={(event) => event.target === event.currentTarget && onClose()}>
      <img src={item.url} alt={item.name || ''} />
      <div className="cview-bar">
        <span>{items.length > 1 ? `${index + 1} / ${items.length}` : item.name || ''}</span>
        {item.type !== 'gif' ? (
          <a className="btn sm quiet" href={item.url} download={item.name || true}>
            Скачать
          </a>
        ) : null}
        <button type="button" className="btn sm quiet" onClick={onClose} aria-label="Закрыть">
          <Icon name="x" size={14} />
        </button>
      </div>
      {items.length > 1 ? (
        <>
          <button type="button" className="cview-nav is-prev" onClick={() => step(-1)} aria-label="Предыдущая">‹</button>
          <button type="button" className="cview-nav is-next" onClick={() => step(1)} aria-label="Следующая">›</button>
        </>
      ) : null}
    </div>,
    document.body,
  )
}
