import { useBrowserLayoutEffect } from '../lib/layout'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { fmtStamp, fmtTime } from '../lib/format'
import { Head } from '../ui/kit'
import { CIcon } from './icons'
import { MessageFiles } from './Files'
import { MessageMenu, Reactions, useLongPress } from './Menu'
import { buildRows, dayLabel, same } from './model'
import { Rich, TagMark, hasMention } from './richtext'

const hue = (nick = '') => {
  let h = 0
  for (const ch of nick) h = (h * 31 + ch.charCodeAt(0)) % 360
  return h
}

const MUTES = [
  [10, 'Заглушить на 10 мин'],
  [60, 'Заглушить на 1 час'],
  [1440, 'Заглушить на сутки'],
]

async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value)
  } catch {
    const area = document.createElement('textarea')
    area.value = value
    document.body.append(area)
    area.select()
    document.execCommand('copy')
    area.remove()
  }
}

/* ---------------------------------------------------------------------------
   Цитата ответа
   ------------------------------------------------------------------------ */

function Quote({ reply, onJump, available }) {
  const body = (
    <>
      <b>{reply.nickname}</b>
      <span>{reply.text || 'Сообщение недоступно'}</span>
    </>
  )
  return available ? (
    <button type="button" className="cm-quote" onClick={() => onJump(reply.id)} aria-label={`К сообщению ${reply.nickname}`}>
      {body}
    </button>
  ) : (
    <div className="cm-quote is-static">{body}</div>
  )
}

/** Items of the message menu for this reader. */
function menuItems(m, { me, actions, canModerate, canMute, setMuting }) {
  const own = same(m.nick, me)
  const settled = !m.status && !m.deleted && m.kind !== 'system'
  const items = []
  if (!settled) return items
  if (actions.reply && !m.hidden) items.push({ id: 'reply', label: 'Ответить', onSelect: () => actions.reply(m) })
  if (m.body) items.push({ id: 'copy', label: 'Копировать текст', onSelect: () => copyText(m.body) })
  if (own && actions.remove) items.push({ id: 'remove', label: 'Удалить', danger: true, onSelect: () => actions.remove(m) })
  else if (canModerate && actions.moderate) items.push({ id: 'remove', label: 'Удалить', danger: true, onSelect: () => actions.moderate(m) })
  if (canModerate && actions.hide) {
    if (m.hidden) items.push({ id: 'restore', label: 'Вернуть', onSelect: () => actions.hide(m, false) })
    else if (!own) items.push({ id: 'hide', label: 'Удалить', danger: true, onSelect: () => actions.hide(m, true) })
  }
  if (canMute && !own && actions.mute) items.push({ id: 'mute', label: 'Заглушить…', keep: true, onSelect: () => setMuting(true) })
  return items
}

/* ---------------------------------------------------------------------------
   Строка сообщения
   ------------------------------------------------------------------------ */

