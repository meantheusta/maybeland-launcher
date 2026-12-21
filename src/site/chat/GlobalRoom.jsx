import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { useLive, useSession, useToast } from '../lib/state'
import { onLive } from '../lib/state'
import { plural } from '../lib/format'
import { ChatComposer } from './Composer'
import { restrictionText } from '../lib/restrictions'
import { Thread } from './Thread'
import { FeedState, LinkLost, useOnReconnect } from './parts'
import { fromGlobal } from './model'
import { usePeople } from './people'
import { useChatLog } from './useChatLog'
import { useReactions } from './reactions'
import { useGate } from '../ui/Gate'
import { CIcon } from './icons'
import './chat.css'

const PAGE = 50

/** Общий чат сервера: используется и на /chat, и во вкладке хаба сообщений. */
export function GlobalRoom({ variant = 'page', onBack }) {
  const { online, overview, chatSeen, markChatSeen } = useLive()
  const { user, isApproved } = useSession()
  const gate = useGate()
  const closed = Boolean(gate.closed)
  const toast = useToast()
  const people = usePeople()
  const me = user?.nickname || ''
  const seenAtOpen = useRef(chatSeen)
  const [reply, setReply] = useState(null)
  const [atBottom, setAtBottom] = useState(true)

  const load = useCallback(
    async (before) => {
      const res = await api.get(before ? `/chat?before=${api.enc(before)}&limit=${PAGE}` : `/chat?limit=${PAGE + 10}`)
      return { messages: (res.messages || []).map(fromGlobal), hasMore: Boolean(res.hasMore) }
    },
    [],
  )
  const log = useChatLog({ load, me, roomKey: me })

  useEffect(
    () =>
      onLive((event, data) => {
        if (event === 'chat') log.merge((data.messages || []).map(fromGlobal))
        else if (event === 'chat-hide') {
          if (data.keep) log.patch(data.id, { hidden: Boolean(data.hidden) })
          else log.remove(data.id)
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [log.merge, log.patch, log.remove],
  )
  useOnReconnect(log.reload)

  const last = log.messages.filter((m) => !m.status).at(-1)
  useEffect(() => {
    if (!atBottom || !last) return undefined
    const mark = () => document.visibilityState === 'visible' && markChatSeen(last.ts)
    mark()
    document.addEventListener('visibilitychange', mark)
    return () => document.removeEventListener('visibilitychange', mark)
  }, [atBottom, last?.ts, markChatSeen]) // eslint-disable-line react-hooks/exhaustive-deps
  const canModerate = false
  const canMute = false
  const react = useReactions('chat', log.patch, isApproved)

  const actions = {
    reply: isApproved ? (m) => setReply({ id: m.id, nickname: m.nick, text: m.body.slice(0, 140) }) : undefined,
    react: isApproved ? react : undefined,
    remove: isApproved
      ? async (m) => {
          try {
            await api.post(`/chat/${api.enc(m.id)}/hide`, { hidden: true })
            if (canModerate) log.patch(m.id, { hidden: true })
            else log.remove(m.id)
          } catch (error) {
            toast.error(error)
          }
        }
      : undefined,
    hide: canModerate
      ? async (m, hidden) => {
          try {
            await api.post(`/chat/${api.enc(m.id)}/hide`, { hidden })
            log.patch(m.id, { hidden })
          } catch (error) {
            toast.error(error)
          }
        }
      : undefined,
    mute: canMute
      ? async (m, minutes) => {
          try {
            Promise.resolve()
            toast.ok(`${m.nick} заглушён`)
          } catch (error) {
            toast.error(error)
          }
        }
      : undefined,
    retry: log.retry,
    discard: log.discard,
  }

  const send = (text, to) => log.send(text, to, async () => {
    const res = await api.post('/chat', { message: text, replyTo: to?.id })
    return res.message ? fromGlobal(res.message) : null
  })

  let locked = null
  if (!user) locked = <><Link to="/login">Войдите</Link>, чтобы писать в чат.</>
  else if (!isApproved) locked = 'Писать можно после одобрения заявки.'
  else if (restrictionText(user, 'chat.public')) locked = restrictionText(user, 'chat.public')

  const count = overview?.server?.onlineCount
  const status = closed
    ? { dot: 'wait', text: 'сервер закрыт' }
    : { dot: online ? 'on' : online === false ? 'off' : 'wait', text: online === false ? 'сервер офлайн' : online ? (typeof count === 'number' ? `${count} ${plural(count, 'игрок', 'игрока', 'игроков')} в игре` : 'в эфире') : 'подключаемся' }
  const empty = log.status === 'ready' ? (
    <div className="cm-empty">
      <b>Здесь пока тихо</b>
      <span>Первое сообщение — ваше.</span>
    </div>
  ) : null

  const body = (
    <>
      {variant === 'hub' ? (
        <header className="msg-thread-head">
          {onBack ? (
            <button type="button" className="btn quiet sm msg-back" aria-label="К списку" onClick={onBack}>
              <CIcon name="back" size={18} />
            </button>
          ) : null}
          <span className="hub-hash" aria-hidden="true"><CIcon name="hash" size={20} /></span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <h2 className="msg-thread-name">Общий чат</h2>
            <p className="hint msg-thread-sub">
              <span className={`dot ${status.dot}`} /> {status.text}
            </p>
          </div>
          <span className="cm-room-hint hide-sm">В игре — с «!» в начале</span>
        </header>
      ) : (
        <header className="cm-room-head">
          <h1>Чат</h1>
          <span className="cm-room-meta">
            <span className={`dot ${status.dot}`} />
            {status.text}
          </span>
          <span className="cm-room-hint">В игре — с «!» в начале</span>
        </header>
      )}
      <LinkLost />
      {(
        <Thread
          messages={log.messages}
          me={me}
          people={people}
          seenTs={seenAtOpen.current}
          hasMore={log.hasMore}
          loadingOlder={log.loadingOlder}
          onLoadOlder={log.loadOlder}
          onBottom={setAtBottom}
          actions={actions}
          canModerate={canModerate}
          canMute={canMute}
          label="Сообщения чата"
          empty={<FeedState status={log.status} error={log.error} onRetry={log.reload} empty={empty} />}
        />
      )}
      <ChatComposer
        onSend={send}
        reply={reply}
        onCancelReply={() => setReply(null)}
        locked={locked}
        people={people}
        me={me}
        draftKey="global"
        placeholder="Сообщение в чат"
      />
    </>
  )

  return body
}
