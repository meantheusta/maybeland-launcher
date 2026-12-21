import React, { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Crown, Plus, RefreshCw, Search, Shield, Users } from 'lucide-react'
import { api, formatPlayTime, headUrl } from '../lib/api'

interface ClanSummary {
  id: string
  name: string
  tag: string
  color?: string
  leader: string
  memberCount: number
  regionCount?: number
  tagline?: string
  joinMode?: string
}

interface ClanDetail extends ClanSummary {
  manifesto?: string
  members: Array<{
    nickname: string
    role: string
    online?: boolean
    playSeconds?: number
    lastSeenAt?: number
  }>
}

interface MyClanData {
  clan?: ClanDetail | null
  invites?: Array<{ id: string; clanId?: string; clanName?: string; by?: string }>
  requests?: Array<{ id: string; nickname?: string; clanName?: string; message?: string }>
}

const ROLE_LABELS: Record<string, string> = {
  leader: 'Лидер',
  officer: 'Офицер',
  member: 'Участник',
}

export const ClansPage: React.FC<{
  initialClanId?: string | null
  loggedIn: boolean
  onOpenLogin: () => void
  onOpenPlayer: (nickname: string) => void
}> = ({ initialClanId, loggedIn, onOpenLogin, onOpenPlayer }) => {
  const [clans, setClans] = useState<ClanSummary[]>([])
  const [myClan, setMyClan] = useState<MyClanData | null>(null)
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(initialClanId || null)
  const [detail, setDetail] = useState<ClanDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [joinMsg, setJoinMsg] = useState('')
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [newTag, setNewTag] = useState('')
  const [newColor, setNewColor] = useState('#8ad45a')
  const [busy, setBusy] = useState(false)

  const loadAll = async () => {
    setLoading(true)
    setError('')
    try {
      const [listRes, meRes] = await Promise.all([
        api.get<{ clans?: ClanSummary[] }>('/clans'),
        loggedIn ? api.get<MyClanData>('/clans/me').catch(() => null) : Promise.resolve(null),
      ])
      setClans(Array.isArray(listRes?.clans) ? listRes.clans : [])
      setMyClan(meRes)
    } catch (e: any) {
      setError(e?.message || 'Не удалось загрузить кланы')
    } finally {
      setLoading(false)
    }
  }

  const loadDetail = async (id: string) => {
    try {
      const res = await api.get<{ clan?: ClanDetail }>('/clans/' + api.enc(id))
      setDetail(res?.clan || null)
    } catch (e: any) {
      setError(e?.message || 'Не удалось загрузить клан')
    }
  }

  useEffect(() => {
    void loadAll()
  }, [loggedIn])

  useEffect(() => {
    if (initialClanId) setSelectedId(initialClanId)
  }, [initialClanId])

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId)
    else setDetail(null)
  }, [selectedId])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return clans
    return clans.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.tag || '').toLowerCase().includes(q) ||
        (c.leader || '').toLowerCase().includes(q)
    )
  }, [clans, query])

  const handleJoin = async (clanName: string) => {
    if (!loggedIn) return onOpenLogin()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await api.post('/clans/join', { clan: clanName, message: joinMsg.trim() })
      setJoinMsg('')
      setNotice('Заявка на вступление отправлена')
      await loadAll()
    } catch (e: any) {
      setError(e?.message || 'Не удалось подать заявку')
    } finally {
      setBusy(false)
    }
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!loggedIn) return onOpenLogin()
    if (!newName.trim() || !newTag.trim()) return
    setBusy(true)
    setError('')
    try {
      await api.post('/clans', { name: newName.trim(), tag: newTag.trim(), color: newColor })
      setCreating(false)
      setNewName('')
      setNewTag('')
      setNotice('Клан создан')
      await loadAll()
    } catch (e: any) {
      setError(e?.message || 'Не удалось создать клан')
    } finally {
      setBusy(false)
    }
  }

  const handleLeave = async () => {
    setBusy(true)
    try {
      await api.post('/clans/leave')
      setNotice('Вы вышли из клана')
      await loadAll()
    } catch (e: any) {
      setError(e?.message || 'Не удалось выйти из клана')
    } finally {
      setBusy(false)
    }
  }

  const handleInviteAction = async (id: string, accept: boolean) => {
    setBusy(true)
    try {
      await api.post('/clans/invites/' + api.enc(id) + (accept ? '/accept' : '/decline'))
      await loadAll()
    } catch (e: any) {
      setError(e?.message || 'Ошибка')
    } finally {
      setBusy(false)
    }
  }

  if (selectedId && detail) {
    const isMember = myClan?.clan?.id === detail.id
    return (
      <div className="native-page">
        <div className="native-header">
          <button className="btn sm" onClick={() => setSelectedId(null)}>
            <ArrowLeft size={14} />
            <span>Ко всем кланам</span>
          </button>
        </div>

        {error && <div className="panel err-banner">{error}</div>}
        {notice && <div className="panel ok-banner">{notice}</div>}

        <div className="panel stack" style={{ gap: '12px' }}>
          <div className="row between" style={{ flexWrap: 'wrap', gap: '10px' }}>
            <div className="row" style={{ gap: '10px' }}>
              <span
                className="clan-tag-pill lg"
                style={{ borderColor: detail.color || 'var(--accent)', color: detail.color || 'var(--accent)' }}
              >
                [{detail.tag}]
              </span>
              <div>
                <h1 className="page-title" style={{ margin: 0 }}>{detail.name}</h1>
                {detail.tagline && <div className="meta-item">{detail.tagline}</div>}
              </div>
            </div>
            <span className="meta-item">
              <Users size={14} style={{ verticalAlign: -2, marginRight: 4 }} />
              {detail.members?.length || detail.memberCount} участников
            </span>
          </div>

          {detail.manifesto && (
            <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.55, color: 'var(--muted)' }}>
              {detail.manifesto}
            </div>
          )}

          {!isMember && !myClan?.clan && (
            <div className="row" style={{ gap: '8px', paddingTop: '10px', borderTop: '1px solid var(--line)' }}>
              <input
                className="input"
                value={joinMsg}
                onChange={(e) => setJoinMsg(e.target.value)}
                placeholder="Короткое сообщение к заявке (необязательно)"
              />
              <button
                className="btn primary sm"
                disabled={busy}
                onClick={() => void handleJoin(detail.name)}
              >
                Подать заявку
              </button>
            </div>
          )}
        </div>

        <div className="panel">
          <div className="section-heading">Состав клана</div>
          <div className="players-grid">
            {(detail.members || []).map((m) => (
              <div
                key={m.nickname}
                className="panel clickable-card player-card"
                onClick={() => onOpenPlayer(m.nickname)}
              >
                <div className="avatar-wrap">
                  <img className="head-avatar md" src={headUrl(m.nickname)} alt={m.nickname} />
                  <span className={'presence-dot ' + (m.online ? 'on' : 'off')} />
                </div>
                <div className="player-card-meta">
                  <div className="player-card-nick">
                    {m.role === 'leader' && <Crown size={12} style={{ color: 'var(--gold)', marginRight: 4 }} />}
                    {m.nickname}
                  </div>
                  <div className="meta-item">
                    {ROLE_LABELS[m.role] || m.role} · {formatPlayTime(m.playSeconds)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="native-page">
      <div className="native-header">
        <h1 className="page-title">Кланы</h1>
        <div className="row" style={{ gap: '8px' }}>
          {!myClan?.clan && (
            <button
              className="btn primary sm"
              onClick={() => (loggedIn ? setCreating((v) => !v) : onOpenLogin())}
            >
              <Plus size={14} />
              <span>Создать клан</span>
            </button>
          )}
          <button className="btn sm" onClick={() => void loadAll()} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      {error && <div className="panel err-banner">{error}</div>}
      {notice && <div className="panel ok-banner">{notice}</div>}

      {myClan?.clan && (
        <div className="panel row between" style={{ borderColor: myClan.clan.color || 'var(--accent)' }}>
          <div className="row" style={{ gap: '10px' }}>
            <span
              className="clan-tag-pill"
              style={{ borderColor: myClan.clan.color || 'var(--accent)', color: myClan.clan.color || 'var(--accent)' }}
            >
              [{myClan.clan.tag}]
            </span>
            <div>
              <div style={{ fontWeight: 600 }}>Ваш клан: {myClan.clan.name}</div>
              <div className="meta-item">{myClan.clan.members?.length || myClan.clan.memberCount} участников</div>
            </div>
          </div>
          <div className="row" style={{ gap: '8px' }}>
            <button className="btn sm" onClick={() => setSelectedId(myClan.clan!.id)}>Открыть</button>
            <button className="btn sm danger" disabled={busy} onClick={() => void handleLeave()}>Покинуть</button>
          </div>
        </div>
      )}

      {myClan?.invites && myClan.invites.length > 0 && (
        <div className="panel stack" style={{ gap: '8px' }}>
          <div className="section-heading" style={{ margin: 0 }}>Приглашения в кланы</div>
          {myClan.invites.map((inv) => (
            <div key={inv.id} className="row between">
              <span>Клан <strong>{inv.clanName}</strong></span>
              <div className="row" style={{ gap: '6px' }}>
                <button className="btn primary sm" disabled={busy} onClick={() => void handleInviteAction(inv.id, true)}>Принять</button>
                <button className="btn sm" disabled={busy} onClick={() => void handleInviteAction(inv.id, false)}>Отклонить</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {creating && (
        <form className="panel stack" style={{ gap: '10px' }} onSubmit={(e) => void handleCreate(e)}>
          <div className="section-heading" style={{ margin: 0 }}>Создать клан</div>
          <div className="row" style={{ gap: '8px' }}>
            <input
              className="input"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Название клана"
              maxLength={32}
              required
            />
            <input
              className="input"
              style={{ maxWidth: '140px' }}
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              placeholder="Тег (2–6)"
              maxLength={8}
              required
            />
            <input
              type="color"
              value={newColor}
              onChange={(e) => setNewColor(e.target.value)}
              style={{ width: 42, height: 36, background: 'transparent', border: '1px solid var(--line)', borderRadius: 6 }}
            />
          </div>
          <div className="row" style={{ gap: '8px' }}>
            <button className="btn primary sm" type="submit" disabled={busy}>Создать</button>
            <button className="btn sm" type="button" onClick={() => setCreating(false)}>Отмена</button>
          </div>
        </form>
      )}

      <div className="search-box">
        <Search size={14} />
        <input
          className="search-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Поиск клана по названию, тегу или лидеру..."
        />
      </div>

      {loading && clans.length === 0 ? (
        <div className="panel empty-state">Загрузка кланов...</div>
      ) : filtered.length === 0 ? (
        <div className="panel empty-state">
          <Shield size={22} />
          <span>Кланов не найдено</span>
        </div>
      ) : (
        <div className="clans-grid">
          {filtered.map((c) => (
            <div key={c.id} className="panel clickable-card stack" style={{ gap: '8px' }} onClick={() => setSelectedId(c.id)}>
              <div className="row between">
                <span
                  className="clan-tag-pill"
                  style={{ borderColor: c.color || 'var(--accent)', color: c.color || 'var(--accent)' }}
                >
                  [{c.tag}]
                </span>
                <span className="meta-item">{c.memberCount} уч.</span>
              </div>
              <div style={{ fontWeight: 600, fontSize: '1.02rem' }}>{c.name}</div>
              {c.tagline && <div className="meta-item clamp-2">{c.tagline}</div>}
              <div className="row" style={{ gap: '6px', marginTop: 'auto' }}>
                <img className="head-avatar xs" src={headUrl(c.leader)} alt={c.leader} />
                <span className="meta-item">Лидер: {c.leader}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
