import React, { useEffect, useState } from 'react'
import { Clock, KeyRound, LogOut, MessageSquare, Pickaxe, Save, ShieldCheck, User } from 'lucide-react'
import type { SiteUser } from '../../shared/types'
import { api, formatPlayTime, headUrl } from '../lib/api'

interface SecurityInfo {
  totp?: { enabled?: boolean; recoveryLeft?: number }
  passkeys?: Array<{ id: string; name?: string }>
}

export const ProfilePage: React.FC<{
  siteUser: SiteUser | null
  onLogout: () => void
}> = ({ siteUser, onLogout }) => {
  // Inline login state when logged out
  const [loginNick, setLoginNick] = useState('')
  const [loginPass, setLoginPass] = useState('')
  const [ticket, setTicket] = useState('')
  const [code2fa, setCode2fa] = useState('')
  const [loginBusy, setLoginBusy] = useState(false)
  const [loginErr, setLoginErr] = useState('')

  // Profile & security state when logged in
  const [stats, setStats] = useState<any>(null)
  const [tagline, setTagline] = useState('')
  const [bio, setBio] = useState('')
  const [sec, setSec] = useState<SecurityInfo | null>(null)
  const [curPass, setCurPass] = useState('')
  const [nextPass, setNextPass] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!siteUser) return
    let active = true
    Promise.all([
      api.get('/players/' + api.enc(siteUser.nickname)).catch(() => null),
      api.get<SecurityInfo>('/security').catch(() => null),
    ]).then(([p, s]) => {
      if (!active) return
      if (p) {
        setStats(p.stats || null)
        setTagline(p.profile?.tagline || '')
        setBio(p.profile?.bio || '')
      }
      if (s) setSec(s)
    })
    return () => {
      active = false
    }
  }, [siteUser?.nickname])

  const submitLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoginBusy(true)
    setLoginErr('')
    try {
      if (ticket) {
        const res = await window.maybeland.site2fa(ticket, code2fa.trim())
        if (!res.ok) setLoginErr(res.error || 'Неверный код 2FA')
        else {
          setTicket('')
          setCode2fa('')
          setLoginPass('')
        }
      } else {
        const res = await window.maybeland.siteLogin(loginNick.trim(), loginPass)
        if (!res.ok) {
          if (res.twoFactor && res.ticket) {
            setTicket(res.ticket)
          } else {
            setLoginErr(res.error || 'Неверный ник или пароль')
          }
        } else {
          setLoginPass('')
        }
      }
    } finally {
      setLoginBusy(false)
    }
  }

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    setMsg('')
    try {
      await api.patch('/profile', { tagline: tagline.trim(), bio: bio.trim() })
      setMsg('Профиль сохранён')
    } catch (e: any) {
      setErr(e?.message || 'Не удалось сохранить профиль')
    } finally {
      setBusy(false)
    }
  }

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!curPass || !nextPass) return
    setBusy(true)
    setErr('')
    setMsg('')
    try {
      await api.post('/password', { current: curPass, next: nextPass })
      setCurPass('')
      setNextPass('')
      setMsg('Пароль изменён')
    } catch (e: any) {
      setErr(e?.message || 'Не удалось изменить пароль')
    } finally {
      setBusy(false)
    }
  }

  if (!siteUser) {
    return (
      <div className="native-page">
        <div className="native-header">
          <h1 className="page-title">Профиль</h1>
        </div>
        <form className="panel stack" style={{ maxWidth: '420px', gap: '12px' }} onSubmit={(e) => void submitLogin(e)}>
          <div className="row" style={{ gap: '8px' }}>
            <User size={18} style={{ color: 'var(--accent)' }} />
            <div style={{ fontWeight: 600, fontSize: '1.05rem' }}>
              {ticket ? 'Подтверждение 2FA' : 'Вход в аккаунт MaybeLand'}
            </div>
          </div>

          {loginErr && <div className="err-banner">{loginErr}</div>}

          {!ticket ? (
            <>
              <input
                className="input"
                value={loginNick}
                onChange={(e) => setLoginNick(e.target.value)}
                placeholder="Никнейм"
                autoComplete="username"
                required
              />
              <input
                className="input"
                type="password"
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
                placeholder="Пароль"
                autoComplete="current-password"
                required
              />
            </>
          ) : (
            <input
              className="input"
              value={code2fa}
              onChange={(e) => setCode2fa(e.target.value)}
              placeholder="Код 2FA из приложения (6 цифр)"
              autoFocus
              required
            />
          )}

          <div className="row" style={{ gap: '8px' }}>
            <button className="btn primary" type="submit" disabled={loginBusy}>
              {loginBusy ? 'Вход...' : ticket ? 'Подтвердить 2FA' : 'Войти'}
            </button>
            {ticket && (
              <button className="btn" type="button" onClick={() => { setTicket(''); setCode2fa('') }}>
                Назад
              </button>
            )}
          </div>
        </form>
      </div>
    )
  }

  return (
    <div className="native-page">
      <div className="native-header">
        <h1 className="page-title">Профиль</h1>
        <button className="btn sm danger" onClick={onLogout}>
          <LogOut size={14} />
          <span>Выйти</span>
        </button>
      </div>

      {err && <div className="panel err-banner">{err}</div>}
      {msg && <div className="panel ok-banner">{msg}</div>}

      <div className="panel player-hero">
        <img className="head-avatar xl" src={headUrl(siteUser.nickname)} alt={siteUser.nickname} />
        <div className="player-hero-info">
          <div className="row" style={{ gap: '10px', flexWrap: 'wrap' }}>
            <h2 className="page-title" style={{ margin: 0 }}>{siteUser.nickname}</h2>
            <span className={'status-pill ' + (siteUser.approved ? 'online' : 'offline')}>
              {siteUser.approved ? 'Одобрен' : 'На проверке'}
            </span>
            {siteUser.clan?.name && <span className="tag-chip">{siteUser.clan.name}</span>}
          </div>
          <div className="meta-item">Скин обновляется в игре через /skin — голова подтягивается автоматически</div>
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
        </div>
      )}

      <form className="panel stack" style={{ gap: '10px' }} onSubmit={(e) => void saveProfile(e)}>
        <div className="section-heading" style={{ margin: 0 }}>О себе</div>
        <input
          className="input"
          value={tagline}
          onChange={(e) => setTagline(e.target.value)}
          placeholder="Короткий статус / подпись"
          maxLength={80}
        />
        <textarea
          className="input"
          rows={3}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="Описание профиля..."
          maxLength={600}
        />
        <div>
          <button className="btn primary sm" type="submit" disabled={busy}>
            <Save size={14} />
            <span>Сохранить профиль</span>
          </button>
        </div>
      </form>

      <div className="panel stack" style={{ gap: '12px' }}>
        <div className="row between">
          <div className="section-heading" style={{ margin: 0 }}>
            <ShieldCheck size={15} style={{ verticalAlign: -2, marginRight: 6, color: 'var(--accent)' }} />
            Безопасность и 2FA
          </div>
          <span className={'status-pill ' + (sec?.totp?.enabled ? 'online' : 'offline')}>
            2FA: {sec?.totp?.enabled ? 'включена' : 'выключена'}
          </span>
        </div>

        <form className="stack" style={{ gap: '8px', maxWidth: '420px' }} onSubmit={(e) => void changePassword(e)}>
          <div className="meta-item"><KeyRound size={13} style={{ verticalAlign: -2, marginRight: 4 }} />Смена пароля</div>
          <input
            className="input"
            type="password"
            value={curPass}
            onChange={(e) => setCurPass(e.target.value)}
            placeholder="Текущий пароль"
            required
          />
          <input
            className="input"
            type="password"
            value={nextPass}
            onChange={(e) => setNextPass(e.target.value)}
            placeholder="Новый пароль"
            required
          />
          <div>
            <button className="btn sm" type="submit" disabled={busy}>Обновить пароль</button>
          </div>
        </form>
      </div>
    </div>
  )
}