function Line({ row, me, variant, people, ids, actions, canModerate, canMute, menu, setMenu, onJump, lastOwnRead }) {
  const m = row.m
  const own = same(m.nick, me)
  const person = people?.get(String(m.nick).toLowerCase())
  const mention = !own && hasMention(m.body, me)
  const [muting, setMuting] = useState(false)
  const failed = m.status === 'failed'
  const sending = m.status === 'sending'
  const settled = !m.status && !m.deleted && m.kind !== 'system'
  const items = menuItems(m, { me, actions, canModerate, canMute, setMuting })
  const canReact = settled && !m.hidden && Boolean(actions.react)
  const hasMenu = settled && (items.length > 0 || canReact)
  const isOpen = menu?.id === m.id
  const openAt = (at) => hasMenu && setMenu({ id: m.id, at })
  const press = useLongPress(openAt)
  const onContextMenu = (event) => {
    if (!hasMenu || event.target.closest('a[href]:not(.cm-nick), input, textarea')) return
    event.preventDefault()
    openAt({ x: event.clientX, y: event.clientY, touch: event.nativeEvent.pointerType === 'touch' })
  }
  const mine = (m.reactions || []).filter((r) => r.users.some((u) => same(u, me))).map((r) => r.emoji)
  const react = canReact ? (emoji) => actions.react(m, emoji) : null

  const status = failed ? (
    <div className="cm-fail" role="alert">
      <span>Не отправлено{m.error ? `: ${m.error}` : ''}</span>
      <button type="button" onClick={() => actions.retry?.(m)}>Повторить</button>
      <button type="button" onClick={() => actions.discard?.(m)}>Убрать</button>
    </div>
  ) : null

  const muteRow = muting ? (
    <div className="cm-mutes" role="group" aria-label={`Заглушить ${m.nick}`}>
      <span>Заглушить {m.nick}:</span>
      {MUTES.map(([minutes, label]) => (
        <button
          key={minutes}
          type="button"
          onClick={() => {
            setMuting(false)
            actions.mute(m, minutes)
          }}
        >
          {label.replace('Заглушить на ', '')}
        </button>
      ))}
      <button type="button" onClick={() => setMuting(false)}>Отмена</button>
    </div>
  ) : null

  const menuEl = isOpen ? (
    <MessageMenu at={menu.at} onClose={() => setMenu(null)} items={items} onReact={react} mine={mine} />
  ) : null
  const chips = <Reactions list={m.reactions} me={me} onToggle={react} />

  const cls = ['cm', `cm-v-${variant}`, own && 'is-own', mention && 'is-mention', m.hidden && 'is-hidden', sending && 'is-sending', failed && 'is-failed', isOpen && 'is-open', m.deleted && 'is-deleted', row.joined && 'is-joined', hasMenu && 'has-menu']
    .filter(Boolean)
    .join(' ')

  if (m.kind === 'system') {
    return (
      <div className="cm-system" data-id={m.id} role="note">
        <b>{m.nick}</b> {m.body}
        <time dateTime={new Date(m.ts).toISOString()} title={fmtStamp(m.ts)}>{fmtTime(m.ts)}</time>
      </div>
    )
  }

  const text = m.replyTo && m.body && m.body.toLowerCase().startsWith(`@${m.replyTo.nickname.toLowerCase()} `) ? m.body.slice(m.replyTo.nickname.length + 2) : m.body

  if (variant === 'dm') {
    const onlyMedia = !m.deleted && !text && (m.attachments || []).length > 0 && m.attachments.every((a) => a.type === 'image' || a.type === 'gif')
    return (
      <article className={cls} data-id={m.id} onContextMenu={onContextMenu} {...press}>
        <div className={onlyMedia ? 'cm-bubble is-media' : 'cm-bubble'}>
          {m.replyTo ? <Quote reply={m.replyTo} onJump={onJump} available={ids.has(String(m.replyTo.id))} /> : null}
          {m.deleted ? (
            <p className="cm-body dim">Сообщение удалено</p>
          ) : text ? (
            <p className="cm-body">
              <Rich text={text} me={me} />
            </p>
          ) : null}
          <MessageFiles items={m.attachments} />
          <span className="cm-meta">
            <time dateTime={new Date(m.ts).toISOString()} title={fmtStamp(m.ts)}>{fmtTime(m.ts)}</time>
            {own && lastOwnRead && !sending && !failed ? <span className="cm-read">прочитано</span> : null}
            {sending ? <span className="cm-read">отправка…</span> : null}
          </span>
        </div>
        {chips}
        {status}
        {muteRow}
        {menuEl}
      </article>
    )
  }

  const name = m.name || m.nick
  const small = variant === 'compact'

  return (
    <article className={cls} data-id={m.id} onContextMenu={onContextMenu} {...press}>
      <div className="cm-gutter">
        {row.joined ? (
          <time className="cm-hour" dateTime={new Date(m.ts).toISOString()} title={fmtStamp(m.ts)}>{fmtTime(m.ts)}</time>
        ) : (
          <Link to={`/players/${encodeURIComponent(m.nick)}`} tabIndex={-1} aria-hidden="true">
            <Head nickname={m.nick} size={small ? 24 : 36} />
          </Link>
        )}
      </div>
      <div className="cm-main">
        {row.joined ? null : (
          <header className="cm-head">
            <TagMark markup={person?.customTag} />
            <Link to={`/players/${encodeURIComponent(m.nick)}`} className="cm-nick" style={{ '--h': hue(m.nick) }}>
              {name}
            </Link>
            
            {m.source === 'web' ? <span className="cm-flag">сайт</span> : null}
            <time dateTime={new Date(m.ts).toISOString()} title={fmtStamp(m.ts)}>{fmtTime(m.ts)}</time>
          </header>
        )}
        {m.replyTo ? <Quote reply={m.replyTo} onJump={onJump} available={ids.has(String(m.replyTo.id))} /> : null}
        {m.deleted ? (
          <p className="cm-body dim">Сообщение удалено</p>
        ) : text ? (
          <p className="cm-body">
            <Rich text={text} me={me} />
            {m.hidden ? <span className="cm-flag is-warn">скрыто</span> : null}
          </p>
        ) : null}
        <MessageFiles items={m.attachments} />
        {chips}
        {sending ? <span className="cm-sending">отправка…</span> : null}
        {status}
        {muteRow}
      </div>
      {menuEl}
    </article>
  )
}

