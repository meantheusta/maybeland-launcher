import { LocalDate } from '../ui/LocalDate'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { plural } from '../lib/format'
import { Discussion, Body, useDraft } from './Discussion'
import { useAction, useApi, useSession, useTitle } from '../lib/state'
import { Empty, ErrorNote, Icon, Loading, MarkupEditor, PlayerHead, Stamp, useConfirm } from '../ui/kit'
import './Forum.css'

/* Теги разметки не должны попадать в выжимку списка тем. */
const plain = (text = '') => text.replace(/\[\/?[a-z]+(=[^\]]*)?\]/gi, '')

const answers = (n) => `${n} ${plural(n, 'ответ', 'ответа', 'ответов')}`

const playerLink = (nickname) => `/players/${encodeURIComponent(nickname)}`

/* ---------------------------------------------------------------------------
   Новая тема: разворачивается над списком
   ------------------------------------------------------------------------ */

function NewThread({ onDone, sections }) {
  const [form, setForm, clear] = useDraft('new-topic', { title: '', body: '', category: sections[0] })
  const [run, busy] = useAction()
  const navigate = useNavigate()
  const ready = Boolean(form.title.trim() && form.body.trim())

  const submit = async (event) => {
    event.preventDefault()
    const res = await run(() => api.post('/forum', form), 'Тема опубликована')
    if (!res) return
    clear()
    onDone()
    navigate(`/forum/${res.thread.id}`)
  }

  return (
    <form className="panel stack" onSubmit={submit}>
      <h2 className="title">Новая тема</h2>
      <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
        {sections.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
      {form.category === 'Баги' && <Link to="/tickets">Сообщить об уязвимости приватно →</Link>}

      <div className="field">
        <label className="label" htmlFor="forum-new-title">
          Заголовок
        </label>
        <input
          id="forum-new-title"
          className="input"
          autoFocus
          maxLength={120}
          value={form.title}
          onChange={(event) => setForm({ ...form, title: event.target.value })}
        />
      </div>

      <div className="field">
        <span className="label">Текст</span>
        <MarkupEditor value={form.body} onChange={(body) => setForm({ ...form, body })} rows={8} placeholder="О чём тема?" />
      </div>

      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn quiet" onClick={onDone}>
          Отмена
        </button>
        <button type="submit" className="btn go" disabled={busy || !ready}>
          Опубликовать
        </button>
      </div>
    </form>
  )
}

/* ---------------------------------------------------------------------------
   /forum — список тем
   ------------------------------------------------------------------------ */

export function ForumPage() {
  useTitle('Форум')
  const { user, isApproved } = useSession()
  const [category, choose] = useState('')
  const [sort, order] = useState('Все')
  const [query, setQuery] = useState('')
  const { data, error, setData, reload } = useApi('/forum' + (query ? '?q=' + encodeURIComponent(query) : ''))
  const sections = data?.settings?.sections || []
  const [composing, setComposing] = useState(false)
  const [drag, setDrag] = useState({ from: null, over: null })
  const [run] = useAction()

  const q = query.trim().toLowerCase()
  const threads = (data?.threads || []).filter(
    (t) =>
      (!category || (t.category || 'Общение') === category) &&
      (sort !== 'Мои' || user?.nickname === t.author) &&
      (sort !== 'Закладки' || t.saved) &&
      (sort !== 'Непрочитанные' || t.firstUnread),
  )
  if (sort === 'Новые') threads.sort((a, b) => b.createdAt - a.createdAt)
  if (sort === 'Популярные') threads.sort((a, b) => b.likes + b.comments - a.likes - a.comments)
  const canSort = false

  const saveOrder = async (list) => {
    setData({ ...data, threads: list })
    const res = await run(() => api.post('/forum/order', { ids: list.map((t) => t.id) }))
    if (res) setData(res)
    else reload()
  }

  const moveBy = (id, delta) => {
    const list = [...(data?.threads || [])]
    const from = list.findIndex((t) => t.id === id)
    const to = from + delta
    if (from < 0 || to < 0 || to >= list.length) return
    const [moved] = list.splice(from, 1)
    list.splice(to, 0, moved)
    saveOrder(list)
  }

  const drop = (targetId) => {
    const list = [...(data?.threads || [])]
    const from = list.findIndex((t) => t.id === drag.from)
    const to = list.findIndex((t) => t.id === targetId)
    setDrag({ from: null, over: null })
    if (from < 0 || to < 0 || from === to) return
    const [moved] = list.splice(from, 1)
    list.splice(to, 0, moved)
    saveOrder(list)
  }

  const togglePin = async (thread) => {
    const res = await run(
      () => api.post(`/forum/${thread.id}/pin`, { pinned: !thread.pinned }),
      thread.pinned ? 'Тема откреплена' : 'Тема закреплена',
    )
    if (!res) return
    /* Закреплённые — всегда сверху, как их и отдаёт сервер. */
    setData((current) => ({
      ...current,
      threads: [...(current?.threads || []).map((t) => (t.id === thread.id ? { ...t, pinned: !t.pinned } : t))].sort(
        (a, b) => Number(b.pinned) - Number(a.pinned),
      ),
    }))
  }

  return (
    <div className="stack" style={{ gap: 12 }}>
      <header className="pagehead">
        <h1>Форум</h1>

        <div className="row" style={{ gap: 8 }}>
          <input
            className="input forum-search"
            type="search"
            placeholder="Поиск по темам"
            aria-label="Поиск по темам"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {isApproved ? (
            <button type="button" className="btn go" aria-expanded={composing} onClick={() => setComposing((value) => !value)}>
              <Icon name="plus" size={14} />
              {composing ? 'Свернуть' : 'Новая тема'}
            </button>
          ) : user ? (
            <span className="hint">Ждите одобрения заявки</span>
          ) : (
            <Link className="btn" to="/login">
              Войти
            </Link>
          )}
        </div>
      </header>

      <div className="cv-filters">
        <select className="input" value={category} onChange={(e) => choose(e.target.value)}>
          <option value="">Все разделы</option>
          {[...new Set([...sections, ...(data?.threads || []).map((t) => t.category).filter(Boolean)])].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select className="input" value={sort} onChange={(e) => order(e.target.value)}>
          {['Все', 'Новые', 'Популярные', ...(isApproved ? ['Мои', 'Закладки', 'Непрочитанные'] : [])].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <Link className="btn" to="/votes">
          Идеи и голосования
        </Link>
      </div>
      {composing && isApproved ? <NewThread sections={sections} onDone={() => setComposing(false)} /> : null}

      {error ? <ErrorNote error={error} /> : null}

      {!data && !error ? <Loading /> : null}

      {data ? (
        <section className="panel flush">
          <h2 className="title">
            Темы
            <span className="aside">
              {threads.length ? `${threads.length} ${plural(threads.length, 'тема', 'темы', 'тем')}` : 'пусто'}
            </span>
          </h2>

          {threads.length ? (
            <>
              <div className="rows">
                {threads.map((t) => {
                  const dragging = drag.from === t.id
                  const over = drag.over === t.id && drag.from !== t.id
                  return (
                    <div
                      key={t.id}
                      className={`forum-line${dragging ? ' is-drag' : ''}${over ? ' is-over' : ''}`}
                      draggable={canSort}
                      onDragStart={(event) => {
                        if (!canSort) return
                        event.dataTransfer.effectAllowed = 'move'
                        setDrag({ from: t.id, over: null })
                      }}
                      onDragOver={(event) => {
                        if (!canSort || !drag.from) return
                        event.preventDefault()
                        if (drag.over !== t.id) setDrag((current) => ({ ...current, over: t.id }))
                      }}
                      onDragLeave={() => setDrag((current) => (current.over === t.id ? { ...current, over: null } : current))}
                      onDragEnd={() => setDrag({ from: null, over: null })}
                      onDrop={(event) => {
                        if (!canSort || !drag.from) return
                        event.preventDefault()
                        drop(t.id)
                      }}
                    >
                      {canSort ? (
                        <button
                          type="button"
                          className="forum-grip"
                          title="Перетащите, чтобы изменить порядок"
                          aria-label={`Порядок темы «${t.title}»: перетащите или нажмите ↑ и ↓`}
                          onKeyDown={(event) => {
                            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
                            event.preventDefault()
                            moveBy(t.id, event.key === 'ArrowUp' ? -1 : 1)
                          }}
                        >
                          <span aria-hidden="true">⋮⋮</span>
                        </button>
                      ) : null}

                      <Link
                        to={'/forum/' + t.id + (isApproved && t.firstUnread ? '#r-' + t.firstUnread : '')}
                        aria-label={`Тема: ${t.title}`}
                      >
                        <time className="forum-plate pixel" dateTime={new Date(t.createdAt).toISOString()}>
                          <b>
                            <LocalDate format="dayOf" value={t.createdAt} />
                          </b>
                          <span>
                            <LocalDate format="monthOf" value={t.createdAt} />
                          </span>
                        </time>

                        <div className="forum-main">
                          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                            {t.pinned ? <Stamp tone="warn">Закреп</Stamp> : null}
                            <h3 className="forum-line-title">{t.title}</h3>
                          </div>
                          <p className="forum-excerpt">{plain(t.excerpt)}</p>
                          <div className="forum-meta">
                            <PlayerHead nickname={t.author} size={20} />
                            <span>
                              {t.author} · {t.category || 'Общение'}
                            </span>
                            {t.lastAuthor && <span>Последний ответ · {t.lastAuthor}</span>}
                            {isApproved && t.firstUnread && <b>Новое</b>}
                            {!!t.locked && <b>Закрыто</b>}
                            {t.solution && <b>✓ Решено</b>}
                            <span className="num">
                              <LocalDate value={t.createdAt} />
                            </span>
                            <span className="num">{answers(t.comments)}</span>
                            {t.likes ? <span className="num">♥ {t.likes}</span> : null}
                            {t.comments ? (
                              <span>
                                обновлено <LocalDate format="ago" value={t.updatedAt} />
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </Link>

                      
                    </div>
                  )
                })}
              </div>

              {canSort ? (
                <p className="hint" style={{ padding: '8px 12px 10px', borderTop: '1px solid var(--line)' }}>
                  Перетащите тему, чтобы изменить порядок. На рукоятке работают ↑ и ↓.
                </p>
              ) : null}
            </>
          ) : (
            <div className="body">
              <Empty title={q ? 'Ничего не найдено' : 'Пока ни одной темы'}>
                {q
                  ? `По запросу «${query.trim()}» пусто.`
                  : isApproved
                    ? 'Кнопка «Новая тема» выше.'
                    : 'Темы появятся, когда кто-нибудь откроет первую.'}
              </Empty>
            </div>
          )}
        </section>
      ) : null}
    </div>
  )
}

/* ---------------------------------------------------------------------------
   /forum/:id — тема с ответами
   ------------------------------------------------------------------------ */

export function ThreadPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, isApproved } = useSession()
  const { data, error, setData } = useApi(`/forum/${api.enc(id)}`, [id])

  const [editing, setEditing] = useState(null)
  const [run, busy] = useAction()
  const [confirm, dialog] = useConfirm()

  const thread = data?.thread
  useTitle(thread?.title || 'Форум')

  if (error) return <ErrorNote error={error} />
  if (!thread) return <Loading />

  const replies = thread.commentList || []
  const isAuthor = Boolean(user) && thread.author.toLowerCase() === user.nickname.toLowerCase()
  const update = (res) => res && setData({ thread: res.thread })

  const submitEdit = async (event) => {
    event.preventDefault()
    if (!editing) return
    const res = await run(() => api.patch(`/forum/${thread.id}`, editing), 'Тема обновлена')
    if (!res) return
    update(res)
    setEditing(null)
  }

  const togglePin = async () => {
    const res = await run(
      () => api.post(`/forum/${thread.id}/pin`, { pinned: !thread.pinned }),
      thread.pinned ? 'Тема откреплена' : 'Тема закреплена',
    )
    if (res) update(res)
  }

  const removeThread = async () => {
    if (!(await confirm('Удалить тему?', 'Вместе с ней пропадут все ответы.'))) return
    if (await run(() => api.del(`/forum/${thread.id}`), 'Тема удалена')) navigate('/forum')
  }

  return (
    <div className="stack" style={{ gap: 12, maxWidth: 820 }}>
      {dialog}

      <div className="crumb">
        <Link to="/forum">← Форум</Link>
      </div>

      <header className="pagehead">
        <div style={{ minWidth: 0 }}>
          {thread.pinned ? (
            <div style={{ display: 'flex', gap: 6, marginBottom: 5 }}>
              <Stamp tone="warn">Закреп</Stamp>
            </div>
          ) : null}

          <h1 className="forum-thread-title">{thread.title}</h1>

          <div className="forum-byline">
            <PlayerHead nickname={thread.author} size={24} />
            <Link to={playerLink(thread.author)} className="mono">
              {thread.author}
            </Link>
            <span className="num">
              <LocalDate value={thread.createdAt} />
            </span>
            <span aria-hidden="true">·</span>
            <span className="num">{answers(replies.length)}</span>
            {replies.length ? (
              <span>
                обновлено <LocalDate format="ago" value={thread.updatedAt} />
              </span>
            ) : null}
          </div>
        </div>

        {editing ? null : (
          <div className="row" style={{ gap: 6 }}>
            {isAuthor && !thread.state && !thread.article && !thread.locked ? (
              <button
                type="button"
                className="btn quiet sm"
                aria-label="Править тему"
                onClick={() => setEditing({ title: thread.title, body: thread.body })}
              >
                <Icon name="edit" size={13} />
                <span className="hide-sm">Править</span>
              </button>
            ) : null}

            
          </div>
        )}
      </header>

      {editing ? (
        <form className="panel stack" onSubmit={submitEdit}>
          <h2 className="title">Правка темы</h2>

          <div className="field">
            <label className="label" htmlFor="forum-edit-title">
              Заголовок
            </label>
            <input
              id="forum-edit-title"
              className="input"
              maxLength={120}
              value={editing.title}
              onChange={(event) => setEditing({ ...editing, title: event.target.value })}
            />
          </div>

          <div className="field">
            <span className="label">Текст</span>
            <MarkupEditor value={editing.body} onChange={(body) => setEditing({ ...editing, body })} rows={12} />
          </div>

          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn quiet" onClick={() => setEditing(null)}>
              Отмена
            </button>
            <button type="submit" className="btn go" disabled={busy || !editing.title.trim() || !editing.body.trim()}>
              Сохранить
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="panel forum-body">
            <Body value={thread.body} />
          </div>

          <div className="row between" style={{ gap: 8 }}>
            <button
              type="button"
              className={thread.likedByMe ? 'btn sm diamond' : 'btn sm'}
              aria-pressed={Boolean(thread.likedByMe)}
              aria-label={`Нравится: ${thread.likes}`}
              disabled={!isApproved}
              title={isApproved ? '' : 'Отмечать могут игроки с одобренной заявкой'}
              onClick={async () => update(await run(() => api.post(`/forum/${thread.id}/like`)))}
            >
              <Icon name="heart" size={13} />
              <span className="num">{thread.likes}</span>
            </button>
            {isApproved ? null : <span className="hint">Отмечать могут игроки с одобренной заявкой</span>}
          </div>
        </>
      )}

      <Discussion full id={id} key={id} />
    </div>
  )
}
