import { useEffect, useId, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { api } from '../lib/api'
import { fmtStamp } from '../lib/format'
import { useAction, useApi, useInterval, useSession, useTitle } from '../lib/state'
import { renderRich } from '../lib/rich.js'
import { isNickname } from '../lib/validate'
import { APPLICATION_STATUS, Attachments, Composer, Empty, ErrorNote, Icon, Loading, Stamp, Steps } from '../ui/kit'
import { LetterFeed } from './Messages'
import './Apply.css'

/* ---------------------------------------------------------------------------
   Письма: общий список для заявки, тикетов и личных сообщений
   ------------------------------------------------------------------------ */

const iso = (value) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

export function Letters({ messages = [], me = '', empty = '' }) {
  if (!messages.length && !empty) return null
  return <LetterFeed messages={messages} me={me} empty={empty} />
}

/* ---------------------------------------------------------------------------
   Ещё нет аккаунта: регистрация — она же заявка
   ------------------------------------------------------------------------ */

function Register() {
  const session = useSession()
  const [run, busy] = useAction()
  const [form, setForm] = useState({ nickname: '', password: '', confirm: '' })
  const [tried, setTried] = useState(false)
  const id = useId()

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))
  const nickname = form.nickname.trim()
  const problem = {
    nickname: isNickname(nickname) ? '' : 'Ник: 3–16 символов, латиница, цифры и подчёркивание.',
    password: form.password.length < 6 ? 'Пароль — минимум 6 символов.' : '',
    confirm: form.confirm && form.password !== form.confirm ? 'Пароли не совпадают.' : '',
  }
  const invalid = Boolean(problem.nickname || problem.password || problem.confirm)
  const nickError = tried ? problem.nickname : ''
  const passwordError = tried ? problem.password : ''
  const confirmError = tried ? problem.confirm : ''

  const submit = async (event) => {
    event.preventDefault()
    setTried(true)
    if (invalid) return
    await run(() => session.register(nickname, form.password), 'Аккаунт создан — заявка открыта')
  }

  return (
    <div className="apply-guest stack">
      <header className="pagehead">
        <h1>Заявка</h1>
        <div className="row">
          <span className="badge info">по вайтлисту</span>
        </div>
      </header>

      <form className="panel stack" onSubmit={submit} noValidate>

        <Steps
          items={[
            { title: 'Аккаунт на сайте', text: 'Ник — как в Minecraft, пароль — свой.' },
            { title: 'Пара вопросов о себе', text: 'Администрация отвечает в переписке, обычно в тот же день.' },
            { title: 'Вход на сервер', text: `Адрес ${session.serverAddress} — после одобрения ник попадёт в вайтлист.` },
          ]}
        />

        <div className="field">
          <label htmlFor={`${id}-nick`}>Ник в Minecraft</label>
          <input
            id={`${id}-nick`}
            className="input"
            value={form.nickname}
            onChange={set('nickname')}
            autoComplete="username"
            autoFocus
            maxLength={16}
            placeholder="Steve"
            aria-invalid={nickError ? 'true' : undefined}
            aria-describedby={`${id}-nick-hint`}
          />
          {nickError ? (
            <span className="hint stop" id={`${id}-nick-hint`} role="alert">
              {nickError}
            </span>
          ) : (
            <span className="hint" id={`${id}-nick-hint`}>
              Так вас знают в игре: 3–16 символов, латиница, цифры и подчёркивание.
            </span>
          )}
        </div>

        <div className="field">
          <label htmlFor={`${id}-password`}>Пароль</label>
          <input
            id={`${id}-password`}
            className="input"
            type="password"
            value={form.password}
            onChange={set('password')}
            autoComplete="new-password"
            placeholder="••••••"
            aria-invalid={passwordError ? 'true' : undefined}
            aria-describedby={`${id}-password-hint`}
          />
          {passwordError ? (
            <span className="hint stop" id={`${id}-password-hint`} role="alert">
              {passwordError}
            </span>
          ) : (
            <span className="hint" id={`${id}-password-hint`}>
              Не короче 6 символов.
            </span>
          )}
        </div>

        <div className="field">
          <label htmlFor={`${id}-confirm`}>Повторите пароль</label>
          <input
            id={`${id}-confirm`}
            className="input"
            type="password"
            value={form.confirm}
            onChange={set('confirm')}
            autoComplete="new-password"
            aria-invalid={confirmError ? 'true' : undefined}
            aria-describedby={confirmError ? `${id}-confirm-hint` : undefined}
          />
          {confirmError ? (
            <span className="hint stop" id={`${id}-confirm-hint`} role="alert">
              {confirmError}
            </span>
          ) : null}
        </div>

        <button type="submit" className="btn go wide" disabled={busy}>
          {busy ? 'Отправляем…' : 'Отправить заявку'}
          <Icon name="arrow" size={14} />
        </button>

        <p className="hint" style={{ borderTop: '2px solid var(--line)', paddingTop: 10 }}>
          Уже одобрены? <Link to="/login">Войдите</Link>. Подробности — в <Link to="/about/faq">FAQ</Link>.
        </p>
      </form>
    </div>
  )
}

