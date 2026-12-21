import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  Check,
  Hash,
  HeadphoneOff,
  Headphones,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  Plus,
  Search,
  Send,
  Shield,
  Sliders,
  Trash2,
  UserPlus,
  Users,
  Volume2,
  X,
} from 'lucide-react'
import type { SiteUser } from '../../shared/types'
import { api, formatTime, headUrl } from '../lib/api'
import { useLive } from '../lib/live'
import { useVoice } from '../voice/VoiceContext'
import { startMicTest, stopMicTest, useMicMeter } from '../voice/voiceClient.js'
import { updateVoicePrefs, useVoicePrefs } from '../voice/voicePrefsStore.js'
import type { VoiceChannel } from '../voice/voice.d'

interface InboxRow {
  key: string
  kind: 'dm' | 'group' | string
  nickname?: string
  id?: string
  title?: string
  unread?: number
  last?: { body?: string; ts?: number; author?: string; from?: string }
  online?: boolean
  game?: boolean
  site?: boolean
}

interface FriendRow {
  nickname: string
  status: 'friends' | 'incoming' | 'outgoing'
  game?: boolean
  site?: boolean
  voice?: { id?: string; name?: string } | null
}

interface MsgLine {
  id: string
  author?: string
  from?: string
  nickname?: string
  displayName?: string
  body?: string
  message?: string
  ts: number
  source?: string
  replyTo?: string | null
}

type ThreadTarget =
  | { kind: 'global' }
  | { kind: 'clan'; id: string; name: string }
  | { kind: 'dm'; nickname: string }
  | { kind: 'group'; id: string; title: string }

