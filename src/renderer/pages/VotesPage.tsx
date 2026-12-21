import React, { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, CheckCircle2, Plus, RefreshCw, ThumbsUp, Vote } from 'lucide-react'
import { api, formatDate, formatDateTime, headUrl } from '../lib/api'

interface VoteItem {
  id: string
  state: string
  title: string
  author: string
  body?: string
  created?: number
  deadline?: number
  rules?: {
    category?: string
    mode?: string
    options?: string[]
    threshold?: number
    quorum?: number
    percent?: number
  }
  supports?: number
  supported?: boolean
  ballots?: Record<string, number>
  myBallot?: string | number | null
  comments?: Array<{ id: string; author: string; body: string; created?: number; createdAt?: number }>
  commentCount?: number
  totalVotes?: number
}

const STATE_LABELS: Record<string, string> = {
  idea: 'Сбор подписей',
  vote: 'Голосование',
  accepted: 'Принято',
  passed: 'Принято',
  rejected: 'Отклонено',
  declined: 'Отклонено',
  closed: 'Закрыто',
}

export const VotesPage: React.FC<{
  loggedIn: boolean
  onOpenLogin: () => void
  onOpenPlayer?: (nickname: string) => void
}> = ({ loggedIn, onOpenLogin, onOpenPlayer }) => {
  const [items, setItems] = useState<VoteItem[]>([])
  const [categories, setCategories] = useState<string[]>([])
  const [stateFilter, setStateFilter] = useState<string>('all')
  const [catFilter, setCatFilter] = useState<string>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<VoteItem | null>(null)
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [commentText, setCommentText] = useState('')
  const [creating, setCreating] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newCategory, setNewCategory] = useState('')
  const [newBody, setNewBody] = useState('')
  const [busy, setBusy] = useState(false)

  const loadList = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get<{ items?: VoteItem[]; settings?: { categories?: string[] } }>('/votes')
      setItems(Array.isArray(res?.items) ? res.items : [])
      const cats = Array.isArray(res?.settings?.categories) ? res.settings!.categories! : []
      setCategories(cats)
      if (cats.length && !newCategory) setNewCategory(cats[0])
    } catch (e: any) {
      setError(e?.message || 'Не удалось загрузить голосования')
    } finally {
      setLoading(false)
    }
  }

  const loadDetail = async (id: string) => {
    setDetailLoading(true)
    setError('')
    try {
      const res = await api.get<{ item?: VoteItem }>('/votes/' + api.enc(id))
      setDetail(res?.item || null)
    } catch (e: any) {
      setError(e?.message || 'Не удалось загрузить голосование')
    } finally {
      setDetailLoading(false)
    }
  }

  useEffect(() => {
    void loadList()
  }, [])

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId)
    else setDetail(null)
  }, [selectedId])

  const filtered = useMemo(() => {
    return items.filter((it) => {
      if (stateFilter !== 'all' && it.state !== stateFilter) return false
      if (catFilter !== 'all' && (it.rules?.category || '') !== catFilter) return false
      return true
    })
  }, [items, stateFilter, catFilter])

  const handleSupport = async (id: string) => {
    if (!loggedIn) return onOpenLogin()
    setBusy(true)
    setNotice('')
    try {
      const res = await api.post<{ item?: VoteItem }>('/votes/' + api.enc(id) + '/support')
      if (res?.item) setDetail(res.item)
      else await loadDetail(id)
      void loadList()
      setNotice('Поддержка обновлена')
    } catch (e: any) {
      setError(e?.message || 'Ошибка')
    } finally {
      setBusy(false)
    }
  }

  const handleBallot = async (id: string, choice: string | number) => {
    if (!loggedIn) return onOpenLogin()
    setBusy(true)
    setNotice('')
    try {
      const res = await api.post<{ item?: VoteItem }>('/votes/' + api.enc(id) + '/ballot', { choice })
      if (res?.item) setDetail(res.item)
      else await loadDetail(id)
      void loadList()
      setNotice('Голос учтён')
    } catch (e: any) {
      setError(e?.message || 'Ошибка голосования')
    } finally {
      setBusy(false)
    }
  }

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedId || !commentText.trim()) return
    if (!loggedIn) return onOpenLogin()
    setBusy(true)
    try {
      const res = await api.post<{ item?: VoteItem }>('/votes/' + api.enc(selectedId) + '/comment', {
        body: commentText.trim(),
      })
      setCommentText('')
      if (res?.item) setDetail(res.item)
      else await loadDetail(selectedId)
    } catch (e: any) {
      setError(e?.message || 'Не удалось отправить комментарий')
    } finally {
      setBusy(false)
    }
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!loggedIn) return onOpenLogin()
    if (!newTitle.trim() || !newBody.trim()) return
    setBusy(true)
    setError('')
    try {
      const res = await api.post<{ item?: VoteItem }>('/votes', {
        title: newTitle.trim(),
        body: newBody.trim(),
        category: newCategory || categories[0] || 'Другое',
      })
      setCreating(false)
      setNewTitle('')
      setNewBody('')
      await loadList()
      if (res?.item?.id) setSelectedId(res.item.id)
    } catch (e: any) {
      setError(e?.message || 'Не удалось создать предложение')
    } finally {
      setBusy(false)
    }
  }

  if (selectedId) {
    const item = detail
    const options = item?.rules?.options || ['За', 'Против', 'Воздержаться']
    const ballots = item?.ballots || {}
    const totalBallots = Object.values(ballots).reduce((a, b) => a + Number(b || 0), 0)

    return (
      <div className="native-page">
        <div className="native-header">
          <button className="btn sm" onClick={() => { setSelectedId(null); setNotice('') }}>
            <ArrowLeft size={14} />
            <span>Ко всем голосованиям</span>
          </button>
          <button className="btn sm" onClick={() => void loadDetail(selectedId)}>
            <RefreshCw size={14} />
            <span>Обновить</span>
          </button>
        </div>

        {error && <div className="panel err-banner">{error}</div>}
        {notice && <div className="panel ok-banner">{notice}</div>}

        {detailLoading || !item ? (
          <div className="panel empty-state">Загрузка...</div>
        ) : (
          <div className="stack" style={{ gap: '14px' }}>
            <div className="panel">
              <div className="row between" style={{ marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                <span className={'badge-pill state-' + item.state}>
                  {STATE_LABELS[item.state] || item.state}
                </span>
                {item.rules?.category && <span className="tag-chip">{item.rules.category}</span>}
              </div>
              <h1 className="article-title" style={{ marginBottom: '10px' }}>{item.title}</h1>
              <div className="article-meta" style={{ marginBottom: '14px' }}>
                <button className="author-chip" onClick={() => onOpenPlayer?.(item.author)}>
                  <img className="head-avatar xs" src={headUrl(item.author)} alt={item.author} />
                  <span>{item.author}</span>
                </button>
                <span className="meta-item">Создано {formatDate(item.created)}</span>
                {item.deadline && <span className="meta-item">До {formatDate(item.deadline)}</span>}
              </div>
              <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6, color: 'var(--text)' }}>
                {item.body}
              </div>

              {item.state === 'idea' && (
                <div className="row between" style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid var(--line)' }}>
                  <div className="meta-item">
                    Поддержек: <strong style={{ color: 'var(--text)' }}>{item.supports ?? 0}</strong>
                    {item.rules?.threshold ? ` / ${item.rules.threshold}` : ''}
                  </div>
                  <button
                    className={'btn sm' + (item.supported ? '' : ' primary')}
                    disabled={busy}
                    onClick={() => void handleSupport(item.id)}
                  >
                    <ThumbsUp size={14} />
                    <span>{item.supported ? 'Поддержка снята / Убрать' : 'Поддержать идею'}</span>
                  </button>
                </div>
              )}

              {(item.state === 'vote' || totalBallots > 0) && (
                <div className="stack" style={{ gap: '8px', marginTop: '16px', paddingTop: '14px', borderTop: '1px solid var(--line)' }}>
                  <div className="section-heading" style={{ margin: 0 }}>
                    Голоса ({totalBallots})
                  </div>
                  {options.map((opt, idx) => {
                    const count = Number(ballots[opt] ?? ballots[String(idx)] ?? 0)
                    const pct = totalBallots > 0 ? Math.round((count / totalBallots) * 100) : 0
                    const active = item.myBallot === opt || item.myBallot === idx
                    return (
                      <div key={opt} className="vote-option-row">
                        <div className="row between" style={{ marginBottom: '4px' }}>
                          <span style={{ fontWeight: active ? 600 : 400 }}>
                            {active && <CheckCircle2 size={13} style={{ marginRight: 6, verticalAlign: -2, color: 'var(--accent)' }} />}
                            {opt}
                          </span>
                          <span className="meta-item">{count} ({pct}%)</span>
                        </div>
                        <div className="vote-bar-track">
                          <div className="vote-bar-fill" style={{ width: pct + '%' }} />
                        </div>
                        {item.state === 'vote' && (
                          <button
                            className={'btn sm' + (active ? ' primary' : '')}
                            style={{ marginTop: '6px' }}
                            disabled={busy}
                            onClick={() => void handleBallot(item.id, opt)}
                          >
                            {active ? 'Ваш выбор' : 'Проголосовать'}
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="panel">
              <div className="section-heading">
                Обсуждение ({item.comments?.length || 0})
              </div>
              <div className="stack" style={{ gap: '10px', marginBottom: '12px' }}>
                {(item.comments || []).map((c) => (
                  <div key={c.id} className="comment-card">
                    <div className="row between" style={{ marginBottom: '4px' }}>
                      <button className="author-chip" onClick={() => onOpenPlayer?.(c.author)}>
                        <img className="head-avatar xs" src={headUrl(c.author)} alt={c.author} />
                        <span>{c.author}</span>
                      </button>
                      <span className="meta-item">{formatDateTime(c.created || c.createdAt)}</span>
                    </div>
                    <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{c.body}</div>
                  </div>
                ))}
                {(!item.comments || item.comments.length === 0) && (
                  <div className="meta-item">Комментариев пока нет</div>
                )}
              </div>
              <form onSubmit={(e) => void handleComment(e)} className="row" style={{ gap: '8px' }}>
                <input
                  className="input"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder={loggedIn ? 'Написать комментарий...' : 'Войдите, чтобы комментировать'}
                  disabled={!loggedIn || busy}
                />
                <button className="btn primary sm" type="submit" disabled={!loggedIn || busy || !commentText.trim()}>
                  Отправить
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="native-page">
      <div className="native-header">
        <h1 className="page-title">Голосования</h1>
        <div className="row" style={{ gap: '8px' }}>
          <button
            className="btn primary sm"
            onClick={() => (loggedIn ? setCreating((v) => !v) : onOpenLogin())}
          >
            <Plus size={14} />
            <span>Предложить идею</span>
          </button>
          <button className="btn sm" onClick={() => void loadList()} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      {creating && (
        <form className="panel stack" style={{ gap: '10px' }} onSubmit={(e) => void handleCreate(e)}>
          <div className="section-heading" style={{ margin: 0 }}>Новое предложение</div>
          <input
            className="input"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Заголовок предложения"
            maxLength={120}
            required
          />
          {categories.length > 0 && (
            <select className="input" value={newCategory} onChange={(e) => setNewCategory(e.target.value)}>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          )}
          <textarea
            className="input"
            rows={4}
            value={newBody}
            onChange={(e) => setNewBody(e.target.value)}
            placeholder="Опишите суть идеи и зачем она серверу..."
            required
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
            ['vote', 'Голосование'],
            ['idea', 'Идеи'],
            ['accepted', 'Принятые'],
            ['rejected', 'Отклонённые'],
          ].map(([k, label]) => (
            <button
              key={k}
              className={'pill-tab' + (stateFilter === k ? ' active' : '')}
              onClick={() => setStateFilter(k)}
            >
              {label}
            </button>
          ))}
        </div>
        {categories.length > 0 && (
          <select
            className="input compact-select"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
          >
            <option value="all">Все категории</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        )}
      </div>

      {error && <div className="panel err-banner">{error}</div>}

      {loading && items.length === 0 ? (
        <div className="panel empty-state">Загрузка голосований...</div>
      ) : filtered.length === 0 ? (
        <div className="panel empty-state">
          <Vote size={22} />
          <span>Голосований по фильтру нет</span>
        </div>
      ) : (
        <div className="stack" style={{ gap: '10px' }}>
          {filtered.map((it) => (
            <div
              key={it.id}
              className="panel clickable-card"
              onClick={() => setSelectedId(it.id)}
            >
              <div className="row between" style={{ marginBottom: '6px', gap: '8px' }}>
                <div className="row" style={{ gap: '8px' }}>
                  <span className={'badge-pill state-' + it.state}>
                    {STATE_LABELS[it.state] || it.state}
                  </span>
                  {it.rules?.category && <span className="tag-chip">{it.rules.category}</span>}
                </div>
                <span className="meta-item">{formatDate(it.created)}</span>
              </div>
              <div style={{ fontWeight: 600, fontSize: '1.02rem', marginBottom: '6px' }}>{it.title}</div>
              {it.body && (
                <div className="clamp-2" style={{ color: 'var(--muted)', fontSize: '0.88rem', marginBottom: '8px' }}>
                  {it.body}
                </div>
              )}
              <div className="row between">
                <div className="row" style={{ gap: '6px' }}>
                  <img className="head-avatar xs" src={headUrl(it.author)} alt={it.author} />
                  <span className="meta-item">{it.author}</span>
                </div>
                <span className="meta-item">
                  {it.state === 'idea'
                    ? `Поддержек: ${it.supports ?? 0}`
                    : it.totalVotes != null
                    ? `Голосов: ${it.totalVotes}`
                    : ''}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
