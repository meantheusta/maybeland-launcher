/* Создание клана и редактор: оформление тега, страница, состав, заявки, роспуск.
   Глава видит всё, офицер — только состав и заявки. */
import { useEffect, useId, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { CLAN_COLORS, CLAN_TAG_HINT, CLAN_TAG_MAX, clanTagLength, isClanName, isClanTag } from '../lib/clanFormat'
import { fmtDayMonth } from '../lib/format'
import { CLAN_SHOT_MAX, normalizeClanLook } from '../lib/clanLook'
import { PATTERNS } from '../lib/profileLook'
import { useAction, useApi, useSession, useTitle } from '../lib/state'
import { ShotPicker } from '../ui/ShotPicker'
import { isNickname } from '../lib/validate'
import { Checkbox, Segmented } from '../ui/controls'
import { Empty, ErrorNote, Icon, ImageUploadButton, Loading, PlayerHead, useConfirm } from '../ui/kit'
import { ClanCard, ClanEmblem, ClanTag, JOIN_MODES, ROLE_LABEL, accentStyle, safeImage } from './Clans'
import './Player.css'
import './Profile.css'
import './Clans.css'

const playerLink = (nickname) => `/players/${encodeURIComponent(nickname)}`

const FLAGS = [
  ['bold', 'Жирный'],
  ['italic', 'Курсив'],
  ['underlined', 'Подчёркнутый'],
  ['strikethrough', 'Зачёркнутый'],
]

const ACCENTS = [
  ['', 'Цвет сайта', '#8ad45a'],
  ['#3f8a2a', 'Мох', '#3f8a2a'],
  ['#c9742c', 'Медь', '#c9742c'],
  ['#c94a3c', 'Кирпич', '#c94a3c'],
  ['#4a7fd0', 'Лазурит', '#4a7fd0'],
  ['#d4a82a', 'Золото', '#d4a82a'],
  ['#8a5ad4', 'Аметист', '#8a5ad4'],
  ['#2aa9a0', 'Бирюза', '#2aa9a0'],
]

const draftOf = (clan) => ({
  name: clan?.name || '',
  tag: clan?.tag || '',
  color: clan ? clan.color || '' : 'gold',
  bold: clan ? Boolean(clan.bold) : true,
  italic: Boolean(clan?.italic),
  underlined: Boolean(clan?.underlined),
  strikethrough: Boolean(clan?.strikethrough),
})

function ColorPicker({ label, value, onChange, items, custom = true }) {
  const isCustom = value && !items.some(([id]) => id === value)
  return (
    <div className="cl-colors" role="group" aria-label={label}>
      {items.map(([id, name, hex]) => (
        <button key={id || 'plain'} type="button" className={`cl-color${id === '' ? ' is-plain' : ''}`} style={{ '--c': hex || '#ffffff' }} aria-pressed={value === id} title={name} onClick={() => onChange(id)}>
          <span className="sr-only">{name}</span>
        </button>
      ))}
      {custom ? (
        <label className={`cl-color is-custom${isCustom ? ' is-on' : ''}`} style={{ '--c': isCustom ? value : '#8a8a8a' }} title="Свой цвет">
          <input type="color" value={isCustom ? value : '#8ad45a'} aria-label={`${label}: свой цвет`} onChange={(event) => onChange(event.target.value)} />
        </label>
      ) : null}
    </div>
  )
}

const TAG_COLORS = CLAN_COLORS.map((c) => [c.id, c.label, c.hex])

/** Название, тег, цвет и начертание — всё, что видно в игре. */
function TagForm({ initial, busy, submitLabel, onSubmit, nickname = 'Steve' }) {
  const uid = useId()
  const [form, setForm] = useState(initial)
  const set = (patch) => setForm((current) => ({ ...current, ...patch }))
  const nameOk = isClanName(form.name)
  const tagOk = isClanTag(form.tag)
  const touched = Boolean(form.name || form.tag)
  const preview = { ...form, tag: form.tag || 'TAG' }

  return (
    <form
      className="stack cl-form"
      onSubmit={(event) => {
        event.preventDefault()
        if (nameOk && tagOk && !busy) onSubmit(form)
      }}
    >
      <div className="cl-fields">
        <div className="field">
          <label className="label" htmlFor={`${uid}-name`}>
            Название
          </label>
          <input id={`${uid}-name`} className="input" maxLength={24} value={form.name} onChange={(event) => set({ name: event.target.value })} />
          {touched && form.name && !nameOk ? <span className="hint stop">2–24 символа: буквы, цифры, пробел, дефис, _.</span> : null}
        </div>
        <div className="field cl-field-tag">
          <label className="label" htmlFor={`${uid}-tag`}>
            Тег
          </label>
          <input id={`${uid}-tag`} className="input mono" maxLength={48} value={form.tag} onChange={(event) => set({ tag: event.target.value.trim() })} />
          <span className="hint">{clanTagLength(form.tag)}/{CLAN_TAG_MAX}</span>
          {touched && form.tag && !tagOk ? <span className="hint stop">{CLAN_TAG_HINT}</span> : null}
        </div>
      </div>

      <div className="field">
        <span className="label">Цвет тега</span>
        <ColorPicker label="Цвет тега" value={form.color} onChange={(color) => set({ color })} items={TAG_COLORS} />
      </div>

      <div className="row" style={{ gap: 14 }}>
        {FLAGS.map(([key, label]) => (
          <Checkbox key={key} label={label} checked={form[key]} onChange={(value) => set({ [key]: value })} />
        ))}
      </div>

      <div className="cl-preview" aria-label="Как тег выглядит в чате игры">
        <span className="cl-preview-line">
          <ClanTag clan={preview} /> <b className="mono">{nickname}</b>
          <span className="faint">: всем привет</span>
        </span>
        <ClanEmblem clan={preview} size={44} />
      </div>

      <div className="row">
        <button className="btn go" type="submit" disabled={busy || !nameOk || !tagOk}>
          {submitLabel}
        </button>
      </div>
    </form>
  )
}

/* ---------------------------------------------------------------------------
   `/clans/new`
   ------------------------------------------------------------------------ */

export function ClanCreatePage() {
  useTitle('Новый клан')
  const navigate = useNavigate()
  const session = useSession()
  const me = useApi('/clans/me')
  const [run, busy] = useAction()

  if (me.error) return <ErrorNote error={me.error} />
  if (!me.data) return <Loading />
  if (me.data.clan) return <Navigate to={`/clans/${me.data.clan.id}`} replace />

  if (!me.data.canCreateClans) {
    return (
      <div className="pp">
        <header className="pagehead">
          <h1>Новый клан</h1>
        </header>
        <section className="pp-block">
          <Empty title="Создавать кланы нельзя">Право выдаёт администрация. Вступить в клан можно по приглашению или заявке.</Empty>
          <div className="row">
            <Link className="btn" to="/clans">
              К кланам
            </Link>
          </div>
        </section>
      </div>
    )
  }

  const create = async (form) => {
    const result = await run(() => api.post('/clans', form), 'Клан создан')
    if (!result) return
    if (result.synced === false) session.refresh()
    await session.refresh()
    navigate(`/clans/${result.clan.id}/edit?tab=page`, { replace: true })
  }

  return (
    <div className="pp">
      <header className="pagehead">
        <h1>Новый клан</h1>
        <div className="row">
          <Link className="btn sm" to="/clans">
            К кланам
          </Link>
        </div>
      </header>
      <section className="pp-block cl-narrow">
        <TagForm initial={draftOf(null)} busy={busy} submitLabel="Создать клан" onSubmit={create} nickname={session.user?.nickname} />
      </section>
    </div>
  )
}

/* ---------------------------------------------------------------------------
   Вкладка «Страница»
   ------------------------------------------------------------------------ */

function PageForm({ clan, busy, onSave }) {
  const uid = useId()
  const album = useApi(`/clans/${api.enc(clan.id)}`)
  const shots = album.data?.shots || []
  const [form, setForm] = useState({
    tagline: clan.tagline || '',
    joinMode: clan.joinMode,
    accent: clan.accent || '',
    bannerKind: clan.bannerKind,
    bannerUrl: clan.bannerUrl || '',
    emblemUrl: clan.emblemUrl || '',
    manifesto: clan.manifesto || '',
    baseWorld: clan.baseWorld || 'overworld',
    baseX: clan.baseX ?? '',
    baseY: clan.baseY ?? '',
    baseZ: clan.baseZ ?? '',
    look: normalizeClanLook(clan.look),
  })
  const set = (patch) => setForm((current) => ({ ...current, ...patch }))
  const preview = { ...clan, ...form, bannerUrl: form.bannerUrl, memberCount: clan.members.length, onlineCount: 0, regionCount: 0 }
  const acc = form.accent || '#8ad45a'

  const submit = (event) => {
    event.preventDefault()
    const num = (value) => (value === '' ? null : Number(value))
    onSave({ ...form, baseX: num(form.baseX), baseY: num(form.baseY), baseZ: num(form.baseZ) })
  }

  return (
    <form className="cl-edit-grid" onSubmit={submit} style={{ '--acc': acc }}>
      <aside className="cl-edit-aside" aria-label="Как клан выглядит в каталоге">
        <div className="cl-card-preview">
          <ClanCard clan={preview} />
        </div>
      </aside>
      <div className="stack cl-form">
      <div className="field">
        <label className="label" htmlFor={`${uid}-tagline`}>
          Строка под названием
        </label>
        <input id={`${uid}-tagline`} className="input" maxLength={80} value={form.tagline} onChange={(event) => set({ tagline: event.target.value })} />
      </div>

      <div className="field">
        <span className="label">Вступление</span>
        <Segmented label="Вступление" value={form.joinMode} onChange={(joinMode) => set({ joinMode })} items={JOIN_MODES} />
      </div>

      <div className="field">
        <span className="label">Цвет страницы</span>
        <ColorPicker label="Цвет страницы" value={form.accent} onChange={(accent) => set({ accent })} items={ACCENTS} />
      </div>

      <div className="field">
        <span className="label">Баннер</span>
        <div className="prof-banners" role="group" aria-label="Баннер">
          {PATTERNS.map(([id, label]) => (
            <button key={id} type="button" className={`prof-banner pp-b-${id}`} aria-pressed={form.bannerKind === id} onClick={() => set({ bannerKind: id })}>
              <span>{label}</span>
            </button>
          ))}
          {safeImage(form.bannerUrl) ? (
            <button
              type="button"
              className="prof-banner"
              style={{ backgroundImage: `url("${safeImage(form.bannerUrl)}")`, backgroundSize: 'cover', backgroundPosition: 'center' }}
              aria-pressed={form.bannerKind === 'image'}
              onClick={() => set({ bannerKind: 'image' })}
            >
              <span>Своя картинка</span>
            </button>
          ) : null}
        </div>
        <div className="row" style={{ gap: 6 }}>
          <ImageUploadButton label="Загрузить баннер" onUploaded={(url) => set({ bannerUrl: url, bannerKind: 'image' })} />
          {form.bannerUrl ? (
            <button type="button" className="btn quiet sm" onClick={() => set({ bannerUrl: '', bannerKind: form.bannerKind === 'image' ? 'blocks' : form.bannerKind })}>
              Убрать картинку
            </button>
          ) : null}
        </div>
      </div>

      <div className="field">
        <span className="label">Знак</span>
        <div className="row" style={{ gap: 10 }}>
          <ClanEmblem clan={{ ...clan, emblemUrl: form.emblemUrl }} size={64} />
          <ImageUploadButton label="Загрузить знак" onUploaded={(url) => set({ emblemUrl: url })} />
          {form.emblemUrl ? (
            <button type="button" className="btn quiet sm" onClick={() => set({ emblemUrl: '' })}>
              Убрать
            </button>
          ) : null}
        </div>
      </div>

      <div className="field">
        <label className="label" htmlFor={`${uid}-about`}>
          О клане
        </label>
        <textarea id={`${uid}-about`} className="textarea" rows={7} maxLength={4000} value={form.manifesto} onChange={(event) => set({ manifesto: event.target.value })} />
        <span className="hint">Markdown: заголовки, списки, ссылки.</span>
      </div>

      <div className="field">
        <span className="label">База на карте</span>
        <div className="cl-base-fields">
          <Segmented label="Мир" value={form.baseWorld === 'nether' ? 'nether' : 'overworld'} onChange={(baseWorld) => set({ baseWorld })} items={[['overworld', 'Мир'], ['nether', 'Незер']]} />
          {['baseX', 'baseY', 'baseZ'].map((key) => (
            <div className="field" key={key}>
              <label className="label" htmlFor={`${uid}-${key}`}>
                {key.slice(4)}
              </label>
              <input id={`${uid}-${key}`} className="input mono" inputMode="numeric" value={form[key]} onChange={(event) => set({ [key]: event.target.value })} />
            </div>
          ))}
        </div>
      </div>

      <div className="field">
        <span className="label">Снимки</span>
        <Checkbox
          checked={!form.look.hidden.includes('shots')}
          label="Показывать"
          onChange={(value) =>
            set({
              look: {
                ...form.look,
                hidden: value ? form.look.hidden.filter((id) => id !== 'shots') : [...form.look.hidden.filter((id) => id !== 'shots'), 'shots'],
              },
            })
          }
        />
        {shots.length ? (
          <>
            <span className="label">
              Выбранные · {form.look.shots.length}/{CLAN_SHOT_MAX}
            </span>
            <ShotPicker
              shots={shots}
              selected={form.look.shots}
              max={CLAN_SHOT_MAX}
              onChange={(next) => set({ look: { ...form.look, shots: next } })}
            />
          </>
        ) : null}
      </div>

      <div className="row">
        <button className="btn go" type="submit" disabled={busy}>
          {busy ? 'Сохраняю…' : 'Сохранить страницу'}
        </button>
      </div>
      </div>
    </form>
  )
}

/* ---------------------------------------------------------------------------
   Вкладки «Участники», «Заявки», «Опасная зона»
   ------------------------------------------------------------------------ */

function MembersTab({ clan, role, busy, act, confirm }) {
  const [invite, setInvite] = useState('')
  const leader = role === 'leader'
  return (
    <div className="stack cl-form cl-wide">
      <form
        className="row cl-invite"
        onSubmit={async (event) => {
          event.preventDefault()
          if (!isNickname(invite)) return
          if (await act(() => api.post('/clans/invites', { nickname: invite }), `Приглашение для ${invite} отправлено`)) setInvite('')
        }}
      >
        <input className="input mono" placeholder="Ник игрока с сайта" aria-label="Ник игрока для приглашения" value={invite} onChange={(event) => setInvite(event.target.value.trim())} />
        <button className="btn diamond" type="submit" disabled={busy || !isNickname(invite)}>
          Пригласить
        </button>
      </form>

      <ul className="cl-manage">
        {clan.members.map((member) => {
          const chief = member.role === 'leader'
          const canKick = !chief && (leader || member.role === 'member')
          return (
            <li key={member.nickname}>
              <Link to={playerLink(member.nickname)} className="cl-member-link">
                <PlayerHead nickname={member.nickname} size={32} />
                <span className="cl-member-text">
                  <b className="mono">{member.nickname}</b>
                  <small className="faint">с {fmtDayMonth(member.joinedAt)}</small>
                </span>
              </Link>
              <span className={`badge ${chief ? 'warn' : member.role === 'officer' ? 'info' : ''}`}>{ROLE_LABEL[member.role]}</span>
              <span className="clan-actions">
                {leader && !chief ? (
                  <>
                    <button
                      type="button"
                      className="btn quiet sm"
                      disabled={busy}
                      onClick={() => act(() => api.post('/clans/role', { nickname: member.nickname, role: member.role === 'officer' ? 'member' : 'officer' }), member.role === 'officer' ? `${member.nickname} — участник` : `${member.nickname} — офицер`)}
                    >
                      {member.role === 'officer' ? 'Снять офицера' : 'Сделать офицером'}
                    </button>
                    <button
                      type="button"
                      className="btn quiet sm"
                      disabled={busy}
                      onClick={async () => {
                        if (await confirm('Передать главенство?', `Главой станет ${member.nickname}, вы станете офицером.`, 'Передать', 'primary')) {
                          await act(() => api.post('/clans/transfer', { nickname: member.nickname }), `Глава теперь ${member.nickname}`)
                        }
                      }}
                    >
                      Передать главенство
                    </button>
                  </>
                ) : null}
                {canKick ? (
                  <button
                    type="button"
                    className="btn quiet sm clan-kick"
                    disabled={busy}
                    onClick={async () => {
                      if (await confirm('Исключить игрока?', `${member.nickname} покинет клан.`, 'Исключить')) {
                        await act(() => api.post('/clans/kick', { nickname: member.nickname }), `${member.nickname} исключён`)
                      }
                    }}
                  >
                    Исключить
                  </button>
                ) : null}
              </span>
            </li>
          )
        })}
      </ul>

      {clan.invites.length ? (
        <div className="stack" style={{ gap: 6 }}>
          <h3 className="cl-sub">Приглашены</h3>
          <ul className="cl-manage">
            {clan.invites.map((item) => (
              <li key={item.id}>
                <span className="cl-member-link">
                  <PlayerHead nickname={item.nickname} size={32} />
                  <span className="cl-member-text">
                    <b className="mono">{item.nickname}</b>
                    <small className="faint">ждёт ответа · пригласил {item.invitedBy}</small>
                  </span>
                </span>
                <span className="clan-actions">
                  <button type="button" className="btn quiet sm" disabled={busy} onClick={() => act(() => api.del(`/clans/invites/${api.enc(item.id)}`), 'Приглашение отменено')}>
                    Отменить
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

function RequestsTab({ clan, busy, act }) {
  if (!clan.requests.length) return <Empty title="Заявок нет" />
  return (
    <ul className="cl-manage">
      {clan.requests.map((item) => (
        <li key={item.id} className="cl-request">
          <Link to={playerLink(item.nickname)} className="cl-member-link">
            <PlayerHead nickname={item.nickname} size={32} />
            <span className="cl-member-text">
              <b className="mono">{item.nickname}</b>
              <small className="faint">{fmtDayMonth(item.createdAt)}</small>
            </span>
          </Link>
          {item.message ? <p className="cl-request-text">{item.message}</p> : null}
          <span className="clan-actions">
            <button type="button" className="btn go sm" disabled={busy} onClick={() => act(() => api.post(`/clans/requests/${api.enc(item.id)}/approve`), `${item.nickname} в клане`)}>
              Принять
            </button>
            <button type="button" className="btn quiet sm" disabled={busy} onClick={() => act(() => api.post(`/clans/requests/${api.enc(item.id)}/reject`), 'Заявка отклонена')}>
              Отклонить
            </button>
          </span>
        </li>
      ))}
    </ul>
  )
}

function DangerTab({ clan, busy, act, confirm }) {
  const [typed, setTyped] = useState('')
  const [problem, setProblem] = useState('')
  return (
    <div className="clan-danger stack">
      <h3 className="cl-sub">Роспуск</h3>
      <p className="hint">
        Введите тег <b className="mono">{clan.tag}</b>, чтобы распустить клан.
      </p>
      <div className="row">
        <input className="input mono" style={{ maxWidth: 140 }} value={typed} aria-label="Тег для подтверждения" onChange={(event) => setTyped(event.target.value)} />
        <button
          type="button"
          className="btn danger"
          disabled={busy}
          onClick={async () => {
            if (typed.trim().toLowerCase() !== clan.tag.toLowerCase()) {
              setProblem('Тег не совпал.')
              return
            }
            setProblem('')
            if (await confirm('Распустить клан?', `«${clan.name}» исчезнет, тег пропадёт у всех участников.`, 'Распустить')) {
              await act(() => api.post('/clans/disband'), 'Клан распущен', '/clans')
            }
          }}
        >
          Распустить
        </button>
      </div>
      {problem ? (
        <p className="hint stop" role="alert">
          {problem}
        </p>
      ) : null}
    </div>
  )
}

/* ---------------------------------------------------------------------------
   `/clans/:id/edit`
   ------------------------------------------------------------------------ */

export function ClanEditPage() {
  useTitle('Редактирование клана')
  const { id } = useParams()
  const navigate = useNavigate()
  const session = useSession()
  const me = useApi('/clans/me')
  const [run, busy] = useAction()
  const [confirm, dialog] = useConfirm()
  const initialTab = new URLSearchParams(window.location.search).get('tab')
  const [tab, setTab] = useState(initialTab || '')

  const clan = me.data?.clan
  const role = clan?.id === id ? clan.role : ''
  const leader = role === 'leader'
  const tabs = [
    leader ? ['tag', 'Тег'] : null,
    leader ? ['page', 'Страница'] : null,
    ['members', 'Участники', clan?.members?.length],
    ['requests', 'Заявки', clan?.requests?.length],
    leader ? ['danger', 'Роспуск'] : null,
  ].filter(Boolean)
  const current = tabs.some(([key]) => key === tab) ? tab : tabs[0]?.[0]

  useEffect(() => {
    if (clan && clan.id === id && !tab && clan.requests?.length && role === 'officer') setTab('requests')
  }, [clan, id, tab, role])

  if (me.error) return <ErrorNote error={me.error} />
  if (!me.data) return <Loading />

  if (!role || (role !== 'leader' && role !== 'officer')) {
    return (
      <div className="pp">
        <header className="pagehead">
          <h1>Редактирование клана</h1>
        </header>
        <section className="pp-block">
          <Empty title="Нет доступа">Редактировать клан могут его глава и офицеры.</Empty>
          <div className="row">
            <Link className="btn" to={clan?.id === id ? `/clans/${id}` : '/clans'}>
              Назад
            </Link>
          </div>
        </section>
      </div>
    )
  }

  const act = async (fn, message, goto) => {
    const result = await run(fn, message)
    if (!result) return false
    if (result.synced === false) session.refresh()
    await Promise.all([me.reload(), session.refresh()])
    if (goto) navigate(goto, { replace: true })
    return true
  }

  return (
    <div className="pp cl cl-edit" style={accentStyle(clan)}>
      {dialog}
      <header className="pagehead">
        <div className="cl-edit-title">
          <ClanEmblem clan={clan} size={44} />
          <h1>{clan.name}</h1>
          <ClanTag clan={clan} />
        </div>
        <div className="row">
          <Link className="btn sm" to={`/clans/${clan.id}`}>
            Страница клана
          </Link>
        </div>
      </header>

      <div className="cl-tabs" role="tablist" aria-label="Разделы редактора">
        {tabs.map(([key, label, n]) => (
          <button key={key} type="button" role="tab" aria-selected={current === key} className="cl-tab" onClick={() => setTab(key)}>
            {label}
            {n ? <span className="num">{n}</span> : null}
          </button>
        ))}
      </div>

      <section className="pp-block cl-edit-body">
        {current === 'tag' ? (
          <TagForm
            key={[clan.name, clan.tag, clan.color, clan.bold, clan.italic, clan.underlined, clan.strikethrough].join('|')}
            initial={draftOf(clan)}
            busy={busy}
            submitLabel="Сохранить тег"
            nickname={session.user?.nickname}
            onSubmit={(form) => act(() => api.patch('/clans/mine', form), 'Тег клана обновлён')}
          />
        ) : null}
        {current === 'page' ? <PageForm clan={clan} busy={busy} onSave={(form) => act(() => api.patch('/clans/mine/profile', form), 'Страница сохранена')} /> : null}
        {current === 'members' ? <MembersTab clan={clan} role={role} busy={busy} act={act} confirm={confirm} /> : null}
        {current === 'requests' ? <RequestsTab clan={clan} busy={busy} act={act} /> : null}
        {current === 'danger' ? <DangerTab clan={clan} busy={busy} act={act} confirm={confirm} /> : null}
      </section>
    </div>
  )
}
