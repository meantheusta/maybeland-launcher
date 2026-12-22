import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronDown, ChevronUp, Globe, Loader2, LogIn, X } from 'lucide-react'

interface LauncherLoginPageProps {
  ssoBusy: boolean
  ssoError: string | null
  onBrowserSso: () => Promise<boolean>
  onCancelBrowserSso: () => void
  onPasswordLogin: (nickname: string, password: string) => Promise<{ ok: boolean; twoFactor?: boolean; ticket?: string; error?: string }>
  onVerify2fa: (ticket: string, code: string) => Promise<{ ok: boolean; error?: string }>
}

export const LauncherLoginPage: React.FC<LauncherLoginPageProps> = ({
  ssoBusy,
  ssoError,
  onBrowserSso,
  onCancelBrowserSso,
  onPasswordLogin,
  onVerify2fa,
}) => {
  const navigate = useNavigate()
  const [showFallback, setShowFallback] = useState(false)
  const [nickname, setNickname] = useState('')
  const [password, setPassword] = useState('')
  const [ticket, setTicket] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const handleSso = async () => {
    setErr(null)
    const ok = await onBrowserSso()
    if (ok) navigate('/play', { replace: true })
  }

  const submitPass = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErr(null)
    const res = await onPasswordLogin(nickname.trim(), password)
    setBusy(false)
    if (res.ok) {
      navigate('/play', { replace: true })
    } else if (res.twoFactor && res.ticket) {
      setTicket(res.ticket)
    } else {
      setErr(res.error || 'Неверный никнейм или пароль.')
    }
  }

  const submit2fa = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErr(null)
    const res = await onVerify2fa(ticket, code.trim())
    setBusy(false)
    if (res.ok) {
      navigate('/play', { replace: true })
    } else {
      setErr(res.error || 'Неверный код 2FA.')
    }
  }

  const displayError = err || ssoError

  return (
    <div className="ml-login-wrap">
      <div className="ml-login-box">
        <div className="ml-login-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
            <img src="/icon.png" alt="" style={{ width: 28, height: 28, borderRadius: 7 }} />
            <span style={{ fontWeight: 700, fontSize: 15 }}>MaybeLand</span>
          </div>
          <h1>Вход в аккаунт</h1>
          <p>Откроется maybe-land.ru — если вы уже вошли на сайте, авторизация пройдёт автоматически.</p>
        </div>

        {displayError && <div className="ml-error-box">{displayError}</div>}

        {ssoBusy ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button type="button" className="ml-btn primary" style={{ height: 42, width: '100%' }} disabled>
              <Loader2 size={16} className="ml-spin" />
              <span>Ожидаем подтверждение из браузера…</span>
            </button>
            <button type="button" className="ml-btn ghost" style={{ width: '100%' }} onClick={onCancelBrowserSso}>
              <X size={14} />
              <span>Отмена</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="ml-btn primary"
            style={{ height: 42, width: '100%', fontSize: 14 }}
            onClick={() => void handleSso()}
          >
            <Globe size={16} />
            <span>Войти через сайт</span>
          </button>
        )}

        <div style={{ borderTop: '1px solid var(--ml-border)', paddingTop: 14 }}>
          <button
            type="button"
            className="ml-section-link"
            style={{ width: '100%', justifyContent: 'space-between', fontSize: 13 }}
            onClick={() => setShowFallback((v) => !v)}
          >
            <span>Войти по логину и паролю</span>
            {showFallback ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>

          {showFallback && (
            <div style={{ marginTop: 14 }}>
              {ticket ? (
                <form onSubmit={submit2fa} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="ml-field">
                    <label htmlFor="ml-2fa">Код двухфакторной защиты</label>
                    <input
                      id="ml-2fa"
                      className="ml-input ml-mono"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="000000"
                      autoFocus
                      required
                    />
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" className="ml-btn" onClick={() => { setTicket(''); setCode('') }}>
                      Назад
                    </button>
                    <button type="submit" className="ml-btn primary" style={{ flex: 1 }} disabled={busy || !code.trim()}>
                      Подтвердить
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={submitPass} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="ml-field">
                    <label htmlFor="ml-nick">Никнейм</label>
                    <input
                      id="ml-nick"
                      className="ml-input"
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      maxLength={16}
                      placeholder="Notch"
                      required
                    />
                  </div>
                  <div className="ml-field">
                    <label htmlFor="ml-pass">Пароль</label>
                    <input
                      id="ml-pass"
                      type="password"
                      className="ml-input"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                    />
                  </div>
                  <button type="submit" className="ml-btn" style={{ width: '100%' }} disabled={busy}>
                    <LogIn size={14} />
                    <span>{busy ? 'Вход…' : 'Войти'}</span>
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
