import { useEffect, useId, useState } from 'react'
import { api } from '../lib/api'
import { useAction, useSession, useTitle, useToast } from '../lib/state'
import { Icon, Loading } from '../ui/kit'
import './Security.css'

const dateFmt = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })

function PasswordPanel() {
  const [run, busy] = useAction()
  const [password, setPassword] = useState({ current: '', next: '', confirm: '' })
  const [tried, setTried] = useState(false)
  const id = useId()
  const problem = {
    current: password.current ? '' : 'Введите текущий пароль.',
    next: password.next.length < 6 ? 'Минимум 6 символов.' : '',
    confirm: password.next !== password.confirm ? 'Пароли не совпадают.' : '',
  }
  const submit = async (event) => {
    event.preventDefault()
    setTried(true)
    if (problem.current || problem.next || problem.confirm) return
    const done = await run(() => api.post('/password', { current: password.current, next: password.next }), 'Пароль изменён')
    if (done) {
      setPassword({ current: '', next: '', confirm: '' })
      setTried(false)
    }
  }
  const field = (key, label, auto) => (
    <div className="field">
      <label htmlFor={`${id}-${key}`}>{label}</label>
      <input
        id={`${id}-${key}`}
        className="input"
        type="password"
        autoComplete={auto}
        value={password[key]}
        onChange={(event) => setPassword({ ...password, [key]: event.target.value })}
      />
      {tried && problem[key] ? (
        <span className="hint stop" role="alert">
          {problem[key]}
        </span>
      ) : null}
    </div>
  )
  return (
    <section className="panel">
      <h2 className="title">Пароль</h2>
      <form className="stack sec-form" onSubmit={submit} noValidate>
        {field('current', 'Текущий пароль', 'current-password')}
        {field('next', 'Новый пароль', 'new-password')}
        {field('confirm', 'Повторите новый пароль', 'new-password')}
        <button className="btn" type="submit" disabled={busy}>
          Сменить пароль
        </button>
      </form>
    </section>
  )
}

