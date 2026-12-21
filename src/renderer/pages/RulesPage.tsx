import React, { useEffect, useState } from 'react'
import { BookOpen, RefreshCw } from 'lucide-react'
import { SafeHtml } from '../components/SafeHtml'
import { api, formatDate } from '../lib/api'

interface PageItem {
  slug: string
  title: string
  kicker?: string
  body?: string
  updatedAt?: number
}

interface FaqItem {
  id: string
  question: string
  answer: string
}

export const RulesPage: React.FC = () => {
  const [pages, setPages] = useState<PageItem[]>([])
  const [activeSlug, setActiveSlug] = useState('rules')
  const [doc, setDoc] = useState<PageItem | null>(null)
  const [faq, setFaq] = useState<FaqItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadList = async () => {
    try {
      const [pagesRes, aboutRes] = await Promise.all([
        api.get<{ pages?: PageItem[] }>('/pages').catch(() => ({ pages: [] })),
        api.get<{ about?: { items?: FaqItem[] } }>('/about').catch(() => ({ about: { items: [] } })),
      ])
      setPages(Array.isArray(pagesRes?.pages) ? pagesRes.pages : [])
      setFaq(Array.isArray(aboutRes?.about?.items) ? aboutRes.about.items : [])
    } catch {
      // ignore
    }
  }

  const loadDoc = async (slug: string) => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get<{ page?: PageItem }>('/pages/' + api.enc(slug))
      setDoc(res?.page || null)
    } catch (e: any) {
      setError(e?.message || 'Не удалось загрузить страницу')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadList()
  }, [])

  useEffect(() => {
    if (activeSlug !== '__faq') void loadDoc(activeSlug)
  }, [activeSlug])

  return (
    <div className="native-page">
      <div className="native-header">
        <h1 className="page-title">Правила</h1>
        <button
          className="btn sm"
          onClick={() => (activeSlug === '__faq' ? void loadList() : void loadDoc(activeSlug))}
        >
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
          <span>Обновить</span>
        </button>
      </div>

      <div className="pill-tabs">
        {(pages.length > 0 ? pages : [{ slug: 'rules', title: 'Правила' }]).map((p) => (
          <button
            key={p.slug}
            className={'pill-tab' + (activeSlug === p.slug ? ' active' : '')}
            onClick={() => setActiveSlug(p.slug)}
          >
            {p.title}
          </button>
        ))}
        {faq.length > 0 && (
          <button
            className={'pill-tab' + (activeSlug === '__faq' ? ' active' : '')}
            onClick={() => setActiveSlug('__faq')}
          >
            Частые вопросы
          </button>
        )}
      </div>

      {error && <div className="panel err-banner">{error}</div>}

      {activeSlug === '__faq' ? (
        <div className="stack" style={{ gap: '10px' }}>
          {faq.map((q) => (
            <div key={q.id} className="panel">
              <div style={{ fontWeight: 600, marginBottom: '6px' }}>{q.question}</div>
              <div style={{ color: 'var(--muted)', lineHeight: 1.55 }}>{q.answer}</div>
            </div>
          ))}
        </div>
      ) : loading ? (
        <div className="panel empty-state">Загрузка...</div>
      ) : doc ? (
        <article className="panel article-card">
          <div className="row between" style={{ marginBottom: '12px' }}>
            <h2 className="article-title" style={{ margin: 0 }}>{doc.title}</h2>
            {doc.updatedAt && <span className="meta-item">Обновлено {formatDate(doc.updatedAt)}</span>}
          </div>
          <div className="article-body">
            <SafeHtml html={doc.body || ''} />
          </div>
        </article>
      ) : (
        <div className="panel empty-state">
          <BookOpen size={22} />
          <span>Документ не найден</span>
        </div>
      )}
    </div>
  )
}
