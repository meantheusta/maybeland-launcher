import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api } from './api'

/* ---------------------------------------------------------------------------
   Тосты
   ------------------------------------------------------------------------ */

const ToastCtx = createContext(null)

export function ToastHost({ children }) {
  const [items, setItems] = useState([])

  const push = useCallback((text, kind = 'ok') => {
    const id = Math.random().toString(36).slice(2)
    setItems((list) => [...list.slice(-3), { id, text, kind }])
    setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), kind === 'error' ? 6000 : 3200)
  }, [])

  const value = useMemo(
    () => ({ ok: (t) => push(t, 'ok'), error: (t) => push(t?.message || String(t), 'error') }),
    [push],
  )

  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={t.kind === 'error' ? 'toast error' : 'toast'}>
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

export const useToast = () => useContext(ToastCtx) || { ok() {}, error() {} }

/* ---------------------------------------------------------------------------
   Сессия и живой поток
   ------------------------------------------------------------------------ */

const SessionCtx = createContext(null)
const LiveCtx = createContext(null)

export function SessionProvider({ children, guest = false }) {
  const [state, setState] = useState({ loading: !guest, user: null, serverAddress: 'maybe-land.ru', discordUrl: '' })
  const [unread, setUnread] = useState({ messages: 0, tickets: 0, ownTickets: 0, clans: 0, clanInvites: 0, friends: 0 })

  const refresh = useCallback(async () => {
    try {
      const data = await api.get('/session')
      setState({ loading: false, user: data.user, serverAddress: data.serverAddress, discordUrl: data.discordUrl || '' })
      if (data.unread) setUnread(data.unread)
      return data.user
    } catch {
      setState((s) => ({ ...s, loading: false }))
      return null
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  // Теги, кланы и роли поменялись (или живой поток переподключился): перечитать сессию.
  useEffect(() => onLive((event) => {
    if (event === 'identity') refresh()
  }), [refresh])

  const value = useMemo(() => {
    const user = state.user
    return {
      ...state,
      unread,
      setUnread,
      isApproved: Boolean(user?.approved),
      refresh,
      async login(nickname, password) {
        const data = await api.post('/session', { nickname, password })
        await refresh()
        return data
      },
      async register(nickname, password) {
        const data = await api.post('/register', { nickname, password })
        await refresh()
        return data
      },
      async logout() {
        await api.del('/session')
        setState((s) => ({ ...s, user: null }))
        setUnread({ messages: 0, tickets: 0, ownTickets: 0, clans: 0, clanInvites: 0, friends: 0 })
      },
    }
  }, [state, unread, refresh])

  return (
    <SessionCtx.Provider value={value}>
      <LiveProvider userKey={state.user?.nickname || ''} onUnread={setUnread}>
        {children}
      </LiveProvider>
    </SessionCtx.Provider>
  )
}

export const useSession = () => useContext(SessionCtx)

const CHAT_KEEP = 200
const clanListeners = new Set()
const liveListeners = new Set()

export function onClanLine(listener) {
  clanListeners.add(listener)
  return () => clanListeners.delete(listener)
}

/** Every server event of the live stream: `listener(event, data)`. Chat rooms use it to stay current. */
export function onLive(listener) {
  liveListeners.add(listener)
  return () => liveListeners.delete(listener)
}

const CHAT_SEEN = 'ml-chat-seen'
const readSeen = () => {
  try {
    return Number(localStorage.getItem(CHAT_SEEN)) || 0
  } catch {
    return 0
  }
}

const sameNick = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase()

function LiveProvider({ userKey, onUnread, children }) {
  const [status, setStatus] = useState({ overview: null, online: null })
  const [chat, setChat] = useState([])
  const [connected, setConnected] = useState(false)
  const [lost, setLost] = useState(false)
  const [seen, setSeen] = useState(readSeen)
  const unreadRef = useRef(onUnread)
  unreadRef.current = onUnread

  useEffect(() => {
    let stop = false
    const timer = setTimeout(() => {
      setStatus((current) => (current.online === null ? { ...current, unknown: true } : current))
    }, 5000)

    api
      .get('/status')
      .then((data) => {
        if (!stop && data && typeof data.online === 'boolean') {
          setStatus({ overview: data.overview, online: data.online, open: data.open, opensAt: data.opensAt ?? null, unknown: false })
        }
      })
      .catch(() => {})

    const source = new EventSource('/api/live')
    let dropped = false
    source.onopen = () => {
      setConnected(true)
      setLost(false)
      // Пока связи не было, события об изменениях могли пропасть.
      if (dropped) {
        dropped = false
        emit('identity', { what: 'reconnect' })
      }
    }
    source.onerror = () => {
      dropped = true
      setConnected(false)
      setLost(true)
    }
    const emit = (event, data) => {
      for (const listener of liveListeners) listener(event, data)
    }
    source.addEventListener('status', (e) => setStatus({ ...JSON.parse(e.data), unknown: false }))
    source.addEventListener('unread', (e) => unreadRef.current(JSON.parse(e.data)))
    source.addEventListener('clan', (e) => {
      const line = JSON.parse(e.data)
      for (const listener of clanListeners) listener(line)
      emit('clan', line)
    })
    for (const event of ['identity', 'clan-hide', 'dm', 'dm-read', 'dm-delete', 'react', 'friends', 'presence', 'avatar', 'group', 'group-message', 'inbox-prefs', 'relation', 'voice']) {
      source.addEventListener(event, (e) => emit(event, JSON.parse(e.data)))
    }
    source.addEventListener('chat-hide', (e) => {
      const data = JSON.parse(e.data)
      if (!data.keep) setChat((current) => current.filter((m) => m.id !== data.id))
      else setChat((current) => current.map((m) => (m.id === data.id ? { ...m, hidden: Boolean(data.hidden) } : m)))
      emit('chat-hide', data)
    })
    source.addEventListener('chat', (e) => {
      const data = JSON.parse(e.data)
      const { messages, reset } = data
      setChat((current) => {
        if (reset) return messages
        const ids = new Map(messages.map((m) => [m.id, m]))
        const kept = current.map((m) => ids.get(m.id) || m)
        const known = new Set(current.map((m) => m.id))
        return [...kept, ...messages.filter((m) => !known.has(m.id))].sort((a, b) => a.seq - b.seq).slice(-CHAT_KEEP)
      })
      emit('chat', data)
    })

    return () => {
      stop = true
      clearTimeout(timer)
      source.close()
    }
  }, [userKey])

  // The first visit counts the existing history as read, so the badge only shows what arrives later.
  useEffect(() => {
    if (!seen && chat.length) {
      const latest = chat.at(-1).ts
      setSeen(latest)
      try {
        localStorage.setItem(CHAT_SEEN, String(latest))
      } catch {
        /* private mode */
      }
    }
  }, [seen, chat])

  const markChatSeen = useCallback((ts) => {
    setSeen((current) => {
      if (!ts || ts <= current) return current
      try {
        localStorage.setItem(CHAT_SEEN, String(ts))
      } catch {
        /* private mode */
      }
      return ts
    })
  }, [])

  const chatUnread = useMemo(() => chat.filter((m) => m.ts > seen && !m.hidden && !sameNick(m.nickname, userKey)).length, [chat, seen, userKey])

  const value = useMemo(
    () => ({ ...status, chat, connected, lost, chatUnread, chatSeen: seen, markChatSeen }),
    [status, chat, connected, lost, chatUnread, seen, markChatSeen],
  )
  return <LiveCtx.Provider value={value}>{children}</LiveCtx.Provider>
}

export const useLive = () =>
  useContext(LiveCtx) || { overview: null, online: null, chat: [], connected: false, lost: false, chatUnread: 0, chatSeen: 0, markChatSeen() {} }

/* ---------------------------------------------------------------------------
   Мелкие хуки
   ------------------------------------------------------------------------ */

// Server readers are scoped to one render. Only the browser owns a persistent cache.
export const InitialData = createContext(null)
export function useInitialData(path) {
  const read = useContext(InitialData)
  return read && path ? read(path) : null
}

const apiCache = new Map()
let apiEpoch = 0
const apiRefreshers = new Set()

/** Сбросить клиентский кэш GET-ответов и перечитать всё, что сейчас на экране. */
export function refreshCachedApi() {
  apiEpoch += 1
  apiCache.clear()
  for (const fn of [...apiRefreshers]) fn()
}

onLive((event) => {
  if (event === 'identity') refreshCachedApi()
})
export function primeApi(records) {
  for (const [path, data] of Object.entries(records)) {
    if (path.startsWith('/')) apiCache.set(path, { data, at: Date.now() })
  }
}

/** Fetch a GET path into the shared cache without forcing a loading state. */
export function prefetchApi(path) {
  if (!path) return Promise.resolve(null)
  const entry = apiCache.get(path)
  if (entry?.pending && entry.epoch === apiEpoch) return entry.pending
  const epoch = apiEpoch
  const pending = api
    .get(path)
    .then((data) => {
      // Ответ, начатый до сброса, устарел: в кэш его не кладём.
      if (epoch === apiEpoch) apiCache.set(path, { data, at: Date.now() })
      return data
    })
    .catch((error) => {
      const prev = apiCache.get(path)
      if (prev?.data != null) return prev.data
      apiCache.delete(path)
      throw error
    })
  apiCache.set(path, { data: entry?.data ?? null, at: entry?.at || 0, pending, epoch })
  return pending
}

export function useApi(path, deps = []) {
  const initial = useInitialData(path)
  const [state, setState] = useState(() => {
    const cached = initial != null ? { data: initial } : path ? apiCache.get(path) : null
    return { data: cached?.data ?? null, error: null, loading: Boolean(path) && cached?.data == null }
  })

  const reload = useCallback(async () => {
    if (!path) return null
    const epoch = apiEpoch
    try {
      const data = await prefetchApi(path)
      if (epoch !== apiEpoch) return null
      setState({ data, error: null, loading: false })
      return data
    } catch (error) {
      setState((s) => (s.data != null ? { ...s, loading: false } : { data: null, error, loading: false }))
      return null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps])

  useEffect(() => {
    if (!path) {
      setState({ data: null, error: null, loading: false })
      return undefined
    }
    const cached = apiCache.get(path)
    if (cached?.data != null) setState({ data: cached.data, error: null, loading: false })
    else setState({ data: null, error: null, loading: true })
    reload()
    return undefined
  }, [reload])

  useEffect(() => {
    apiRefreshers.add(reload)
    return () => apiRefreshers.delete(reload)
  }, [reload])

  const setData = useCallback(
    (updater) =>
      setState((s) => {
        const data = typeof updater === 'function' ? updater(s.data) : updater
        if (path) apiCache.set(path, { data, at: Date.now() })
        return { ...s, data }
      }),
    [path],
  )

  return { ...state, reload, setData }
}

/** Оборачивает асинхронное действие флагом занятости и тостами об ошибке. */
export function useAction() {
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  const run = useCallback(
    async (fn, success) => {
      setBusy(true)
      try {
        const result = await fn()
        if (success) toast.ok(success)
        return result ?? true
      } catch (error) {
        toast.error(error)
        return null
      } finally {
        setBusy(false)
      }
    },
    [toast],
  )

  return [run, busy]
}

export function useTitle(title) {
  const prerendered = Boolean(useContext(InitialData))
  useEffect(() => {
    // Preserve the server's full SEO title  at hydration.
    if (prerendered) return
    document.title = title ? `${title} — MaybeLand` : 'MaybeLand — ванильный SMP-сервер Minecraft'
  }, [title, prerendered])
}

/** Стабильный интервал без пересоздания на каждом рендере. */
export function useInterval(fn, ms) {
  const saved = useRef(fn)
  saved.current = fn
  useEffect(() => {
    if (!ms) return undefined
    // Скрытая вкладка не опрашивает сервер; при возврате — одно обновление сразу.
    const hidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden'
    const id = setInterval(() => {
      if (!hidden()) saved.current()
    }, ms)
    const onShow = () => {
      if (!hidden()) saved.current()
    }
    document.addEventListener('visibilitychange', onShow)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onShow)
    }
  }, [ms])
}
