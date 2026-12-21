import React, { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Clock,
  MessageSquare,
  Pickaxe,
  RefreshCw,
  Search,
  Shield,
  UserPlus,
  Users,
} from 'lucide-react'
import { api, formatDateTime, formatPlayTime, headUrl } from '../lib/api'

interface PlayerRow {
  nickname: string
  online?: boolean
  ping?: number
  totalPlayTimeSeconds?: number
  blocksBroken?: number
  chatMessagesSent?: number
  joinCount?: number
  lastSeenAt?: number
  banned?: boolean
  customTag?: string
}

interface PlayerDetail {
  nickname: string
  profile?: {
    tagline?: string
    bio?: string
  }
  stats?: PlayerRow
  clan?: {
    id: string
    name: string
    tag?: string
    color?: string
    role?: string
  } | null
  regions?: Array<{ id: string; name: string; world?: string }>
}

export const PlayersPage: React.FC<{
  initialPlayer?: string | null
  myNickname?: string | null
  loggedIn: boolean
  onOpenDm: (nickname: string) => void
  onOpenClan?: (clanId: string) => void
  onOpenLogin: () => void
}> = ({ initialPlayer, myNickname, loggedIn, onOpenDm, onOpenClan, onOpenLogin }) => {
  const [players, setPlayers] = useState<PlayerRow[]>([])
  const [query, setQuery] = useState('')
  const [onlyOnline, setOnlyOnline] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedNick, setSelectedNick] = useState<string | null>(initialPlayer || null)
  const [detail, setDetail] = useState<PlayerDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [friendMsg, setFriendMsg] = useState('')

  const loadPlayers = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get<{ players?: PlayerRow[] }>('/players')
      setPlayers(Array.isArray(res?.players) ? res.players : [])
    } catch (e: any) {
      setError(e?.message || 'Не удалось загрузить игроков')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadPlayers()
  }, [])

  useEffect(() => {
    if (initialPlayer) setSelectedNick(initialPlayer)
  }, [initialPlayer])

  useEffect(() => {
    if (!selectedNick) {
      setDetail(null)
      return
    }
    let active = true
    setDetailLoading(true)
    setFriendMsg('')
    api
      .get<PlayerDetail>('/players/' + api.enc(selectedNick))
      .then((res) => {
        if (active) setDetail(res)
      })
      .catch(() => {
        if (active) setDetail(null)
      })
      .finally(() => {
        if (active) setDetailLoading(false)
      })
    return () => {
      active = false
    }
  }, [selectedNick])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return players
      .filter((p) => {
        if (onlyOnline && !p.online) return false
        if (q && !p.nickname.toLowerCase().includes(q)) return false
        return true
      })
      .sort((a, b) => Number(Boolean(b.online)) - Number(Boolean(a.online)) || (b.totalPlayTimeSeconds || 0) - (a.totalPlayTimeSeconds || 0))
  }, [players, query, onlyOnline])

  const onlineCount = useMemo(() => players.filter((p) => p.online).length, [players])

  const addFriend = async (nick: string) => {
    if (!loggedIn) {
      onOpenLogin()
      return
    }
    try {
      await api.post('/friends/' + api.enc(nick))
      setFriendMsg('Заявка в друзья отправлена')
    } catch (e: any) {
      setFriendMsg(e?.message || 'Не удалось добавить в друзья')
    }
  }

  if (selectedNick) {
    const stats = detail?.stats
    const isMe = myNickname && myNickname.toLowerCase() === selectedNick.toLowerCase()
    return (
      <div className="native-page">
        <div className="native-header">
          <button className="btn sm" onClick={() => setSelectedNick(null)}>
            <ArrowLeft size={14} />
            <span>Ко всем игрокам</span>
          </button>
        </div>

        {detailLoading ? (
          <div className="panel empty-state">Загрузка профиля {selectedNick}...</div>
        ) : (
          <div className="stack" style={{ gap: '14px' }}>
            <div className="panel player-hero">
              <img className="head-avatar xl" src={headUrl(selectedNick)} alt={selectedNick} />
              <div className="player-hero-info">
                <div className="row" style={{ gap: '10px', flexWrap: 'wrap' }}>
                  <h1 className="page-title" style={{ margin: 0 }}>{detail?.nickname || selectedNick}</h1>
                  <span className={'status-pill ' + (stats?.online ? 'online' : 'offline')}>
                    <span className="dot" />
                    {stats?.online ? `В игре${stats.ping ? ' · ' + stats.ping + ' мс' : ''}` : 'Оффлайн'}
                  </span>
                  {detail?.clan && (
                    <button
                      className="clan-tag-badge"
                      style={{ borderColor: detail.clan.color || 'var(--accent)' }}
                      onClick={() => onOpenClan?.(detail.clan!.id)}
                    >
                      <Shield size={12} />
                      <span>{detail.clan.name}</span>
                    </button>
                  )}
                </div>
                {detail?.profile?.tagline && (
                  <div style={{ color: 'var(--accent)', fontSize: '0.92rem' }}>{detail.profile.tagline}</div>
                )}
                {detail?.profile?.bio && (
                  <div style={{ color: 'var(--muted)', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
                    {detail.profile.bio}
                  </div>
                )}
                {!isMe && (
                  <div className="row" style={{ gap: '8px', marginTop: '6px' }}>
                    <button
                      className="btn primary sm"
                      onClick={() => (loggedIn ? onOpenDm(selectedNick) : onOpenLogin())}
                    >
                      <MessageSquare size={14} />
                      <span>Написать ЛС</span>
                    </button>
                    <button className="btn sm" onClick={() => void addFriend(selectedNick)}>
                      <UserPlus size={14} />
                      <span>В друзья</span>
                    </button>
                    {friendMsg && <span className="meta-item">{friendMsg}</span>}
                  </div>
                )}
              </div>
            </div>

            {stats && (
              <div className="stats-grid">
                <div className="panel stat-box">
                  <div className="stat-label"><Clock size={13} /> Время в игре</div>
                  <div className="stat-val">{formatPlayTime(stats.totalPlayTimeSeconds)}</div>
                </div>
                <div className="panel stat-box">
                  <div className="stat-label"><Pickaxe size={13} /> Блоков сломано</div>
                  <div className="stat-val">{(stats.blocksBroken || 0).toLocaleString('ru-RU')}</div>
                </div>
                <div className="panel stat-box">
                  <div className="stat-label"><MessageSquare size={13} /> Сообщений</div>
                  <div className="stat-val">{(stats.chatMessagesSent || 0).toLocaleString('ru-RU')}</div>
                </div>
                <div className="panel stat-box">
                  <div className="stat-label"><Users size={13} /> Входов / Визит</div>
                  <div className="stat-val">{stats.joinCount || 0}</div>
                  <div className="meta-item">{formatDateTime(stats.lastSeenAt)}</div>
                </div>
              </div>
            )}

            {detail?.regions && detail.regions.length > 0 && (
              <div className="panel">
                <div className="section-heading">Территории ({detail.regions.length})</div>
                <div className="row" style={{ gap: '8px', flexWrap: 'wrap' }}>
                  {detail.regions.map((r) => (
                    <span key={r.id} className="tag-chip">{r.name}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="native-page">
      <div className="native-header">
        <div className="row" style={{ gap: '12px' }}>
          <h1 className="page-title">Игроки</h1>
          <span className="status-pill online">
            <span className="dot" />
            {onlineCount} онлайн · {players.length} всего
          </span>
        </div>
        <button className="btn sm" onClick={() => void loadPlayers()} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
          <span>Обновить</span>
        </button>
      </div>

      <div className="toolbar-row">
        <div className="search-box">
          <Search size={14} />
          <input
            className="search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск по нику..."
          />
        </div>
        <div className="pill-tabs" style={{ margin: 0 }}>
          <button className={'pill-tab' + (!onlyOnline ? ' active' : '')} onClick={() => setOnlyOnline(false)}>
            Все ({players.length})
          </button>
          <button className={'pill-tab' + (onlyOnline ? ' active' : '')} onClick={() => setOnlyOnline(true)}>
            Онлайн ({onlineCount})
          </button>
        </div>
      </div>

      {error && <div className="panel err-banner">{error}</div>}

      {loading && players.length === 0 ? (
        <div className="panel empty-state">Загрузка списка игроков...</div>
      ) : (
        <div className="players-grid">
          {filtered.map((p) => (
            <div
              key={p.nickname}
              className="panel clickable-card player-card"
              onClick={() => setSelectedNick(p.nickname)}
            >
              <div className="avatar-wrap">
                <img className="head-avatar md" src={headUrl(p.nickname)} alt={p.nickname} />
                <span className={'presence-dot ' + (p.online ? 'on' : 'off')} />
              </div>
              <div className="player-card-meta">
                <div className="player-card-nick">{p.nickname}</div>
                <div className="meta-item">
                  {formatPlayTime(p.totalPlayTimeSeconds)}
                  {p.online && p.ping ? ` · ${p.ping} мс` : ''}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
