import { useEffect, useState } from 'react'
import { LocalDate } from '../ui/LocalDate'
import { Link, useParams } from 'react-router-dom'
import { renderRich, richPlain, richToc } from '../lib/rich.js'
import { useAction, useApi, useSession, useTitle } from '../lib/state'
import { Command, DelayedLoading, ErrorNote, PlayerHead } from '../ui/kit'
import { api } from '../lib/api'
import { Body, Discussion, Feedback, Share } from './Discussion'
import { ClanTag } from './Clans'
import { VoteList } from './Council'

function EventTime({ entry: e }) {
  const [now, set] = useState(0)
  useEffect(() => {
    if (!e.start) return
    set(Date.now())
    const timer = setInterval(() => set(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [e.start])
  if (!e.start) return null
  const mins = Math.ceil((e.start - now) / 60000)
  return (
    <div className="cv-history">
      <LocalDate format="fmtStamp" value={e.start} />
      {e.end > 0 && (
        <>
          {' '}
          — <LocalDate format="fmtStamp" value={e.end} />
        </>
      )}
      {now > 0 && (
        <b>
          {' '}
          ·{' '}
          {mins > 0
            ? mins > 60
              ? 'Через ' + Math.floor(mins / 60) + ' ч ' + (mins % 60) + ' мин'
              : 'Через ' + mins + ' мин'
            : e.end && now >= e.end
              ? 'Завершено'
              : e.end
                ? 'Сейчас'
                : 'Началось'}
        </b>
      )}
    </div>
  )
}
export function NewsPage() {
  useTitle('Новости')
  const { data, error } = useApi('/news')
  const votes = useApi('/votes')
  const [query, search] = useState('')
  const [kind, filter] = useState('')
  const list = data?.news || []
  const items = list.filter(
    (e) => (!kind || e.kind === kind) && (e.title + ' ' + richPlain(e.body)).toLowerCase().includes(query.toLowerCase()),
  )
  const [now, set] = useState(0)
  useEffect(() => set(Date.now()), [])
  const events = list.filter((x) => x.start && (!now || (x.end || x.start) > now)).sort((a, b) => a.start - b.start)
  return (
    <div className="council stack">
      <header className="pagehead">
        <h1>Новости</h1>
        <Link to="/forum">Форум →</Link>
      </header>
      <div className="cv-filters">
        <input
          className="input"
          type="search"
          value={query}
          placeholder="Поиск по новостям"
          onChange={(e) => search(e.target.value)}
        />
        <select className="input" value={kind} onChange={(e) => filter(e.target.value)}>
          <option value="">Все публикации</option>
          {[...new Set(list.map((x) => x.kind))].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      {error && <ErrorNote error={error} />}
      <DelayedLoading show={!data && !error} />
      <div className="cv-columns">
        <div className="stack">
          {items.map((e) => (
            <Link className="panel cv-article" key={e.id} to={'/news/' + e.id}>
              {e.cover && <img loading="lazy" src={e.cover} alt="" />}
              <small>
                {e.pinned ? 'Закреплено · ' : ''}
                {e.kind} · <LocalDate value={e.createdAt} />
              </small>
              <h2>{e.title}</h2>
              <p>{richPlain(e.body).slice(0, 200)}</p>
              <EventTime entry={e} />
              <small>
                {e.author} · Просмотров {e.views}
              </small>
            </Link>
          ))}
          {data && !items.length && <p>Публикаций нет</p>}
        </div>
        <aside className="stack">
          {events.length > 0 && (
            <section className="panel stack">
              <h2>Календарь</h2>
              {events.map((x) => (
                <Link key={x.id} to={'/news/' + x.id}>
                  {x.title}
                  <EventTime entry={x} />
                </Link>
              ))}
            </section>
          )}
          <section className="panel cv-widget">
            <Link className="cv-widget-head" to="/votes">
              <h2>Голосования</h2>
              <span>Все →</span>
            </Link>
            <VoteList compact items={votes.data?.items.filter((x) => x.state === 'active') || []} />
            {votes.data && !votes.data.items.some((x) => x.state === 'active') && <p className="hint">Сейчас голосований нет</p>}
          </section>
        </aside>
      </div>
    </div>
  )
}
export function NewsEntryPage() {
  const { id } = useParams()
  return <Entry id={id} key={id} />
}
function Entry({ id }) {
  const { data, error, reload } = useApi('/news/' + encodeURIComponent(id))
  const list = useApi('/news').data?.news || []
  const { isApproved } = useSession()
  const [run, busy] = useAction()
  const e = data?.news
  useTitle(e?.title || 'Новость')
  const index = list.findIndex((n) => n.id === id)
  useEffect(() => {
    if (e?.id) api.post('/news/' + encodeURIComponent(id) + '/visit').catch(() => {})
  }, [e?.id])
  if (error) return <ErrorNote error={error} />
  if (!e) return <DelayedLoading show />
  const toc = richToc(e.body)
  let i = 0
  const html = renderRich(e.body).replace(/<h2\b[^>]*>/gi, () => '<h2 id="section-' + ++i + '">')
  return (
    <div className="council stack cv-entry">
      <Link to="/news">← Все новости</Link>
      <header>
        <small>
          {e.kind} · <LocalDate value={e.createdAt} /> · Просмотров {e.views}
        </small>
        <h1>{e.title}</h1>
        {e.author && (
          <Link className="cv-tabs" to={'/players/' + e.author}>
            <PlayerHead nickname={e.author} size={26} />
            <ClanTag clan={e.authorTag} />
            {e.author}
          </Link>
        )}
      </header>
      {e.cover && <img className="cv-cover" src={e.cover} alt="" />}
      <EventTime entry={e} />
      {e.kind === 'Событие' && (
        <button
          className="btn"
          disabled={!isApproved || busy}
          onClick={async () => {
            if (await run(() => api.post('/news/' + id + '/join', { going: !e.going }))) reload()
          }}
        >
          {e.going ? 'Отменить участие' : 'Я приду'} · {e.guests}
        </button>
      )}
      {toc.length > 1 && (
        <nav className="panel stack">
          {toc.map((x, j) => (
            <a href={'#section-' + (j + 1)} key={j}>
              {x.text}
            </a>
          ))}
        </nav>
      )}
      <article className="panel">
        <Body html={html} />
      </article>
      {e.media?.length > 0 && (
        <div className="cv-grid">
          {e.media.map((src) => (
            <Body key={src} value={/\.(mp4|mov|webm)$/.test(src) ? '[video]' + src + '[/video]' : '[img]' + src + '[/img]'} />
          ))}
        </div>
      )}
      {e.command && <Command>{e.command}</Command>}
      <div className="cv-tabs">
        {e.player && (
          <Link className="btn quiet" to={'/players/' + encodeURIComponent(e.player)}>
            <PlayerHead nickname={e.player} size={24} />
            {e.player}
          </Link>
        )}
        {e.clan && (
          <Link className="btn quiet" to={'/clans/' + encodeURIComponent(e.clan)}>
            Клан · {e.clan}
          </Link>
        )}
        {e.place && (
          <Link className="btn quiet" to={'/places/' + encodeURIComponent(e.place)}>
            Место →
          </Link>
        )}
        {e.coords && (
          <Link className="btn quiet" to="/map">
            Карта · {e.coords}
          </Link>
        )}
        {e.forum && (
          <Link className="btn quiet" to={'/forum/' + encodeURIComponent(e.forum)}>
            Тема на форуме →
          </Link>
        )}
      </div>
      {e.poll && (
        <Link className="btn go" to={'/votes/' + e.poll}>
          Перейти к голосованию →
        </Link>
      )}
      <div className="cv-tabs">
        <Feedback id={id} news items={e.reactions} reload={reload} />
        <Share path={'/news/' + id} />
      </div>
      <div className="cv-tabs">
        {index > 0 && <Link to={'/news/' + list[index - 1].id}>← {list[index - 1].title}</Link>}
        {index >= 0 && list[index + 1] && <Link to={'/news/' + list[index + 1].id}>{list[index + 1].title} →</Link>}
      </div>
      {e.comments ? (
        e.topic ? (
          <Discussion id={e.topic} />
        ) : (
          isApproved && (
            <button
              className="btn"
              onClick={async () => {
                if (await run(() => api.post('/news/' + id + '/discuss'))) reload()
              }}
            >
              Начать обсуждение
            </button>
          )
        )
      ) : (
        <small>Обсуждение закрыто</small>
      )}
    </div>
  )
}
