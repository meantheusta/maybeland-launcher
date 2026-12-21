import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'

// One favourites list for the picker and for every GIF in the feed.
let favs = null
let loading = null
const listeners = new Set()
const emit = () => {
  for (const fn of listeners) fn(favs)
}

function load(force = false) {
  if (loading && !force) return loading
  loading = api
    .get('/gifs/favorites')
    .then((res) => {
      favs = res.items || []
      emit()
      return favs
    })
    .catch(() => {
      favs = favs || []
      emit()
      return favs
    })
  return loading
}

const hashUrl = (url) => {
  let h = 0x811c9dc5
  for (let i = 0; i < url.length; i += 1) {
    h ^= url.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return `u-${h.toString(16)}`
}

const same = (a, b) => (a.id && b.id && a.id === b.id) || (a.url && b.url && a.url === b.url)

export function useGifFavorites(enabled = true) {
  const [list, setList] = useState(favs)
  useEffect(() => {
    if (!enabled) return undefined
    listeners.add(setList)
    load()
    return () => listeners.delete(setList)
  }, [enabled])

  const isFav = useCallback((gif) => Boolean(list?.some((f) => same(f, gif))), [list])

  const toggle = useCallback(async (gif) => {
    const current = favs || []
    const found = current.find((f) => same(f, gif))
    try {
      if (found) {
        favs = current.filter((f) => f !== found)
        emit()
        await api.del(`/gifs/favorites/${encodeURIComponent(found.id)}`)
      } else {
        const item = { id: gif.id || hashUrl(gif.url), url: gif.url, preview: gif.preview || gif.url, width: gif.width || 0, height: gif.height || 0, title: gif.title || gif.name || '' }
        favs = [item, ...current]
        emit()
        await api.post('/gifs/favorites', { ...item, type: 'gif' })
      }
    } catch {
      load(true)
    }
  }, [])

  return { favs: list, isFav, toggle }
}

export function StarIcon({ filled, size = 16 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style={{ flex: 'none' }}>
      <path
        d="M12 2.8l2.85 5.78 6.38.93-4.62 4.5 1.09 6.35L12 17.36l-5.7 3 1.09-6.35-4.62-4.5 6.38-.93z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  )
}
