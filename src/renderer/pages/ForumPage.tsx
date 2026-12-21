import React, { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Heart, MessageCircle, Pin, Plus, RefreshCw, Search } from 'lucide-react'
import { SafeHtml } from '../components/SafeHtml'
import { api, formatDateTime, headUrl } from '../lib/api'

interface ForumThread {
  id: string
  title: string
  author: string
  section?: string
  pinned?: boolean
  createdAt?: number
  updatedAt?: number
  likes?: number
  comments?: number
  likedByMe?: boolean
  excerpt?: string
  body?: string
  commentList?: Array<{ id: string; author: string; body: string; createdAt?: number }>
}

export const ForumPage: React.FC<{
  loggedIn: boolean
  onOpenLogin: () => void
  onOpenPlayer: (nickname: string) => void
}> = ({ loggedIn, onOpenLogin, onOpenPlayer }) => {
  const [threads, setThreads] = useState<ForumThread[]>([])
  const [sections, setSections] = useState<string[]>([])
  const [section, setSection] = useState<string>('all')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<ForumThread | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reply, setReply] = useState('')
  const [creating, setCreating] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newSection, setNewSection] = useState('')
  const [newBody, setNewBody] = useState('')
  const [busy, setBusy] = useState(false)

  const loadList = async (q = query) => {
    setLoading(true)
    setError('')
    try {
      const path = q.trim() ? '/forum?q=' + api.enc(q.trim()) : '/forum'
      const res = await api.get<{ threads?: ForumThread[]; settings?: { sections?: string[] } }>(path)
      setThreads(Array.isArray(res?.threads) ? res.threads : [])
      const secs = Array.isArray(res?.settings?.sections) ? res.settings!.sections! : []
      setSections(secs)
      if (secs.length && !newSection) setNewSection(secs[0])
    } catch (e: any) {
      setError(e?.message || 'Не удалось загрузить форум')
    } finally {
      setLoading(false)
    }
  }

  const loadDetail = async (id: string) => {
    try {
      const res = await api.get<{ thread?: ForumThread }>('/forum/' + api.enc(id))
      setDetail(res?.thread || null)
    } catch (e: any) {
      setError(e?.message || 'Не удалось загрузить тему')
    }
  }

  useEffect(() => {
    void loadList('')
  }, [])

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId)
    else setDetail(null)
  }, [selectedId])

  const filtered = useMemo(() => {
    return threads.filter((t) => {
      if (section !== 'all' && (t.section || '') !== section) return false
      return true
    })
  }, [threads, section])

  const handleLike = async (id: string) => {
    if (!loggedIn) return onOpenLogin()
    try {
      const res = await api.post<{ thread?: ForumThread }>('/forum/' + api.enc(id) + '/like')
      if (res?.thread) setDetail(res.thread)
      else await loadDetail(id)
    } catch (e: any) {
      setError(e?.message || 'Ошибка')
    }
  }

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedId || !reply.trim()) return
    if (!loggedIn) return onOpenLogin()
    setBusy(true)
    try {
      const res = await api.post<{ thread?: ForumThread }>('/forum/' + api.enc(selectedId) + '/comments', {
        body: reply.trim(),
      })
      setReply('')
      if (res?.thread) setDetail(res.thread)
      else await loadDetail(selectedId)
    } catch (e: any) {
      setError(e?.message || 'Не удалось отправить ответ')
    } finally {
      setBusy(false)
    }
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!loggedIn) return onOpenLogin()
    if (!newTitle.trim() || !newBody.trim()) return
    setBusy(true)
    try {
      const res = await api.post<{ thread?: ForumThread }>('/forum', {
        title: newTitle.trim(),
        section: newSection || sections[0] || 'Общение',
        body: newBody.trim(),
      })
      setCreating(false)
      setNewTitle('')
      setNewBody('')
      await loadList()
      if (res?.thread?.id) setSelectedId(res.thread.id)
    } catch (e: any) {
      setError(e?.message || 'Не удалось создать тему')
    } finally {
      setBusy(false)
    }
  }

  if (selectedId && detail) {
    return (
      <div className="native-page">
        <div className="native-header">
          <button className="btn sm" onClick={() => setSelectedId(null)}>
            <ArrowLeft size={14} />
            <span>Ко всем темам</span>
          </button>
        </div>

        {error && <div className="panel err-banner">{error}</div>}

        <div className="panel stack" style={{ gap: '12px' }}>
          <div className="row between" style={{ flexWrap: 'wrap', gap: '8px' }}>
            <div className="row" style={{ gap: '8px' }}>
              {detail.pinned && <span className="tag-chip"><Pin size={12} /> Закреплено</span>}
              {detail.section && <span className="tag-chip">{detail.section}</span>}
            </div>
            <span className="meta-item">{formatDateTime(detail.createdAt)}</span>
          </div>
          <h1 className="article-title" style={{ margin: 0 }}>{detail.title}</h1>
          <div className="row between">
            <button className="author-chip" onClick={() => onOpenPlayer(detail.author)}>
              <img className="head-avatar xs" src={headUrl(detail.author)} alt={detail.author} />
              <span>{detail.author}</span>
            </button>
            <button
              className={'btn sm' + (detail.likedByMe ? ' primary' : '')}
              onClick={() => void handleLike(detail.id)}
            >
              <Heart size={13} />
              <span>{detail.likes || 0}</span>
            </button>
          </div>
          <div className="article-body">
            <SafeHtml html={detail.body || ''} />
          </div>
        </div>

        <div className="panel stack" style={{ gap: '10px' }}>
          <div className="section-heading" style={{ margin: 0 }}>
            Ответы ({detail.commentList?.length || 0})
          </div>
          {(detail.commentList || []).map((c) => (
            <div key={c.id} className="comment-card">
              <div className="row between" style={{ marginBottom: '4px' }}>
                <button className="author-chip" onClick={() => onOpenPlayer(c.author)}>
                  <img className="head-avatar xs" src={headUrl(c.author)} alt={c.author} />
                  <span>{c.author}</span>
                </button>
                <span className="meta-item">{formatDateTime(c.createdAt)}</span>
              </div>
              <div className="article-body">
                <SafeHtml html={c.body || ''} />
              </div>
            </div>
          ))}
          <form className="row" style={{ gap: '8px' }} onSubmit={(e) => void handleReply(e)}>
            <input
              className="input"
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              placeholder={loggedIn ? 'Написать ответ...' : 'Войдите, чтобы ответить'}
              disabled={!loggedIn || busy}
            />
            <button className="btn primary sm" type="submit" disabled={!loggedIn || busy || !reply.trim()}>
              Ответить
            </button>
          </form>
        </div>
      </div>
    )
  }

  return (
    <div className="native-page">
      <div className="native-header">
        <h1 className="page-title">Форум</h1>
        <div className="row" style={{ gap: '8px' }}>
          <button className="btn primary sm" onClick={() => (loggedIn ? setCreating((v) => !v) : onOpenLogin())}>
            <Plus size={14} />
            <span>Создать тему</span>
          </button>
          <button className="btn sm" onClick={() => void loadList()} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      {creating && (
        <form className="panel stack" style={{ gap: '10px' }} onSubmit={(e) => void handleCreate(e)}>
          <div className="section-heading" style={{ margin: 0 }}>Новая тема</div>
          <input
            className="input"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Заголовок темы"
            required
          />
          {sections.length > 0 && (
            <select className="input" value={newSection} onChange={(e) => setNewSection(e.target.value)}>
              {sections.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          )}
          <textarea
            className="input"
            rows={4}
            value={newBody}
            onChange={(e) => setNewBody(e.target.value)}
            placeholder="Текст сообщения..."
            required
          />
          <div className="row" style={{ gap: '8px' }}>
            <button className="btn primary sm" type="submit" disabled={busy}>Опубликовать</button>
            <button className="btn sm" type="button" onClick={() => setCreating(false)}>Отмена</button>
          </div>
        </form>
      )}

      <div className="toolbar-row">
        <form
          className="search-box"
          onSubmit={(e) => {
            e.preventDefault()
            void loadList(query)
          }}
        >
          <Search size={14} />
          <input
            className="search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск по темам..."
          />
        </form>
        {sections.length > 0 && (
          <div className="pill-tabs" style={{ margin: 0 }}>
            <button className={'pill-tab' + (section === 'all' ? ' active' : '')} onClick={() => setSection('all')}>
              Все
            </button>
            {sections.slice(0, 6).map((s) => (
              <button
                key={s}
                className={'pill-tab' + (section === s ? ' active' : '')}
                onClick={() => setSection(s)}
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && <div className="panel err-banner">{error}</div>}

      {loading && threads.length === 0 ? (
        <div className="panel empty-state">Загрузка тем...</div>
      ) : filtered.length === 0 ? (
        <div className="panel empty-state">Тем пока нет</div>
      ) : (
        <div className="stack" style={{ gap: '8px' }}>
          {filtered.map((t) => (
            <div key={t.id} className="panel clickable-card" onClick={() => setSelectedId(t.id)}>
              <div className="row between" style={{ marginBottom: '4px' }}>
                <div className="row" style={{ gap: '6px' }}>
                  {t.pinned && <Pin size={13} style={{ color: 'var(--accent)' }} />}
                  <span style={{ fontWeight: 600 }}>{t.title}</span>
                </div>
                <span className="meta-item">{formatDateTime(t.updatedAt || t.createdAt)}</span>
              </div>
              {t.excerpt && (
                <div className="clamp-2" style={{ color: 'var(--muted)', fontSize: '0.88rem', marginBottom: '8px' }}>
                  {t.excerpt}
                </div>
              )}
              <div className="row between">
                <div className="row" style={{ gap: '6px' }}>
                  <img className="head-avatar xs" src={headUrl(t.author)} alt={t.author} />
                  <span className="meta-item">{t.author}</span>
                  {t.section && <span className="tag-chip">{t.section}</span>}
                </div>
                <div className="row" style={{ gap: '12px' }}>
                  <span className="meta-item"><Heart size={12} style={{ verticalAlign: -2, marginRight: 3 }} />{t.likes || 0}</span>
                  <span className="meta-item"><MessageCircle size={12} style={{ verticalAlign: -2, marginRight: 3 }} />{t.comments || 0}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
