import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api'
import { StarIcon, useGifFavorites } from './gifFavs'

const BASE = 'https://api.klipy.com/api/v1'
let configPromise = null

/** GIF settings from the site: `null` while loading, `{ enabled, key, customer }` after. */
export function useGifConfig() {
  const [config, setConfig] = useState(null)
  useEffect(() => {
    if (!configPromise) configPromise = api.get('/gifs/config').catch(() => ({ enabled: false }))
    let live = true
    configPromise.then((value) => live && setConfig(value))
    return () => {
      live = false
    }
  }, [])
  return config
}

function normalize(item) {
  const f = item?.file
  const big = f?.md?.webp || f?.md?.gif || f?.hd?.webp || f?.hd?.gif
  const small = f?.sm?.webp || f?.sm?.gif || big
  if (!big?.url) return null
  return { id: String(item.slug || item.id), url: big.url, preview: small.url, width: big.width || 0, height: big.height || 0, title: item.title || '' }
}

async function klipy(config, kind, { q = '', page = 1 }) {
  const params = new URLSearchParams({ page: String(page), per_page: '24', customer_id: config.customer, locale: 'ru', content_filter: 'medium' })
  if (kind === 'search') params.set('q', q)
  const res = await fetch(`${BASE}/${encodeURIComponent(config.key)}/gifs/${kind}?${params}`)
  if (!res.ok) throw new Error(res.status === 429 ? 'Слишком много запросов, попробуйте позже.' : 'GIF сейчас недоступны.')
  const data = await res.json()
  const box = data?.data || {}
  return { items: (box.data || []).map(normalize).filter(Boolean), more: Boolean(box.has_next) }
}

