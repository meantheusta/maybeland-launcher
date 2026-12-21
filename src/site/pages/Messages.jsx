import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../lib/api'
import { ago, fmtDate, fmtStamp, plural } from '../lib/format'
import { onLive, useApi, useLive, useSession, useTitle, useToast } from '../lib/state'
import { useMedia } from '../lib/useMedia'
import { isNickname } from '../lib/validate'
import { Empty, ErrorNote, Head, Icon, Loading, useConfirm } from '../ui/kit'
import { useGate } from '../ui/Gate'
import { CIcon } from '../chat/icons'
import { ChatComposer } from '../chat/Composer'
import { ClanRoom } from '../chat/ClanRoom'
import { GlobalRoom } from '../chat/GlobalRoom'
import { MessageRows, Thread } from '../chat/Thread'
import { restrictionText } from '../lib/restrictions'
import { FeedState, LinkLost, useOnReconnect } from '../chat/parts'
import { fromDm, fromGroup, fromLetter } from '../chat/model'
import { usePeople } from '../chat/people'
import { useChatLog } from '../chat/useChatLog'
import { useReactions } from '../chat/reactions'
import { useFit } from '../chat/useFit'
import { useFocusScope } from '../lib/push'
import { PushBell, PushSetting } from '../chat/PushSwitch'
import { ClanTag } from './Clans'
import { VoiceBar, VoiceRail, VoiceView, useVoiceChannels } from '../chat/Voice'
import { joinVoice, useVoiceSession, voiceSupported } from '../chat/voiceClient'
import '../chat/chat.css'
import './Messages.css'

/* ---------------------------------------------------------------------------
   Лента писем без собственной прокрутки. Её же рисует переписка тикетов
   в Tickets.jsx и заявок в Apply.jsx.
   ------------------------------------------------------------------------ */

export function LetterFeed({ messages, me, empty = 'Пусто' }) {
  const people = usePeople()
  const list = useMemo(() => (messages || []).map(fromLetter), [messages])
  if (!list.length) return <Empty title={empty} />
  return (
    <div className="cm-letters">
      <MessageRows messages={list} me={me || ''} variant="room" people={people} />
    </div>
  )
}

/* ---------------------------------------------------------------------------
   Друзья: общий список для страницы сообщений и главной
   ------------------------------------------------------------------------ */

export function useFriends(enabled = true) {
  const { data, error, reload, setData } = useApi(enabled ? '/friends' : null)
  useEffect(() => {
    if (!enabled) return undefined
    let timer = 0
    const off = onLive((event) => {
      if (event === 'friends' || event === 'presence' || event === 'status') {
        clearTimeout(timer)
        timer = setTimeout(reload, 300)
      }
    })
    return () => {
      off()
      clearTimeout(timer)
    }
  }, [enabled, reload])
  useOnReconnect(reload)
  return { data, error, reload, setData }
}

export function presenceLabel(f) {
  if (f.game) return 'в игре'
  if (f.site) return 'на сайте'
  return ''
}

/* ---------------------------------------------------------------------------
   Переписка с одним игроком
   ------------------------------------------------------------------------ */

const PAGE = 40

