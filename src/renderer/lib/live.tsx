import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'

export interface ChatLine {
  id: string
  seq: number
  ts: number
  nickname: string
  displayName?: string
  message: string
  source?: string
  dimension?: string
  head?: string
  replyTo?: string | null
  hidden?: boolean
}

export interface UnreadCounts {
  dm?: number
  tickets?: number
  notices?: number
  friends?: number
}

type Listener = (event: string, data: any) => void

interface LiveContextValue {
  connected: boolean
  globalChat: ChatLine[]
  unread: UnreadCounts
  subscribe: (fn: Listener) => () => void
}

const LiveContext = createContext<LiveContextValue>({
  connected: false,
  globalChat: [],
  unread: {},
  subscribe: () => () => {},
})

const LIVE_EVENTS = [
  'identity',
  'clan',
  'clan-hide',
  'dm',
  'dm-read',
  'dm-delete',
  'react',
  'friends',
  'presence',
  'avatar',
  'group',
  'group-message',
  'inbox-prefs',
  'relation',
  'voice',
]

export const LiveProvider: React.FC<{
  userKey: string
  enabled: boolean
  children: React.ReactNode
}> = ({ userKey, enabled, children }) => {
  const [connected, setConnected] = useState(false)
  const [globalChat, setGlobalChat] = useState<ChatLine[]>([])
  const [unread, setUnread] = useState<UnreadCounts>({})
  const listenersRef = useRef<Set<Listener>>(new Set())

  const subscribe = useCallback((fn: Listener) => {
    listenersRef.current.add(fn)
    return () => {
      listenersRef.current.delete(fn)
    }
  }, [])

  useEffect(() => {
    if (!enabled) {
      setConnected(false)
      return
    }

    let closed = false
    const emit = (event: string, data: any) => {
      for (const fn of listenersRef.current) {
        try {
          fn(event, data)
        } catch {
          // ignore listener error
        }
      }
    }

    fetch('/api/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!closed && d && Array.isArray(d.chat)) {
          setGlobalChat(d.chat.slice(-120))
        }
      })
      .catch(() => {})

    const source = new EventSource('/api/live')
    let dropped = false

    source.onopen = () => {
      setConnected(true)
      if (dropped) {
        dropped = false
        emit('identity', { what: 'reconnect' })
      }
    }

    source.onerror = () => {
      dropped = true
      setConnected(false)
    }

    source.addEventListener('unread', (e) => {
      try {
        const d = JSON.parse((e as MessageEvent).data)
        setUnread(d || {})
        emit('unread', d)
      } catch {}
    })

    source.addEventListener('chat', (e) => {
      try {
        const data = JSON.parse((e as MessageEvent).data)
        const msgs: ChatLine[] = Array.isArray(data?.messages) ? data.messages : []
        setGlobalChat((cur) => {
          if (data?.reset) return msgs.slice(-120)
          const map = new Map(msgs.map((m) => [m.id, m]))
          const kept = cur.map((m) => map.get(m.id) || m)
          const known = new Set(cur.map((m) => m.id))
          return [...kept, ...msgs.filter((m) => !known.has(m.id))]
            .sort((a, b) => (a.seq || 0) - (b.seq || 0))
            .slice(-120)
        })
        emit('chat', data)
      } catch {}
    })

    source.addEventListener('chat-hide', (e) => {
      try {
        const data = JSON.parse((e as MessageEvent).data)
        setGlobalChat((cur) =>
          data.keep
            ? cur.map((m) => (m.id === data.id ? { ...m, hidden: Boolean(data.hidden) } : m))
            : cur.filter((m) => m.id !== data.id)
        )
        emit('chat-hide', data)
      } catch {}
    })

    for (const ev of LIVE_EVENTS) {
      source.addEventListener(ev, (e) => {
        try {
          emit(ev, JSON.parse((e as MessageEvent).data))
        } catch {}
      })
    }

    return () => {
      closed = true
      source.close()
    }
  }, [userKey, enabled])

  return (
    <LiveContext.Provider value={{ connected, globalChat, unread, subscribe }}>
      {children}
    </LiveContext.Provider>
  )
}

export function useLive(): LiveContextValue {
  return useContext(LiveContext)
}
