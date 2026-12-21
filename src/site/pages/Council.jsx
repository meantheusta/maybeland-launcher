import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { useAction, useApi, useSession, useTitle } from '../lib/state'
import { ImageUploadButton, ErrorNote, Loading, MarkupEditor, PlayerHead } from '../ui/kit'
import { LocalDate } from '../ui/LocalDate'
import { Discussion, Body, useDraft } from './Discussion'
import { plural } from '../lib/format'
import './Council.css'

export const count = (n, one, few, many) => n + ' ' + plural(n, one, few, many)
const tone = (s) => (s === 'active' ? 'live' : ['accepted', 'building', 'done', 'complete'].includes(s) ? 'ok' : ['rejected', 'failed', 'expired', 'merged'].includes(s) ? 'off' : 'wait')

const labels = {
  idea: 'Сбор подписей',
  active: 'Идёт голосование',
  accepted: 'Принято',
  building: 'В работе',
  done: 'Реализовано',
  review: 'На рассмотрении',
  revision: 'На доработке',
  merged: 'Объединено',
  rejected: 'Отклонено',
  expired: 'Сбор завершён',
  failed: 'Не принято',
  complete: 'Итоги',
  extend: 'Продлено',
  close: 'Завершить досрочно',
}
const tabs = {
  Голосования: ['active'],
  Идеи: ['idea', 'review', 'revision'],
  Принятые: ['accepted', 'building', 'done'],
  Архив: ['expired', 'merged', 'rejected', 'failed', 'complete'],
}
const filters = ['Популярные', 'Новые', 'Обсуждаемые', 'Мои']
const fields = {
  votes: 'Новые голосования',
  results: 'Итоги',
  updates: 'Статус идей',
  reminders: 'До конца голосования остались сутки',
  news: 'Новости',
  replies: 'Ответы и подписки',
  mentions: 'Упоминания',
  likes: 'Реакции',
  push: 'Также присылать в браузер при включённых push-уведомлениях',
}
export function Inbox() {
  useTitle('Уведомления')
  const { unread } = useSession()
  const { data, error, reload, setData } = useApi('/notices', [unread.community])
  const [run, busy] = useAction()
  const navigate = useNavigate()
  if (error) return <ErrorNote error={error} />
  if (!data) return <Loading />
  async function read(item) {
    if (item?.seen || (await run(() => api.post('/notices/read', item ? { seq: item.seq } : { all: data.items[0].seq })))) {
      if (item) navigate(item.url)
      else reload()
    }
  }
  return (
    <div className="council stack">
      <header className="pagehead">
        <h1>Уведомления</h1>
        {data.items.some((x) => !x.seen) && (
          <button className="btn" disabled={busy} onClick={() => read()}>
            Прочитать все
          </button>
        )}
      </header>
      <details className="panel">
        <summary>Настроить уведомления</summary>
        <div className="cv-grid">
          {Object.entries(fields).map(([k, label]) => (
            <label key={k}>
              <input
                type="checkbox"
                disabled={busy}
                checked={data.options[k] ?? k !== 'push'}
                onChange={async (e) => {
                  const options = { ...data.options, [k]: e.target.checked }
                  if (await run(() => api.post('/notices/options', options))) setData({ ...data, options })
                }}
              />{' '}
              {label}
            </label>
          ))}
        </div>
      </details>
      <section className="panel flush cv-inbox">
        {data.items.map((i) => (
          <button key={i.seq} className={'cv-notice ' + (i.seen ? '' : 'fresh')} onClick={() => read(i)}>
            <span className="cv-dot" aria-hidden="true" />
            <span className="cv-notice-title">{i.title}</span>
            <small>
              <LocalDate value={i.created} format="ago" />
            </small>
          </button>
        ))}
        {!data.items.length && <p className="hint cv-empty">Пока нет уведомлений</p>}
      </section>
    </div>
  )
}

