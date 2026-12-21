import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { useAction, useSession, useTitle, useToast } from '../lib/state'
import { Icon } from '../ui/kit'

export function LoginPage() {
  useTitle('Вход')
  const session = useSession()
  const navigate = useNavigate()
  const location = useLocation()
  const [run, busy] = useAction()
  const toast = useToast()
  const [tab, setTab] = useState('login')
  const [form, setForm] = useState({ nickname: '', password: '' })
  const [ticket, setTicket] = useState('')
  const [code, setCode] = useState('')
  const [passkeyOk, setPasskeyOk] = useState(false)

  useEffect(() => {
    setPasskeyOk(Boolean(window.maybeland?.sitePasskeyLogin) || (Boolean(window.PublicKeyCredential) && window.isSecureContext))
  }, [])

  const afterLogin = () => {
    const from = location.state?.from
    navigate(from && from !== '/login' ? from : '/', { replace: true })
  }

  const submitCode = async (event) => {
    event.preventDefault()
    const done = await run(async () => {
      let data
      try {
        data = await api.post('/session/2fa', { ticket, code: code.trim() })
      } catch (error) {
        const current = error?.status === 0 || error?.status === 401 ? await api.get('/session').catch(() => null) : null
        if (!current?.user) throw error
        data = current
      }
      await session.refresh()
      return data
    }, 'Вы вошли')
    if (done) afterLogin()
  }

  const passkeyLogin = async () => {
    if (window.maybeland?.sitePasskeyLogin) {
      const done = await run(async () => {
        const res = await window.maybeland.sitePasskeyLogin()
        if (!res?.ok) {
          if (res?.cancelled) return false
          throw new Error(res?.error || 'Не удалось войти с ключом доступа')
        }
        await session.refresh()
        return true
      })
      if (done === true) {
        toast.ok('Вы вошли')
        afterLogin()
      }
      return
    }
    const done = await run(async () => {
      const { startAuthentication } = await import('@simplewebauthn/browser')
      const options = await api.post('/passkeys/login/options')
      const credential = await startAuthentication({ optionsJSON: options })
      let data
      try {
        data = await api.post('/passkeys/login', { credential })
      } catch (error) {
        // Ответ мог потеряться после входа: если сессия уже есть, вход состоялся.
        const current = error?.status === 0 || error?.status === 400 ? await api.get('/session').catch(() => null) : null
        if (!current?.user) throw error
        data = current
      }
      await session.refresh()
      return data
    }, 'Вы вошли')
    if (done) afterLogin()
  }

  if (!session.loading && session.user) {
    return <Navigate to={location.state?.from || '/'} replace />
  }

  const submit = async (event) => {
    event.preventDefault()
    if (tab === 'login') {
      const done = await run(async () => {
        const data = await api.post('/session', { nickname: form.nickname.trim(), password: form.password })
        if (!data?.twoFactor) await session.refresh()
        return data
      })
      if (!done) return
      if (done.twoFactor) {
        setTicket(done.ticket)
        return
      }
      afterLogin()
      return
    }
    const done = await run(() => session.register(form.nickname.trim(), form.password), 'Аккаунт создан')
    if (!done) return
    navigate('/apply', { replace: true })
  }

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  return (
    <div style={{ maxWidth: 420, margin: '32px auto', width: '100%' }}>
      <header className="pagehead" style={{ marginBottom: 12 }}>
        <h1>{tab === 'login' ? 'Вход' : 'Регистрация'}</h1>
      </header>

      <div className="panel stack">
        {ticket ? (
          <form className="stack" onSubmit={submitCode}>
            <div className="field">
              <label htmlFor="totp-code">Код из приложения или резервный код</label>
              <input
                id="totp-code"
                className="input mono"
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                autoFocus
                required
              />
            </div>
            <button type="submit" className="btn go wide" disabled={busy || !code.trim()}>
              {busy ? 'Секунду…' : 'Войти'}
              <Icon name="arrow" size={14} />
            </button>
            <button type="button" className="btn quiet sm" onClick={() => (setTicket(''), setCode(''))}>
              Назад
            </button>
          </form>
        ) : (
          <>
        <div className="row" style={{ gap: 4 }}>
          <button type="button" className={(tab === 'login' ? 'btn diamond ' : 'btn ') + 'sm'} onClick={() => setTab('login')}>
            Вход
          </button>
          <button type="button" className={(tab === 'register' ? 'btn diamond ' : 'btn ') + 'sm'} onClick={() => setTab('register')}>
            Регистрация
          </button>
        </div>

        <form className="stack" onSubmit={submit}>
          <div className="field">
            <label htmlFor="nick">Никнейм</label>
            <input
              id="nick"
              className="input"
              value={form.nickname}
              onChange={set('nickname')}
              autoComplete="username"
              autoFocus
              maxLength={16}
              placeholder="Notch"
              required
            />
            {tab === 'register' ? <span className="hint">3–16 символов: латиница, цифры, подчёркивание</span> : null}
          </div>

          <div className="field">
            <label htmlFor="pass">Пароль</label>
            <input
              id="pass"
              className="input"
              type="password"
              value={form.password}
              onChange={set('password')}
              autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
              placeholder="••••••"
              required
            />
            {tab === 'register' ? <span className="hint">Минимум 6 символов</span> : null}
          </div>

          <button type="submit" className="btn go wide" disabled={busy}>
            {busy ? 'Секунду…' : tab === 'login' ? 'Войти' : 'Создать аккаунт'}
            <Icon name="arrow" size={14} />
          </button>
        </form>

        {tab === 'login' && passkeyOk ? (
          <button type="button" className="btn wide" onClick={passkeyLogin} disabled={busy}>
            <Icon name="key" size={14} />
            Войти с ключом доступа
          </button>
        ) : null}
          </>
        )}

        <p className="hint" style={{ borderTop: '2px solid var(--line)', paddingTop: 10 }}>
          Аккаунт на сайте нужен, чтобы подать заявку. Играть можно только после одобрения вайтлиста.{' '}
          <Link to="/about/faq">Как это работает</Link>
        </p>
      </div>
    </div>
  )
}
