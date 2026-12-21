import React, { useEffect, useState } from 'react'
import { ArrowLeft, Calendar, Newspaper, RefreshCw } from 'lucide-react'
import { SafeHtml } from '../components/SafeHtml'
import { api, formatDateTime, headUrl } from '../lib/api'

interface NewsArticle {
  id: string
  title: string
  body: string
  author?: string
  createdAt?: number
  updatedAt?: number
}

export const NewsPage: React.FC<{
  initialArticleId?: string | null
  onOpenPlayer?: (nickname: string) => void
}> = ({ initialArticleId, onOpenPlayer }) => {
  const [items, setItems] = useState<NewsArticle[]>([])
  const [selected, setSelected] = useState<NewsArticle | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get<{ news?: NewsArticle[] }>('/news')
      const list = Array.isArray(res?.news) ? res.news : []
      setItems(list)
      if (initialArticleId) {
        const found = list.find((n) => n.id === initialArticleId)
        if (found) setSelected(found)
      }
    } catch (e: any) {
      setError(e?.message || 'Не удалось загрузить новости')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [initialArticleId])

  if (selected) {
    return (
      <div className="native-page">
        <div className="native-header">
          <button className="btn sm" onClick={() => setSelected(null)}>
            <ArrowLeft size={14} />
            <span>Ко всем новостям</span>
          </button>
        </div>

        <article className="panel article-card">
          <h1 className="article-title">{selected.title}</h1>
          <div className="article-meta">
            {selected.author && (
              <button
                className="author-chip"
                onClick={() => onOpenPlayer?.(selected.author!)}
              >
                <img className="head-avatar sm" src={headUrl(selected.author)} alt={selected.author} />
                <span>{selected.author}</span>
              </button>
            )}
            <span className="meta-item">
              <Calendar size={13} />
              {formatDateTime(selected.createdAt)}
            </span>
          </div>
          <div className="article-body">
            <SafeHtml html={selected.body} />
          </div>
        </article>
      </div>
    )
  }

  return (
    <div className="native-page">
      <div className="native-header">
        <div>
          <h1 className="page-title">Новости</h1>
        </div>
        <button className="btn sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
          <span>Обновить</span>
        </button>
      </div>

      {error && <div className="panel err-banner">{error}</div>}

      {loading && items.length === 0 ? (
        <div className="panel empty-state">Загрузка новостей...</div>
      ) : items.length === 0 ? (
        <div className="panel empty-state">
          <Newspaper size={22} />
          <span>Новостей пока нет</span>
        </div>
      ) : (
        <div className="news-list">
          {items.map((item) => (
            <div
              key={item.id}
              className="panel clickable-card news-card"
              onClick={() => setSelected(item)}
            >
              <div className="news-card-head">
                <h2 className="news-card-title">{item.title}</h2>
                <span className="meta-item">{formatDateTime(item.createdAt)}</span>
              </div>
              <div className="news-card-preview">
                <SafeHtml html={item.body} />
              </div>
              {item.author && (
                <div className="news-card-foot">
                  <img className="head-avatar xs" src={headUrl(item.author)} alt={item.author} />
                  <span>{item.author}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
