import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'
import { onLive, useSession, useToast } from '../lib/state'
import { ChatComposer } from './Composer'
import { restrictionText } from '../lib/restrictions'
import { Thread } from './Thread'
import { FeedState, LinkLost, useOnReconnect } from './parts'
import { fromClan } from './model'
import { usePeople } from './people'
import { useChatLog } from './useChatLog'
import { useReactions } from './reactions'
import './chat.css'
import { useFocusScope } from '../lib/push'

const PAGE = 40

/** Chat of one clan: members write, site moderators may read and hide. */
export function ClanRoom({ clanId, className = 'is-inline' }) {
  useFocusScope(clanId ? `clan:${clanId}` : '')
  const { user } = useSession()
  const toast = useToast()
  const people = usePeople()
  const me = user?.nickname || ''
  const [reply, setReply] = useState(null)
  const [member, setMember] = useState(true)

  const load = useCallback(
    async (before) => {
      const res = await api.get(`/clans/${api.enc(clanId)}/chat?limit=${PAGE}${before ? `&before=${api.enc(before)}` : ''}`)
      if (!before) setMember(res.member !== false)
      return { messages: res.messages.map(fromClan), hasMore: res.hasMore }
    },
    [clanId],
  )
  const log = useChatLog({ load, me, roomKey: clanId })

  useEffect(
    () =>
      onLive((event, line) => {
        if ((event !== 'clan' && event !== 'clan-hide') || line.clanId !== clanId) return
        if (event === 'clan') log.merge(fromClan(line))
        else if (line.hidden) log.remove(line.id)
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clanId, log.merge, log.remove],
  )
  useOnReconnect(log.reload)
  const canModerate = false
  const canMute = false

  const react = useReactions(`clan:${clanId}`, log.patch, member)

  const actions = {
    reply: member ? (m) => setReply({ id: m.id, nickname: m.nick, text: m.body.slice(0, 140) }) : undefined,
    react: member ? react : undefined,
    remove: member
      ? async (m) => {
          try {
            await api.post(`/clans/${api.enc(clanId)}/chat/${api.enc(m.id)}/hide`, { hidden: true })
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
            await api.post(`/clans/${api.enc(clanId)}/chat/${api.enc(m.id)}/hide`, { hidden })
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

  const send = (text, to) =>
    log.send(text, to, async () => {
      const res = await api.post(`/clans/${api.enc(clanId)}/chat`, { message: text, replyTo: to?.id })
      return res.message ? fromClan(res.message) : null
    })

  const empty = log.status === 'ready' ? (
    <div className="cm-empty">
      <b>В чате клана тихо</b>
      <span>В игре сюда попадает всё, что написано через /cc.</span>
    </div>
  ) : null

  return (
    <div className={`cm-room ${className}`}>
      <LinkLost />
      <Thread
        messages={log.messages}
        me={me}
        people={people}
        hasMore={log.hasMore}
        loadingOlder={log.loadingOlder}
        onLoadOlder={log.loadOlder}
        actions={actions}
        canModerate={canModerate}
        canMute={canMute}
        label="Чат клана"
        empty={<FeedState status={log.status} error={log.error} onRetry={log.reload} empty={empty} />}
      />
      <ChatComposer
        onSend={send}
        reply={reply}
        onCancelReply={() => setReply(null)}
        locked={member ? restrictionText(user, 'chat.clan') : 'Вы читаете чат как модератор.'}
        people={people}
        me={me}
        draftKey={`clan:${clanId}`}
        placeholder="Сообщение клану"
      />
    </div>
  )
}
