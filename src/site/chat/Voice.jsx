import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { onLive, useSession, useToast } from '../lib/state'
import { Empty, Head, Icon, useConfirm } from '../ui/kit'
import { CIcon } from './icons'
import { diffMembers, peerMap } from '../lib/voicePeers'
import { MemberTools, openMemberMenu } from './MemberMenu'
import { openVoiceSettings } from './VoiceSettings'
import { getVoiceState, joinVoice, leaveVoice, resumeVoice, setDeaf, setMuted, setVoicePeers, useVoiceSession, voiceSupported } from './voiceClient'
import { playVoiceSound } from './voiceSounds'
import './voice.css'

/* ---------------------------------------------------------------------------
   Данные: список каналов для смотрящего, живые правки по SSE (событие voice)
   ------------------------------------------------------------------------ */

export function useVoiceChannels() {
  const [data, setData] = useState(null)
  const load = useCallback(() => {
    api
      .get('/voice/channels')
      .then(setData)
      .catch(() => setData((d) => d || { channels: [], web: false, manage: false }))
  }, [])
  useEffect(() => {
    load()
    return onLive((event, payload) => {
      if (event === 'voice' && payload) setData((d) => ({ manage: false, ...d, channels: payload.channels || [], web: Boolean(payload.web) }))
    })
  }, [load])
  return { data, reload: load }
}

/** Голос живёт на всём сайте и переживает обновление страницы. */
export function useVoiceResume(enabled) {
  useEffect(() => {
    if (enabled) resumeVoice()
  }, [enabled])
}

/** Пока вы в канале: кто есть кто для громкости собеседников и звуки входа и выхода других. Работает на всём сайте. */
export function useVoiceWatch(enabled) {
  const session = useVoiceSession()
  const { user } = useSession()
  const channelId = session.status === 'live' ? session.channel?.id : null
  const me = user?.nickname || ''
  useEffect(() => {
    if (!enabled || !channelId) {
      setVoicePeers(new Map())
      return undefined
    }
    let dead = false
    let prev = null
    const apply = (channels) => {
      const channel = channels.find((c) => c.id === channelId)
      if (!channel || dead) return
      setVoicePeers(peerMap(channel.members))
      const diff = diffMembers(prev, channel.members, me)
      prev = diff.next
      if (getVoiceState().deaf) return
      if (diff.joined.length) playVoiceSound('join')
      else if (diff.left.length) playVoiceSound('leave')
    }
    api.get('/voice/channels').then((data) => apply(data.channels || [])).catch(() => {})
    const off = onLive((event, payload) => {
      if (event === 'voice' && payload) apply(payload.channels || [])
    })
    return () => {
      dead = true
      off()
      setVoicePeers(new Map())
    }
  }, [enabled, channelId, me])
}

const FOLD_KEY = 'hub-voice-fold'

const KIND_LABEL = { friends: 'друзья', private: 'приват' }
const KIND_SUB = { permanent: 'постоянный канал', public: 'общий войс', password: 'общий с паролем', friends: 'для друзей', private: 'приватный', clan: 'канал клана' }

function LockIcon() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" shapeRendering="crispEdges" aria-label="С паролем" role="img">
      <path d="M5 3h6v1h1v3h1v7H3V7h1V4h1zm1 2v2h4V5zm1 4v3h2V9z" />
    </svg>
  )
}

function useTalking() {
  const voice = useVoiceSession()
  const { user } = useSession()
  const me = user?.nickname?.toLowerCase() || ''
  return (channel, member) => {
    if (member.talking) return true
    if (voice.channel?.id !== channel.id || voice.status !== 'live') return false
    if (member.nickname.toLowerCase() === me) return voice.talking
    return Boolean(member.id && voice.speaking[member.id])
  }
}

function Caret({ open }) {
  return (
    <svg viewBox="0 0 16 16" width="10" height="10" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true" className={`vc-caret${open ? '' : ' is-shut'}`}>
      <path d="M3 5h10v2h-1v1h-1v1h-1v1H9v1H7v-1H6V9H5V8H4V7H3z" />
    </svg>
  )
}