function Conversation({ nickname, me, onChange, row, aside, onAside, focus }) {
  const { user } = useSession()
  useFocusScope(`dm:${nickname.toLowerCase()}`)
  const people = usePeople()
  const toast = useToast()
  const navigate = useNavigate()
  const [profile, setProfile] = useState(null)
  const [relation, setRelation] = useState(null)
  const [reply, setReply] = useState(null)
  const [atBottom, setAtBottom] = useState(true)
  const seenAt = useRef(null)

  const load = useCallback(
    async (before) => {
      let res
      try {
        res = await api.get(`/messages/${api.enc(nickname)}?limit=${PAGE}${before ? `&before=${api.enc(before)}` : ''}`)
      } catch (error) {
        if (error.status === 404 && !before) {
          toast.error(`Аккаунта ${nickname} нет`)
          navigate('/messages', { replace: true })
        }
        throw error
      }
      if (!before) {
        setProfile(res.profile)
        setRelation(res.relation || null)
        if (seenAt.current == null) {
          const firstNew = res.messages.find((m) => !m.readAt && m.author.toLowerCase() !== me.toLowerCase())
          seenAt.current = firstNew ? firstNew.createdAt - 1 : 0
        }
      }
      return { messages: res.messages.map(fromDm), hasMore: res.hasMore }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [nickname, me],
  )
  const log = useChatLog({ load, me, roomKey: nickname })
  const react = useReactions('dm', log.patch)

  const markRead = useCallback(() => {
    if (document.visibilityState !== 'visible') return
    api.post(`/messages/${api.enc(nickname)}/read`).then(onChange).catch(() => {})
  }, [nickname, onChange])

  useEffect(
    () =>
      onLive((event, data) => {
        if (event === 'relation' && [data?.a, data?.b].some((n) => n?.toLowerCase() === nickname.toLowerCase())) {
          api.get(`/messages/${api.enc(nickname)}?limit=1`).then((res) => setRelation(res.relation || null)).catch(() => {})
          return
        }
        if (data?.with?.toLowerCase() !== nickname.toLowerCase()) return
        if (event === 'dm') {
          log.merge(fromDm(data.message))
          if (data.message.author.toLowerCase() !== me.toLowerCase()) markRead()
          else onChange()
        } else if (event === 'dm-delete') {
          log.merge(fromDm(data.message))
          onChange()
        } else if (event === 'dm-read') {
          log.patchAll((m) => (m.nick.toLowerCase() === me.toLowerCase() && !m.readAt ? { ...m, readAt: data.at } : m))
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [nickname, me, log.merge, log.patchAll, markRead, onChange],
  )
  useOnReconnect(log.reload)

  useEffect(() => {
    const visible = () => document.visibilityState === 'visible' && atBottom && markRead()
    document.addEventListener('visibilitychange', visible)
    return () => document.removeEventListener('visibilitychange', visible)
  }, [atBottom, markRead])

  const actions = {
    reply: (m) => setReply({ id: m.id, nickname: m.nick, text: (m.body || '').slice(0, 140) || 'Вложение' }),
    react,
    remove: async (m) => {
      try {
        await api.del(`/messages/${api.enc(nickname)}/${api.enc(m.id)}`)
        log.patch(m.id, { deleted: true, body: '', attachments: [], reactions: [] })
        onChange()
      } catch (error) {
        toast.error(error)
      }
    },
    retry: log.retry,
    discard: log.discard,
  }
  const canModerate = false
  if (canModerate) actions.moderate = actions.remove

  const send = (text, to, files = []) =>
    log.send(
      text,
      to,
      async () => {
        const res = await api.post(`/dm/${api.enc(nickname)}`, { body: text, replyTo: to?.id, attachments: files })
        return fromDm(res.message)
      },
      files,
    )

  // Jump from the right panel: load older lines around the message if it is not loaded yet.
  const [jumpTo, setJumpTo] = useState(null)
  const ids = useRef(null)
  ids.current = log.messages
  useEffect(() => {
    if (!focus?.id) return undefined
    let stop = false
    const run = async () => {
      if (!ids.current?.some((m) => String(m.id) === String(focus.id))) {
        try {
          const res = await api.get('/messages/' + api.enc(nickname) + '/around/' + api.enc(focus.id))
          if (stop) return
          log.absorb((res.messages || []).map(fromDm), res.hasMore)
        } catch {
          return
        }
      }
      if (!stop) setJumpTo({ id: focus.id, n: focus.n })
    }
    run()
    return () => {
      stop = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, nickname])

  const person = people.get(nickname.toLowerCase())
  const empty = log.status === 'ready' ? (
    <div className="cm-empty">
      <b>Переписка пуста</b>
    </div>
  ) : null

  return (
    <>
      <header className="msg-thread-head">
        <Link to="/messages" className="btn quiet sm msg-back" aria-label="К списку диалогов">
          <CIcon name="back" size={18} />
        </Link>
        <Link to={`/players/${encodeURIComponent(nickname)}`} tabIndex={-1} aria-hidden="true" className="msg-face">
          <Head nickname={nickname} size={36} />
          {row?.game || row?.site || person?.online ? <i className={row?.game || person?.online ? 'msg-on is-game' : 'msg-on'} /> : null}
        </Link>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h2 className="msg-thread-name">
            <Link to={`/players/${encodeURIComponent(nickname)}`}>{nickname}</Link>
            {row?.muted ? <span className="msg-flag" title="Без уведомлений"><CIcon name="mute" size={13} /></span> : null}
          </h2>
          <p className="hint msg-thread-sub">
            {row?.game || person?.online ? <><span className="dot on" /> в игре</> : row?.site ? <><span className="dot on" /> на сайте</> : profile?.tagline || ' '}
          </p>
        </div>
        <ThreadActions
          convKey={`d:${nickname}`}
          row={row}
          onChange={onChange}
          aside={aside}
          onAside={onAside}
          asideLabel="Профиль"
          extra={[
            relation?.friend === 'none' || relation?.friend === 'incoming'
              ? { label: relation.friend === 'incoming' ? 'Принять в друзья' : 'Добавить в друзья', run: () => api.post(`/friends/${api.enc(nickname)}`), ok: relation.friend === 'incoming' ? `${nickname} теперь в друзьях` : 'Заявка отправлена', after: () => setRelation((r) => ({ ...r, friend: relation.friend === 'incoming' ? 'friends' : 'outgoing' })) }
              : relation?.friend === 'friends'
                ? { label: 'Удалить из друзей', confirm: `Удалить ${nickname} из друзей?`, run: () => api.del(`/friends/${api.enc(nickname)}`), after: () => setRelation((r) => ({ ...r, friend: 'none' })) }
                : null,
            relation?.blocked
              ? { label: 'Разблокировать', run: () => api.del(`/blocks/${api.enc(nickname)}`), ok: `${nickname} разблокирован` }
              : { label: 'Заблокировать', danger: true, confirm: `Заблокировать ${nickname}?`, confirmText: 'Он не сможет писать вам и добавлять в друзья.', action: 'Заблокировать', run: () => api.post(`/blocks/${api.enc(nickname)}`), ok: `${nickname} заблокирован` },
          ].filter(Boolean)}
          report={{ scope: 'direct', target: nickname, title: `Жалоба на ${nickname}` }}
        />
      </header>
      <LinkLost />
      <Thread
        messages={log.messages}
        me={me}
        variant="dm"
        people={people}
        seenTs={seenAt.current || 0}
        hasMore={log.hasMore}
        loadingOlder={log.loadingOlder}
        onLoadOlder={log.loadOlder}
        onBottom={(value) => {
          setAtBottom(value)
          if (value) markRead()
        }}
        actions={actions}
        focus={jumpTo}
        canModerate={canModerate}
        label={`Переписка с ${nickname}`}
        empty={<FeedState status={log.status} error={log.error} onRetry={log.reload} empty={empty} />}
      />
      <ChatComposer
        onSend={send}
        reply={reply}
        onCancelReply={() => setReply(null)}
        maxLength={5000}
        placeholder={`Сообщение для ${nickname}`}
        draftKey={`dm:${nickname.toLowerCase()}`}
        locked={relation && !relation.canWrite ? relation.reason : restrictionText(user, 'chat.private')}
        enterSends={false}
        me={me}
        files
        gifs
      />
    </>
  )
}

/* ---------------------------------------------------------------------------
   Беседы
   ------------------------------------------------------------------------ */

const tint = (text = '') => {
  let h = 0
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) % 360
  return `hsl(${h} 30% 36%)`
}

const initials = (title = '') => {
  const words = String(title).trim().split(/\s+/).filter(Boolean)
  const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] || '').slice(0, 2)
  return letters.toUpperCase()
}

export function GroupAvatar({ group, size = 36 }) {
  const [broken, setBroken] = useState(false)
  useEffect(() => setBroken(false), [group.avatarUrl])
  const style = { '--s': `${size}px` }
  if (group.avatarUrl && !broken) {
    return (
      <span className="head is-photo" style={style}>
        <img src={group.avatarUrl} alt="" onError={() => setBroken(true)} />
      </span>
    )
  }
  const text = initials(group.title)
  return (
    <span className="head mono msg-group-mark" style={{ ...style, background: tint(group.title) }} aria-hidden="true">
      {text || <Icon name="users" size={Math.round(size * 0.5)} />}
    </span>
  )
}

function GroupSettings({ group, me, onClose, onChanged, onLeft }) {
  const toast = useToast()
  const [confirm, confirmDialog] = useConfirm()
  const [title, setTitle] = useState(group.title || '')
  const [adding, setAdding] = useState([])
  const [uploading, setUploading] = useState(false)
  const file = useRef(null)
  const owner = group.owner.toLowerCase() === me.toLowerCase()
  const dirty = title.trim() !== (group.title || '')

  useEffect(() => {
    setTitle((current) => (current.trim() === '' || current === group.title ? group.title || '' : current))
  }, [group.title])

  const run = async (fn) => {
    try {
      const res = await fn()
      onChanged(res?.group)
      return true
    } catch (error) {
      toast.error(error)
      return false
    }
  }

  const upload = async (event) => {
    const picked = event.target.files?.[0]
    event.target.value = ''
    if (!picked) return
    setUploading(true)
    try {
      const { attachments } = await api.upload([picked])
      await run(() => api.patch(`/groups/${api.enc(group.id)}`, { avatarUrl: attachments[0].url }))
    } catch (error) {
      toast.error(error)
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="dialog msg-dialog msg-gset" role="dialog" aria-modal="true" aria-label="Беседа" onClick={(e) => e.stopPropagation()}>
        <div className="msg-gset-top">
          <div className="msg-gset-pic">
            <input ref={file} type="file" hidden accept="image/png,image/jpeg,image/gif,image/webp" onChange={upload} />
            <button type="button" className="msg-gset-avatar" onClick={() => file.current?.click()} disabled={uploading} aria-label="Сменить фото беседы" title="Сменить фото">
              <GroupAvatar group={group} size={64} />
              <span className="msg-gset-cam" aria-hidden="true">
                <Icon name="image" size={12} />
              </span>
            </button>
            {group.avatarUrl ? (
              <button type="button" className="msg-gset-link" onClick={() => run(() => api.patch(`/groups/${api.enc(group.id)}`, { avatarUrl: '' }))}>
                Убрать
              </button>
            ) : (
              <button type="button" className="msg-gset-link" onClick={() => file.current?.click()} disabled={uploading}>
                {uploading ? 'Загрузка…' : 'Фото'}
              </button>
            )}
          </div>
          <form
            className="msg-gset-name"
            onSubmit={(event) => {
              event.preventDefault()
              if (title.trim() && dirty) run(() => api.patch(`/groups/${api.enc(group.id)}`, { title }))
            }}
          >
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Название беседы" aria-label="Название беседы" maxLength={60} />
            <button type="submit" className="btn go" disabled={!title.trim() || !dirty}>
              Сохранить
            </button>
          </form>
        </div>

        <h4 className="msg-gset-h">Участники · {group.members.length}</h4>
        <ul className="msg-members">
          {group.members.map((m) => (
            <li key={m.nickname}>
              <Link to={`/players/${encodeURIComponent(m.nickname)}`} className="msg-member">
                <Head nickname={m.nickname} size={32} />
                <span className="msg-member-name">{m.nickname}</span>
                {m.nickname.toLowerCase() === group.owner.toLowerCase() ? <small className="cm-flag">создатель</small> : null}
                {presenceLabel(m) ? <small className="dim msg-member-on">{presenceLabel(m)}</small> : null}
              </Link>
              {owner && m.nickname.toLowerCase() !== me.toLowerCase() ? (
                <button
                  type="button"
                  className="btn sm quiet"
                  onClick={async () => {
                    if (await confirm(`Убрать ${m.nickname} из беседы?`, '', 'Убрать')) run(() => api.del(`/groups/${api.enc(group.id)}/members/${api.enc(m.nickname)}`))
                  }}
                >
                  Убрать
                </button>
              ) : null}
            </li>
          ))}
        </ul>

        <h4 className="msg-gset-h">Добавить участников</h4>
        <MemberPicker chosen={adding} exclude={[...group.members.map((m) => m.nickname), me]} onToggle={(n) => setAdding((list) => toggleIn(list, n))} />
        {adding.length ? (
          <button
            type="button"
            className="btn go"
            onClick={async () => {
              if (await run(() => api.post(`/groups/${api.enc(group.id)}/members`, { members: adding }))) setAdding([])
            }}
          >
            Добавить · {adding.length}
          </button>
        ) : null}

        <div className="row msg-gset-foot">
          <button
            type="button"
            className="btn danger"
            onClick={async () => {
              if (!(await confirm('Выйти из беседы?', group.members.length === 1 ? 'Беседа удалится.' : '', 'Выйти'))) return
              try {
                await api.del(`/groups/${api.enc(group.id)}/members/${api.enc(me)}`)
                onLeft()
              } catch (error) {
                toast.error(error)
              }
            }}
          >
            Выйти из беседы
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Готово
          </button>
        </div>
        {confirmDialog}
      </div>
    </div>
  )
}

function GroupConversation({ id, me, onChange, row, aside, onAside, onGroup }) {
  useFocusScope(`conv:${id}`)
  const people = usePeople()
  const toast = useToast()
  const navigate = useNavigate()
  const { user } = useSession()
  const [group, setGroup] = useState(null)
  const [missing, setMissing] = useState(null)
  const [reply, setReply] = useState(null)
  const [settings, setSettings] = useState(false)
  const [atBottom, setAtBottom] = useState(true)

  const loadGroup = useCallback(() => {
    api
      .get(`/groups/${api.enc(id)}`)
      .then((res) => setGroup(res.group))
      .catch((error) => setMissing(error))
  }, [id])
  useEffect(() => {
    onGroup?.(group)
  }, [group, onGroup])
  useEffect(() => {
    setGroup(null)
    setMissing(null)
    loadGroup()
  }, [loadGroup])

  const load = useCallback(
    async (before) => {
      const res = await api.get(`/groups/${api.enc(id)}/messages?limit=${PAGE}${before ? `&before=${api.enc(before)}` : ''}`)
      if (!before) onChange()
      return { messages: res.messages.map(fromGroup), hasMore: res.hasMore }
    },
    [id, onChange],
  )
  const log = useChatLog({ load, me, roomKey: id })
  const react = useReactions(`conv:${id}`, log.patch)

  const markRead = useCallback(() => {
    if (document.visibilityState !== 'visible') return
    api.post(`/groups/${api.enc(id)}/read`).then(onChange).catch(() => {})
  }, [id, onChange])

  useEffect(
    () =>
      onLive((event, data) => {
        if (event === 'group-message' && data?.convId === id) {
          log.merge(fromGroup(data.message))
          if (atBottom && data.message.author.toLowerCase() !== me.toLowerCase()) markRead()
        } else if (event === 'group' && data?.id === id) {
          api
            .get(`/groups/${api.enc(id)}`)
            .then((res) => setGroup(res.group))
            .catch(() => {
              toast.ok('Вы больше не в этой беседе')
              navigate('/messages')
            })
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id, me, atBottom, log.merge, markRead],
  )
  useOnReconnect(log.reload)

  const canModerate = false
  const actions = {
    reply: (m) => setReply({ id: m.id, nickname: m.nick, text: (m.body || '').slice(0, 140) || 'Вложение' }),
    react,
    remove: async (m) => {
      try {
        await api.del(`/groups/${api.enc(id)}/messages/${api.enc(m.id)}`)
        log.patch(m.id, { deleted: true, body: '', attachments: [], reactions: [] })
      } catch (error) {
        toast.error(error)
      }
    },
    retry: log.retry,
    discard: log.discard,
  }
  if (canModerate) actions.moderate = actions.remove

  const send = (text, to, files = []) =>
    log.send(
      text,
      to,
      async () => {
        const res = await api.post(`/groups/${api.enc(id)}/messages`, { body: text, replyTo: to?.id, attachments: files })
        return fromGroup(res.message)
      },
      files,
    )

  if (missing) {
    return (
      <div className="msg-placeholder">
        <Empty title="Беседы нет" />
      </div>
    )
  }

  const online = group ? group.members.filter((m) => m.site || m.game).length : 0
  const empty = log.status === 'ready' ? (
    <div className="cm-empty">
      <b>Беседа создана</b>
    </div>
  ) : null

  return (
    <>
      <header className="msg-thread-head">
        <Link to="/messages" className="btn quiet sm msg-back" aria-label="К списку диалогов">
          <CIcon name="back" size={18} />
        </Link>
        {group ? <GroupAvatar group={group} size={36} /> : <span className="head" style={{ '--s': '36px' }} />}
        <button type="button" className="msg-group-title" onClick={() => group && setSettings(true)}>
          <h2 className="msg-thread-name">{group?.title || ' '}</h2>
          <p className="hint msg-thread-sub">
            {group ? `${group.members.length} ${plural(group.members.length, 'участник', 'участника', 'участников')}${online ? ` · ${online} в сети` : ''}` : ' '}
          </p>
        </button>
        {group ? (
          <div className="msg-group-faces" aria-hidden="true">
            {group.members.slice(0, 4).map((m) => (
              <Head key={m.nickname} nickname={m.nickname} size={22} />
            ))}
          </div>
        ) : null}
        <ThreadActions
          convKey={`g:${id}`}
          row={row}
          onChange={onChange}
          aside={aside}
          onAside={onAside}
          asideLabel="Участники"
          extra={[{ label: 'Настройки беседы', run: async () => setSettings(true), silent: true }]}
          report={{ scope: 'group', target: id, title: group ? `Жалоба на беседу «${group.title}»` : 'Жалоба' }}
        />
      </header>
      <LinkLost />
      <Thread
        messages={log.messages}
        me={me}
        variant="room"
        people={people}
        hasMore={log.hasMore}
        loadingOlder={log.loadingOlder}
        onLoadOlder={log.loadOlder}
        onBottom={(value) => {
          setAtBottom(value)
          if (value) markRead()
        }}
        actions={actions}
        canModerate={canModerate}
        label={group ? `Беседа ${group.title}` : 'Беседа'}
        empty={<FeedState status={log.status} error={log.error} onRetry={log.reload} empty={empty} />}
      />
      <ChatComposer
        onSend={send}
        reply={reply}
        onCancelReply={() => setReply(null)}
        maxLength={5000}
        placeholder={group ? `Сообщение в «${group.title}»` : 'Сообщение'}
        draftKey={`group:${id}`}
        locked={restrictionText(user, 'chat.private')}
        enterSends={false}
        people={people}
        me={me}
        files
        gifs
      />
      {settings && group ? (
        <GroupSettings
          group={group}
          me={me}
          onClose={() => setSettings(false)}
          onChanged={(next) => (next ? setGroup((g) => ({ ...g, ...next, members: next.members.map((m) => ({ ...(g?.members.find((x) => x.nickname === m.nickname) || {}), ...m })) })) : loadGroup())}
          onLeft={() => {
            setSettings(false)
            onChange()
            navigate('/messages')
          }}
        />
      ) : null}
    </>
  )
}

/* ---------------------------------------------------------------------------
   Поле ника с подсказками
   ------------------------------------------------------------------------ */

function NickField({ value, onChange, onPick, action = 'Написать', icon = 'send', placeholder = 'Написать игроку…', listId = 'msg-nick-suggest' }) {
  const [items, setItems] = useState([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [missing, setMissing] = useState(false)
  const box = useRef(null)

  useEffect(() => {
    const query = value.trim()
    if (query.length < 3) {
      setItems([])
      setOpen(false)
      setMissing(false)
      return undefined
    }
    let stop = false
    const timer = setTimeout(() => {
      api
        .get(`/accounts?q=${api.enc(query)}`)
        .then((res) => {
          if (stop) return
          const accounts = res.accounts || []
          setItems(accounts)
          setOpen(true)
          setActive(accounts.length ? 0 : -1)
          setMissing(false)
        })
        .catch(() => {
          if (!stop) setItems([])
        })
    }, 180)
    return () => {
      stop = true
      clearTimeout(timer)
    }
  }, [value])

  useEffect(() => {
    const close = (event) => {
      if (!box.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])

  const choose = (nickname) => {
    setOpen(false)
    setMissing(false)
    onPick(nickname)
  }

  const submit = async (event) => {
    event.preventDefault()
    const query = value.trim()
    if (!isNickname(query)) return
    const exact = items.find((item) => item.nickname.toLowerCase() === query.toLowerCase())
    if (exact) {
      choose(exact.nickname)
      return
    }
    try {
      const res = await api.get(`/accounts?q=${api.enc(query)}`)
      const hit = (res.accounts || []).find((item) => item.nickname.toLowerCase() === query.toLowerCase())
      if (hit) choose(hit.nickname)
      else setMissing(true)
    } catch {
      setMissing(true)
    }
  }

  const onKey = (event) => {
    if (!open || !items.length) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((i) => (i + 1) % items.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((i) => (i - 1 + items.length) % items.length)
    } else if (event.key === 'Escape') {
      setOpen(false)
    } else if (event.key === 'Enter' && active >= 0 && items[active]) {
      event.preventDefault()
      choose(items[active].nickname)
    }
  }

  return (
    <form className="msg-new" onSubmit={submit} ref={box}>
      <div className="msg-suggest">
        <Icon name="search" size={14} className="msg-field-ico" />
        <input
          className="input msg-field-input"
          placeholder={placeholder}
          aria-label={placeholder}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open && value.trim().length >= 3}
          aria-controls={listId}
          aria-activedescendant={active >= 0 && items[active] ? `${listId}-${items[active].nickname}` : undefined}
          value={value}
          onChange={(event) => {
            setMissing(false)
            onChange(event.target.value)
          }}
          onFocus={() => items.length && setOpen(true)}
          onKeyDown={onKey}
          autoComplete="off"
          spellCheck={false}
        />
        <button className="msg-field-go" type="submit" disabled={!isNickname(value.trim())} aria-label={action} title={action}>
          <Icon name={icon} size={14} />
        </button>
        {open && value.trim().length >= 3 ? (
          <ul className="msg-suggest-list" id={listId} role="listbox">
            {items.length ? (
              items.map((item, index) => (
                <li key={item.nickname} role="presentation">
                  <button
                    type="button"
                    id={`${listId}-${item.nickname}`}
                    role="option"
                    aria-selected={index === active}
                    className={index === active ? 'is-active' : ''}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => choose(item.nickname)}
                  >
                    <Head nickname={item.nickname} size={22} />
                    <span className="mono">{item.nickname}</span>
                  </button>
                </li>
              ))
            ) : (
              <li className="msg-suggest-empty dim">Нет такого аккаунта</li>
            )}
          </ul>
        ) : null}
      </div>
      {missing ? (
        <p className="msg-suggest-miss dim" role="status">
          Такого аккаунта нет
        </p>
      ) : null}
    </form>
  )
}

/* ---------------------------------------------------------------------------
   Действия в шапке переписки: закреп, «не беспокоить», непрочитанное, жалоба
   ------------------------------------------------------------------------ */

function usePopover() {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const close = (event) => {
      if (event.type === 'keydown' ? event.key === 'Escape' : !ref.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])
  return { open, setOpen, ref }
}

const prefsOf = (row) => ({ pinned: Boolean(row?.pinned), muted: Boolean(row?.muted) })

function convItems(convKey, row) {
  const p = prefsOf(row)
  return [
    { label: p.pinned ? 'Открепить' : 'Закрепить', run: () => api.put('/inbox/prefs', { key: convKey, pinned: !p.pinned }) },
    { label: p.muted ? 'Включить уведомления' : 'Без уведомлений', run: () => api.put('/inbox/prefs', { key: convKey, muted: !p.muted }) },
    row && !row.unread ? { label: 'Пометить непрочитанным', run: () => api.post('/inbox/unread', { key: convKey }) } : null,
  ].filter(Boolean)
}

/*
   Меню строки диалога рисуется в body с position: fixed: внутри списка его
   перекрывали следующие строки (обёртка «⋯» со сдвигом translate — свой слой),
   а у нижних строк его обрезала прокрутка списка.
*/
function RowMenuPop({ anchor, popRef, items, onDone }) {
  const [pos, setPos] = useState(null)
  useLayoutEffect(() => {
    const place = () => {
      const a = anchor.current?.getBoundingClientRect()
      const m = popRef.current?.getBoundingClientRect()
      if (!a || !m) return
      const gap = 4
      let top = a.bottom + gap
      if (top + m.height > window.innerHeight - 8) top = Math.max(8, a.top - gap - m.height)
      const left = Math.max(8, Math.min(a.right - m.width, window.innerWidth - m.width - 8))
      setPos({ top, left })
    }
    place()
    const onScroll = (event) => {
      if (popRef.current?.contains(event.target)) return
      onDone()
    }
    window.addEventListener('resize', place)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [anchor, popRef, onDone])
  return createPortal(
    <div
      ref={popRef}
      className="menu-pop menu-right hub-menu hub-menu-float"
      role="menu"
      style={pos ? { top: pos.top, left: pos.left } : { top: 0, left: 0, visibility: 'hidden' }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <MenuButtons items={items} onDone={onDone} />
    </div>,
    document.body,
  )
}

function MenuButtons({ items, onDone }) {
  const toast = useToast()
  const [confirm, confirmDialog] = useConfirm()
  const run = async (item) => {
    onDone()
    if (item.confirm && !(await confirm(item.confirm, item.confirmText || '', item.action || item.label))) return
    try {
      await item.run()
      if (item.ok) toast.ok(item.ok)
      item.after?.()
    } catch (error) {
      toast.error(error)
    }
  }
  return (
    <>
      {items.map((item) => (
        <button key={item.label} type="button" role="menuitem" className={`menu-item${item.danger ? ' is-danger' : ''}`} onClick={() => run(item)}>
          <span className="menu-text">{item.label}</span>
        </button>
      ))}
      {confirmDialog}
    </>
  )
}

function MenuList({ items, onDone, className = '' }) {
  return (
    <div className={`menu-pop menu-right hub-menu ${className}`} role="menu">
      <MenuButtons items={items} onDone={onDone} />
    </div>
  )
}

function ReportDialog({ report, onClose }) {
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const send = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      await api.post('/reports', { scope: report.scope, target: report.target, reason })
      toast.ok('Жалоба отправлена')
      onClose()
    } catch (error) {
      toast.error(error)
      setBusy(false)
    }
  }
  return (
    <div className="backdrop" onClick={onClose}>
      <form className="dialog msg-dialog" role="dialog" aria-modal="true" aria-label={report.title} onClick={(e) => e.stopPropagation()} onSubmit={send}>
        <h3>{report.title}</h3>
        <textarea className="textarea" rows={4} value={reason} autoFocus onChange={(e) => setReason(e.target.value)} placeholder="Что случилось" />
        <div className="row">
          <button type="button" className="btn" onClick={onClose}>Отмена</button>
          <button type="submit" className="btn go" disabled={busy || !reason.trim()}>Отправить</button>
        </div>
      </form>
    </div>
  )
}

function ThreadActions({ convKey, row, onChange, extra = [], report, aside, onAside, asideLabel }) {
  const menu = usePopover()
  const [reporting, setReporting] = useState(false)
  const items = [
    ...convItems(convKey, row).map((item) => ({ ...item, after: onChange })),
    ...extra.map((item) => ({ ...item, after: () => { item.after?.(); onChange?.() } })),
    report ? { label: 'Пожаловаться', danger: true, run: async () => setReporting(true) } : null,
  ].filter(Boolean)
  return (
    <div className="hub-actions">
      {onAside ? (
        <button
          type="button"
          className={`btn sm quiet hub-aside-btn${aside ? ' is-on' : ''}`}
          aria-pressed={aside}
          onClick={onAside}
          title={aside ? `Скрыть панель (${asideLabel || 'подробности'})` : `Показать панель (${asideLabel || 'подробности'})`}
          aria-label={aside ? 'Скрыть правую панель' : 'Показать правую панель'}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
            <rect x="3" y="4" width="18" height="16" />
            <line x1="15" y1="4" x2="15" y2="20" />
            {aside ? <polyline points="9 9 12 12 9 15" /> : <polyline points="11 9 8 12 11 15" />}
          </svg>
        </button>
      ) : null}
      <span className="me-menu" ref={menu.ref}>
        <button type="button" className="btn sm quiet" aria-haspopup="menu" aria-expanded={menu.open} aria-label="Действия" title="Действия" onClick={() => menu.setOpen((v) => !v)}>
          <CIcon name="dots" size={16} />
        </button>
        {menu.open ? <MenuList items={items} onDone={() => menu.setOpen(false)} /> : null}
      </span>
      {reporting ? <ReportDialog report={report} onClose={() => setReporting(false)} /> : null}
    </div>
  )
}

/* ---------------------------------------------------------------------------
   Выбор участников беседы: друзья и поиск по нику
   ------------------------------------------------------------------------ */

function MemberPicker({ chosen, onToggle, exclude = [] }) {
  const { data } = useFriends()
  const [query, setQuery] = useState('')
  const [found, setFound] = useState([])
  const skip = new Set(exclude.map((n) => n.toLowerCase()))
  useEffect(() => {
    const q = query.trim()
    if (q.length < 3) {
      setFound([])
      return undefined
    }
    let stop = false
    const timer = setTimeout(() => {
      api.get(`/accounts?q=${api.enc(q)}`).then((res) => !stop && setFound(res.accounts || [])).catch(() => {})
    }, 180)
    return () => {
      stop = true
      clearTimeout(timer)
    }
  }, [query])
  const friends = (data?.friends || []).filter((f) => !skip.has(f.nickname.toLowerCase()))
  const extra = chosen.filter((n) => !friends.some((f) => f.nickname.toLowerCase() === n.toLowerCase())).map((nickname) => ({ nickname }))
  const q = query.trim().toLowerCase()
  const shown = q.length >= 3
    ? [...friends.filter((f) => f.nickname.toLowerCase().includes(q)), ...found.filter((a) => !skip.has(a.nickname.toLowerCase()) && !friends.some((f) => f.nickname.toLowerCase() === a.nickname.toLowerCase()))]
    : [...extra, ...friends]
  return (
    <div className="msg-picker">
      <input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ник игрока" aria-label="Найти игрока" autoComplete="off" spellCheck={false} />
      {shown.length ? (
        <ul className="msg-pick">
          {shown.map((f) => {
            const on = chosen.some((n) => n.toLowerCase() === f.nickname.toLowerCase())
            return (
              <li key={f.nickname}>
                <label className={on ? 'is-on' : ''}>
                  <input type="checkbox" checked={on} onChange={() => onToggle(f.nickname)} />
                  <Head nickname={f.nickname} size={28} />
                  <span className="msg-pick-name">{f.nickname}</span>
                  {presenceLabel(f) ? <small className="dim">{presenceLabel(f)}</small> : null}
                </label>
              </li>
            )
          })}
        </ul>
      ) : q.length >= 3 ? (
        <p className="dim msg-note">Никого не нашлось</p>
      ) : null}
    </div>
  )
}

const toggleIn = (list, name) => (list.some((n) => n.toLowerCase() === name.toLowerCase()) ? list.filter((n) => n.toLowerCase() !== name.toLowerCase()) : [...list, name])

function NewGroupDialog({ onClose, onCreated }) {
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [chosen, setChosen] = useState([])
  const [busy, setBusy] = useState(false)
  const create = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      const res = await api.post('/groups', { title, members: chosen })
      onCreated(res.group)
    } catch (error) {
      toast.error(error)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="backdrop" onClick={onClose}>
      <form className="dialog msg-dialog" role="dialog" aria-modal="true" aria-label="Новая беседа" onClick={(e) => e.stopPropagation()} onSubmit={create}>
        <h3>Новая беседа</h3>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Название" aria-label="Название" maxLength={60} autoFocus />
        <MemberPicker chosen={chosen} onToggle={(n) => setChosen((list) => toggleIn(list, n))} />
        <div className="row">
          <button type="button" className="btn" onClick={onClose}>Отмена</button>
          <button type="submit" className="btn go" disabled={busy || !title.trim() || !chosen.length}>
            Создать{chosen.length ? ` · ${chosen.length + 1}` : ''}
          </button>
        </div>
      </form>
    </div>
  )
}

/* ---------------------------------------------------------------------------
   Кто может мне писать
   ------------------------------------------------------------------------ */

function PrivacyDialog({ onClose }) {
  const toast = useToast()
  const { data, setData } = useApi('/blocks')
  const set = async (changes) => {
    try {
      const res = await api.put('/me/social', changes)
      setData((d) => ({ ...d, ...res }))
    } catch (error) {
      toast.error(error)
    }
  }
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="dialog msg-dialog" role="dialog" aria-modal="true" aria-label="Личные сообщения" onClick={(e) => e.stopPropagation()}>
        <h3>Кто может мне писать</h3>
        <div className="hub-radio" role="radiogroup">
          {[['all', 'Все игроки'], ['friends', 'Только друзья'], ['none', 'Только администрация']].map(([value, label]) => (
            <label key={value} className={data?.dmFrom === value ? 'is-on' : ''}>
              <input type="radio" name="dm-from" checked={data?.dmFrom === value} onChange={() => set({ dmFrom: value })} disabled={!data} />
              {label}
            </label>
          ))}
        </div>
        <label className="check-row">
          <input type="checkbox" checked={data?.gameDm ?? true} disabled={!data} onChange={(e) => set({ gameDm: e.target.checked })} />
          Показывать входящие ЛС в игре
        </label>
        <p className="muted">Команды /msg, /tell, /pm, /w и /whisper пишут в этот же диалог. /ignore Ник скрывает сообщения игрока в игре.</p>
        <PushSetting />
        <div className="row">
          <Link className="btn" to="/messages/friends?tab=blocked" onClick={onClose}>
            Заблокированные{data?.blocks?.length ? ` · ${data.blocks.length}` : ''}
          </Link>
          <button type="button" className="btn go" onClick={onClose}>Готово</button>
        </div>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------------------
   Левая колонка: поиск, друзья, каналы, голос, личные
   ------------------------------------------------------------------------ */

function RailLink({ to, here, icon, label, count, muted, children }) {
  return (
    <Link to={to} className="hub-link" aria-current={here ? 'page' : undefined}>
      <span className="hub-link-ico">{icon}</span>
      <span className="hub-link-label">{label}</span>
      {children}
      {count ? <span className={`badge ${muted ? '' : 'stop'} hub-count`}>{count > 99 ? '99+' : count}</span> : null}
    </Link>
  )
}

function InboxRow({ c, here, onChange }) {
  const menu = usePopover()
  const popRef = useRef(null)
  const setMenuOpen = menu.setOpen
  const closeMenu = useCallback(() => setMenuOpen(false), [setMenuOpen])
  const navigate = useNavigate()
  const group = c.kind === 'group'
  const to = group ? `/messages/c/${encodeURIComponent(c.id)}` : `/messages/${encodeURIComponent(c.with)}`
  const { user } = useSession()
  const mine = group ? Boolean(c.lastFrom && c.lastFrom.toLowerCase() === (user?.nickname || '').toLowerCase()) : c.lastFromMe
  const prefix = mine ? 'Вы: ' : group && c.lastFrom ? `${c.lastFrom}: ` : ''
  const items = [
    ...convItems(c.key, c),
    !group ? { label: 'Профиль', run: async () => navigate(`/players/${encodeURIComponent(c.with)}`) } : null,
  ].filter(Boolean)
  return (
    <div className={`hub-row${here ? ' is-here' : ''}${c.unread && !c.muted ? ' is-unread' : ''}`}>
      <Link to={to} className="msg-entry" aria-current={here ? 'page' : undefined} title={c.last ? `${prefix}${c.last}` : undefined}>
        <span className="msg-face">
          {group ? <GroupAvatar group={c} size={26} /> : <Head nickname={c.with} size={26} />}
          {!group && (c.game || c.site) ? <i className={c.game ? 'msg-on is-game' : 'msg-on'} /> : null}
        </span>
        <span className="msg-entry-main">
          <span className="msg-entry-top">
            <b className="msg-entry-name">{group ? c.title : c.with}</b>
            {c.pinned ? <span className="msg-flag" title="Закреплено"><Icon name="pin" size={11} /></span> : null}
            {c.muted ? <span className="msg-flag" title="Без уведомлений"><CIcon name="mute" size={12} /></span> : null}
          </span>
          {c.last ? <span className="msg-entry-last">{prefix}{String(c.last).replace(/\s+/g, ' ')}</span> : null}
        </span>
        {c.unread ? <span className={`badge ${c.muted ? '' : 'stop'} msg-entry-n`}>{c.unread}</span> : <span className="mono dim msg-entry-at">{ago(c.lastAt)}</span>}
      </Link>
      <span className="me-menu hub-row-menu" ref={menu.ref}>
        <button type="button" className="hub-row-more" aria-haspopup="menu" aria-expanded={menu.open} aria-label={`Действия: ${group ? c.title : c.with}`} onClick={() => menu.setOpen((v) => !v)}>
          <CIcon name="dots" size={14} />
        </button>
        {menu.open ? <RowMenuPop anchor={menu.ref} popRef={popRef} items={items.map((item) => ({ ...item, after: onChange }))} onDone={closeMenu} /> : null}
      </span>
    </div>
  )
}

function RailSearch({ value, onChange, list }) {
  const navigate = useNavigate()
  const [people, setPeople] = useState([])
  const q = value.trim()
  useEffect(() => {
    if (q.length < 3) {
      setPeople([])
      return undefined
    }
    let stop = false
    const timer = setTimeout(() => {
      api.get(`/accounts?q=${api.enc(q)}`).then((res) => !stop && setPeople(res.accounts || [])).catch(() => {})
    }, 180)
    return () => {
      stop = true
      clearTimeout(timer)
    }
  }, [q])
  const known = new Set(list.filter((c) => c.kind === 'direct').map((c) => c.with.toLowerCase()))
  const fresh = people.filter((p) => !known.has(p.nickname.toLowerCase()))
  return (
    <>
      <form
        className="hub-search"
        role="search"
        onSubmit={(event) => {
          event.preventDefault()
          if (q.length >= 2) navigate(`/messages/search?q=${encodeURIComponent(q)}`)
        }}
      >
        <Icon name="search" size={14} className="msg-field-ico" />
        <input
          className="input msg-field-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && onChange('')}
          placeholder="Найти диалог или игрока"
          aria-label="Найти диалог или игрока"
          autoComplete="off"
          spellCheck={false}
        />
        {value ? (
          <button type="button" className="msg-field-go" aria-label="Очистить" onClick={() => onChange('')}>
            <Icon name="x" size={12} />
          </button>
        ) : null}
      </form>
      {q.length >= 2 ? (
        <div className="hub-found">
          {fresh.map((p) => (
            <Link key={p.nickname} to={`/messages/${encodeURIComponent(p.nickname)}`} className="hub-link" onClick={() => onChange('')}>
              <span className="hub-link-ico"><Head nickname={p.nickname} size={22} /></span>
              <span className="hub-link-label">{p.nickname}</span>
              <span className="hub-link-tail dim">Написать</span>
            </Link>
          ))}
          <Link to={`/messages/search?q=${encodeURIComponent(q)}`} className="hub-link" onClick={() => onChange('')}>
            <span className="hub-link-ico"><Icon name="search" size={14} /></span>
            <span className="hub-link-label">Искать «{q}» в сообщениях</span>
          </Link>
        </div>
      ) : null}
    </>
  )
}

function Rail({ view, current, inbox, error, clan, onChange, onCreate, onPrivacy, voice, voiceHere }) {
  const { unread } = useSession()
  const { chatUnread } = useLive()
  const [filter, setFilter] = useState('')
  const list = inbox?.conversations || []
  const q = filter.trim().toLowerCase()
  const shown = q ? list.filter((c) => (c.kind === 'group' ? c.title : c.with).toLowerCase().includes(q)) : list
  return (
    <aside className="panel flush msg-list hub-rail" aria-label="Сообщения">
      <header className="hub-rail-head">
        <h1>Сообщения</h1>
        <PushBell />
        <button type="button" className="btn sm quiet" onClick={onPrivacy} aria-label="Настройки сообщений" title="Настройки сообщений">
          <Icon name="gear" size={15} />
        </button>
      </header>
      <div className="msg-tools">
        <RailSearch value={filter} onChange={setFilter} list={list} />
      </div>
      <div className="msg-rows hub-scroll">
        {!q ? (
          <>
            <nav className="hub-group" aria-label="Разделы">
              <RailLink to="/messages/friends" here={view === 'friends'} icon={<CIcon name="people" size={16} />} label="Друзья" count={unread.friends} />
            </nav>
            <nav className="hub-group" aria-label="Каналы">
              <h3 className="hub-h">Каналы</h3>
              <RailLink to="/chat" here={view === 'global'} icon={<CIcon name="hash" size={16} />} label="Общий чат" count={chatUnread} muted />
              {clan ? (
                <RailLink to="/messages/clan" here={view === 'clan'} icon={<CIcon name="hash" size={16} />} label={clan.name}>
                  {clan.tag ? <span className="hub-link-tail"><ClanTag clan={clan} /></span> : null}
                </RailLink>
              ) : null}
            </nav>
            <VoiceRail voice={voice} here={voiceHere} />
          </>
        ) : null}
        <section className="hub-group" aria-label="Личные">
          <h3 className="hub-h">
            Личные
            <button type="button" className="hub-h-add" onClick={onCreate} aria-label="Новая беседа" title="Новая беседа">
              <Icon name="plus" size={12} />
            </button>
          </h3>
          {error ? (
            <div style={{ padding: 10 }}><ErrorNote error={error} /></div>
          ) : !inbox ? (
            <div style={{ padding: 10 }}><Loading /></div>
          ) : shown.length ? (
            <div className="rows">
              {shown.map((c) => (
                <InboxRow key={c.key} c={c} here={current === c.key.toLowerCase()} onChange={onChange} />
              ))}
            </div>
          ) : (
            <p className="dim msg-note">{q ? 'Не нашлось' : 'Пока пусто'}</p>
          )}
        </section>
      </div>
      <VoiceBar />
    </aside>
  )
}

/* ---------------------------------------------------------------------------
   Друзья
   ------------------------------------------------------------------------ */

const FRIEND_TABS = [
  ['online', 'В сети'],
  ['all', 'Все'],
  ['incoming', 'Заявки'],
  ['outgoing', 'Отправленные'],
  ['blocked', 'Заблокированные'],
]

function FriendsView({ friends: state }) {
  const toast = useToast()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [confirm, confirmDialog] = useConfirm()
  const [target, setTarget] = useState('')
  const blocked = useApi('/blocks')
  const { data, error, reload } = state
  const tabParam = params.get('tab')
  const fallback = data?.incoming?.length ? 'incoming' : data?.friends?.some((f) => f.game || f.site) ? 'online' : 'all'
  const tab = FRIEND_TABS.some(([id]) => id === tabParam) ? tabParam : fallback
  const setTab = (id) => setParams(id === fallback ? {} : { tab: id }, { replace: true })
  useEffect(() => onLive((event) => event === 'relation' && blocked.reload()), [blocked.reload]) // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (fn, ok) => {
    try {
      await fn()
      if (ok) toast.ok(ok)
      reload()
      blocked.reload()
    } catch (err) {
      toast.error(err)
    }
  }
  const counts = {
    online: data?.friends.filter((f) => f.game || f.site).length || 0,
    all: data?.friends.length || 0,
    incoming: data?.incoming.length || 0,
    outgoing: data?.outgoing.length || 0,
    blocked: blocked.data?.blocks?.length || 0,
  }
  const rows =
    !data ? null
    : tab === 'online' ? data.friends.filter((f) => f.game || f.site)
    : tab === 'all' ? data.friends
    : tab === 'incoming' ? data.incoming
    : tab === 'outgoing' ? data.outgoing
    : blocked.data?.blocks || null

  const who = (f, sub) => (
    <Link to={`/players/${encodeURIComponent(f.nickname)}`} className="msg-friend-who">
      <span className="msg-face">
        <Head nickname={f.nickname} size={32} />
        {f.game || f.site ? <i className={f.game ? 'msg-on is-game' : 'msg-on'} /> : null}
      </span>
      <span className="msg-friend-name">
        <b>{f.nickname}</b>
        {sub ? <small className="dim">{sub}</small> : null}
      </span>
    </Link>
  )

  return (
    <>
      <header className="msg-thread-head hub-friends-head">
        <Link to="/messages" className="btn quiet sm msg-back" aria-label="К списку">
          <CIcon name="back" size={18} />
        </Link>
        <span className="hub-hash" aria-hidden="true"><CIcon name="people" size={20} /></span>
        <h2 className="msg-thread-name">Друзья</h2>
        <nav className="hub-tabs" aria-label="Друзья">
          {FRIEND_TABS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>
              {label}
              {counts[id] ? <i className={id === 'incoming' ? 'tab-count' : 'hub-tab-n'}>{counts[id]}</i> : null}
            </button>
          ))}
        </nav>
      </header>
      <div className="msg-tools hub-friends-add">
        <NickField
          value={target}
          onChange={(next) => setTarget(next.trim())}
          action="Добавить в друзья"
          icon="userPlus"
          placeholder="Добавить друга по нику"
          listId="msg-friend-suggest"
          onPick={(name) => {
            setTarget('')
            act(() => api.post(`/friends/${api.enc(name)}`), `Заявка отправлена: ${name}`)
          }}
        />
      </div>
      <div className="msg-rows hub-scroll hub-friends">
        {error ? (
          <div style={{ padding: 10 }}><ErrorNote error={error} /></div>
        ) : !rows ? (
          <div style={{ padding: 10 }}><Loading /></div>
        ) : !rows.length ? (
          <p className="dim msg-note">Пусто</p>
        ) : (
          rows.map((f) => (
            <div key={f.nickname} className="msg-friend">
              {who(f, tab === 'online' || tab === 'all' ? presenceLabel(f) || 'не в сети' : tab === 'blocked' ? ago(f.at) : null)}
              {tab === 'incoming' ? (
                <>
                  <button type="button" className="btn sm go" onClick={() => act(() => api.post(`/friends/${api.enc(f.nickname)}`), `${f.nickname} теперь в друзьях`)}>Принять</button>
                  <button type="button" className="btn sm quiet" onClick={() => act(() => api.del(`/friends/${api.enc(f.nickname)}`))}>Отклонить</button>
                </>
              ) : tab === 'outgoing' ? (
                <button type="button" className="btn sm quiet" onClick={() => act(() => api.del(`/friends/${api.enc(f.nickname)}`))}>Отменить</button>
              ) : tab === 'blocked' ? (
                <button type="button" className="btn sm quiet" onClick={() => act(() => api.del(`/blocks/${api.enc(f.nickname)}`), `${f.nickname} разблокирован`)}>Разблокировать</button>
              ) : (
                <>
                  <button type="button" className="btn sm" onClick={() => navigate(`/messages/${encodeURIComponent(f.nickname)}`)} aria-label={`Написать ${f.nickname}`} title="Написать">
                    <Icon name="chat" size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn sm quiet"
                    aria-label={`Удалить ${f.nickname} из друзей`}
                    title="Удалить из друзей"
                    onClick={async () => {
                      if (await confirm(`Удалить ${f.nickname} из друзей?`, '', 'Удалить')) act(() => api.del(`/friends/${api.enc(f.nickname)}`))
                    }}
                  >
                    <Icon name="x" size={12} />
                  </button>
                </>
              )}
            </div>
          ))
        )}
      </div>
      {confirmDialog}
    </>
  )
}

/* ---------------------------------------------------------------------------
   Поиск по тексту сообщений
   ------------------------------------------------------------------------ */

function Highlight({ text, query }) {
  const value = String(text || '')
  const at = value.toLowerCase().indexOf(query.toLowerCase())
  if (!query || at < 0) return value.slice(0, 200)
  const start = Math.max(0, at - 60)
  return (
    <>
      {start ? '…' : ''}
      {value.slice(start, at)}
      <mark>{value.slice(at, at + query.length)}</mark>
      {value.slice(at + query.length, at + query.length + 140)}
    </>
  )
}

function SearchView() {
  const [params] = useSearchParams()
  const query = (params.get('q') || '').trim()
  const [state, setState] = useState({ results: [], hasMore: false, loading: true, error: null })
  const fetchPage = useCallback(
    async (offset) => {
      setState((s) => ({ ...s, loading: true }))
      try {
        const res = await api.get(`/inbox/search?q=${api.enc(query)}&offset=${offset}`)
        setState((s) => ({ results: offset ? [...s.results, ...res.results] : res.results, hasMore: res.hasMore, loading: false, error: null }))
      } catch (error) {
        setState((s) => ({ ...s, loading: false, error }))
      }
    },
    [query],
  )
  useEffect(() => {
    setState({ results: [], hasMore: false, loading: true, error: null })
    fetchPage(0)
  }, [fetchPage])
  return (
    <>
      <header className="msg-thread-head">
        <Link to="/messages" className="btn quiet sm msg-back" aria-label="К списку">
          <CIcon name="back" size={18} />
        </Link>
        <span className="hub-hash" aria-hidden="true"><Icon name="search" size={16} /></span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h2 className="msg-thread-name">«{query}»</h2>
          <p className="hint msg-thread-sub">{state.loading && !state.results.length ? ' ' : `${state.results.length}${state.hasMore ? '+' : ''} ${plural(state.results.length, 'сообщение', 'сообщения', 'сообщений')}`}</p>
        </div>
      </header>
      <div className="msg-rows hub-scroll hub-results">
        {state.error ? <div style={{ padding: 10 }}><ErrorNote error={state.error} /></div> : null}
        {state.results.map((r) => (
          <Link key={`${r.kind}:${r.id}`} to={r.kind === 'group' ? `/messages/c/${encodeURIComponent(r.convId)}` : `/messages/${encodeURIComponent(r.with)}`} className="hub-result">
            <Head nickname={r.author} size={28} />
            <span className="hub-result-main">
              <span className="hub-result-meta">
                <b>{r.author}</b>
                <span className="dim">{r.kind === 'group' ? `в «${r.title}»` : r.author.toLowerCase() === r.with?.toLowerCase() ? '' : `→ ${r.with}`}</span>
                <span className="mono dim">{fmtStamp(r.createdAt)}</span>
              </span>
              <span className="hub-result-text"><Highlight text={r.body} query={query} /></span>
            </span>
          </Link>
        ))}
        {!state.loading && !state.results.length && !state.error ? <p className="dim msg-note">Ничего не нашлось</p> : null}
        {state.loading ? <div style={{ padding: 10 }}><Loading /></div> : null}
        {state.hasMore && !state.loading ? (
          <div className="hub-more">
            <button type="button" className="btn" onClick={() => fetchPage(state.results.length)}>Ещё</button>
          </div>
        ) : null}
      </div>
    </>
  )
}

/* ---------------------------------------------------------------------------
   Переписка по жалобе: только для модераторов, только чтение
   ------------------------------------------------------------------------ */

function ReportView({ id }) {
  const { data, error } = useApi(`/reports/${encodeURIComponent(id)}`)
  const people = usePeople()
  const report = data?.report
  const list = useMemo(() => (report?.messages || []).map(report.scope === 'group' ? fromGroup : fromDm), [report])
  return (
    <>
      <header className="msg-thread-head">
        <Link to="/messages" className="btn quiet sm msg-back" aria-label="К списку">
          <CIcon name="back" size={18} />
        </Link>
        <span className="hub-hash" aria-hidden="true"><Icon name="flag" size={16} /></span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h2 className="msg-thread-name">{report ? (report.scope === 'group' ? `Беседа «${report.title}»` : `${report.reporter} и ${report.target}`) : 'Жалоба'}</h2>
          <p className="hint msg-thread-sub">{report ? `жалоба от ${report.reporter} · ${fmtStamp(report.createdAt)}` : ' '}</p>
        </div>
        {report?.ticketId ? (
          <Link className="btn sm" to={`/tickets/${encodeURIComponent(report.ticketId)}`}>
            Тикет
          </Link>
        ) : null}
      </header>
      <div className="msg-rows hub-scroll hub-report">
        {error ? <div style={{ padding: 10 }}><ErrorNote error={error} /></div> : !report ? <div style={{ padding: 10 }}><Loading /></div> : (
          <>
            <blockquote className="hub-report-reason">{report.reason}</blockquote>
            <div className="cm-letters">
              <MessageRows messages={list} me={report.reporter} variant="room" people={people} />
            </div>
          </>
        )}
      </div>
    </>
  )
}

/* ---------------------------------------------------------------------------
   Правая колонка: профиль собеседника, участники беседы, кто в игре
   ------------------------------------------------------------------------ */

function ProfileAside({ nickname, row, voice, onFocus }) {
  const { data } = useApi('/players/' + encodeURIComponent(nickname))
  const card = useApi('/messages/' + api.enc(nickname) + '/card')
  const media = useApi('/messages/' + api.enc(nickname) + '/media')
  const people = usePeople()
  const navigate = useNavigate()
  const toast = useToast()
  const session = useVoiceSession()
  const [query, setQuery] = useState('')
  const [found, setFound] = useState(null)
  const person = people.get(nickname.toLowerCase())
  const status = row?.game || person?.online ? 'в игре' : row?.site ? 'на сайте' : ''
  const accent = /^#[0-9a-f]{6}$/i.test(data?.profile?.accent || '') ? data.profile.accent : ''
  const c = card.data

  useEffect(() => {
    card.reload()
    media.reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nickname])
  useEffect(() => {
    let timer = 0
    const off = onLive((event, payload) => {
      if (event === 'presence' || event === 'voice') {
        clearTimeout(timer)
        timer = setTimeout(card.reload, 400)
      } else if ((event === 'dm' || event === 'dm-delete') && payload?.with?.toLowerCase() === nickname.toLowerCase()) {
        clearTimeout(timer)
        timer = setTimeout(media.reload, 400)
      }
    })
    return () => {
      off()
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nickname])

  const needle = query.trim()
  useEffect(() => {
    if (needle.length < 2) {
      setFound(null)
      return undefined
    }
    let stop = false
    const timer = setTimeout(() => {
      api
        .get('/messages/' + api.enc(nickname) + '/find?q=' + api.enc(needle))
        .then((res) => !stop && setFound(res.results || []))
        .catch(() => !stop && setFound([]))
    }, 250)
    return () => {
      stop = true
      clearTimeout(timer)
    }
  }, [needle, nickname])

  const here = c ? (c.game ? 'в игре' : c.site ? 'на сайте' : c.lastSeenAt ? 'был в игре ' + ago(c.lastSeenAt) : '') : ''
  const inVoice = c?.voice || null
  const already = inVoice && session.channel?.id === inVoice.id && session.status !== 'idle'
  const join = () => {
    if (!inVoice) return
    if (inVoice.locked) return navigate('/messages/voice/' + encodeURIComponent(inVoice.id))
    if (!voiceSupported()) return toast.error('Браузер не поддерживает голос')
    joinVoice({ id: inVoice.id, name: inVoice.name })
    navigate('/messages/voice/' + encodeURIComponent(inVoice.id))
  }
  const hours = c?.playSeconds ? c.playSeconds / 3600 : 0
  const played = hours ? (hours < 10 ? (Math.round(hours * 10) / 10).toLocaleString('ru-RU') : Math.round(hours).toLocaleString('ru-RU')) + ' ч' : ''
  const registered = c?.registeredAt ? fmtDate(c.registeredAt).replace(/\s*г\.$/, '') : ''
  const clan = c?.clan || data?.clan || null
  const mutual = c?.mutual || []
  const files = media.data?.media || []
  const searching = needle.length >= 2

  return (
    <div className={'pa' + (accent ? ' has-tint' : '')} style={accent ? { '--pa-acc': accent } : undefined}>
      <div className="hub-aside-body pa-hero">
        <Head nickname={nickname} size={72} />
        <h3 className="hub-aside-name">{nickname}</h3>
        {status ? <p className="hint"><span className="dot on" /> {status}</p> : null}
        {data?.profile?.tagline ? <p className="dim hub-aside-tagline">{data.profile.tagline}</p> : null}
        <Link className="btn sm" to={'/players/' + encodeURIComponent(nickname)}>Профиль</Link>
      </div>

      <div className="pa-sec pa-find">
        <form className="hub-search pa-search" role="search" onSubmit={(e) => e.preventDefault()}>
          <Icon name="search" size={14} className="msg-field-ico" />
          <input className="input msg-field-input" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Поиск по переписке" aria-label="Поиск по переписке" maxLength={100} />
          {query ? (
            <button type="button" className="pa-clear" onClick={() => setQuery('')} aria-label="Очистить">
              <Icon name="x" size={11} />
            </button>
          ) : null}
        </form>
      </div>

      {searching ? (
        <div className="pa-sec pa-results">
          {found == null ? null : found.length ? (
            <>
              <h4 className="pa-h">{found.length} {plural(found.length, 'совпадение', 'совпадения', 'совпадений')}</h4>
              {found.map((r) => (
                <button type="button" key={r.id} className="pa-result" onClick={() => onFocus(r.id)}>
                  <span className="pa-result-meta">
                    <b>{r.author}</b>
                    <span className="dim">{fmtStamp(r.createdAt)}</span>
                  </span>
                  <span className="pa-result-text">{snippet(r.body, needle)}</span>
                </button>
              ))}
            </>
          ) : (
            <p className="dim pa-none">Ничего не найдено</p>
          )}
        </div>
      ) : (
        <>
          {here || inVoice ? (
            <div className="pa-sec pa-now">
              {here ? (
                <p className="pa-line">
                  {c.game || c.site ? <span className={'dot on' + (c.game ? '' : ' is-site')} /> : null}
                  <span>{here}</span>
                </p>
              ) : null}
              {inVoice ? (
                <div className="pa-line pa-voice">
                  <CIcon name="phones" size={15} />
                  <Link className="pa-voice-name" to={'/messages/voice/' + encodeURIComponent(inVoice.id)}>{inVoice.name}</Link>
                  {!already && inVoice.joinable ? (
                    <button type="button" className="btn sm pa-join" onClick={join}>Зайти</button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {clan?.name || played || registered || mutual.length ? (
            <div className="pa-sec pa-facts">
              {clan?.name ? (
                <Link className="pa-line" to={'/clans/' + encodeURIComponent(clan.id)}>
                  <ClanTag clan={clan} />
                  <span className="pa-clan-name">{clan.name}</span>
                </Link>
              ) : null}
              {played ? <p className="pa-line dim">Наиграно {played}</p> : null}
              {registered ? <p className="pa-line dim">На сайте с {registered}</p> : null}
              {mutual.length ? (
                <div className="pa-line pa-mutual" title={'Общие друзья: ' + mutual.join(', ')}>
                  <span className="pa-faces">
                    {mutual.slice(0, 5).map((n) => (
                      <Link key={n} to={'/players/' + encodeURIComponent(n)} aria-label={n}>
                        <Head nickname={n} size={22} />
                      </Link>
                    ))}
                  </span>
                  <span className="dim">{mutual.length} {plural(mutual.length, 'общий друг', 'общих друга', 'общих друзей')}</span>
                </div>
              ) : null}
            </div>
          ) : null}

          {files.length ? (
            <div className="pa-sec pa-media">
              <h4 className="pa-h">Медиа <span className="num">{files.length}</span></h4>
              <div className="pa-grid">
                {files.map((f, i) => (
                  <button type="button" key={f.id + ':' + i} className="pa-tile" onClick={() => onFocus(f.id)} title={fmtStamp(f.createdAt)}>
                    <img src={f.preview || f.url} alt={f.type === 'gif' ? 'GIF' : 'Фото'} loading="lazy" />
                    {f.type === 'gif' ? <span className="pa-gif">GIF</span> : null}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}

/** Кусок текста вокруг первого совпадения. */
function snippet(body = '', needle = '') {
  const text = String(body).replace(/\s+/g, ' ')
  const at = text.toLowerCase().indexOf(needle.toLowerCase())
  const start = at > 40 ? at - 30 : 0
  const part = text.slice(start, start + 120)
  return (start ? '…' : '') + part + (start + 120 < text.length ? '…' : '')
}

function MembersAside({ group }) {
  if (!group) return <div className="hub-aside-body"><Loading /></div>
  const members = [...group.members].sort((a, b) => Number(b.game || b.site) - Number(a.game || a.site) || a.nickname.localeCompare(b.nickname))
  return (
    <div className="hub-aside-list">
      <h3 className="hub-h">Участники · {group.members.length}</h3>
      {members.map((m) => (
        <Link key={m.nickname} to={`/players/${encodeURIComponent(m.nickname)}`} className={`hub-link${m.game || m.site ? '' : ' is-off'}`}>
          <span className="hub-link-ico msg-face">
            <Head nickname={m.nickname} size={24} />
            {m.game || m.site ? <i className={m.game ? 'msg-on is-game' : 'msg-on'} /> : null}
          </span>
          <span className="hub-link-label">{m.nickname}</span>
          {m.nickname.toLowerCase() === group.owner.toLowerCase() ? <small className="cm-flag">создатель</small> : null}
        </Link>
      ))}
    </div>
  )
}

function OnlineAside() {
  const { overview } = useLive()
  const gate = useGate()
  
  const players = overview?.onlinePlayers || []
  if (gate.closed) return null
  return (
    <div className="hub-aside-list">
      <h3 className="hub-h">В игре · {players.length}</h3>
      {players.length ? (
        players.map((p) => (
          <Link key={p.nickname} to={`/players/${encodeURIComponent(p.nickname)}`} className="hub-link">
            <span className="hub-link-ico msg-face">
              <Head nickname={p.nickname} skin={p.skinTextureUrl} size={24} />
              <i className="msg-on is-game" />
            </span>
            <span className="hub-link-label">{p.nickname}</span>
          </Link>
        ))
      ) : (
        <p className="dim msg-note">Никого</p>
      )}
    </div>
  )
}

function ClanView({ clan }) {
  return (
    <>
      <header className="msg-thread-head">
        <Link to="/messages" className="btn quiet sm msg-back" aria-label="К списку">
          <CIcon name="back" size={18} />
        </Link>
        <span className="hub-hash" aria-hidden="true"><CIcon name="hash" size={20} /></span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h2 className="msg-thread-name">
            <Link to={`/clans/${encodeURIComponent(clan.id)}`}>{clan.name}</Link>
          </h2>
          <p className="hint msg-thread-sub">в игре /cc</p>
        </div>
      </header>
      <ClanRoom clanId={clan.id} className="is-fill" />
    </>
  )
}

/* ---------------------------------------------------------------------------
   Страница
   ------------------------------------------------------------------------ */

function viewOf(params, pathname) {
  if (params.groupId) return 'group'
  if (params.channelId) return 'voice'
  if (params.reportId) return 'report'
  if (pathname === '/chat') return 'global'
  if (pathname.startsWith('/messages/friends')) return 'friends'
  if (pathname.startsWith('/messages/clan')) return 'clan'
  if (pathname.startsWith('/messages/search')) return 'search'
  if (params.nickname) return 'direct'
  return 'home'
}

/** Список диалогов с точечными правками по событиям: новое сообщение меняет одну строку, а не весь список. */
function useInbox(current) {
  const { data, error, reload, setData } = useApi('/inbox')
  const currentRef = useRef(current)
  currentRef.current = current
  const { user } = useSession()
  const me = user?.nickname?.toLowerCase() || ''

  useEffect(() => {
    let timer = 0
    const later = (ms = 250) => {
      clearTimeout(timer)
      timer = setTimeout(reload, ms)
    }
    const off = onLive((event, payload) => {
      if (event === 'dm' && payload?.with && payload.message) {
        const key = `d:${payload.with}`.toLowerCase()
        const m = payload.message
        let found = false
        setData((d) => {
          if (!d) return d
          const list = d.conversations.map((c) => {
            if (c.key.toLowerCase() !== key) return c
            found = true
            const mine = m.author.toLowerCase() === me
            return { ...c, lastAt: m.createdAt, last: m.deleted ? 'Сообщение удалено' : m.body || filesLabel(m.attachments), lastFromMe: mine, unread: mine || currentRef.current === key ? 0 : (c.unread || 0) + 1 }
          })
          return { ...d, conversations: sortInbox(list) }
        })
        if (!found) later()
      } else if (event === 'group-message' && payload?.convId && payload.message) {
        const key = `g:${payload.convId}`.toLowerCase()
        const m = payload.message
        if (m.deleted) return later()
        let found = false
        setData((d) => {
          if (!d) return d
          const list = d.conversations.map((c) => {
            if (c.key.toLowerCase() !== key) return c
            found = true
            const mine = m.author.toLowerCase() === me
            const system = m.kind === 'system'
            return {
              ...c,
              lastAt: m.createdAt,
              last: system ? `${m.author} ${m.body}` : m.body || filesLabel(m.attachments),
              lastFrom: system ? '' : m.author,
              unread: mine || system || currentRef.current === key ? c.unread || 0 : (c.unread || 0) + 1,
            }
          })
          return { ...d, conversations: sortInbox(list) }
        })
        if (!found) later()
      } else if (['dm-delete', 'group', 'inbox-prefs', 'relation'].includes(event)) later()
      else if (event === 'presence') later(1000)
    })
    return () => {
      off()
      clearTimeout(timer)
    }
  }, [reload, setData, me])
  useOnReconnect(reload)

  /** Открытая переписка прочитана: обнуляем строку без запроса. */
  const markSeen = useCallback(
    (key) => setData((d) => (d ? { ...d, conversations: d.conversations.map((c) => (c.key.toLowerCase() === key ? { ...c, unread: 0 } : c)) } : d)),
    [setData],
  )
  return { data, error, reload, markSeen }
}

const filesLabel = (files) => {
  if (!files?.length) return ''
  const first = files[0]
  if (first.type === 'gif') return 'GIF'
  if (first.type === 'image') return 'Фото'
  if (first.type === 'video') return 'Видео'
  if (first.type === 'audio') return 'Аудио'
  return `Файл: ${first.name || ''}`.trim()
}

const sortInbox = (list) => [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || (b.lastAt || 0) - (a.lastAt || 0))

export function MessagesPage() {
  const params = useParams()
  const { pathname } = useLocation()
  const [search] = useSearchParams()
  const navigate = useNavigate()
  const { user } = useSession()
  const wide = useMedia('(min-width: 1200px)')
  const narrow = useMedia('(max-width: 760px)')
  const friends = useFriends()
  const voice = useVoiceChannels()
  const [creating, setCreating] = useState(false)
  const [privacy, setPrivacy] = useState(false)
  const [asideOpen, setAsideOpen] = useState(() => localStorage.getItem('hub-aside') !== '0')
  const [drawer, setDrawer] = useState(false)
  const [railWidth, setRailWidth] = useState(() => {
    const saved = Number(localStorage.getItem('hub-rail-width'))
    return Number.isFinite(saved) && saved >= 200 && saved <= 480 ? saved : 300
  })
  const [resizingRail, setResizingRail] = useState(false)
  const railWidthRef = useRef(railWidth)
  railWidthRef.current = railWidth
  const [focus, setFocus] = useState(null)
  const focusMessage = useCallback((id) => setFocus((f) => ({ id, n: (f?.n || 0) + 1 })), [])
  const [group, setGroup] = useState(null)
  const pane = useRef(null)
  const clan = user?.clan || null
  const view = viewOf(params, pathname)
  const me = user?.nickname || ''
  const current = view === 'group' ? `g:${params.groupId}`.toLowerCase() : view === 'direct' ? `d:${params.nickname}`.toLowerCase() : ''
  const inbox = useInbox(current)
  const row = inbox.data?.conversations.find((c) => c.key.toLowerCase() === current) || null
  useFit(pane)
  useTitle(view === 'voice' ? voice.data?.channels.find((c) => c.id === params.channelId)?.name || 'Голос' : view === 'global' ? 'Чат' : view === 'direct' ? params.nickname : view === 'group' ? group?.title || 'Беседа' : view === 'clan' ? clan?.name || 'Клан' : 'Сообщения')

  useEffect(() => {
    if (search.get('tab') === 'clan') navigate('/messages/clan', { replace: true })
    else if (search.get('side') === 'friends') navigate('/messages/friends', { replace: true })
  }, [search, navigate])
  useEffect(() => {
    if (view === 'clan' && !clan) navigate('/messages', { replace: true })
  }, [view, clan, navigate])
  useEffect(() => {
    if (current) inbox.markSeen(current)
    setDrawer(false)
    setFocus(null)
  }, [current, view]) // eslint-disable-line react-hooks/exhaustive-deps

  const shownView = view === 'home' && !narrow ? 'friends' : view
  const open = view !== 'home'
  const hasAside = shownView === 'direct' || shownView === 'group' || shownView === 'global'
  const asideShown = hasAside && (wide ? asideOpen : drawer)
  const toggleAside = () => {
    if (!wide) return setDrawer((v) => !v)
    setAsideOpen((v) => {
      localStorage.setItem('hub-aside', v ? '0' : '1')
      return !v
    })
  }
  const onChange = useCallback(() => {
    inbox.reload()
  }, [inbox.reload]) // eslint-disable-line react-hooks/exhaustive-deps
  const onGroup = useCallback((g) => setGroup(g), [])

  let main
  if (shownView === 'friends') main = <FriendsView friends={friends} />
  else if (shownView === 'global') main = <GlobalRoom variant="hub" onBack={() => navigate('/messages')} />
  else if (shownView === 'clan' && clan) main = <ClanView clan={clan} />
  else if (shownView === 'search') main = <SearchView />
  else if (shownView === 'voice') main = <VoiceView key={params.channelId} id={params.channelId} voice={voice} />
  else if (shownView === 'report') main = <ReportView id={params.reportId} />
  else if (shownView === 'group') main = <GroupConversation key={`g:${params.groupId}`} id={params.groupId} me={me} onChange={onChange} row={row} aside={asideShown} onAside={toggleAside} onGroup={onGroup} />
  else if (shownView === 'direct') main = <Conversation key={params.nickname} nickname={params.nickname} me={me} onChange={onChange} row={row} aside={asideShown} onAside={toggleAside} focus={focus} />
  else main = null

  let aside = null
  if (asideShown && shownView === 'direct') aside = <ProfileAside nickname={params.nickname} row={row} onFocus={focusMessage} />
  else if (asideShown && shownView === 'group') aside = <MembersAside group={group?.id === params.groupId ? group : null} />
  else if (asideShown && shownView === 'global') aside = <OnlineAside />

  const startRailResize = useCallback((e) => {
    if (e.button !== undefined && e.button !== 0) return
    e.preventDefault()
    const el = pane.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const minW = 200
    const maxW = Math.max(minW, Math.min(480, Math.floor(rect.width - 320)))
    setResizingRail(true)
    const prevSelect = document.body.style.userSelect
    const prevCursor = document.body.style.cursor
    document.body.style.userSelect = 'none'
    document.body.style.cursor = 'col-resize'

    const onMove = (ev) => {
      const next = Math.max(minW, Math.min(maxW, Math.round(ev.clientX - rect.left)))
      railWidthRef.current = next
      setRailWidth(next)
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      document.body.style.userSelect = prevSelect
      document.body.style.cursor = prevCursor
      setResizingRail(false)
      try { localStorage.setItem('hub-rail-width', String(railWidthRef.current)) } catch {}
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }, [])

  const onSplitterKeyDown = useCallback((e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const delta = e.key === 'ArrowLeft' ? -16 : 16
    setRailWidth((prev) => {
      const next = Math.max(200, Math.min(480, prev + delta))
      try { localStorage.setItem('hub-rail-width', String(next)) } catch {}
      return next
    })
  }, [])

  return (
    <div
      className={`msg-panes hub${open ? ' msg-open' : ''}${aside ? ' has-aside' : ''}${resizingRail ? ' is-resizing' : ''}`}
      style={{ '--hub-rail-w': `${railWidth}px` }}
      ref={pane}
    >
      <Rail
        view={shownView}
        current={current}
        inbox={inbox.data}
        error={inbox.error}
        clan={clan}
        onChange={onChange}
        onCreate={() => setCreating(true)}
        onPrivacy={() => setPrivacy(true)}
        voice={voice}
        voiceHere={view === 'voice' ? params.channelId : ''}
      />
      <div
        className={`hub-splitter${resizingRail ? ' is-dragging' : ''}`}
        role="separator"
        aria-orientation="vertical"
        aria-label="Изменить ширину списка сообщений"
        aria-valuemin={200}
        aria-valuemax={480}
        aria-valuenow={railWidth}
        tabIndex={0}
        title="Потяните, чтобы изменить ширину (двойной клик — сброс)"
        onPointerDown={startRailResize}
        onKeyDown={onSplitterKeyDown}
        onDoubleClick={() => {
          setRailWidth(300)
          try { localStorage.setItem('hub-rail-width', '300') } catch {}
        }}
      />
      <section className="panel flush msg-thread cm-room" aria-label="Переписка">
        {main}
        {shownView === 'global' ? (
          <button type="button" className={`btn sm quiet hub-aside-float${asideShown ? ' is-on' : ''}`} aria-pressed={asideShown} onClick={toggleAside} title="Кто в игре" aria-label="Кто в игре">
            <CIcon name="people" size={16} />
          </button>
        ) : null}
      </section>
      {aside ? (
        <aside className={`panel flush hub-aside${wide ? '' : ' is-drawer'}`} aria-label="Подробности">
          <button type="button" className="btn sm quiet hub-aside-close" onClick={toggleAside} title="Скрыть панель" aria-label="Скрыть панель">
            <Icon name="x" size={12} />
          </button>
          {aside}
        </aside>
      ) : null}
      {creating ? (
        <NewGroupDialog
          onClose={() => setCreating(false)}
          onCreated={(created) => {
            setCreating(false)
            inbox.reload()
            navigate(`/messages/c/${encodeURIComponent(created.id)}`)
          }}
        />
      ) : null}
      {privacy ? <PrivacyDialog onClose={() => setPrivacy(false)} /> : null}
    </div>
  )
}