export const MessagesPage: React.FC<{
  siteUser: SiteUser | null
  initialDmNick?: string | null
  onConsumedInitialDm?: () => void
  onOpenLogin: () => void
  onOpenPlayer: (nickname: string) => void
}> = ({ siteUser, initialDmNick, onConsumedInitialDm, onOpenLogin, onOpenPlayer }) => {
  const loggedIn = Boolean(siteUser)
  const approved = Boolean(siteUser?.approved)
  const myNick = siteUser?.nickname || ''

  const { globalChat, subscribe } = useLive()
  const voice = useVoice()
  const voicePrefs = useVoicePrefs()
  const micMeter = useMicMeter()

  const [railTab, setRailTab] = useState<'chats' | 'voice' | 'friends'>('chats')
  const [target, setTarget] = useState<ThreadTarget>({ kind: 'global' })
  const [inbox, setInbox] = useState<InboxRow[]>([])
  const [friends, setFriends] = useState<FriendRow[]>([])
  const [incoming, setIncoming] = useState<FriendRow[]>([])
  const [outgoing, setOutgoing] = useState<FriendRow[]>([])

  const [messages, setMessages] = useState<MsgLine[]>([])
  const [msgLoading, setMsgLoading] = useState(false)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  // Search accounts for new DM
  const [searchQ, setSearchQ] = useState('')
  const [foundAccounts, setFoundAccounts] = useState<Array<{ nickname: string }>>([])

  // Add friend
  const [friendInput, setFriendInput] = useState('')

  // Voice room creation / password unlock / settings
  const [showVoiceSettings, setShowVoiceSettings] = useState(false)
  const [creatingRoom, setCreatingRoom] = useState(false)
  const [roomName, setRoomName] = useState('')
  const [roomPass, setRoomPass] = useState('')
  const [unlockChannel, setUnlockChannel] = useState<VoiceChannel | null>(null)
  const [unlockPass, setUnlockPass] = useState('')

  const scrollRef = useRef<HTMLDivElement | null>(null)

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight
      }
    })
  }, [])

  const loadInbox = useCallback(async () => {
    if (!loggedIn || !approved) return
    try {
      const res = await api.get<{ conversations?: InboxRow[] }>('/inbox')
      setInbox(Array.isArray(res?.conversations) ? res.conversations : [])
    } catch {
      // ignore
    }
  }, [loggedIn, approved])

  const loadFriends = useCallback(async () => {
    if (!loggedIn || !approved) return
    try {
      const res = await api.get<{
        friends?: FriendRow[]
        incoming?: FriendRow[]
        outgoing?: FriendRow[]
      }>('/friends')
      setFriends(Array.isArray(res?.friends) ? res.friends : [])
      setIncoming(Array.isArray(res?.incoming) ? res.incoming : [])
      setOutgoing(Array.isArray(res?.outgoing) ? res.outgoing : [])
    } catch {
      // ignore
    }
  }, [loggedIn, approved])

  useEffect(() => {
    void loadInbox()
    void loadFriends()
  }, [loadInbox, loadFriends])

  useEffect(() => {
    if (initialDmNick && loggedIn && approved) {
      setTarget({ kind: 'dm', nickname: initialDmNick })
      setRailTab('chats')
      onConsumedInitialDm?.()
    }
  }, [initialDmNick, loggedIn, approved, onConsumedInitialDm])

  // Search accounts for starting a new DM
  useEffect(() => {
    const q = searchQ.trim()
    if (!q || !loggedIn || !approved) {
      setFoundAccounts([])
      return
    }
    let stop = false
    const t = setTimeout(() => {
      api
        .get<{ accounts?: Array<{ nickname: string }> }>('/accounts?q=' + api.enc(q))
        .then((res) => {
          if (!stop) setFoundAccounts(Array.isArray(res?.accounts) ? res.accounts : [])
        })
        .catch(() => {})
    }, 180)
    return () => {
      stop = true
      clearTimeout(t)
    }
  }, [searchQ, loggedIn, approved])

  // Load thread messages when target changes
  const loadThread = useCallback(async () => {
    setError('')
    if (target.kind === 'global') {
      setMessages(
        globalChat.map((m) => ({
          id: m.id,
          nickname: m.nickname,
          displayName: m.displayName || m.nickname,
          message: m.message,
          ts: m.ts,
          source: m.source,
        }))
      )
      scrollToBottom()
      return
    }
    if (!loggedIn || !approved) return
    setMsgLoading(true)
    try {
      if (target.kind === 'dm') {
        const res = await api.get<{ messages?: MsgLine[] }>(
          '/messages/' + api.enc(target.nickname) + '?limit=60'
        )
        setMessages(Array.isArray(res?.messages) ? res.messages : [])
        void api.post('/messages/' + api.enc(target.nickname) + '/read').then(() => loadInbox()).catch(() => {})
      } else if (target.kind === 'group') {
        const res = await api.get<{ messages?: MsgLine[] }>(
          '/groups/' + api.enc(target.id) + '/messages?limit=60'
        )
        setMessages(Array.isArray(res?.messages) ? res.messages : [])
        void api.post('/groups/' + api.enc(target.id) + '/read').then(() => loadInbox()).catch(() => {})
      } else if (target.kind === 'clan') {
        const res = await api.get<{ messages?: MsgLine[] }>(
          '/clans/' + api.enc(target.id) + '/chat?limit=60'
        )
        setMessages(Array.isArray(res?.messages) ? res.messages : [])
      }
      scrollToBottom()
    } catch (e: any) {
      setError(e?.message || 'Не удалось загрузить сообщения')
    } finally {
      setMsgLoading(false)
    }
  }, [target, globalChat, loggedIn, approved, loadInbox, scrollToBottom])

  useEffect(() => {
    void loadThread()
  }, [loadThread])

  // Keep global chat synced live
  useEffect(() => {
    if (target.kind === 'global') {
      setMessages(
        globalChat.map((m) => ({
          id: m.id,
          nickname: m.nickname,
          displayName: m.displayName || m.nickname,
          message: m.message,
          ts: m.ts,
          source: m.source,
        }))
      )
      scrollToBottom()
    }
  }, [globalChat, target.kind, scrollToBottom])

  // Real-time SSE events for DM, groups, clan, friends
  useEffect(() => {
    return subscribe((event, data) => {
      if (event === 'dm') {
        void loadInbox()
        const msg = data?.message || data
        if (target.kind === 'dm' && msg) {
          const peer = (msg.from || msg.author || '').toLowerCase()
          const to = (msg.to || '').toLowerCase()
          const tNick = target.nickname.toLowerCase()
          if (peer === tNick || to === tNick) {
            setMessages((prev) => (prev.some((x) => x.id === msg.id) ? prev : [...prev, msg]))
            scrollToBottom()
            if (peer === tNick) {
              void api.post('/messages/' + api.enc(target.nickname) + '/read').catch(() => {})
            }
          }
        }
      } else if (event === 'dm-delete') {
        if (data?.id) setMessages((prev) => prev.filter((x) => x.id !== data.id))
      } else if (event === 'group-message') {
        void loadInbox()
        const msg = data?.message || data
        if (target.kind === 'group' && data?.groupId === target.id && msg) {
          setMessages((prev) => (prev.some((x) => x.id === msg.id) ? prev : [...prev, msg]))
          scrollToBottom()
        }
      } else if (event === 'clan') {
        if (target.kind === 'clan' && data) {
          setMessages((prev) => (prev.some((x) => x.id === data.id) ? prev : [...prev, data]))
          scrollToBottom()
        }
      } else if (event === 'friends' || event === 'presence') {
        void loadFriends()
        void loadInbox()
      }
    })
  }, [subscribe, target, loadInbox, loadFriends, scrollToBottom])

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    const text = draft.trim()
    if (!text) return
    if (!loggedIn) return onOpenLogin()
    setSending(true)
    setError('')
    try {
      if (target.kind === 'global') {
        await api.post('/chat', { message: text })
      } else if (target.kind === 'dm') {
        const res = await api.post<{ message?: MsgLine }>('/dm/' + api.enc(target.nickname), { body: text })
        if (res?.message) {
          setMessages((prev) => (prev.some((x) => x.id === res.message!.id) ? prev : [...prev, res.message!]))
        }
        void loadInbox()
      } else if (target.kind === 'group') {
        const res = await api.post<{ message?: MsgLine }>(
          '/groups/' + api.enc(target.id) + '/messages',
          { body: text }
        )
        if (res?.message) {
          setMessages((prev) => (prev.some((x) => x.id === res.message!.id) ? prev : [...prev, res.message!]))
        }
        void loadInbox()
      } else if (target.kind === 'clan') {
        await api.post('/clans/' + api.enc(target.id) + '/chat', { message: text })
      }
      setDraft('')
      scrollToBottom()
    } catch (e: any) {
      setError(e?.message || 'Не удалось отправить сообщение')
    } finally {
      setSending(false)
    }
  }

  const deleteMessage = async (m: MsgLine) => {
    try {
      if (target.kind === 'dm') {
        await api.del('/messages/' + api.enc(target.nickname) + '/' + api.enc(m.id))
        setMessages((prev) => prev.filter((x) => x.id !== m.id))
      } else if (target.kind === 'group') {
        await api.del('/groups/' + api.enc(target.id) + '/messages/' + api.enc(m.id))
        setMessages((prev) => prev.filter((x) => x.id !== m.id))
      }
    } catch {
      // ignore
    }
  }

  const handleJoinChannel = async (ch: VoiceChannel) => {
    if (!loggedIn) return onOpenLogin()
    if (voice.session.channelId === ch.id && voice.session.status !== 'idle') {
      voice.leave()
      return
    }
    if (ch.locked) {
      setUnlockChannel(ch)
      setUnlockPass('')
      return
    }
    await voice.join({ id: ch.id, name: ch.name })
  }

  const handleUnlockAndJoin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!unlockChannel) return
    setError('')
    try {
      await api.post('/voice/unlock', { channel: unlockChannel.id, password: unlockPass })
      const ch = unlockChannel
      setUnlockChannel(null)
      setUnlockPass('')
      await voice.join({ id: ch.id, name: ch.name })
    } catch (err: any) {
      setError(err?.message || 'Неверный пароль комнаты')
    }
  }

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!roomName.trim()) return
    setError('')
    try {
      const payload = roomPass.trim()
        ? { name: roomName.trim(), kind: 'password', type: 'normal', password: roomPass.trim() }
        : { name: roomName.trim(), kind: 'open', type: 'normal' }
      const res = await api.post<{ channel?: VoiceChannel }>('/voice/rooms', payload)
      setCreatingRoom(false)
      setRoomName('')
      setRoomPass('')
      await voice.refreshChannels()
      if (res?.channel) {
        await voice.join({ id: res.channel.id, name: res.channel.name })
      }
    } catch (err: any) {
      setError(err?.message || 'Не удалось создать комнату')
    }
  }

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault()
    const nick = friendInput.trim()
    if (!nick) return
    try {
      await api.post('/friends/' + api.enc(nick))
      setFriendInput('')
      await loadFriends()
    } catch (err: any) {
      setError(err?.message || 'Не удалось отправить заявку')
    }
  }

  const threadTitle =
    target.kind === 'global'
      ? 'Общий чат'
      : target.kind === 'clan'
      ? 'Клан: ' + target.name
      : target.kind === 'group'
      ? target.title
      : target.nickname

  return (
    <div className="msg-layout">
      {/* Left rail: Chats / Voice / Friends */}
      <aside className="msg-rail">
        <div className="msg-rail-tabs">
          <button
            className={'msg-rail-tab' + (railTab === 'chats' ? ' active' : '')}
            onClick={() => setRailTab('chats')}
          >
            <MessageSquare size={14} />
            <span>Чаты</span>
          </button>
          <button
            className={'msg-rail-tab' + (railTab === 'voice' ? ' active' : '')}
            onClick={() => setRailTab('voice')}
          >
            <Volume2 size={14} />
            <span>Голос</span>
            {voice.session.status === 'live' && <span className="voice-live-dot" />}
          </button>
          <button
            className={'msg-rail-tab' + (railTab === 'friends' ? ' active' : '')}
            onClick={() => setRailTab('friends')}
          >
            <Users size={14} />
            <span>Друзья</span>
            {incoming.length > 0 && <span className="mini-badge">{incoming.length}</span>}
          </button>
        </div>

        <div className="msg-rail-body">
          {railTab === 'chats' && (
            <div className="stack" style={{ gap: '4px' }}>
              <button
                className={'conv-item' + (target.kind === 'global' ? ' active' : '')}
                onClick={() => setTarget({ kind: 'global' })}
              >
                <div className="conv-icon"><Hash size={15} /></div>
                <div className="conv-meta">
                  <div className="conv-name">Общий чат</div>
                  <div className="conv-preview">Синхронизирован с сервером</div>
                </div>
              </button>

              {siteUser?.clan?.id && (
                <button
                  className={'conv-item' + (target.kind === 'clan' ? ' active' : '')}
                  onClick={() =>
                    setTarget({ kind: 'clan', id: siteUser.clan!.id || '', name: siteUser.clan!.name || 'Клан' })
                  }
                >
                  <div className="conv-icon"><Shield size={15} /></div>
                  <div className="conv-meta">
                    <div className="conv-name">{siteUser.clan.name}</div>
                    <div className="conv-preview">Клановый чат</div>
                  </div>
                </button>
              )}

              {loggedIn && approved && (
                <>
                  <div className="search-box compact" style={{ margin: '6px 0' }}>
                    <Search size={13} />
                    <input
                      className="search-input"
                      value={searchQ}
                      onChange={(e) => setSearchQ(e.target.value)}
                      placeholder="Написать игроку..."
                    />
                    {searchQ && (
                      <button className="icon-btn" onClick={() => setSearchQ('')}>
                        <X size={12} />
                      </button>
                    )}
                  </div>

                  {foundAccounts.length > 0 && (
                    <div className="stack" style={{ gap: '2px', marginBottom: '6px' }}>
                      {foundAccounts.slice(0, 6).map((a) => (
                        <button
                          key={a.nickname}
                          className="conv-item"
                          onClick={() => {
                            setTarget({ kind: 'dm', nickname: a.nickname })
                            setSearchQ('')
                            setFoundAccounts([])
                          }}
                        >
                          <img className="head-avatar sm" src={headUrl(a.nickname)} alt={a.nickname} />
                          <div className="conv-meta">
                            <div className="conv-name">{a.nickname}</div>
                            <div className="conv-preview">Открыть диалог</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="rail-section-label">Личные и беседы</div>
                  {inbox.length === 0 ? (
                    <div className="meta-item" style={{ padding: '8px' }}>Диалогов пока нет</div>
                  ) : (
                    inbox.map((row) => {
                      const isGroup = row.kind === 'group' || row.key?.startsWith('g:')
                      const nick = row.nickname || (row.key?.startsWith('d:') ? row.key.slice(2) : '')
                      const gid = row.id || (row.key?.startsWith('g:') ? row.key.slice(2) : '')
                      const active =
                        (isGroup && target.kind === 'group' && target.id === gid) ||
                        (!isGroup && target.kind === 'dm' && target.nickname.toLowerCase() === nick.toLowerCase())
                      return (
                        <button
                          key={row.key || gid || nick}
                          className={'conv-item' + (active ? ' active' : '')}
                          onClick={() =>
                            isGroup
                              ? setTarget({ kind: 'group', id: gid, title: row.title || 'Беседа' })
                              : setTarget({ kind: 'dm', nickname: nick })
                          }
                        >
                          {isGroup ? (
                            <div className="conv-icon"><Users size={15} /></div>
                          ) : (
                            <div className="avatar-wrap">
                              <img className="head-avatar sm" src={headUrl(nick)} alt={nick} />
                              <span className={'presence-dot ' + (row.game || row.site || row.online ? 'on' : 'off')} />
                            </div>
                          )}
                          <div className="conv-meta">
                            <div className="row between">
                              <span className="conv-name">{isGroup ? row.title : nick}</span>
                              {row.unread ? <span className="mini-badge">{row.unread}</span> : null}
                            </div>
                            <div className="conv-preview">{row.last?.body || '...'}</div>
                          </div>
                        </button>
                      )
                    })
                  )}
                </>
              )}

              {!loggedIn && (
                <div className="panel stack" style={{ gap: '8px', marginTop: '8px', padding: '10px' }}>
                  <div className="meta-item">Войдите, чтобы писать в ЛС и подключаться к голосу</div>
                  <button className="btn primary sm wide" onClick={onOpenLogin}>Войти</button>
                </div>
              )}
            </div>
          )}

          {railTab === 'voice' && (
            <div className="stack" style={{ gap: '8px' }}>
              <div className="row between">
                <span className="rail-section-label" style={{ padding: 0 }}>Голосовые комнаты</span>
                <div className="row" style={{ gap: '4px' }}>
                  {loggedIn && approved && (
                    <button
                      className="btn sm"
                      title="Создать комнату"
                      onClick={() => setCreatingRoom((v) => !v)}
                    >
                      <Plus size={13} />
                    </button>
                  )}
                  <button
                    className={'btn sm' + (showVoiceSettings ? ' primary' : '')}
                    title="Настройки микрофона"
                    onClick={() => setShowVoiceSettings((v) => !v)}
                  >
                    <Sliders size={13} />
                  </button>
                </div>
              </div>

              {voice.session.error && <div className="err-banner">{voice.session.error}</div>}

              {showVoiceSettings && (
                <div className="panel stack" style={{ gap: '8px', padding: '10px' }}>
                  <div className="row between">
                    <strong style={{ fontSize: '0.82rem' }}>Настройки голоса</strong>
                    <button
                      className="btn sm"
                      onClick={() => (micMeter.testing ? stopMicTest() : void startMicTest())}
                    >
                      {micMeter.testing ? 'Стоп тест' : 'Тест мик.'}
                    </button>
                  </div>
                  {micMeter.active && (
                    <div className="vote-bar-track">
                      <div
                        className="vote-bar-fill"
                        style={{
                          width: Math.max(0, Math.min(100, (micMeter.db + 70) * 1.6)) + '%',
                          background: micMeter.open ? 'var(--accent)' : 'var(--dim)',
                        }}
                      />
                    </div>
                  )}
                  <label className="meta-item">
                    Микрофон: {Math.round((voicePrefs.inGain ?? 1) * 100)}%
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={0.05}
                      value={voicePrefs.inGain ?? 1}
                      onChange={(e) => updateVoicePrefs({ inGain: Number(e.target.value) })}
                      style={{ width: '100%' }}
                    />
                  </label>
                  <label className="meta-item">
                    Громкость: {Math.round((voicePrefs.outGain ?? 1) * 100)}%
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={0.05}
                      value={voicePrefs.outGain ?? 1}
                      onChange={(e) => updateVoicePrefs({ outGain: Number(e.target.value) })}
                      style={{ width: '100%' }}
                    />
                  </label>
                  <label className="row" style={{ gap: '6px', fontSize: '0.8rem' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(voicePrefs.noise)}
                      onChange={(e) => updateVoicePrefs({ noise: e.target.checked })}
                    />
                    Шумоподавление
                  </label>
                </div>
              )}

              {creatingRoom && (
                <form className="panel stack" style={{ gap: '6px', padding: '10px' }} onSubmit={(e) => void handleCreateRoom(e)}>
                  <input
                    className="input"
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    placeholder="Название комнаты"
                    maxLength={32}
                    required
                  />
                  <input
                    className="input"
                    type="password"
                    value={roomPass}
                    onChange={(e) => setRoomPass(e.target.value)}
                    placeholder="Пароль (необязательно)"
                  />
                  <div className="row" style={{ gap: '6px' }}>
                    <button className="btn primary sm" type="submit">Создать</button>
                    <button className="btn sm" type="button" onClick={() => setCreatingRoom(false)}>Отмена</button>
                  </div>
                </form>
              )}

              {unlockChannel && (
                <form className="panel stack" style={{ gap: '6px', padding: '10px' }} onSubmit={(e) => void handleUnlockAndJoin(e)}>
                  <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>Пароль для «{unlockChannel.name}»</div>
                  <input
                    className="input"
                    type="password"
                    value={unlockPass}
                    onChange={(e) => setUnlockPass(e.target.value)}
                    placeholder="Введите пароль"
                    autoFocus
                    required
                  />
                  <div className="row" style={{ gap: '6px' }}>
                    <button className="btn primary sm" type="submit">Войти</button>
                    <button className="btn sm" type="button" onClick={() => setUnlockChannel(null)}>Отмена</button>
                  </div>
                </form>
              )}

              {!loggedIn ? (
                <div className="panel stack" style={{ gap: '8px', padding: '10px' }}>
                  <div className="meta-item">Войдите, чтобы пользоваться голосовыми каналами</div>
                  <button className="btn primary sm wide" onClick={onOpenLogin}>Войти</button>
                </div>
              ) : voice.channels.length === 0 ? (
                <div className="meta-item" style={{ padding: '8px' }}>Каналов пока нет</div>
              ) : (
                voice.channels.map((ch) => {
                  const isJoined = voice.session.channelId === ch.id && voice.session.status !== 'idle'
                  return (
                    <div key={ch.id} className={'voice-channel-card' + (isJoined ? ' joined' : '')}>
                      <button
                        className="voice-channel-head"
                        onClick={() => void handleJoinChannel(ch)}
                      >
                        <div className="row" style={{ gap: '6px', minWidth: 0 }}>
                          {ch.locked ? <Lock size={13} /> : <Volume2 size={14} />}
                          <span className="conv-name">{ch.name}</span>
                        </div>
                        <span className="meta-item">
                          {isJoined ? 'Выйти' : ch.members.length > 0 ? String(ch.members.length) : 'Войти'}
                        </span>
                      </button>

                      {ch.members.length > 0 && (
                        <div className="voice-members">
                          {ch.members.map((m) => {
                            const speaking =
                              (m.id && voice.session.speaking[m.id]) ||
                              (m.nickname.toLowerCase() === myNick.toLowerCase() && voice.session.selfSpeaking)
                            return (
                              <div key={m.nickname} className={'voice-member' + (speaking ? ' speaking' : '')}>
                                <img className="head-avatar xs" src={headUrl(m.nickname)} alt={m.nickname} />
                                <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {m.nickname}
                                </span>
                                {m.muted && <MicOff size={12} style={{ color: 'var(--redstone)' }} />}
                                {m.deaf && <HeadphoneOff size={12} style={{ color: 'var(--redstone)' }} />}
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })
              )}

              {voice.session.status !== 'idle' && (
                <div className="panel row between" style={{ padding: '8px 10px', borderColor: 'var(--accent)' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.78rem', color: 'var(--accent)', fontWeight: 600 }}>
                      {voice.session.status === 'live' ? 'В голосе' : 'Подключение...'}
                    </div>
                    <div className="conv-name">{voice.session.channelName}</div>
                  </div>
                  <div className="row" style={{ gap: '4px' }}>
                    <button
                      className={'icon-btn' + (voice.session.muted ? ' danger' : '')}
                      title={voice.session.muted ? 'Включить микрофон' : 'Выключить микрофон'}
                      onClick={voice.toggleMute}
                    >
                      {voice.session.muted ? <MicOff size={15} /> : <Mic size={15} />}
                    </button>
                    <button
                      className={'icon-btn' + (voice.session.deaf ? ' danger' : '')}
                      title={voice.session.deaf ? 'Включить звук' : 'Выключить звук'}
                      onClick={voice.toggleDeaf}
                    >
                      {voice.session.deaf ? <HeadphoneOff size={15} /> : <Headphones size={15} />}
                    </button>
                    <button
                      className="icon-btn danger"
                      title="Отключиться"
                      onClick={voice.leave}
                    >
                      <PhoneOff size={15} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {railTab === 'friends' && (
            <div className="stack" style={{ gap: '8px' }}>
              {!loggedIn ? (
                <div className="panel stack" style={{ gap: '8px', padding: '10px' }}>
                  <div className="meta-item">Войдите, чтобы видеть список друзей</div>
                  <button className="btn primary sm wide" onClick={onOpenLogin}>Войти</button>
                </div>
              ) : (
                <>
                  <form className="row" style={{ gap: '4px' }} onSubmit={(e) => void handleAddFriend(e)}>
                    <input
                      className="input"
                      value={friendInput}
                      onChange={(e) => setFriendInput(e.target.value)}
                      placeholder="Ник игрока..."
                    />
                    <button className="btn primary sm" type="submit" title="Добавить в друзья">
                      <UserPlus size={14} />
                    </button>
                  </form>

                  {incoming.length > 0 && (
                    <div className="stack" style={{ gap: '4px' }}>
                      <div className="rail-section-label">Входящие ({incoming.length})</div>
                      {incoming.map((f) => (
                        <div key={f.nickname} className="conv-item">
                          <img className="head-avatar sm" src={headUrl(f.nickname)} alt={f.nickname} />
                          <div className="conv-meta">
                            <div className="conv-name">{f.nickname}</div>
                          </div>
                          <button
                            className="icon-btn ok"
                            onClick={() => void api.post('/friends/' + api.enc(f.nickname)).then(loadFriends)}
                          >
                            <Check size={14} />
                          </button>
                          <button
                            className="icon-btn danger"
                            onClick={() => void api.del('/friends/' + api.enc(f.nickname)).then(loadFriends)}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {outgoing.length > 0 && (
                    <div className="stack" style={{ gap: '4px' }}>
                      <div className="rail-section-label">Исходящие ({outgoing.length})</div>
                      {outgoing.map((f) => (
                        <div key={f.nickname} className="conv-item">
                          <img className="head-avatar sm" src={headUrl(f.nickname)} alt={f.nickname} />
                          <div className="conv-meta">
                            <div className="conv-name">{f.nickname}</div>
                          </div>
                          <button
                            className="icon-btn"
                            onClick={() => void api.del('/friends/' + api.enc(f.nickname)).then(loadFriends)}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="rail-section-label">Друзья ({friends.length})</div>
                  {friends.length === 0 ? (
                    <div className="meta-item" style={{ padding: '6px' }}>Список друзей пуст</div>
                  ) : (
                    friends.map((f) => (
                      <div key={f.nickname} className="conv-item">
                        <div className="avatar-wrap">
                          <img className="head-avatar sm" src={headUrl(f.nickname)} alt={f.nickname} />
                          <span className={'presence-dot ' + (f.game || f.site ? 'on' : 'off')} />
                        </div>
                        <div
                          className="conv-meta"
                          style={{ cursor: 'pointer' }}
                          onClick={() => {
                            setTarget({ kind: 'dm', nickname: f.nickname })
                            setRailTab('chats')
                          }}
                        >
                          <div className="conv-name">{f.nickname}</div>
                          <div className="conv-preview">
                            {f.game ? 'В игре' : f.site ? 'На сайте' : 'Оффлайн'}
                            {f.voice?.name ? ' · ' + f.voice.name : ''}
                          </div>
                        </div>
                        <button
                          className="icon-btn"
                          title="Написать ЛС"
                          onClick={() => {
                            setTarget({ kind: 'dm', nickname: f.nickname })
                            setRailTab('chats')
                          }}
                        >
                          <MessageSquare size={14} />
                        </button>
                      </div>
                    ))
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </aside>

      {/* Right pane: Active conversation */}
      <section className="msg-main">
        <div className="msg-head">
          <div className="row" style={{ gap: '10px' }}>
            {target.kind === 'dm' ? (
              <img className="head-avatar sm" src={headUrl(target.nickname)} alt={target.nickname} />
            ) : target.kind === 'clan' ? (
              <Shield size={16} style={{ color: 'var(--accent)' }} />
            ) : target.kind === 'group' ? (
              <Users size={16} style={{ color: 'var(--accent)' }} />
            ) : (
              <Hash size={16} style={{ color: 'var(--accent)' }} />
            )}
            <div>
              <div style={{ fontWeight: 600 }}>{threadTitle}</div>
              {target.kind === 'global' && (
                <div className="meta-item">Сообщения видны в игре и на сайте</div>
              )}
            </div>
          </div>
          {target.kind === 'dm' && (
            <button className="btn sm" onClick={() => onOpenPlayer(target.nickname)}>
              Профиль
            </button>
          )}
        </div>

        {error && <div className="err-banner" style={{ margin: '8px 14px 0' }}>{error}</div>}

        <div className="msg-scroll" ref={scrollRef}>
          {msgLoading && messages.length === 0 ? (
            <div className="empty-state">Загрузка сообщений...</div>
          ) : messages.length === 0 ? (
            <div className="empty-state">Сообщений пока нет</div>
          ) : (
            messages.map((m) => {
              const sender = m.from || m.author || m.nickname || m.displayName || '?'
              const text = m.body ?? m.message ?? ''
              const isMine = myNick && sender.toLowerCase() === myNick.toLowerCase()
              return (
                <div key={m.id} className={'msg-row' + (isMine ? ' mine' : '')}>
                  <img
                    className="head-avatar sm"
                    src={headUrl(sender)}
                    alt={sender}
                    style={{ cursor: 'pointer' }}
                    onClick={() => onOpenPlayer(sender)}
                  />
                  <div className="msg-bubble">
                    <div className="msg-bubble-head">
                      <button className="msg-author-btn" onClick={() => onOpenPlayer(sender)}>
                        {sender}
                      </button>
                      {m.source === 'game' && <span className="tag-chip xs">в игре</span>}
                      <span className="meta-item">{formatTime(m.ts)}</span>
                      {isMine && (target.kind === 'dm' || target.kind === 'group') && (
                        <button
                          className="icon-btn"
                          title="Удалить"
                          onClick={() => void deleteMessage(m)}
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                    <div className="msg-bubble-text">{text}</div>
                  </div>
                </div>
              )
            })
          )}
        </div>

        <form className="msg-composer" onSubmit={(e) => void sendMessage(e)}>
          <input
            className="input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              loggedIn
                ? 'Написать в ' + threadTitle + '...'
                : 'Войдите в аккаунт MaybeLand, чтобы писать'
            }
            disabled={!loggedIn || sending}
          />
          <button
            className="btn primary sm"
            type="submit"
            disabled={!loggedIn || sending || !draft.trim()}
          >
            <Send size={14} />
          </button>
        </form>
      </section>
    </div>
  )
}
