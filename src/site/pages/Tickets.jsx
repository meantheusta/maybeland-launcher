import { useEffect, useId, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { ago, fmtDate, plural } from '../lib/format'
import { useAction, useApi, useSession, useTitle, useToast } from '../lib/state'
import { Composer, Empty, ErrorNote, Icon, Loading, Stamp, TICKET_STATUS, useConfirm } from '../ui/kit'
import { LetterFeed } from './Messages'
import './Tickets.css'

/* ---------------------------------------------------------------------------
   Новый тикет: тема + первое письмо (можно с вложениями)
   ------------------------------------------------------------------------ */

function NewTicket({ base, onCreated }) {
  const navigate = useNavigate()
  const [title, setTitle] = useState('')

  return (
    <>
      <header className="tickets-thread-head">
        <Link to={base} className="btn quiet sm tickets-back" aria-label="К списку тикетов">
          <Icon name="left" size={14} />
        </Link>
        <div className="tickets-who">
          <h2 className="tickets-head-title">Новый тикет</h2>
          <p className="tickets-subline mono">письмо увидят администраторы</p>
        </div>
      </header>

      <div className="tickets-new">
        <label className="field">
          <span className="label">Тема</span>
          <input
            className="input"
            autoFocus
            maxLength={120}
            placeholder="Коротко: что случилось"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
      </div>

      <div style={{ flex: 1 }} />

      <div className="tickets-send">
        <Composer
          allowFiles
          rows={6}
          sendLabel="Отправить тикет"
          placeholder="Опишите подробно: где, когда, кто. Скриншоты можно приложить."
          onSend={async ({ body, attachments }) => {
            if (!title.trim() || !body) throw new Error('Нужны тема и описание.')
            const res = await api.post('/tickets', { title: title.trim(), body, attachments })
            onCreated()
            navigate(`${base}/${res.ticket.id}`)
          }}
        />
      </div>
    </>
  )
}

/* ---------------------------------------------------------------------------
   Одно тикет: статус, переписка, ответ
   ------------------------------------------------------------------------ */

function TicketView({ id, base, onChange }) {
  const { user, unread } = useSession()
  const navigate = useNavigate()
  const { data, error, setData, reload } = useApi(`/tickets/${api.enc(id)}`, [id])
  const [run, busy] = useAction()
  const [confirm, dialog] = useConfirm()
  const box = useRef(null)
  const stick = useRef(true)
  const count = data?.ticket?.messages?.length || 0

  // Новый ответ поднимает счётчик — перечитываем тикет, отмечая его прочитанным.
  useEffect(() => {
    if (unread.tickets) reload().then(onChange)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unread.tickets])

  // Прокрутка только внутри панели и только если читатель у нижнего края.
  useEffect(() => {
    const el = box.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [count])

  if (error) {
    return (
      <div className="tickets-pad">
        <ErrorNote error={error} />
      </div>
    )
  }

  if (!data) {
    return (
      <div className="tickets-pad">
        <Loading />
      </div>
    )
  }

  const { ticket } = data
  const status = TICKET_STATUS[ticket.status] || TICKET_STATUS.open

  const setStatus = async (next) => {
    const res = await run(
      () => api.patch(`/tickets/${ticket.id}`, { status: next }),
      `Статус: ${TICKET_STATUS[next].label.toLowerCase()}`,
    )
    if (res) {
      setData(res)
      onChange()
    }
  }

  const remove = async () => {
    if (!(await confirm('Удалить тикет?', 'Переписка будет удалена без возможности восстановления.'))) return
    if (await run(() => api.del(`/tickets/${ticket.id}`), 'Тикет удалён')) {
      onChange()
      navigate(base)
    }
  }

  return (
    <>
      {dialog}

      <header className="tickets-thread-head">
        <Link to={base} className="btn quiet sm tickets-back" aria-label="К списку тикетов">
          <Icon name="left" size={14} />
        </Link>
        <div className="tickets-who">
          <h2 className="tickets-head-title">{ticket.title}</h2>
          <p className="tickets-subline mono">{TICKET_STATUS[ticket.status]?.label || ticket.status}</p>
        </div>
      </header>

      <div
        className="tickets-log"
        ref={box}
        tabIndex={0}
        role="log"
        aria-label={`Переписка по тикету «${ticket.title}»`}
        onScroll={(event) => {
          const el = event.currentTarget
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
        }}
      >
        <LetterFeed messages={ticket.messages} me={user?.nickname || ''} empty="Переписки нет" />
      </div>

      {ticket.status === 'archived' ? (
        <p className="dim tickets-note">
          Тикет в архиве. Если вопрос не решён —{' '}
          <Link to={`${base}/new`}>создайте новое</Link>.
        </p>
      ) : (
        <div className="tickets-send">
          <Composer
            allowFiles
            placeholder={
              ticket.status === 'closed'
                  ? 'Ответ снова откроет тикет…'
                  : 'Ваш ответ…'
            }
            onSend={async (payload) => {
              const res = await api.post(`/tickets/${ticket.id}/messages`, payload)
              setData(res)
              stick.current = true
              onChange()
            }}
          />
        </div>
      )}
    </>
  )
}

/* ---------------------------------------------------------------------------
   Стол тикетов: список и переписка.
   ------------------------------------------------------------------------ */

export function TicketDesk({ base = '/tickets' }) {
  const { id } = useParams()
  const { unread } = useSession()
  const listId = useId()
  const [archived, setArchived] = useState(false)
  const creating = id === 'new'
  useEffect(() => {
    reload()
  }, [unread.tickets, reload])

  const tickets = data?.tickets || []

  return (
    <div className="stack" style={{ gap: 12 }}>
      {dialog}

      <div className={`tickets-panes${id ? ' tickets-open' : ''}`}>
        <aside className="panel flush tickets-list" aria-label="Список тикетов">
          <h2 className="title">
            Мои тикеты
            <span className="aside">{data ? tickets.length : ''}</span>
          </h2>

          <div className="tickets-filters">
            <div className="tabs" role="tablist" aria-label="Фильтр тикетов">
              <button
                type="button"
                role="tab"
                id={`${listId}-current`}
                aria-controls={listId}
                aria-selected={!archived}
                onClick={() => setArchived(false)}
              >
                Текущие
              </button>
              <button
                type="button"
                role="tab"
                id={`${listId}-archive`}
                aria-controls={listId}
                aria-selected={archived}
                onClick={() => setArchived(true)}
              >
                Архив
              </button>
            </div>
                          <Link className="btn go sm" to={`${base}/new`}>
                Новое <Icon name="plus" size={13} />
              </Link>
          </div>

          <div
            className="tickets-rows"
            id={listId}
            role="tabpanel"
            aria-labelledby={archived ? `${listId}-archive` : `${listId}-current`}
          >
            {error ? (
              <div className="tickets-pad">
                <ErrorNote error={error} />
              </div>
            ) : null}
            {!data && !error ? (
              <div className="tickets-pad">
                <Loading />
              </div>
            ) : null}
            {data && !tickets.length ? (
              <div className="tickets-pad">
                <Empty
                  title={archived ? 'Архив пуст' : 'Тикетов нет'}
                >
                  {!archived ? 'Если что-то случилось на сервере — напишите.' : null}
                </Empty>
              </div>
            ) : null}
            {tickets.length ? (
              <div className="rows">
                {tickets.map((t) => {
                  const here = id === t.id
                  const status = TICKET_STATUS[t.status] || TICKET_STATUS.open
                  const content = (
                    <>
                      <span className="tickets-entry-top">
                        <span className="tickets-entry-title" title={t.title}>
                          {t.title}
                        </span>
                        {t.unread ? (
                          <span className="badge stop" style={{ flex: 'none' }}>
                            {t.unread}
                          </span>
                        ) : null}
                        <Stamp tone={status.tone}>{status.label}</Stamp>
                      </span>
                      <span className="tickets-entry-meta mono dim">
                        
                        {ago(t.updatedAt)}
                      </span>
                    </>
                  )

                  if (true) {
                    return (
                      <Link
                        key={t.id}
                        to={`${base}/${t.id}`}
                        className="tickets-entry"
                        data-current={here ? 'true' : undefined}
                        aria-current={here ? 'page' : undefined}
                      >
                        <span className="tickets-entry-body">{content}</span>
                      </Link>
                    )
                  }

                  return (
                    <div
                      key={t.id}
                      className="tickets-entry"
                      data-current={here ? 'true' : undefined}
                    >
                      <Checkbox
                        checked={selected.has(t.id)}
                        onChange={() => toggle(t.id)}
                        label={<span className="sr-only">Выбрать «{t.title}»</span>}
                      />
                      <Link
                        to={`${base}/${t.id}`}
                        className="tickets-entry-body"
                        aria-current={here ? 'page' : undefined}
                      >
                        {content}
                      </Link>
                    </div>
                  )
                })}
              </div>
            ) : null}
          </div>
        </aside>

        <section className="panel flush tickets-thread" aria-label="Тикет">
          {creating ? (
            <NewTicket base={base} onCreated={reload} />
          ) : id ? (
            <TicketView key={id} id={id} base={base} onChange={reload} />
          ) : (
            <div className="tickets-placeholder">
              <Empty title="Выберите тикет">
                Или создайте новое — кнопка в списке.
              </Empty>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

export function TicketsPage() {
  useTitle('Тикеты')

  return (
    <div className="stack" style={{ gap: 12 }}>
      <header className="pagehead">
        <div>
          <p className="crumb">Поддержка</p>
          <h1>Тикеты</h1>
        </div>
      </header>
      <TicketDesk />
    </div>
  )
}