export function SpeakerIcon({ size = 16 }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="currentColor" shapeRendering="crispEdges" aria-hidden="true" style={{ flex: 'none' }}>
      <path d="M2 6h3l3-3v10L5 10H2zM10 6h1v1h1v2h-1v1h-1zM12 3h1v1h1v2h1v4h-1v2h-1v1h-1v-1h1v-2h1V6h-1V4h-1z" />
    </svg>
  )
}

/** Значки «микрофон выключен» и «звук выключен» у участника. */
function MemberState({ m }) {
  if (m.deaf) return <span className="vc-state" title="Звук выключен"><CIcon name="phonesOff" size={12} /></span>
  if (m.muted) return <span className="vc-state" title="Микрофон выключен"><CIcon name="micOff" size={12} /></span>
  return null
}

/* ---------------------------------------------------------------------------
   Левая колонка: раздел «Голос», сворачивается как категория в Discord
   ------------------------------------------------------------------------ */

export function VoiceRail({ voice, here }) {
  const [open, setOpen] = useState(() => localStorage.getItem(FOLD_KEY) !== '1')
  const [creating, setCreating] = useState(false)
  const session = useVoiceSession()
  const talking = useTalking()
  const navigate = useNavigate()
  const { user } = useSession()
  const me = user?.nickname?.toLowerCase() || ''
  const channels = voice.data?.channels || []
  const toggle = () =>
    setOpen((v) => {
      localStorage.setItem(FOLD_KEY, v ? '1' : '0')
      return !v
    })
  // Свёрнутый раздел оставляет на виду канал, где вы сидите или который открыт.
  const shown = open ? channels : channels.filter((c) => c.id === here || c.id === session.channel?.id)
  return (
    <nav className={`hub-group vc-group${open ? '' : ' is-shut'}`} aria-label="Голос">
      <h3 className="hub-h vc-head">
        <button type="button" className="vc-fold" aria-expanded={open} onClick={toggle}>
          <Caret open={open} />
          Голос
        </button>
        <span className="vc-head-tools">
          <button type="button" className="hub-h-add" onClick={openVoiceSettings} aria-label="Голос и видео" title="Голос и видео">
            <Icon name="gear" size={12} />
          </button>
          {voice.data ? (
            <button type="button" className="hub-h-add" onClick={() => setCreating(true)} aria-label="Новый войс" title="Новый войс">
              <Icon name="plus" size={12} />
            </button>
          ) : null}
        </span>
      </h3>
      {shown.map((channel) => (
        <div key={channel.id} className="vc-chan">
          <Link to={`/messages/voice/${encodeURIComponent(channel.id)}`} className="hub-link" aria-current={here === channel.id ? 'page' : undefined}>
            <span className="hub-link-ico"><SpeakerIcon /></span>
            <span className="hub-link-label">{channel.name}</span>
            {channel.scope === 'clan' ? <span className="hub-link-tail dim">клан</span> : null}
            {KIND_LABEL[channel.kind] ? <span className="hub-link-tail dim">{KIND_LABEL[channel.kind]}</span> : null}
            {channel.locked || channel.kind === 'password' ? <span className="hub-link-tail dim"><LockIcon /></span> : null}
            {session.channel?.id === channel.id && session.status === 'live' ? <i className="vc-live" title="Вы здесь" /> : null}
          </Link>
          {channel.members.length ? (
            <ul className="vc-members">
              {channel.members.map((m) => (
                <li key={m.nickname} className={talking(channel, m) ? 'is-talking' : ''} onContextMenu={m.nickname.toLowerCase() === me ? undefined : openMemberMenu}>
                  <span className="vc-face"><Head nickname={m.nickname} size={20} /></span>
                  <span className="vc-name">{m.nickname}</span>
                  <MemberState m={m} />
                  <MemberTools nickname={m.nickname} self={m.nickname.toLowerCase() === me} />
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ))}
      {creating ? (
        <RoomDialog
          canManagePermanent={false}
          onClose={() => setCreating(false)}
          onSaved={(channel) => {
            setCreating(false)
            voice.reload()
            if (voiceSupported()) joinVoice({ id: channel.id, name: channel.name })
            navigate(`/messages/voice/${encodeURIComponent(channel.id)}`)
          }}
        />
      ) : null}
    </nav>
  )
}

/** Полоса подключения: канал, микрофон, наушники, выход. В колонке сообщений и плашкой на остальных страницах. */
export function VoiceBar({ floating = false }) {
  const session = useVoiceSession()
  const { pathname } = useLocation()
  if (session.status === 'idle' || !session.channel) return null
  if (floating && (pathname === '/chat' || pathname === '/messages' || pathname.startsWith('/messages/'))) return null
  const live = session.status === 'live'
  return (
    <div className={`vc-bar${session.status === 'error' ? ' is-error' : ''}${floating ? ' is-floating' : ''}`}>
      <Link to={`/messages/voice/${encodeURIComponent(session.channel.id)}`} className="vc-bar-who">
        <b className={live ? 'vc-ok' : ''}>{live ? 'Голос подключён' : session.status === 'connecting' ? 'Подключение…' : session.error}</b>
        <small className="dim">{session.channel.name}</small>
      </Link>
      {live ? (
        <>
          <MicButton />
          <DeafButton />
          <button type="button" className="btn sm quiet" onClick={openVoiceSettings} aria-label="Голос и видео" title="Голос и видео">
            <Icon name="gear" size={14} />
          </button>
        </>
      ) : null}
      <button type="button" className="btn sm quiet vc-leave" onClick={() => leaveVoice()} aria-label="Отключиться" title="Отключиться">
        <Icon name="x" size={14} />
      </button>
    </div>
  )
}

function MicButton({ big = false }) {
  const session = useVoiceSession()
  const toast = useToast()
  const off = session.muted || session.deaf || Boolean(session.held)
  const label = session.held || (off ? 'Включить микрофон' : 'Выключить микрофон')
  return (
    <button
      type="button"
      className={`btn ${big ? 'vc-round' : 'sm quiet'} vc-mic${off ? ' is-off' : ''}${session.talking ? ' is-talking' : ''}`}
      aria-pressed={off}
      onClick={() => (session.held ? toast.error(session.held) : setMuted(!off))}
      aria-label={label}
      title={label}
    >
      <CIcon name={off ? 'micOff' : 'mic'} size={big ? 20 : 15} />
    </button>
  )
}

function DeafButton({ big = false }) {
  const session = useVoiceSession()
  const label = session.deaf ? 'Включить звук' : 'Выключить звук'
  return (
    <button
      type="button"
      className={`btn ${big ? 'vc-round' : 'sm quiet'} vc-deaf${session.deaf ? ' is-off' : ''}`}
      aria-pressed={session.deaf}
      onClick={() => setDeaf(!session.deaf)}
      aria-label={label}
      title={label}
    >
      <CIcon name={session.deaf ? 'phonesOff' : 'phones'} size={big ? 20 : 15} />
    </button>
  )
}

/* ---------------------------------------------------------------------------
   Канал: кто внутри, подключение из браузера
   ------------------------------------------------------------------------ */

export function VoiceView({ id, voice }) {
  const navigate = useNavigate()
  const session = useVoiceSession()
  const talking = useTalking()
  const { user } = useSession()
  const me = user?.nickname?.toLowerCase() || ''
  const channel = voice.data?.channels.find((c) => c.id === id)
  // Только что созданный канал может прийти в список чуть позже, чем открылся.
  const joining = session.status !== 'idle' && session.channel?.id === id
  useEffect(() => {
    if (voice.data && !channel && !joining) navigate('/messages', { replace: true })
  }, [voice.data, channel, joining, navigate])
  if (!channel) return null
  const here = session.channel?.id === channel.id
  const canWeb = channel.joinable
  const sub = [channel.scope === 'clan' ? KIND_SUB.clan : KIND_SUB[channel.kind] || '', TYPE_LABEL[channel.type] || ''].filter(Boolean).join(' · ')
  return (
    <>
      <header className="msg-thread-head">
        <Link to="/messages" className="btn quiet sm msg-back" aria-label="К списку">
          <CIcon name="back" size={18} />
        </Link>
        <span className="hub-hash" aria-hidden="true"><SpeakerIcon size={20} /></span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h2 className="msg-thread-name">{channel.name}</h2>
          {sub ? <p className="hint msg-thread-sub">{sub}{channel.owner ? ` · ${channel.owner}` : ''}</p> : null}
        </div>
        {channel.scope === 'server' || channel.scope === 'room' ? <ChannelMenu channel={channel} voice={voice} /> : null}
      </header>
      <div className="vc-stage">
        {channel.members.length ? (
          <ul className="vc-tiles">
            {channel.members.map((m) => (
              <li key={m.nickname} className={`vc-tile${talking(channel, m) ? ' is-talking' : ''}`} onContextMenu={m.nickname.toLowerCase() === me ? undefined : openMemberMenu}>
                <MemberTools nickname={m.nickname} self={m.nickname.toLowerCase() === me} className="is-tile" />
                <Link to={`/players/${encodeURIComponent(m.nickname)}`} className="vc-tile-face">
                  <Head nickname={m.nickname} size={64} />
                </Link>
                <b className="vc-tile-name">
                  {m.nickname}
                  <MemberState m={m} />
                </b>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="Пусто" />
        )}
        <div className="vc-actions">
          {here && session.status === 'live' ? (
            <>
              <MicButton big />
              <DeafButton big />
              <button type="button" className="btn danger" onClick={() => leaveVoice()}>Отключиться</button>
            </>
          ) : here && session.status === 'connecting' ? (
            <button type="button" className="btn" disabled>Подключение…</button>
          ) : canWeb && voiceSupported() && channel.locked ? (
            <UnlockForm channel={channel} />
          ) : canWeb && voiceSupported() ? (
            <button type="button" className="btn go" onClick={() => joinVoice({ id: channel.id, name: channel.name })}>
              <SpeakerIcon /> Подключиться
            </button>
          ) : null}
          <button type="button" className="btn quiet" onClick={openVoiceSettings}>
            <Icon name="gear" size={14} /> Голос и видео
          </button>
        </div>
        {here && session.status === 'error' ? <p className="vc-error">{session.error}</p> : null}
        {canWeb && !voiceSupported() ? <p className="hint vc-howto">Браузер не умеет голос — подойдёт свежий Chrome, Edge, Firefox или Safari.</p> : null}
        {channel.game ? (
          <p className="hint vc-howto">
            В игре: <kbd>G</kbd> → «{channel.name}»
          </p>
        ) : null}
      </div>
    </>
  )
}

function UnlockForm({ channel }) {
  const toast = useToast()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      await api.post('/voice/unlock', { channel: channel.id, password })
      joinVoice({ id: channel.id, name: channel.name })
    } catch (error) {
      toast.error(error)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="vc-unlock" onSubmit={submit}>
      <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Пароль" aria-label="Пароль" maxLength={256} autoComplete="off" />
      <button type="submit" className="btn go" disabled={busy || !password}>
        <SpeakerIcon /> Подключиться
      </button>
    </form>
  )
}

function ChannelMenu({ channel, voice }) {
  const toast = useToast()
  const [confirm, confirmDialog] = useConfirm()
  const [open, setOpen] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [inviting, setInviting] = useState(false)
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
  const run = async (fn) => {
    setOpen(false)
    try {
      await fn()
      voice.reload()
    } catch (error) {
      toast.error(error)
    }
  }
  const server = channel.scope === 'server'
  const base = server ? `/voice/channels/${channel.id}` : `/voice/rooms/${channel.id}`
  const items = [
    { label: 'Позвать друга', run: () => { setOpen(false); setInviting(true) } },
    ...(channel.manage
      ? [
          { label: 'Изменить', run: () => { setOpen(false); setRenaming(true) } },
          ...(server
            ? [
                { label: 'Выше', run: () => run(() => api.post(`${base}/move`, { dir: -1 })) },
                { label: 'Ниже', run: () => run(() => api.post(`${base}/move`, { dir: 1 })) },
              ]
            : []),
          {
            label: 'Удалить войс',
            danger: true,
            run: async () => {
              setOpen(false)
              if (await confirm(`Удалить «${channel.name}»?`, channel.members.length ? 'Все, кто внутри, выйдут.' : '', 'Удалить')) run(() => api.del(base))
            },
          },
        ]
      : []),
  ]
  return (
    <span className="me-menu" ref={ref}>
      <button type="button" className="btn sm quiet" aria-haspopup="menu" aria-expanded={open} aria-label="Настройки войса" onClick={() => setOpen((v) => !v)}>
        <CIcon name="dots" size={16} />
      </button>
      {open ? (
        <div className="menu-pop menu-right hub-menu" role="menu">
          {items.map((item) => (
            <button key={item.label} type="button" role="menuitem" className={`menu-item${item.danger ? ' is-danger' : ''}`} onClick={item.run}>
              <span className="menu-text">{item.label}</span>
            </button>
          ))}
        </div>
      ) : null}
      {renaming ? <RenameDialog channel={channel} base={base} onClose={() => setRenaming(false)} onSaved={() => { setRenaming(false); voice.reload() }} /> : null}
      {inviting ? <InviteDialog channel={channel} onClose={() => setInviting(false)} /> : null}
      {confirmDialog}
    </span>
  )
}

/** Вопросик с подсказкой: наведение, фокус или касание. */
function Hint({ text }) {
  return (
    <span className="vc-q" tabIndex={0} role="note" aria-label={text} onClick={(e) => e.preventDefault()}>
      ?<span className="vc-tip" aria-hidden="true">{text}</span>
    </span>
  )
}

const KINDS = [
  ['public', 'Общий', 'Виден всем. Если в нём никого нет, удаляется через час.'],
  ['friends', 'Для друзей', 'Виден только вашим друзьям.'],
  ['password', 'С паролем', 'Виден всем, вход по паролю.'],
  ['private', 'Приватный', 'Только по приглашениям.'],
]
const PERMANENT = ['permanent', 'Постоянный', 'Виден всем и не удаляется. Есть и в игре.']

// Тип группы как в Simple Voice Chat. Открытый — в середине и выбран по умолчанию.
const TYPES = [
  ['normal', 'Обычный', 'Группу слышат только участники. Игроков рядом они слышат.'],
  ['open', 'Открытый', 'Группу слышат и игроки рядом с участниками в игре.'],
  ['isolated', 'Изолированный', 'Группу слышат только участники, и они не слышат игроков рядом.'],
]
const TYPE_LABEL = { normal: 'обычный', open: 'открытый', isolated: 'изолированный' }

function TypePicker({ value, onChange }) {
  return (
    <div className="vc-types-wrap">
      <div className="vc-types" role="radiogroup" aria-label="Тип">
        {TYPES.map(([id, label]) => (
          <label key={id} className={`vc-type${value === id ? ' is-on' : ''}`}>
            <input type="radio" name="vc-type" value={id} checked={value === id} onChange={() => onChange(id)} />
            <span>{label}</span>
          </label>
        ))}
      </div>
      <p className="vc-type-note">{TYPES.find(([id]) => id === value)?.[2]}</p>
    </div>
  )
}

function RoomDialog({ canManagePermanent, onClose, onSaved }) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [kind, setKind] = useState('public')
  const [type, setType] = useState('open')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const kinds = canManagePermanent ? [...KINDS, PERMANENT] : KINDS
  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      const res = await api.post('/voice/rooms', kind === 'password' ? { name, kind, type, password } : { name, kind, type })
      onSaved(res.channel)
    } catch (error) {
      toast.error(error)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="backdrop" onClick={onClose}>
      <form className="dialog msg-dialog vc-dialog" role="dialog" aria-modal="true" aria-label="Новый войс" onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <h3>Новый войс</h3>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Название" aria-label="Название" maxLength={24} autoFocus />
        <div className="vc-kinds" role="radiogroup" aria-label="Кому виден">
          {kinds.map(([id, label, tip]) => (
            <label key={id} className={`vc-kind${kind === id ? ' is-on' : ''}`}>
              <input type="radio" name="vc-kind" value={id} checked={kind === id} onChange={() => setKind(id)} />
              <span className="vc-kind-box" aria-hidden="true" />
              <span className="vc-kind-label">{label}</span>
              <Hint text={tip} />
            </label>
          ))}
        </div>
        <TypePicker value={type} onChange={setType} />
        {kind === 'password' ? (
          <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Пароль" aria-label="Пароль" maxLength={256} autoComplete="new-password" />
        ) : null}
        <div className="row">
          <button type="button" className="btn" onClick={onClose}>Отмена</button>
          <button type="submit" className="btn go" disabled={busy || !name.trim() || (kind === 'password' && !password)}>Создать</button>
        </div>
      </form>
    </div>
  )
}

function RenameDialog({ channel, base, onClose, onSaved }) {
  const toast = useToast()
  const [name, setName] = useState(channel.name)
  const [type, setType] = useState(channel.type || 'normal')
  const [busy, setBusy] = useState(false)
  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      await api.patch(base, { name, type })
      onSaved()
    } catch (error) {
      toast.error(error)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="backdrop" onClick={onClose}>
      <form className="dialog msg-dialog" role="dialog" aria-modal="true" aria-label="Войс" onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <h3>Войс</h3>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Название" aria-label="Название" maxLength={24} autoFocus />
        <TypePicker value={type} onChange={setType} />
        <div className="row">
          <button type="button" className="btn" onClick={onClose}>Отмена</button>
          <button type="submit" className="btn go" disabled={busy || !name.trim()}>Сохранить</button>
        </div>
      </form>
    </div>
  )
}

function InviteDialog({ channel, onClose }) {
  const toast = useToast()
  const [list, setList] = useState(null)
  const [sent, setSent] = useState({})
  useEffect(() => {
    api.get('/friends').then((res) => setList(res.friends || [])).catch(() => setList([]))
  }, [])
  const inside = new Set(channel.members.map((m) => m.nickname.toLowerCase()))
  const invite = async (nickname) => {
    try {
      await api.post(`/voice/rooms/${channel.id}/invite`, { nickname })
      setSent((s) => ({ ...s, [nickname]: true }))
    } catch (error) {
      toast.error(error)
    }
  }
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="dialog msg-dialog vc-dialog" role="dialog" aria-modal="true" aria-label="Позвать друга" onClick={(e) => e.stopPropagation()}>
        <h3>Позвать в «{channel.name}»</h3>
        {!list ? null : list.length ? (
          <ul className="vc-invite">
            {list.map((f) => (
              <li key={f.nickname}>
                <Head nickname={f.nickname} size={24} />
                <span className="vc-name">{f.nickname}</span>
                {inside.has(f.nickname.toLowerCase()) ? (
                  <span className="dim">уже здесь</span>
                ) : sent[f.nickname] ? (
                  <span className="dim">позван</span>
                ) : (
                  <button type="button" className="btn sm" onClick={() => invite(f.nickname)}>Позвать</button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="dim">Друзей пока нет</p>
        )}
        <div className="row">
          <button type="button" className="btn" onClick={onClose}>Готово</button>
        </div>
      </div>
    </div>
  )
}