function IdeaForm({ data, edit, poll = false, onDone }) {
  const navigate = useNavigate()
  const [run, busy] = useAction()
  const [form, set, clear] = useDraft('idea-' + (edit?.id || (poll ? 'poll' : 'new')), {
    title: edit?.title || '',
    body: edit?.body || '',
    mode: 'yes',
    category: data.settings.categories[0],
    choices: '',
  })
  const field = (k) => ({ value: form[k], onChange: (e) => set({ ...form, [k]: e.target.value }) })
  const similar =
    form.title.trim().length > 2
      ? data.items.filter((x) => x.id !== edit?.id && x.title.toLowerCase().includes(form.title.trim().toLowerCase()))
      : []
  async function submit(e) {
    e.preventDefault()
    const result = await run(() =>
      api.post(edit ? '/votes/' + edit.id + '/revise' : '/votes', {
        ...form,
        options: form.choices.split('\n').filter((x) => x.trim()),
      }),
    )
    if (result) {
      clear()
      onDone?.()
      navigate('/votes/' + result.id)
    }
  }
  return (
    <form className="panel stack" onSubmit={submit}>
      <h2>{poll ? 'Новое голосование' : edit ? 'Новая редакция' : 'Предложить идею'}</h2>
      {!edit && (
        <select className="input" {...field('category')}>
          {data.settings.categories.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      )}
      <input className="input" required maxLength={120} placeholder="Заголовок" {...field('title')} />
      {similar.map((x) => (
        <Link key={x.id} to={'/votes/' + x.id}>
          Похожая тема · {x.title}
        </Link>
      ))}
      <MarkupEditor
        value={form.body}
        onChange={(body) => set({ ...form, body })}
        placeholder={poll ? 'Что решаем?' : 'Что предлагаете изменить и зачем?'}
      />
      {poll && (
        <>
          <select className="input" {...field('mode')}>
            <option value="yes">За / против / воздержаться</option>
            <option value="single">Один вариант</option>
            <option value="multiple">Несколько вариантов</option>
          </select>
          {form.mode !== 'yes' && (
            <textarea className="textarea" placeholder="По одному варианту на строку" {...field('choices')} />
          )}
        </>
      )}
      <button className="btn go" disabled={busy || !form.body.trim()}>
        {poll ? 'Открыть голосование' : edit ? 'Начать сбор подписей заново' : 'Опубликовать'}
      </button>
    </form>
  )
}

function Meter({ value, max, label, tone: t = 'live' }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0
  return (
    <div className={'cv-meter ' + t}>
      {label && (
        <div className="cv-meter-head">
          <span>{label}</span>
          <b>{pct}%</b>
        </div>
      )}
      <div className="cv-bar" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
        <i style={{ width: pct + '%' }} />
      </div>
    </div>
  )
}
export function Tally({ x, compact = false }) {
  const b = x.breakdown
  if (!b) return null
  const all = x.rules.options.map((_, i) => i)
  const rows = compact ? [...all].sort((i, j) => b.totals[j] - b.totals[i]).slice(0, 3) : all
  return (
    <div className={'cv-tally' + (compact ? ' compact' : '')} role="list">
      {rows.map((i) => {
        const lead = b.leaders.includes(i)
        const mine = x.choices.includes(i)
        return (
          <div key={i} role="listitem" className={'cv-tally-row' + (lead ? ' lead' : '') + (mine ? ' mine' : '')}>
            <div className="cv-tally-head">
              <span className="cv-tally-name">
                {mine && <i className="cv-tally-check" aria-label="Ваш выбор">✓</i>}
                <span>{x.rules.options[i]}</span>
                {mine && !compact && <em className="cv-tally-tag">Ваш выбор</em>}
              </span>
              <span className="cv-tally-num">
                {!compact && <small>{count(b.totals[i], 'голос', 'голоса', 'голосов')}</small>}
                <b>{b.percents[i]}%</b>
              </span>
            </div>
            <div className="cv-tally-bar" role="progressbar" aria-valuenow={b.percents[i]} aria-valuemin={0} aria-valuemax={100}>
              <i style={{ width: b.percents[i] + '%' }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}
export function Pill({ state }) {
  return <span className={'cv-pill ' + tone(state)}>{labels[state]}</span>
}
export function VoteList({ items, compact = false }) {
  return (
    <div className={'cv-list' + (compact ? ' compact' : '')}>
      {items.map((x) => {
        const idea = ['idea', 'review', 'revision'].includes(x.state)
        return (
          <Link key={x.id} className="cv-card" to={'/votes/' + x.id}>
            <div className="cv-card-top">
              <Pill state={x.state} />
              <span className="cv-cat">{x.rules.category}</span>
            </div>
            <h3 className="cv-card-title">{x.title}</h3>
            <div className="cv-card-meta">
              <PlayerHead nickname={x.author} size={18} />
              <span className="cv-nick">{x.author}</span>
              <span>{count(x.comments, 'ответ', 'ответа', 'ответов')}</span>
              {!!x.deadline && (
                <span>
                  до <LocalDate format="fmtStamp" value={x.deadline} />
                </span>
              )}
            </div>
            {x.breakdown && <Tally compact x={x} />}
            <Meter
              tone={idea ? 'wait' : tone(x.state)}
              value={idea ? x.support : x.turnout}
              max={idea ? x.rules.threshold : x.rules.quorum}
              label={
                idea
                  ? x.support + ' из ' + count(x.rules.threshold, 'подписи', 'подписей', 'подписей')
                  : count(x.turnout, 'голос', 'голоса', 'голосов') + ' · кворум ' + x.rules.quorum
              }
            />
            <span className="cv-arrow" aria-hidden="true">→</span>
          </Link>
        )
      })}
    </div>
  )
}
export function VotesPage() {
  const { id } = useParams()
  return id ? <Vote key={id} id={id} /> : <Directory />
}
function Directory() {
  useTitle('Голосования')
  const { user, isApproved } = useSession()
  const { data, error } = useApi('/votes')
  const [tab, choose] = useState('')
  const [query, search] = useState('')
  const [category, filter] = useState('')
  const [order, sort] = useState(filters[0])
  const [writing, compose] = useState(false)
  if (error) return <ErrorNote error={error} />
  if (!data) return <Loading />
  const current = tab || (data.items.some((x) => x.state === 'active') ? 'Голосования' : 'Идеи')
  const items = data.items.filter(
    (x) =>
      tabs[current].includes(x.state) &&
      (!category || x.rules.category === category) &&
      (order !== 'Мои' || x.author === user?.nickname) &&
      [x.title, x.author, x.body].join(' ').toLowerCase().includes(query.toLowerCase()),
  )
  if (order === 'Популярные') items.sort((a, b) => b.support + b.turnout - a.support - a.turnout)
  if (order === 'Обсуждаемые') items.sort((a, b) => b.comments - a.comments)
  return (
    <div className="council stack">
      <header className="pagehead">
        <h1>Голосования</h1>
        {isApproved && (
          <button className="btn go" onClick={() => compose(!writing)}>
            {writing ? 'Свернуть' : '+ Предложить идею'}
          </button>
        )}
      </header>
      {writing && <IdeaForm data={data} />}
      <div className="cv-tabs">
        {Object.keys(tabs).map((t) => (
          <button className="btn quiet" aria-pressed={t === current} key={t} onClick={() => choose(t)}>
            {t} · {data.items.filter((x) => tabs[t].includes(x.state)).length}
          </button>
        ))}
      </div>
      <div className="panel">
        <div className="cv-filters">
          <input
            className="input"
            type="search"
            placeholder="Поиск идей"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <select className="input" value={category} onChange={(e) => filter(e.target.value)}>
            <option value="">Все разделы</option>
            {data.settings.categories.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <select className="input" value={order} onChange={(e) => sort(e.target.value)}>
            {filters.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
        {current === 'Идеи' && (
          <p className="hint">
            Для новых идей нужно собрать {count(data.settings.threshold, 'подпись', 'подписи', 'подписей')} за {count(data.settings.collectDays, 'день', 'дня', 'дней')}
          </p>
        )}
        <VoteList items={items} />
        {!items.length && <p className="hint">Здесь пока пусто</p>}
      </div>
    </div>
  )
}

function Vote({ id }) {
  const { data, error, setData, reload } = useApi('/votes/' + id)
  const { user, isApproved } = useSession()
  const x = data?.item
  const [selection, pick] = useState(null)
  const [editing, setEditing] = useState(false)
  const [run, busy] = useAction()
  useTitle(x?.title || 'Голосование')
  useEffect(() => {
    if (!x?.deadline) return
    const timer = setInterval(reload, 15000)
    return () => clearInterval(timer)
  }, [x?.deadline, reload])
  if (error) return <ErrorNote error={error} />
  if (!x) return <Loading />
  const { rules, state } = x
  const choices = selection ?? x.choices
  async function send(action, b) {
    const result = await run(() => api.post('/votes/' + id + '/' + action, b), action === 'ballot' ? 'Голос учтён' : null)
    if (result) {
      setData(result)
      pick(null)
      setEditing(false)
    }
  }
  return (
    <div className="council stack">
      <Link className="cv-back" to="/votes">← Голосования</Link>
      <header className="cv-head">
        <div className="cv-card-top">
          <Pill state={state} />
          <span className="cv-cat">{rules.category}</span>
        </div>
        <h1>{x.title}</h1>
        <div className="cv-card-meta">
          <PlayerHead nickname={x.author} size={22} />
          <Link className="cv-nick" to={'/players/' + x.author}>{x.author}</Link>
          {x.owner && <span>Исполнитель {x.owner}</span>}
          {!!x.deadline && (
            <span>
              до <LocalDate value={x.deadline} />
            </span>
          )}
          {rules.minHours > 0 && <span>от {count(rules.minHours, 'часа', 'часов', 'часов')} в игре</span>}
        </div>
      </header>
      <section className="panel stack">
        <Body value={x.body} />
        {state === 'idea' && (
          <>
            <Meter tone="wait" value={x.support} max={rules.threshold} label={x.support + ' из ' + count(rules.threshold, 'подписи', 'подписей', 'подписей')} />
            <div className="row">
              {isApproved && (
                <button className="btn go" disabled={busy} onClick={() => send('support', { support: !x.supported })}>
                  {x.supported ? 'Отозвать подпись' : 'Поддержать'}
                </button>
              )}
            </div>
          </>
        )}
        {state === 'merged' && <Link to={'/votes/' + x.destination}>К объединённой идее →</Link>}
        {(state === 'active' || x.result) && (() => {
          const chart = x.breakdown && !(state === 'active' && editing)
          return (
            <>
              {!chart && (
                <Meter
                  tone={tone(state)}
                  value={x.turnout}
                  max={rules.quorum}
                  label={'Проголосовали ' + x.turnout + ' · кворум ' + rules.quorum}
                />
              )}
              {rules.mode === 'yes' && (
                <small>Для принятия нужно {rules.percent}% за. Воздержавшиеся учитываются только в кворуме.</small>
              )}
              {chart ? (
                <Tally x={x} />
              ) : (
                rules.options.map((o, i) =>
                  x.result ? (
                    <div className="cv-result" key={i}>
                      <Meter tone="ok" value={x.result.totals[i]} max={x.turnout || 1} label={o + ' · ' + count(x.result.totals[i], 'голос', 'голоса', 'голосов')} />
                    </div>
                  ) : (
                    <label className="cv-choice" key={i}>
                      <input
                        disabled={!isApproved}
                        type={rules.mode === 'multiple' ? 'checkbox' : 'radio'}
                        checked={choices.includes(i)}
                        onChange={(e) =>
                          pick(
                            rules.mode === 'multiple' ? (e.target.checked ? [...choices, i] : choices.filter((j) => j !== i)) : [i],
                          )
                        }
                      />
                      <span>{o}</span>
                    </label>
                  ),
                )
              )}
              {chart && (
                <div className="cv-tally-foot">
                  <span>
                    {'Всего ' + count(x.breakdown.voters, 'голос', 'голоса', 'голосов') + ' · кворум ' + rules.quorum}
                    {x.breakdown.voters >= rules.quorum ? ' набран' : ''}
                  </span>
                  {state === 'active' && isApproved && (
                    <button type="button" className="cv-link" onClick={() => { pick(x.choices); setEditing(true) }}>
                      Изменить голос
                    </button>
                  )}
                </div>
              )}
              {x.result && !x.result.quorum && <span className="cv-pill off">Кворум не набран</span>}
              {state === 'active' && isApproved && !chart && (
                <div className="row">
                  <button className="btn go" disabled={busy || !choices.length} onClick={() => send('ballot', { choices })}>
                    {x.choices.length ? 'Сохранить голос' : 'Проголосовать'}
                  </button>
                  {editing && (
                    <button type="button" className="btn" disabled={busy} onClick={() => { pick(null); setEditing(false) }}>
                      Отмена
                    </button>
                  )}
                </div>
              )}
            </>
          )
        })()}
        {x.history.map((h) => (
          <div className="cv-history" key={h.seq}>
            <small>
              <LocalDate value={h.created} /> · {h.actor} · {labels[h.state]}
            </small>
            {h.note && <Body value={h.note} />}
          </div>
        ))}
      </section>
      {state === 'revision' && x.author === user?.nickname && (
        <IdeaForm edit={x} data={{ items: [], settings: { categories: [rules.category] } }} onDone={reload} />
      )}
      <Discussion id={id} key={id} />
    </div>
  )
}