/** Panel with search, trending and favourites. `onPick(gif)` sends it. */
export function GifPanel({ config, onPick, onClose }) {
  const recentKey='ml:recent-gif:'+config.customer
  const [recent,setRecent]=useState(()=>{try{return JSON.parse(localStorage.getItem(recentKey))||[]}catch{return []}})
  const pick=gif=>{
    const next=[gif,...recent.filter(x=>x.url!==gif.url)].slice(0,30)
    setRecent(next)
    try{localStorage.setItem(recentKey,JSON.stringify(next))}catch{}
    onPick(gif)
  }
  const [tab, setTab] = useState('trending')
  const [query, setQuery] = useState('')
  const [state, setState] = useState({ items: [], page: 0, more: true, busy: false, error: '' })
  const { favs, isFav, toggle: toggleFav } = useGifFavorites()
  const [cols, setCols] = useState(3)
  const box = useRef(null)
  const grid = useRef(null)
  const field = useRef(null)
  const ask = useRef(0)

  useEffect(() => {
    if (!matchMedia('(pointer: coarse)').matches) field.current?.focus()
  }, [])

  useEffect(() => {
    const el = grid.current
    if (!el || typeof ResizeObserver !== 'function') return undefined
    const ro = new ResizeObserver(([entry]) => setCols(entry.contentRect.width >= 380 ? 3 : 2))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const fetchPage = useCallback(
    async (reset) => {
      const id = ++ask.current
      const page = reset ? 1 : state.page + 1
      setState((s) => ({ ...(reset ? { items: [], page: 0, more: true } : s), busy: true, error: '' }))
      try {
        const res = await klipy(config, query.trim() ? 'search' : 'trending', { q: query.trim(), page })
        if (id !== ask.current) return
        setState((s) => ({ items: reset ? res.items : [...s.items, ...res.items.filter((g) => !s.items.some((x) => x.id === g.id))], page, more: res.more, busy: false, error: '' }))
      } catch (error) {
        if (id === ask.current) setState((s) => ({ ...s, busy: false, error: error.message }))
      }
    },
    [config, query, state.page],
  )

  useEffect(() => {
    if (tab !== 'trending') return undefined
    const t = setTimeout(() => fetchPage(true), query ? 350 : 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, tab])

  useEffect(() => {
    const away = (event) => {
      if (!box.current?.contains(event.target) && !event.target.closest?.('.cm-gif-btn')) onClose()
    }
    const key = (event) => event.key === 'Escape' && onClose()
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', key)
    }
  }, [onClose])

  const onScroll = (event) => {
    const el = event.currentTarget
    if (tab === 'trending' && state.more && !state.busy && el.scrollHeight - el.scrollTop - el.clientHeight < 240) fetchPage(false)
  }

  const list = tab==='recent'?recent:tab === 'favorites' ? favs || [] : state.items

  // Masonry: every GIF goes to the shortest column, so the list grows downwards.
  const columns = useMemo(() => {
    const out = Array.from({ length: cols }, () => ({ h: 0, items: [] }))
    for (const gif of list) {
      const ratio = gif.width && gif.height ? gif.height / gif.width : 1
      const target = out.reduce((a, b) => (b.h < a.h ? b : a))
      target.items.push(gif)
      target.h += ratio + 0.05
    }
    return out
  }, [list, cols])

  // Keep loading while the first pages do not fill the panel.
  useEffect(() => {
    const el = grid.current
    if (!el || tab !== 'trending' || !state.more || state.busy || !state.page) return
    if (el.scrollHeight - el.clientHeight < 240) fetchPage(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.items.length, state.busy, tab, cols])

  return (
    <div className="cgif" ref={box} role="dialog" aria-label="GIF">
      <div className="cgif-top">
        <input
          ref={field}
          className="input"
          type="search"
          placeholder="Поиск KLIPY"
          aria-label="Поиск GIF"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setTab('trending')
          }}
        />
        <div className="cgif-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'trending'} onClick={() => setTab('trending')}>
            {query.trim() ? 'Найдено' : 'Тренды'}
          </button>
          {!!recent.length&&<button type="button" role="tab" aria-selected={tab==='recent'} onClick={()=>setTab('recent')}>Недавние</button>}
          <button type="button" role="tab" aria-selected={tab === 'favorites'} onClick={() => setTab('favorites')}>
            Избранное{favs?.length ? ` · ${favs.length}` : ''}
          </button>
        </div>
      </div>
      <div className="cgif-grid" ref={grid} onScroll={onScroll}>
        <div className="cgif-cols" style={{ '--cols': cols }}>
          {columns.map((column, c) => (
            <div key={c} className="cgif-col">
              {column.items.map((gif) => (
                <div key={gif.id} className="cgif-item">
                  <button type="button" className="cgif-pick" onClick={() => pick(gif)} aria-label={gif.title || 'GIF'} title={gif.title || ''}>
                    <img src={gif.preview} alt="" loading="lazy" style={{ aspectRatio: gif.width && gif.height ? `${gif.width} / ${gif.height}` : '1 / 1' }} />
                  </button>
                  <button type="button" className={isFav(gif) ? 'cgif-star is-on' : 'cgif-star'} onClick={() => toggleFav(gif)} aria-label={isFav(gif) ? 'Убрать из избранного' : 'В избранное'} aria-pressed={isFav(gif)}>
                    <StarIcon filled={isFav(gif)} size={14} />
                  </button>
                </div>
              ))}
            </div>
          ))}
        </div>
        {tab === 'favorites' && favs && !favs.length ? <p className="cgif-note">Отмечайте GIF звёздочкой — они появятся здесь.</p> : null}
        {tab === 'trending' && !state.busy && !state.error && !state.items.length && state.page > 0 ? <p className="cgif-note">Ничего не нашлось.</p> : null}
        {state.error && tab === 'trending' ? <p className="cgif-note">{state.error}</p> : null}
        {state.busy ? <p className="cgif-note">Загрузка…</p> : null}
      </div>
      <p className="cgif-credit">Powered by KLIPY</p>
    </div>
  )
}
