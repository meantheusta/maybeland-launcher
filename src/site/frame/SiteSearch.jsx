/* Поиск по сайту: иконка в шапке, полноэкранное окно, живые результаты.
   / открывает (Ctrl+K браузеры забирают себе), ↑↓ выбирают, Enter переходит, Esc закрывает. */
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { api } from '../lib/api'
import { useSession } from '../lib/state'
import { Head, Icon } from '../ui/kit'
import './search.css'

const RECENT_KEY = 'ml-search-recent'
const RECENT_MAX = 6

const readRecent = () => {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]')
    return Array.isArray(list) ? list.filter((item) => typeof item === 'string').slice(0, RECENT_MAX) : []
  } catch {
    return []
  }
}
const writeRecent = (list) => {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list))
  } catch {
    /* приватный режим */
  }
}

const norm = (value) => String(value || '').toLowerCase().replace(/ё/g, 'е')

const QUICK = [
  ['Правила', '/about/rules', 'lock'],
  ['FAQ', '/about/faq', 'heart'],
  ['Карта', '/map', 'map'],
  ['Кланы', '/clans', 'shield'],
  ['Игроки', '/players', 'users'],
  ['Форум', '/forum', 'chat'],
  ['Галерея', '/about/gallery', 'image'],
]
const QUICK_APPROVED = [
  ['Сообщения', '/messages', 'chat'],
  ['Регионы', '/regions', 'map'],
]

function Mark({ text, words }) {
  if (!words.length) return text
  const lower = norm(text)
  const marks = []
  for (const word of words) {
    let at = lower.indexOf(word)
    while (at >= 0) {
      marks.push([at, at + word.length])
      at = lower.indexOf(word, at + word.length)
    }
  }
  if (!marks.length) return text
  marks.sort((a, b) => a[0] - b[0])
  const merged = []
  for (const mark of marks) {
    const last = merged[merged.length - 1]
    if (last && mark[0] <= last[1]) last[1] = Math.max(last[1], mark[1])
    else merged.push([...mark])
  }
  const out = []
  let cursor = 0
  merged.forEach(([from, to], index) => {
    if (from > cursor) out.push(text.slice(cursor, from))
    out.push(<mark key={index}>{text.slice(from, to)}</mark>)
    cursor = to
  })
  if (cursor < text.length) out.push(text.slice(cursor))
  return out
}

/* Переход на якорь: страница ещё грузит данные, поэтому ждём элемент. */
function scrollToHash(hash) {
  if (!hash) return
  let tries = 0
  const timer = setInterval(() => {
    tries += 1
    let id = hash.slice(1)
    try {
      id = decodeURIComponent(id)
    } catch {
      /* оставляем как есть */
    }
    const el = document.getElementById(id)
    if (el) {
      el.scrollIntoView({ block: 'start' })
      clearInterval(timer)
    } else if (tries > 25) clearInterval(timer)
  }, 80)
}

const isTyping = (target) => {
  const tag = target?.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable
}