/* ---------------------------------------------------------------------------
   Аккаунт есть, одобрения ещё нет: инструкция и переписка
   ------------------------------------------------------------------------ */

function Application() {
  const session = useSession()
  const { data, error, setData, reload } = useApi('/application')

  const approved = Boolean(session.isApproved)
  // Одобрение приходит от администратора: проверяем его на ходу.
  useInterval(async () => {
    const fresh = await reload().catch(() => null)
    if (fresh?.approved && !approved) session.refresh()
  }, 15_000)

  if (error) return <ErrorNote error={error} />
  if (!data) return <Loading />

  const application = data.application
  const status = APPLICATION_STATUS[application?.status] || APPLICATION_STATUS.pending

  return (
    <div className="stack" style={{ gap: 12 }}>
      <header className="pagehead">
        <h1>Заявка</h1>
        <div className="row">
          <Stamp tone={status.tone}>{status.label}</Stamp>
        </div>
      </header>

      <div className="cols">
        <section className="c4 panel stack">
          <h2 className="title">Инструкция</h2>
          {data.intro ? (
            <div className="dim apply-intro prose" dangerouslySetInnerHTML={{ __html: renderRich(data.intro) }} />
          ) : (
            <p className="hint">Напишите пару слов о себе — этого достаточно.</p>
          )}
          <p className="hint apply-filed">Подана {fmtStamp(application?.createdAt)}</p>
        </section>

        <section className="c8 panel flush">
          <h2
            className="title"
            style={{ margin: 0, padding: '10px 12px 8px', borderBottom: '1px solid var(--line)' }}
          >
            Переписка
            <span className="aside">отвечает администрация</span>
          </h2>
          <Letters messages={application?.messages || []} me={session.user?.nickname} empty="Пока пусто — напишите первым." />
          <div className="apply-composer">
            <Composer
              allowFiles
              rows={3}
              placeholder="Расскажите о себе…"
              onSend={async (payload) => {
                const res = await api.post('/application/messages', payload)
                setData((current) => ({ ...current, application: res.application }))
              }}
            />
          </div>
        </section>
      </div>
    </div>
  )
}

/** Одобренному игроку заявка открыта сутки после одобрения. */
export const applicationOpen = (user) => Boolean(user?.approvedAt) && user.approvedAt + 24 * 60 * 60_000 > Date.now()

export function ApplyPage() {
  useTitle('Заявка')
  const session = useSession()
  if (session.loading) return <Loading />
  if (!session.user) return <Register />
  if (session.isApproved && !applicationOpen(session.user)) return <Navigate to="/profile" replace />
  return <Application />
}
