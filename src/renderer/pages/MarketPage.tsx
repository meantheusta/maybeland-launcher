import React, { useEffect, useState } from 'react'
import { ArrowLeft, Bookmark, MessageSquare, Plus, RefreshCw, Search, Store } from 'lucide-react'
import { api, formatDateTime, headUrl, mediaUrl } from '../lib/api'

interface Listing {
  id: string
  author: string
  kind: string
  category: string
  title: string
  body?: string
  priceKind?: string
  priceAmount?: number
  priceItem?: string
  priceNote?: string
  photos?: string[]
  world?: string
  x?: number | null
  y?: number | null
  z?: number | null
  status?: string
  views?: number
  saves?: number
  savedByMe?: boolean
  createdAt?: number
}

const KIND_LABELS: Record<string, string> = {
  sell: 'Продам',
  buy: 'Куплю',
  service: 'Услуга',
  trade: 'Обмен',
}

const CAT_LABELS: Record<string, string> = {
  items: 'Предметы',
  resources: 'Ресурсы',
  builds: 'Постройки',
  services: 'Услуги',
  other: 'Другое',
}

export const MarketPage: React.FC<{
  loggedIn: boolean
  myNickname?: string | null
  onOpenLogin: () => void
  onOpenDm: (nickname: string) => void
  onOpenPlayer: (nickname: string) => void
}> = ({ loggedIn, myNickname, onOpenLogin, onOpenDm, onOpenPlayer }) => {
  const [listings, setListings] = useState<Listing[]>([])
  const [kind, setKind] = useState('all')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<Listing | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newKind, setNewKind] = useState('sell')
  const [newCat, setNewCat] = useState('other')
  const [newPriceNote, setNewPriceNote] = useState('')
  const [newBody, setNewBody] = useState('')
  const [busy, setBusy] = useState(false)

  const loadList = async () => {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams()
      if (kind !== 'all') params.set('kind', kind)
      if (query.trim()) params.set('q', query.trim())
      const qs = params.toString()
      const res = await api.get<{ listings?: Listing[] }>('/market' + (qs ? '?' + qs : ''))
      setListings(Array.isArray(res?.listings) ? res.listings : [])
    } catch (e: any) {
      setError(e?.message || 'Не удалось загрузить объявления')
    } finally {
      setLoading(false)
    }
  }

  const loadDetail = async (id: string) => {
    try {
      const res = await api.get<{ listing?: Listing }>('/market/' + api.enc(id))
      setDetail(res?.listing || null)
    } catch (e: any) {
      setError(e?.message || 'Не удалось загрузить объявление')
    }
  }

  useEffect(() => {
    void loadList()
  }, [kind])

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId)
    else setDetail(null)
  }, [selectedId])

  const formatPrice = (l: Listing) => {
    if (l.priceAmount && l.priceItem) return `${l.priceAmount} × ${l.priceItem}`
    if (l.priceNote) return l.priceNote
    return 'Договорная'
  }

  const handleSave = async (id: string) => {
    if (!loggedIn) return onOpenLogin()
    try {
      const res = await api.post<{ listing?: Listing }>('/market/' + api.enc(id) + '/save')
      if (res?.listing) setDetail(res.listing)
      else await loadDetail(id)
    } catch (e: any) {
      setError(e?.message || 'Ошибка')
    }
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!loggedIn) return onOpenLogin()
    if (!newTitle.trim()) return
    setBusy(true)
    setError('')
    try {
      const res = await api.post<{ listing?: Listing }>('/market', {
        title: newTitle.trim(),
        kind: newKind,
        category: newCat,
        priceKind: 'note',
        priceNote: newPriceNote.trim() || 'Договорная',
        body: newBody.trim(),
      })
      setCreating(false)
      setNewTitle('')
      setNewPriceNote('')
      setNewBody('')
      await loadList()
      if (res?.listing?.id) setSelectedId(res.listing.id)
    } catch (e: any) {
      setError(e?.message || 'Не удалось опубликовать объявление')
    } finally {
      setBusy(false)
    }
  }

  if (selectedId && detail) {
    const isMine = myNickname && myNickname.toLowerCase() === detail.author.toLowerCase()
    return (
      <div className="native-page">
        <div className="native-header">
          <button className="btn sm" onClick={() => setSelectedId(null)}>
            <ArrowLeft size={14} />
            <span>Ко всем объявлениям</span>
          </button>
        </div>

        {error && <div className="panel err-banner">{error}</div>}

        <div className="panel stack" style={{ gap: '12px' }}>
          <div className="row between" style={{ flexWrap: 'wrap', gap: '8px' }}>
            <div className="row" style={{ gap: '8px' }}>
              <span className="badge-pill">{KIND_LABELS[detail.kind] || detail.kind}</span>
              <span className="tag-chip">{CAT_LABELS[detail.category] || detail.category}</span>
            </div>
            <span className="meta-item">{formatDateTime(detail.createdAt)}</span>
          </div>
          <h1 className="article-title" style={{ margin: 0 }}>{detail.title}</h1>
          <div style={{ color: 'var(--accent)', fontWeight: 600, fontSize: '1.08rem' }}>
            {formatPrice(detail)}
          </div>
          {detail.priceNote && detail.priceAmount && (
            <div className="meta-item">{detail.priceNote}</div>
          )}
          {detail.body && (
            <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>{detail.body}</div>
          )}
          {detail.x != null && detail.z != null && (
            <div className="meta-item">
              Координаты: {detail.world || 'overworld'} ({detail.x}, {detail.y ?? '~'}, {detail.z})
            </div>
          )}
          {detail.photos && detail.photos.length > 0 && (
            <div className="photo-strip">
              {detail.photos.map((p, i) => (
                <img key={i} src={mediaUrl(p)} alt="" className="market-photo" />
              ))}
            </div>
          )}
          <div className="row between" style={{ paddingTop: '12px', borderTop: '1px solid var(--line)' }}>
            <button className="author-chip" onClick={() => onOpenPlayer(detail.author)}>
              <img className="head-avatar sm" src={headUrl(detail.author)} alt={detail.author} />
              <span>{detail.author}</span>
            </button>
            <div className="row" style={{ gap: '8px' }}>
              <button
                className={'btn sm' + (detail.savedByMe ? ' primary' : '')}
                onClick={() => void handleSave(detail.id)}
              >
                <Bookmark size={14} />
                <span>{detail.savedByMe ? 'В избранном' : 'Сохранить'} ({detail.saves || 0})</span>
              </button>
              {!isMine && (
                <button
                  className="btn primary sm"
                  onClick={() => (loggedIn ? onOpenDm(detail.author) : onOpenLogin())}
                >
                  <MessageSquare size={14} />
                  <span>Написать автору</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="native-page">
      <div className="native-header">
        <h1 className="page-title">Объявления</h1>
        <div className="row" style={{ gap: '8px' }}>
          <button className="btn primary sm" onClick={() => (loggedIn ? setCreating((v) => !v) : onOpenLogin())}>
            <Plus size={14} />
            <span>Подать объявление</span>
          </button>
          <button className="btn sm" onClick={() => void loadList()} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      {creating && (
        <form className="panel stack" style={{ gap: '10px' }} onSubmit={(e) => void handleCreate(e)}>
          <div className="section-heading" style={{ margin: 0 }}>Новое объявление</div>
          <input
            className="input"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Заголовок"
            required
          />
          <div className="row" style={{ gap: '8px' }}>
            <select className="input" value={newKind} onChange={(e) => setNewKind(e.target.value)}>
              <option value="sell">Продам</option>
              <option value="buy">Куплю</option>
              <option value="service">Услуга</option>
              <option value="trade">Обмен</option>
            </select>
            <select className="input" value={newCat} onChange={(e) => setNewCat(e.target.value)}>
              <option value="items">Предметы</option>
              <option value="resources">Ресурсы</option>
              <option value="builds">Постройки</option>
              <option value="services">Услуги</option>
              <option value="other">Другое</option>
            </select>
          </div>
          <input
            className="input"
            value={newPriceNote}
            onChange={(e) => setNewPriceNote(e.target.value)}
            placeholder="Цена (например: 16 алмазов или договорная)"
          />
          <textarea
            className="input"
            rows={3}
            value={newBody}
            onChange={(e) => setNewBody(e.target.value)}
            placeholder="Подробности, координаты, условия..."
          />
          <div className="row" style={{ gap: '8px' }}>
            <button className="btn primary sm" type="submit" disabled={busy}>Опубликовать</button>
            <button className="btn sm" type="button" onClick={() => setCreating(false)}>Отмена</button>
          </div>
        </form>
      )}

      <div className="toolbar-row">
        <div className="pill-tabs" style={{ margin: 0 }}>
          {[
            ['all', 'Все'],
            ['sell', 'Продам'],
            ['buy', 'Куплю'],
            ['service', 'Услуги'],
            ['trade', 'Обмен'],
          ].map(([k, label]) => (
            <button
              key={k}
              className={'pill-tab' + (kind === k ? ' active' : '')}
              onClick={() => setKind(k)}
            >
              {label}
            </button>
          ))}
        </div>
        <form
          className="search-box"
          onSubmit={(e) => {
            e.preventDefault()
            void loadList()
          }}
        >
          <Search size={14} />
          <input
            className="search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск объявлений..."
          />
        </form>
      </div>

      {error && <div className="panel err-banner">{error}</div>}

      {loading && listings.length === 0 ? (
        <div className="panel empty-state">Загрузка объявлений...</div>
      ) : listings.length === 0 ? (
        <div className="panel empty-state">
          <Store size={22} />
          <span>Объявлений пока нет</span>
        </div>
      ) : (
        <div className="clans-grid">
          {listings.map((l) => (
            <div key={l.id} className="panel clickable-card stack" style={{ gap: '8px' }} onClick={() => setSelectedId(l.id)}>
              <div className="row between">
                <span className="badge-pill">{KIND_LABELS[l.kind] || l.kind}</span>
                <span className="meta-item">{formatDateTime(l.createdAt)}</span>
              </div>
              <div style={{ fontWeight: 600 }}>{l.title}</div>
              <div style={{ color: 'var(--accent)', fontWeight: 600, fontSize: '0.92rem' }}>
                {formatPrice(l)}
              </div>
              <div className="row between" style={{ marginTop: 'auto' }}>
                <div className="row" style={{ gap: '6px' }}>
                  <img className="head-avatar xs" src={headUrl(l.author)} alt={l.author} />
                  <span className="meta-item">{l.author}</span>
                </div>
                <span className="tag-chip">{CAT_LABELS[l.category] || l.category}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