function PasskeysPanel({ state, reload }) {
  const [run, busy] = useAction()
  const toast = useToast()
  const [name, setName] = useState('')
  const [adding, setAdding] = useState(false)
  const [renaming, setRenaming] = useState(null)
  const [supported, setSupported] = useState(true)
  const id = useId()

  useEffect(() => {
    setSupported(Boolean(window.maybeland?.sitePasskeyRegister) || (typeof window !== 'undefined' && Boolean(window.PublicKeyCredential) && window.isSecureContext))
  }, [])

  const add = async (event) => {
    event.preventDefault()
    setAdding(true)
    try {
      if (window.maybeland?.sitePasskeyRegister) {
        const res = await window.maybeland.sitePasskeyRegister(name.trim())
        if (!res?.ok) {
          if (res?.cancelled) toast.error('Добавление ключа отменено')
          else toast.error(res?.error || 'Ключ не добавлен')
          return
        }
        setName('')
        toast.ok('Ключ добавлен')
        await reload()
        return
      }
      const { startRegistration } = await import('@simplewebauthn/browser')
      const options = await api.post('/security/passkeys/options')
      const credential = await startRegistration({ optionsJSON: options })
      try {
        await api.post('/security/passkeys', { credential, name: name.trim() })
      } catch (error) {
        // Ответ мог потеряться уже после записи ключа: сверяем список с сервером.
        const fresh = error?.status === 0 || error?.status === 400 || error?.status === 409 ? await api.get('/security').catch(() => null) : null
        if (!fresh || fresh.passkeys.length <= state.passkeys.length) throw error
      }
      setName('')
      toast.ok('Ключ добавлен')
      await reload()
    } catch (error) {
      if (error?.name === 'NotAllowedError' || error?.code === 'ERROR_CEREMONY_ABORTED') toast.error('Добавление ключа отменено')
      else if (error?.code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED') toast.error('Этот ключ уже добавлен')
      else toast.error(error?.message || 'Ключ не добавлен')
    } finally {
      setAdding(false)
    }
  }

  const rename = async (key) => {
    const next = String(renaming?.name || '').trim()
    if (!next) return
    const done = await run(() => api.patch(`/security/passkeys/${encodeURIComponent(key.id)}`, { name: next }), 'Сохранено')
    if (done) {
      setRenaming(null)
      await reload()
    }
  }

  const remove = async (key) => {
    const done = await run(() => api.del(`/security/passkeys/${encodeURIComponent(key.id)}`), 'Ключ удалён')
    if (done) await reload()
  }

  return (
    <section className="panel">
      <h2 className="title">Ключи доступа</h2>
      {state.passkeys.length ? (
        <ul className="sec-keys">
          {state.passkeys.map((key) => (
            <li key={key.id}>
              {renaming?.id === key.id ? (
                <form
                  className="row sec-rename"
                  onSubmit={(event) => {
                    event.preventDefault()
                    rename(key)
                  }}
                >
                  <input className="input" value={renaming.name} maxLength={40} autoFocus aria-label="Название ключа" onChange={(event) => setRenaming({ id: key.id, name: event.target.value })} />
                  <button type="submit" className="btn sm" disabled={busy}>
                    Сохранить
                  </button>
                  <button type="button" className="btn sm quiet" onClick={() => setRenaming(null)}>
                    Отмена
                  </button>
                </form>
              ) : (
                <>
                  <Icon name="key" size={14} />
                  <span className="sec-key-name">
                    <b>{key.name}</b>
                    <small className="dim">
                      {dateFmt.format(key.createdAt)}
                      {key.lastUsedAt ? ` · вход ${dateFmt.format(key.lastUsedAt)}` : ''}
                    </small>
                  </span>
                  <button type="button" className="btn sm quiet" onClick={() => setRenaming({ id: key.id, name: key.name })}>
                    Переименовать
                  </button>
                  <button type="button" className="btn sm quiet" disabled={busy} onClick={() => remove(key)}>
                    Удалить
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="dim sec-empty">Ключей нет</p>
      )}
      {supported ? (
        <form className="row sec-add" onSubmit={add}>
          <input id={`${id}-name`} className="input" placeholder="Название" aria-label="Название ключа" maxLength={40} value={name} onChange={(event) => setName(event.target.value)} />
          <button type="submit" className="btn" disabled={adding}>
            {adding ? 'Секунду…' : 'Добавить ключ'}
          </button>
        </form>
      ) : (
        <p className="dim sec-empty">Браузер не поддерживает ключи доступа</p>
      )}
    </section>
  )
}

function RecoveryCodes({ codes, onDone }) {
  const toast = useToast()
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(codes.join('\n'))
      toast.ok('Скопировано')
    } catch {
      toast.error('Не удалось скопировать')
    }
  }
  return (
    <div className="stack sec-recovery">
      <b>Резервные коды</b>
      <ol className="sec-codes mono">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ol>
      <div className="row">
        <button type="button" className="btn sm" onClick={copy}>
          Скопировать
        </button>
        <button type="button" className="btn sm quiet" onClick={onDone}>
          Готово
        </button>
      </div>
    </div>
  )
}

function TotpPanel({ state, reload }) {
  const [run, busy] = useAction()
  const id = useId()
  const [setup, setSetup] = useState(null) // { password } | { secret, qr }
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [recovery, setRecovery] = useState(null)
  const [mode, setMode] = useState('') // '' | 'disable' | 'recovery'
  const [disable, setDisable] = useState({ code: '', password: '' })

  const startSetup = async (event) => {
    event.preventDefault()
    const data = await run(() => api.post('/security/totp/setup', { password }))
    if (data) {
      setSetup(data)
      setPassword('')
    }
  }

  const confirm = async (event) => {
    event.preventDefault()
    const data = await run(async () => {
      try {
        return await api.post('/security/totp/enable', { code })
      } catch (error) {
        // Ответ мог потеряться после включения: если 2FA уже включена, показываем это без ложной ошибки.
        if (error?.status === 0 || error?.status === 409) {
          const fresh = await api.get('/security').catch(() => null)
          if (fresh?.totp?.enabled) return { lostCodes: true }
        }
        throw error
      }
    })
    if (data?.lostCodes) {
      setSetup(null)
      setCode('')
      await reload()
      return
    }
    if (data) {
      setSetup(null)
      setCode('')
      setRecovery(data.recoveryCodes)
      await reload()
    }
  }

  const turnOff = async (event) => {
    event.preventDefault()
    const body = disable.password ? { password: disable.password } : { code: disable.code }
    const data = await run(() => api.post('/security/totp/disable', body), '2FA выключена')
    if (data) {
      setMode('')
      setDisable({ code: '', password: '' })
      await reload()
    }
  }

  const newRecovery = async (event) => {
    event.preventDefault()
    const data = await run(() => api.post('/security/totp/recovery', { password }))
    if (data) {
      setMode('')
      setPassword('')
      setRecovery(data.recoveryCodes)
      await reload()
    }
  }

  const enabled = state.totp.enabled

  return (
    <section className="panel">
      <div className="row sec-head">
        <h2 className="title">2FA</h2>
        <span className={enabled ? "badge on" : "badge"}>{enabled ? 'включена' : 'выключена'}</span>
      </div>

      {recovery ? <RecoveryCodes codes={recovery} onDone={() => setRecovery(null)} /> : null}

      {!enabled && !setup ? (
        <form className="stack sec-form" onSubmit={startSetup}>
          <div className="field">
            <label htmlFor={`${id}-pw`}>Пароль</label>
            <input id={`${id}-pw`} className="input" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </div>
          <button type="submit" className="btn" disabled={busy || !password}>
            Включить
          </button>
        </form>
      ) : null}

      {!enabled && setup ? (
        <form className="stack sec-form" onSubmit={confirm}>
          <img className="sec-qr" src={setup.qr} alt="QR-код для приложения-аутентификатора" width={180} height={180} />
          <code className="sec-secret mono">{setup.secret}</code>
          <div className="field">
            <label htmlFor={`${id}-code`}>Код из приложения</label>
            <input
              id={`${id}-code`}
              className="input mono"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
              autoFocus
            />
          </div>
          <div className="row">
            <button type="submit" className="btn go" disabled={busy || code.length !== 6}>
              Подтвердить
            </button>
            <button type="button" className="btn quiet" onClick={() => (setSetup(null), setCode(''))}>
              Отмена
            </button>
          </div>
        </form>
      ) : null}

      {enabled && !recovery ? (
        <div className="stack sec-form">
          <p className="dim">Резервных кодов осталось: {state.totp.recoveryLeft}</p>
          {mode === '' ? (
            <div className="row">
              <button type="button" className="btn sm" onClick={() => setMode('recovery')}>
                Новые резервные коды
              </button>
              <button type="button" className="btn sm quiet" onClick={() => setMode('disable')}>
                Выключить
              </button>
            </div>
          ) : null}
          {mode === 'recovery' ? (
            <form className="stack" onSubmit={newRecovery}>
              <div className="field">
                <label htmlFor={`${id}-rpw`}>Пароль</label>
                <input id={`${id}-rpw`} className="input" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
              </div>
              <div className="row">
                <button type="submit" className="btn" disabled={busy || !password}>
                  Создать
                </button>
                <button type="button" className="btn quiet" onClick={() => (setMode(''), setPassword(''))}>
                  Отмена
                </button>
              </div>
            </form>
          ) : null}
          {mode === 'disable' ? (
            <form className="stack" onSubmit={turnOff}>
              <div className="field">
                <label htmlFor={`${id}-dcode`}>Код из приложения или резервный код</label>
                <input
                  id={`${id}-dcode`}
                  className="input mono"
                  autoComplete="one-time-code"
                  value={disable.code}
                  disabled={Boolean(disable.password)}
                  onChange={(event) => setDisable({ ...disable, code: event.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor={`${id}-dpw`}>Или пароль</label>
                <input
                  id={`${id}-dpw`}
                  className="input"
                  type="password"
                  autoComplete="current-password"
                  value={disable.password}
                  disabled={Boolean(disable.code)}
                  onChange={(event) => setDisable({ ...disable, password: event.target.value })}
                />
              </div>
              <div className="row">
                <button type="submit" className="btn" disabled={busy || (!disable.code && !disable.password)}>
                  Выключить
                </button>
                <button type="button" className="btn quiet" onClick={() => (setMode(''), setDisable({ code: '', password: '' }))}>
                  Отмена
                </button>
              </div>
            </form>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

export function SecurityPage() {
  useTitle('Безопасность')
  const session = useSession()
  const [state, setState] = useState(null)
  const [error, setError] = useState('')
  const reload = async () => {
    try {
      setState(await api.get('/security'))
      setError('')
    } catch (e) {
      setError(e.message)
    }
  }
  useEffect(() => {
    reload()
  }, [])

  if (!session?.user) return <Loading />

  return (
    <div className="stack" style={{ gap: 12 }}>
      <header className="pagehead">
        <h1>Безопасность</h1>
      </header>
      {error ? <p className="hint stop">{error}</p> : null}
      <div className="cols">
        <div className="c6 stack">
          <PasswordPanel />
        </div>
        <div className="c6 stack">
          {state ? (
            <>
              <PasskeysPanel state={state} reload={reload} />
              <TotpPanel state={state} reload={reload} />
            </>
          ) : (
            <Loading />
          )}
        </div>
      </div>
    </div>
  )
}
