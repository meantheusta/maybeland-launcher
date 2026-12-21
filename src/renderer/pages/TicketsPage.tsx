import React, { useEffect, useState } from 'react'
import { ArrowLeft, LifeBuoy, Plus, RefreshCw, Send } from 'lucide-react'
import { api, formatDateTime, headUrl } from '../lib/api'

interface TicketMessage {
  id: string
  author: string
  role?: string
  body: string
  createdAt?: number
  ts?: number
}

interface Ticket {
  id: string
  title: string
  status: string
  author: string
  unread?: boolean
  createdAt?: number
  updatedAt?: number
  messages?: TicketMessage[]
}

const STATUS_LABELS: Record<string, string> = {
  open: 'Открыт',
  closed: 'Закрыт',
  resolved: 'Решён',
}

export const TicketsPage: React.FC<{
  loggedIn: boolean
  onOpenLogin: () => void
}> = ({ loggedIn, onOpenLogin }) => {
  const [tickets, setTickets] = useState<Ticket[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<Ticket | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)

  const loadList = async () => {
    if (!loggedIn) return
    setLoading(true)
    setError('')
    try {
      const res = await api.get<{ tickets?: Ticket[] }>('/tickets')
      setTickets(Array.isArray(res?.tickets) ? res.tickets : [])
    } catch (e: any) {
      setError(e?.message || 'Не удалось загрузить тикеты')
    } finally {
      setLoading(false)
    }
  }

  const loadDetail = async (id: string) => {
    try {
      const res = await api.get<{ ticket?: Ticket }>('/tickets/' + api.enc(id))
      setDetail(res?.ticket || null)
    } catch (e: any) {
      setError(e?.message || 'Не удалось открыть тикет')
    }
  }

  useEffect(() => {
    if (loggedIn) void loadList()
    else {
      setTickets([])
      setSelectedId(null)
      setDetail(null)
    }
  }, [loggedIn])

  useEffect(() => {
    if (selectedId && loggedIn) void loadDetail(selectedId)
    else setDetail(null)
  }, [selectedId, loggedIn])

  if (!loggedIn) {
    return (
      <div className="native-page">
        <div className="native-header">
          <h1 className="page-title">Тикеты</h1>
        </div>
        <div className="panel empty-state stack" style={{ gap: '12px' }}>
          <LifeBuoy size={26} />
          <span>Войдите в аккаунт MaybeLand, чтобы создавать и просматривать обращения</span>
          <button className="btn primary sm" onClick={onOpenLogin}>Войти</button>
        </div>
      </div>
    )
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !body.trim()) return
    setBusy(true)
    setError('')
    try {
      const res = await api.post<{ ticket?: Ticket }>('/tickets', {
        title: title.trim(),
        body: body.trim(),
      })
      setCreating(false)
      setTitle('')
      setBody('')
      await loadList()
      if (res?.ticket?.id) setSelectedId(res.ticket.id)
    } catch (e: any) {
      setError(e?.message || 'Не удалось создать тикет')
    } finally {
      setBusy(false)
    }
  }

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedId || !reply.trim()) return
    setBusy(true)
    setError('')
    try {
      const res = await api.post<{ ticket?: Ticket }>('/tickets/' + api.enc(selectedId) + '/messages', {
        body: reply.trim(),
      })
      setReply('')
      if (res?.ticket) setDetail(res.ticket)
      else await loadDetail(selectedId)
    } catch (e: any) {
      setError(e?.message || 'Не удалось отправить сообщение')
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
            <span>К списку тикетов</span>
          </button>
          <button className="btn sm" onClick={() => void loadDetail(selectedId)}>
            <RefreshCw size={14} />
          </button>
        </div>

        {error && <div className="panel err-banner">{error}</div>}

        <div className="panel stack" style={{ gap: '12px' }}>
          <div className="row between">
            <h1 className="article-title" style={{ margin: 0 }}>{detail.title}</h1>
            <span className={'badge-pill state-' + detail.status}>
              {STATUS_LABELS[detail.status] || detail.status}
            </span>
          </div>

          <div className="stack" style={{ gap: '10px' }}>
            {(detail.messages || []).map((m) => (
              <div key={m.id} className="comment-card">
                <div className="row between" style={{ marginBottom: '4px' }}>
                  <div className="row" style={{ gap: '6px' }}>
                    <img className="head-avatar xs" src={headUrl(m.author)} alt={m.author} />
                    <strong>{m.author}</strong>
                  </div>
                  <span className="meta-item">{formatDateTime(m.createdAt || m.ts)}</span>
                </div>
                <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{m.body}</div>
              </div>
            ))}
          </div>

          <form className="row" style={{ gap: '8px' }} onSubmit={(e) => void handleReply(e)}>
            <input
              className="input"
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              placeholder="Написать ответ..."
              disabled={busy}
            />
            <button className="btn primary sm" type="submit" disabled={busy || !reply.trim()}>
              <Send size={14} />
              <span>Отправить</span>
            </button>
          </form>
        </div>
      </div>
    )
  }

  return (
    <div className="native-page">
      <div className="native-header">
        <h1 className="page-title">Тикеты</h1>
        <div className="row" style={{ gap: '8px' }}>
          <button className="btn primary sm" onClick={() => setCreating((v) => !v)}>
            <Plus size={14} />
            <span>Создать тикет</span>
          </button>
          <button className="btn sm" onClick={() => void loadList()} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      {error && <div className="panel err-banner">{error}</div>}

      {creating && (
        <form className="panel stack" style={{ gap: '10px' }} onSubmit={(e) => void handleCreate(e)}>
          <div className="section-heading" style={{ margin: 0 }}>Новое обращение</div>
          <input
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Тема обращения"
            maxLength={120}
            required
          />
          <textarea
            className="input"
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Опишите проблему..."
            required
          />
          <div className="row" style={{ gap: '8px' }}>
            <button className="btn primary sm" type="submit" disabled={busy}>Создать</button>
            <button className="btn sm" type="button" onClick={() => setCreating(false)}>Отмена</button>
          </div>
        </form>
      )}

      {loading && tickets.length === 0 ? (
        <div className="panel empty-state">Загрузка тикетов...</div>
      ) : tickets.length === 0 ? (
        <div className="panel empty-state">
          <LifeBuoy size={22} />
          <span>У вас пока нет тикетов</span>
        </div>
      ) : (
        <div className="stack" style={{ gap: '8px' }}>
          {tickets.map((t) => (
            <div key={t.id} className="panel clickable-card row between" onClick={() => setSelectedId(t.id)}>
              <div>
                <div style={{ fontWeight: 600 }}>{t.title}</div>
                <div className="meta-item">{formatDateTime(t.updatedAt || t.createdAt)}</div>
              </div>
              <span className={'badge-pill state-' + t.status}>
                {STATUS_LABELS[t.status] || t.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
