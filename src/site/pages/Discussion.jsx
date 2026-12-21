import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { useAction, useApi, useSession, useToast } from '../lib/state'
import { renderMarkup } from '../lib/markup'
import { ErrorNote, MarkupEditor, PlayerHead, useConfirm } from '../ui/kit'
import { LocalDate } from '../ui/LocalDate'

export function useDraft(id, initial) {
  const { user } = useSession()
  const key = 'ml-draft:' + user?.nickname + ':' + id
  const [value, setValue] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(key)) || initial
    } catch {
      return initial
    }
  })
  const set = (v) => {
    setValue(v)
    try {
      localStorage.setItem(key, JSON.stringify(v))
    } catch {}
  }
  return [
    value,
    set,
    () => {
      setValue(initial)
      try {
        localStorage.removeItem(key)
      } catch {}
    },
  ]
}
export function Body({ value, html }) {
  const [src, show] = useState('')
  return (
    <>
      <div
        className="prose cv-body"
        onClick={(e) => {
          if (e.target.tagName === 'IMG') show(e.target.src)
        }}
        dangerouslySetInnerHTML={{ __html: html ?? renderMarkup(value) }}
      />
      {src && (
        <dialog
          className="cv-view"
          ref={(d) => {
            if (d && !d.open) d.showModal()
          }}
          onClose={() => show('')}
          onClick={() => show('')}
        >
          <img src={src} alt="Увеличенное изображение" />
        </dialog>
      )}
    </>
  )
}
export function Share({ path }) {
  const toast = useToast()
  return (
    <button
      type="button"
      className="btn quiet sm"
      onClick={() =>
        navigator.clipboard
          .writeText('https://maybe-land.ru' + path)
          .then(() => toast.ok('Ссылка скопирована'))
          .catch(() => toast.error('Не удалось скопировать'))
      }
    >
      Ссылка
    </button>
  )
}
export function Feedback({ id, cid, news, items = [], reload }) {
  const { isApproved } = useSession()
  const [run, busy] = useAction()
  const [open, toggle] = useState(false)
  return (
    <div className="cv-tabs">
      {['❤️', '🔥', '👍', '😂', '😮', '💎'].map((emoji) => {
        const r = items.find((i) => i.emoji === emoji)
        return open || r ? (
          <button
            key={emoji}
            className="btn quiet sm"
            disabled={busy || !isApproved}
            aria-pressed={!!r?.mine}
            onClick={async () => {
              if (await run(() => api.post('/feedback/' + id, { news, cid, emoji: r?.mine ? '' : emoji }))) {
                toggle(false)
                reload()
              }
            }}
          >
            {emoji} {r?.n}
          </button>
        ) : null
      })}
      {isApproved && (
        <button className="btn quiet sm" onClick={() => toggle(!open)}>
          {open ? 'Скрыть' : '+ Реакция'}
        </button>
      )}
    </div>
  )
}
export function Discussion({ id, full = false }) {
  const { user, isApproved } = useSession()
  const { data, error, reload, setData } = useApi('/forum/' + id)
  const t = data?.thread
  const [form, set, clear] = useDraft('reply:' + id, { body: '' })
  const [editing, edit] = useState(null)
  const [versions, setVersions] = useState(null)
  const [flag, reporting] = useState(null)
  const [run, busy] = useAction()
  const [confirm, dialog] = useConfirm()
  const navigate = useNavigate()
  const { hash } = useLocation()
  const url = '/forum/' + id
  const path = (cid) => url + '#r-' + cid
  const mine = (who) => user?.nickname === who
  const comments = t?.commentList || []
  const last = comments.at(-1)?.createdAt
  useEffect(() => {
    if (isApproved && last && t?.id === id) api.post(url + '/follow', { read: last }).catch(() => {})
    if (hash && t) document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [id, last, isApproved, hash, t?.id])
  if (error) return <ErrorNote error={error} />
  if (!t || t.id !== id) return null
  async function post(s, b) {
    const r = await run(() => api.post(url + '/' + s, b))
    if (r?.thread) setData(r)
    else if (r) reload()
    return r
  }
  function report(cid) {
    reporting({ cid, reason: '' })
  }
  const answer = comments.find((c) => c.id === t.solution)
  const actions = (c) => (
    <div className="cv-tabs">
      <Feedback id={id} cid={c?.id} items={c ? c.reactions : t.reactions} reload={reload} />
      <Share path={c ? path(c.id) : url} />
      {isApproved && (
        <button className="btn quiet sm" onClick={() => report(c?.id)}>
          Жалоба
        </button>
      )}
    </div>
  )
  return (
    <div className="stack council">
      {dialog}
      {flag && (
        <dialog
          className="cv-modal panel"
          ref={(d) => {
            if (d && !d.open) d.showModal()
          }}
          onClose={() => reporting(null)}
        >
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault()
              if (await run(() => api.post(url + '/report', flag), 'Жалоба отправлена')) reporting(null)
            }}
          >
            <h2>Пожаловаться</h2>
            <textarea
              required
              className="textarea"
              placeholder="Причина жалобы"
              value={flag.reason}
              onChange={(e) => reporting({ ...flag, reason: e.target.value })}
            />
            <div className="cv-tabs">
              <button className="btn go" disabled={busy}>
                Отправить
              </button>
              <button type="button" className="btn" onClick={() => reporting(null)}>
                Отмена
              </button>
            </div>
          </form>
        </dialog>
      )}
      {versions && (
        <dialog
          className="cv-modal panel"
          ref={(d) => {
            if (d && !d.open) d.showModal()
          }}
          onClose={() => setVersions(null)}
        >
          <button type="button" className="btn" onClick={() => setVersions(null)}>
            Закрыть
          </button>
          <h2>История правок</h2>
          {!versions.length && <p>Правок нет</p>}
          {versions.map((v) => (
            <div key={v.seq} className="cv-history">
              <small>
                {v.editor} · <LocalDate value={v.created} format="fmtStamp" />
              </small>
              <Body value={JSON.parse(v.previous).body} />
            </div>
          ))}
        </dialog>
      )}
      {full && (
        <>
          {t.state && (
            <Link className="btn go" to={'/votes/' + id}>
              К идее и голосованию →
            </Link>
          )}
          {t.article && <Link to={'/news/' + t.article}>Читать новость →</Link>}
          {actions()}
          <div className="cv-tabs">
            {isApproved && (
              <>
                <button className="btn sm" onClick={() => post('follow', { saved: !t.saved })}>
                  {t.saved ? 'Убрать закладку' : 'В закладки'}
                </button>
                <button className="btn sm" onClick={() => post('follow', { subscribed: !t.subscribed })}>
                  {t.subscribed ? 'Отписаться' : 'Подписаться'}
                </button>
              </>
            )}
          </div>
        </>
      )}
      <h2>Обсуждение · {comments.length}</h2>
      {answer && (
        <Link className="cv-history" to={path(answer.id)}>
          Решение · {answer.author} · {answer.body.slice(0, 100)}
        </Link>
      )}
      {comments.map((c) => {
        const parent = comments.find((p) => p.id === c.parent)
        return (
          <article className="panel cv-reply" id={'r-' + c.id} key={c.id}>
            <header className="cv-tabs">
              <PlayerHead nickname={c.author} size={30} />
              <Link to={'/players/' + c.author}>{c.author}</Link>
              <small>
                <LocalDate value={c.createdAt} /> {c.edited ? ' · изменено' : ''}
              </small>
              {t.solution === c.id && <b>✓ Решение</b>}
            </header>
            {parent && (
              <Link to={path(parent.id)} className="cv-quote">
                ↳ {parent.author} · {parent.body.slice(0, 100)}
              </Link>
            )}
            {editing?.id === c.id ? (
              <form
                className="stack"
                onSubmit={async (e) => {
                  e.preventDefault()
                  if (await run(() => api.patch(url + '/comments/' + c.id, { body: editing.body }))) {
                    edit(null)
                    reload()
                  }
                }}
              >
                <MarkupEditor value={editing.body} onChange={(body) => edit({ ...editing, body })} />
                <div>
                  <button className="btn go">Сохранить</button>{' '}
                  <button className="btn" type="button" onClick={() => edit(null)}>
                    Отмена
                  </button>
                </div>
              </form>
            ) : (
              <Body value={c.body} />
            )}
            <div className="cv-tabs">
              {actions(c)}
              {isApproved && !t.locked && (
                <>
                  <button
                    className="btn sm"
                    onClick={() => {
                      const quote = window.getSelection()?.toString().trim()
                      set({
                        ...form,
                        parent: c.id,
                        body: (quote && c.body.includes(quote) ? '[quote]' + quote + '[/quote]\n' : '') + form.body,
                      })
                      document.querySelector('#cv-compose textarea')?.focus()
                    }}
                  >
                    Ответить
                  </button>
                  {mine(t.author) && (
                    <button className="btn sm quiet" onClick={() => post('solution', { cid: t.solution === c.id ? null : c.id })}>
                      {t.solution === c.id ? 'Снять решение' : 'Решение'}
                    </button>
                  )}
                  {mine(c.author) && (
                    <>
                      <button className="btn quiet sm" onClick={() => edit(c)}>
                        Править
                      </button>
                      <button
                        className="btn quiet sm"
                        onClick={async () => {
                          if (
                            (await confirm('Удалить ответ?', c.body.slice(0, 90))) &&
                            (await run(() => api.patch(url + '/comments/' + c.id, { remove: true })))
                          )
                            reload()
                        }}
                      >
                        Удалить
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          </article>
        )
      })}
      {t.locked ? (
        <p>Обсуждение закрыто</p>
      ) : isApproved ? (
        <form
          id="cv-compose"
          className="panel stack"
          onKeyDown={(e) => {
            if (e.key === 'Escape') set({ ...form, parent: null })
          }}
          onSubmit={async (e) => {
            e.preventDefault()
            if (!busy && form.body.trim() && (await post('comments', form))) clear()
          }}
        >
          {form.parent && (
            <button className="btn quiet" type="button" onClick={() => set({ ...form, parent: null })}>
              Ответ для {comments.find((c) => c.id === form.parent)?.author} ×
            </button>
          )}
          <MarkupEditor value={form.body} rows={4} onChange={(body) => set({ ...form, body })} placeholder="Написать ответ…" />
          <div className="cv-tabs">
            <button className="btn go" disabled={busy || !form.body.trim()}>
              Отправить
            </button>
            <small>Ctrl + Enter · {form.body.length} / 5000</small>
          </div>
        </form>
      ) : (
        <Link to="/login">Войти для обсуждения</Link>
      )}
    </div>
  )
}