/* ---------------------------------------------------------------------------
   Лента без собственной прокрутки: тикеты, заявки, виджеты
   ------------------------------------------------------------------------ */

export function MessageRows({ messages, me = '', variant = 'room', people, group = true, seenTs = 0, actions = {}, canModerate = false, canMute = false, onJump = () => {} }) {
  const [menu, setMenu] = useState(null)
  const rows = useMemo(() => buildRows(messages, { me, seenTs, group: group && variant !== 'dm' }), [messages, me, seenTs, group, variant])
  const ids = useMemo(() => new Set(messages.map((m) => String(m.id))), [messages])
  const lastOwn = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) if (same(messages[i].nick, me)) return messages[i].id
    return null
  }, [messages, me])
  const lastOwnRead = (m) => m.id === lastOwn && Boolean(m.readAt)

  return rows.map((row) => {
    if (row.type === 'day') {
      return (
        <div key={row.key} className="cm-day" role="separator">
          <time dateTime={new Date(row.ts).toISOString()}>{dayLabel(row.ts)}</time>
        </div>
      )
    }
    if (row.type === 'new') {
      return (
        <div key={row.key} className="cm-new" role="separator" data-new>
          <span>Новые сообщения</span>
        </div>
      )
    }
    return (
      <Fragment key={row.key}>
        <Line
          row={row}
          me={me}
          variant={variant}
          people={people}
          ids={ids}
          actions={actions}
          canModerate={canModerate}
          canMute={canMute}
          menu={menu}
          setMenu={setMenu}
          onJump={onJump}
          lastOwnRead={lastOwnRead(row.m)}
        />
      </Fragment>
    )
  })
}

/* ---------------------------------------------------------------------------
   Прокручиваемая лента: подгрузка вверх, автоскролл только у нижнего края
   ------------------------------------------------------------------------ */

const NEAR = 56