export function useSearchHotkeys(open, { enabled = true }) {
  useEffect(() => {
    if (!enabled) return undefined
    const onKey = (event) => {
      if (event.defaultPrevented) return
      const key = event.key
      if (key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !isTyping(event.target)) {
        event.preventDefault()
        open()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, enabled])
}

export function SearchButton({ onOpen }) {
  return (
    <button type="button" className="search-btn" onClick={onOpen} aria-label="Поиск по сайту" title="Поиск ( / )" aria-haspopup="dialog">
      <Icon name="search" size={18} />
    </button>
  )
}

export function SiteSearch({ open, onClose }) {
  const navigate = useNavigate()
  const { isApproved } = useSession()
  const [query, setQuery] = useState('')
  const [result, setResult] = useState({ q: '', query: '', groups: [] })
  const [loading, setLoading] = useState(false)
  const [active, setActive] = useState(0)
  const [recent, setRecent] = useState(readRecent)
  const inputRef = useRef(null)
  const bodyRef = useRef(null)
  const boxRef = useRef(null)
  const cache = useRef(new Map())
  const opener = useRef(null)

  const trimmed = query.trim()

  useEffect(() => {
    if (!open) return undefined
    opener.current = document.activeElement
    setQuery('')
    setActive(0)
    setRecent(readRecent())
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    requestAnimationFrame(() => inputRef.current?.focus())
    return () => {
      document.body.style.overflow = previous
      const back = opener.current
      if (back && typeof back.focus === 'function' && document.contains(back)) back.focus()
    }
  }, [open])

  // Живой поиск: короткая задержка, устаревшие ответы отбрасываются.
  useEffect(() => {
    if (!open || !trimmed) {
      setLoading(false)
      return undefined
    }
    const hit = cache.current.get(trimmed)
    if (hit) {
      setResult(hit)
      setLoading(false)
      return undefined
    }
    let alive = true
    setLoading(true)
    const timer = setTimeout(async () => {
      try {
        const data = await api.get(`/search?q=${encodeURIComponent(trimmed)}`)
        const next = { q: trimmed, query: data.query || trimmed, groups: data.groups || [] }
        if (cache.current.size > 60) cache.current.clear()
        cache.current.set(trimmed, next)
        if (alive) setResult(next)
      } catch {
        if (alive) setResult({ q: trimmed, query: trimmed, groups: [], failed: true })
      } finally {
        if (alive) setLoading(false)
      }
    }, 120)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [trimmed, open])

  const remember = useCallback((text) => {
    const value = text.trim()
    if (value.length < 2) return
    setRecent((list) => {
      const next = [value, ...list.filter((item) => norm(item) !== norm(value))].slice(0, RECENT_MAX)
      writeRecent(next)
      return next
    })
  }, [])

  const go = useCallback(
    (to) => {
      onClose()
      navigate(to)
      const hash = to.split('#')[1]
      if (hash) scrollToHash(`#${hash}`)
    },
    [navigate, onClose],
  )

  const quick = useMemo(() => [...QUICK, ...(isApproved ? QUICK_APPROVED : [])], [isApproved])
  const fresh = trimmed && result.q === trimmed
  const words = useMemo(() => (fresh ? norm(result.query).split(/\s+/).filter(Boolean) : norm(trimmed).split(/\s+/).filter(Boolean)), [fresh, result.query, trimmed])

  // Один плоский список для клавиатуры: недавние, быстрые ссылки или результаты.
  const sections = useMemo(() => {
    if (!trimmed) {
      const out = []
      if (recent.length) out.push({ key: 'recent', label: 'Недавние', clear: true, items: recent.map((text) => ({ id: `r:${text}`, kind: 'recent', title: text, icon: 'clock', text })) })
      out.push({ key: 'quick', label: 'Разделы', items: quick.map(([title, to, icon]) => ({ id: `q:${to}`, kind: 'link', title, to, icon })) })
      return out
    }
    if (!fresh) return []
    if (!result.groups.length) return [{ key: 'quick', label: 'Разделы', items: quick.map(([title, to, icon]) => ({ id: `q:${to}`, kind: 'link', title, to, icon })), plain: true }]
    return result.groups.map((group) => ({
      key: group.key,
      label: group.label,
      items: group.items.map((item) => ({ id: `${group.key}:${item.to}:${item.title}`, kind: 'hit', ...item })),
    }))
  }, [trimmed, fresh, result, recent, quick])

  const flat = useMemo(() => sections.flatMap((section) => section.items), [sections])
  const empty = Boolean(trimmed) && fresh && !result.groups.length
  const current = empty ? -1 : active

  useEffect(() => {
    setActive(0)
  }, [trimmed, fresh, recent.length])

  useEffect(() => {
    bodyRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const pick = useCallback(
    (item) => {
      if (!item) return
      if (item.kind === 'recent') {
        setQuery(item.text)
        inputRef.current?.focus()
        return
      }
      if (item.kind === 'hit') remember(trimmed)
      go(item.to)
    },
    [go, remember, trimmed],
  )

  const removeRecent = (text) => {
    setRecent((list) => {
      const next = list.filter((item) => item !== text)
      writeRecent(next)
      return next
    })
    inputRef.current?.focus()
  }

  const clearRecent = () => {
    setRecent([])
    writeRecent([])
    inputRef.current?.focus()
  }

  const onKey = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      if (query) setQuery('')
      else onClose()
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((value) => (flat.length ? (value + 1) % flat.length : 0))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((value) => (flat.length ? (value - 1 + flat.length) % flat.length : 0))
    } else if (event.key === 'PageDown' || event.key === 'PageUp') {
      event.preventDefault()
      setActive((value) => Math.max(0, Math.min(flat.length - 1, value + (event.key === 'PageDown' ? 6 : -6))))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      pick(flat[current])
    } else if (event.key === 'Tab') {
      // Фокус не уходит за окно.
      const nodes = [...boxRef.current.querySelectorAll('input, button:not([tabindex="-1"])')]
      if (!nodes.length) return
      const first = nodes[0]
      const last = nodes[nodes.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
  }

  let index = -1
  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="ss"
          role="dialog"
          aria-modal="true"
          aria-label="Поиск по сайту"
          ref={boxRef}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onKeyDown={(event) => {
            if (event.target !== inputRef.current && event.key === 'Escape') {
              event.preventDefault()
              onClose()
            } else if (event.key === 'Tab') onKey(event)
          }}
        >
          <div className="ss-bar">
            <div className="ss-field">
              <Icon name="search" size={20} />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => event.key !== 'Tab' && onKey(event)}
                placeholder="Поиск"
                aria-label="Поиск по сайту"
                role="combobox"
                aria-expanded="true"
                aria-controls="ss-list"
                aria-activedescendant={flat.length && current >= 0 ? `ss-${current}` : undefined}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck="false"
                enterKeyHint="search"
                maxLength={80}
              />
              {loading ? <span className="ss-spin" aria-hidden="true" /> : null}
              {query ? (
                <button type="button" className="ss-clear" onClick={() => (setQuery(''), inputRef.current?.focus())} aria-label="Очистить">
                  <Icon name="x" size={12} />
                </button>
              ) : null}
            </div>
            <button type="button" className="ss-close" onClick={onClose}>
              <span>Закрыть</span>
              <kbd>Esc</kbd>
            </button>
          </div>

          <div
            className="ss-body"
            ref={bodyRef}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) onClose()
            }}
          >
            <div className="ss-col" id="ss-list" role="listbox" aria-label="Результаты">
              {empty ? (
                <p className="ss-none">
                  Ничего не найдено по «<b>{trimmed}</b>»
                </p>
              ) : null}
              {result.failed && result.q === trimmed ? <p className="ss-none">Поиск сейчас недоступен</p> : null}
              {sections.map((section) => (
                <Fragment key={section.key}>
                  <div className="ss-group" role="presentation">
                    <span>{section.label}</span>
                    {section.clear ? (
                      <button type="button" className="ss-link" onClick={clearRecent} tabIndex={-1}>
                        Очистить
                      </button>
                    ) : null}
                  </div>
                  {section.items.map((item) => {
                    index += 1
                    const mine = index
                    return (
                      <div
                        key={item.id}
                        id={`ss-${mine}`}
                        role="option"
                        aria-selected={mine === current}
                        data-active={mine === current}
                        className="ss-item"
                        onMouseMove={() => mine !== active && setActive(mine)}
                        onClick={() => pick(item)}
                      >
                        <span className="ss-ico">
                          {item.nick ? <Head nickname={item.nick} avatar={item.avatar || ''} size={26} /> : <Icon name={item.icon || 'arrow'} size={15} />}
                        </span>
                        <span className="ss-text">
                          <b>{item.kind === 'hit' ? <Mark text={item.title} words={words} /> : item.title}</b>
                          {item.snippet ? (
                            <small>
                              <Mark text={item.snippet} words={words} />
                            </small>
                          ) : item.sub ? (
                            <small>{item.sub}</small>
                          ) : null}
                        </span>
                        {item.kind === 'recent' ? (
                          <button
                            type="button"
                            className="ss-x"
                            tabIndex={-1}
                            aria-label={`Убрать «${item.title}»`}
                            onClick={(event) => {
                              event.stopPropagation()
                              removeRecent(item.text)
                            }}
                          >
                            <Icon name="x" size={11} />
                          </button>
                        ) : mine === current ? (
                          <kbd className="ss-enter">↵</kbd>
                        ) : null}
                      </div>
                    )
                  })}
                </Fragment>
              ))}
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}