export function Thread({
  messages,
  me,
  variant = 'room',
  people,
  seenTs = 0,
  hasMore = false,
  loadingOlder = false,
  onLoadOlder,
  onBottom,
  actions = {},
  canModerate = false,
  canMute = false,
  empty,
  label,
  className = '',
  focus = null,
}) {
  const box = useRef(null)
  const inner = useRef(null)
  const pin = useRef(true)
  const snap = useRef({ first: null, last: null, height: 0, top: 0 })
  const [fresh, setFresh] = useState(0)
  const [far, setFar] = useState(false)

  const toBottom = useCallback((smooth = false) => {
    const el = box.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
  }, [])

  useBrowserLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const prev = snap.current
    const first = messages[0]?.id ?? null
    const last = messages.at(-1)?.id ?? null
    if (prev.first == null && prev.last == null) {
      const divider = el.querySelector('[data-new]')
      if (divider && divider.offsetTop > el.clientHeight * 0.6) el.scrollTop = Math.max(0, divider.offsetTop - 56)
      else toBottom()
    } else if (first !== prev.first && last === prev.last) {
      el.scrollTop = el.scrollHeight - prev.height + prev.top
    } else if (last !== prev.last) {
      const at = messages.findIndex((m) => m.id === prev.last)
      const added = at < 0 ? messages.slice(-1) : messages.slice(at + 1)
      const mine = added.some((m) => same(m.nick, me) || m.status)
      if (pin.current || mine) toBottom()
      else setFresh((n) => n + added.filter((m) => !same(m.nick, me)).length)
    }
    snap.current = { first, last, height: el.scrollHeight, top: el.scrollTop }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages])

  useEffect(() => {
    const el = box.current
    const content = inner.current
    if (!el || !content || typeof ResizeObserver === 'undefined') return undefined
    const watch = new ResizeObserver(() => {
      if (pin.current) toBottom()
      snap.current.height = el.scrollHeight
    })
    watch.observe(content)
    watch.observe(el)
    return () => watch.disconnect()
  }, [toBottom])

  const onScroll = (event) => {
    const el = event.currentTarget
    const gap = el.scrollHeight - el.scrollTop - el.clientHeight
    snap.current.top = el.scrollTop
    snap.current.height = el.scrollHeight
    const atBottom = gap < NEAR
    if (atBottom !== pin.current) {
      pin.current = atBottom
      onBottom?.(atBottom)
    }
    if (atBottom) setFresh(0)
    setFar(gap > 360)
  }

  useEffect(() => {
    onBottom?.(pin.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const sentinel = useRef(null)
  useEffect(() => {
    const el = sentinel.current
    if (!el || !hasMore || loadingOlder || !onLoadOlder || typeof IntersectionObserver === 'undefined') return undefined
    const watch = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) onLoadOlder()
    }, { root: box.current, rootMargin: '160px 0px 0px 0px' })
    watch.observe(el)
    return () => watch.disconnect()
  }, [hasMore, loadingOlder, onLoadOlder, messages.length])

  const jump = useCallback((id) => {
    const el = box.current
    const target = el?.querySelector(`[data-id="${CSS.escape(String(id))}"]`)
    if (!el || !target) return
    el.scrollTo({ top: Math.max(0, target.offsetTop - el.clientHeight / 3), behavior: 'smooth' })
    target.classList.add('is-flash')
    setTimeout(() => target.classList.remove('is-flash'), 1400)
  }, [])


  // Jump to a message picked in the right panel (search result or media).
  useEffect(() => {
    if (!focus?.id) return undefined
    const timer = setTimeout(() => {
      const el = box.current
      if (el?.querySelector('[data-id="' + CSS.escape(String(focus.id)) + '"]')) {
        pin.current = false
        jump(focus.id)
      }
    }, 60)
    return () => clearTimeout(timer)
  }, [focus, jump])

  const back = () => {
    pin.current = true
    setFresh(0)
    toBottom(true)
  }

  return (
    <div className={`cm-thread ${className}`}>
      <div className="cm-scroll" ref={box} onScroll={onScroll} role="log" aria-live="polite" aria-relevant="additions" aria-label={label} tabIndex={0}>
        <div className="cm-inner" ref={inner}>
          {hasMore || loadingOlder ? (
            <div className="cm-older" ref={sentinel}>
              {loadingOlder ? (
                <span className="cm-spin">Загрузка</span>
              ) : (
                <button type="button" onClick={() => onLoadOlder?.()}>Показать ранние</button>
              )}
            </div>
          ) : null}
          {messages.length ? (
            <MessageRows
              messages={messages}
              me={me}
              variant={variant}
              people={people}
              seenTs={seenTs}
              actions={actions}
              canModerate={canModerate}
              canMute={canMute}
              onJump={jump}
            />
          ) : (
            empty
          )}
        </div>
      </div>
      {fresh > 0 ? (
        <button type="button" className="cm-jump is-new" onClick={back}>
          <CIcon name="down" />
          {fresh === 1 ? 'Новое сообщение' : `Новые сообщения · ${fresh}`}
        </button>
      ) : far ? (
        <button type="button" className="cm-jump" onClick={back} aria-label="Вниз">
          <CIcon name="down" size={16} />
        </button>
      ) : null}
    </div>
  )
}
