import { LocalDate } from '../ui/LocalDate'
/* Кланы: каталог и публичная страница клана.
   Страница клана собрана по образцу публичного профиля игрока (`Player.jsx`):
   баннер, знак, плитки, блоки. Глава видит «Редактировать» — редактор в `ClanEdit.jsx`. */
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { CLAN_COLORS, clanStyle, clanTagLength } from '../lib/clanFormat'
import { ago, hours, plural } from '../lib/format'
import { mapLink } from '../lib/mapLink'
import { renderMarkdown } from '../lib/markdown'
import { visibleShots, normalizeClanLook } from '../lib/clanLook'
import { inkOn } from '../lib/profileLook'
import { useAction, useApi, useSession, useTitle } from '../lib/state'
import { Checkbox, Segmented } from '../ui/controls'
import { Empty, ErrorNote, Icon, Loading, PlayerHead, useConfirm } from '../ui/kit'
import { EASE_OUT, Item, Reveal, Stagger, motion, press } from '../ui/motion'
import './Player.css'
import './Clans.css'

export const memberWord = (n) => plural(n, 'участник', 'участника', 'участников')
const clanWord = (n) => plural(n, 'клан', 'клана', 'кланов')
const regionWord = (n) => plural(n, 'регион', 'региона', 'регионов')
const playerLink = (nickname) => `/players/${encodeURIComponent(nickname)}`
const count = new Intl.NumberFormat('ru-RU')

export const JOIN_MODES = [
  ['open', 'Открытый'],
  ['request', 'По заявке'],
  ['invite', 'По приглашению'],
]
export const JOIN_BADGE = { open: ['Набор открыт', 'on'], request: ['По заявке', 'info'], invite: ['По приглашению', ''] }
export const ROLE_LABEL = { leader: 'Глава', officer: 'Офицер', member: 'Участник' }

/** Баннер идёт в CSS url(): пропускаем только безопасные адреса. */
export const safeImage = (url) => {
  const value = String(url || '')
  return value && !/["'()\\\s<>]/.test(value) && (/^https:\/\//i.test(value) || /^\/uploads\/[\w.-]+$/.test(value)) ? value : ''
}

export const accentStyle = (clan) => {
  const accent = /^#[0-9a-f]{6}$/i.test(clan?.accent || '') ? clan.accent : ''
  return accent ? { '--acc': accent, '--acc-ink': inkOn(accent) } : undefined
}

export const bannerProps = (clan) => {
  const image = clan?.bannerKind === 'image' ? safeImage(clan.bannerUrl) : ''
  return {
    className: `pp-b-${image ? 'image' : clan?.bannerKind && clan.bannerKind !== 'image' ? clan.bannerKind : 'blocks'}`,
    style: image ? { backgroundImage: `url("${image}")` } : undefined,
  }
}

/* ---------------------------------------------------------------------------
   Тег: цветная плашка на тёмной подложке, как строка из игры.
   Импортируют профиль и админка — поэтому никакого контекста внутри.
   ------------------------------------------------------------------------ */

export function ClanTag({ clan }) {
  const text = String(clan?.tag || clan?.label || '').trim()
  if (!text) return null
  return (
    <span className="clan-tag">
      <span className="mono clan-bracket">[</span>
      <span className="mono" style={clanStyle(clan)}>
        {text}
      </span>
      <span className="mono clan-bracket">]</span>
    </span>
  )
}

/** Знак клана: своя картинка, иначе тег цветом клана на плитке. */
export function ClanEmblem({ clan, size = 56 }) {
  const url = safeImage(clan?.emblemUrl)
  const tag = String(clan?.tag || '').trim()
  const hex = CLAN_COLORS.find((c) => c.id === (clan?.color || ''))?.hex || (String(clan?.color || '').startsWith('#') ? clan.color : '')
  const dark = hex && inkOn(hex) === '#ffffff'
  const glyphs = clanTagLength(tag)
  const ratio = glyphs <= 2 ? 0.4 : glyphs <= 3 ? 0.33 : glyphs <= 4 ? 0.26 : 0.2
  return (
    <span className={`cl-emblem${url ? ' has-img' : ''}${dark ? ' on-light' : ''}`} style={{ '--s': `${size}px` }} aria-hidden="true">
      {url ? (
        <img src={url} alt="" loading="lazy" />
      ) : (
        <span className="cl-emblem-tag" style={{ ...clanStyle(clan), fontSize: `calc(var(--s) * ${ratio})` }}>
          {tag}
        </span>
      )}
    </span>
  )
}

function JoinBadge({ mode }) {
  const [label, tone] = JOIN_BADGE[mode] || JOIN_BADGE.request
  return <span className={`badge ${tone}`}>{label}</span>
}

/* ---------------------------------------------------------------------------
   `/clans` — каталог
   ------------------------------------------------------------------------ */

const SORTS = [
  ['size', 'Крупные'],
  ['online', 'В игре'],
  ['new', 'Новые'],
  ['name', 'По названию'],
]

const sorters = {
  size: (a, b) => b.memberCount - a.memberCount || a.name.localeCompare(b.name, 'ru'),
  online: (a, b) => b.onlineCount - a.onlineCount || b.memberCount - a.memberCount || a.name.localeCompare(b.name, 'ru'),
  new: (a, b) => b.createdAt - a.createdAt,
  name: (a, b) => a.name.localeCompare(b.name, 'ru'),
}

export function ClanCard({ clan }) {
  const banner = bannerProps(clan)
  return (
    <motion.div {...press} className="cl-card-wrap">
      <Link className="cl-card" to={`/clans/${clan.id}`} style={accentStyle(clan)}>
        <span className={`cl-card-banner ${banner.className}`} style={banner.style} aria-hidden="true" />
        <span className="cl-card-emblem">
          <ClanEmblem clan={clan} size={64} />
        </span>
        <span className="cl-card-body">
          <span className="cl-card-title">
            <ClanTag clan={clan} />
            <b>{clan.name}</b>
          </span>
          <span className="cl-card-line">{clan.tagline || `Глава ${clan.leader}`}</span>
          <span className="cl-card-meta">
            <span>
              <b className="num">{clan.memberCount}</b> {memberWord(clan.memberCount)}
            </span>
            {clan.onlineCount ? (
              <span className="cl-online">
                <i className="dot on" aria-hidden="true" /> {clan.onlineCount} в игре
              </span>
            ) : null}
            {clan.regionCount ? (
              <span>
                <b className="num">{clan.regionCount}</b> {regionWord(clan.regionCount)}
              </span>
            ) : null}
          </span>
        </span>
        <span className="cl-card-foot">
          <JoinBadge mode={clan.joinMode} />
        </span>
      </Link>
    </motion.div>
  )
}

function Inbox({ me, onChanged }) {
  const [run, busy] = useAction()
  const invites = me?.invites || []
  const requests = me?.requests || []
  if (!invites.length && !requests.length) return null
  const act = async (fn, message) => {
    if (await run(fn, message)) onChanged()
  }
  return (
    <Reveal as="section" className="pp-block cl-inbox">
      <h2 className="pp-h">
        Приглашения и заявки <span className="num">{invites.length + requests.length}</span>
      </h2>
      <div className="rows">
        {invites.map((item) => (
          <div key={item.id} className="cl-inbox-row">
            <ClanTag clan={item} />
            <Link to={`/clans/${item.clanId}`} className="cl-inbox-name">
              {item.clanName}
            </Link>
            <span className="faint">зовёт {item.invitedBy}</span>
            <span className="clan-actions">
              <button type="button" className="btn go sm" disabled={busy} onClick={() => act(() => api.post(`/clans/invites/${api.enc(item.id)}/accept`), `Вы в клане ${item.clanName}`)}>
                Принять
              </button>
              <button type="button" className="btn quiet sm" disabled={busy} onClick={() => act(() => api.post(`/clans/invites/${api.enc(item.id)}/decline`), 'Приглашение отклонено')}>
                Отклонить
              </button>
            </span>
          </div>
        ))}
        {requests.map((item) => (
          <div key={item.id} className="cl-inbox-row">
            <ClanTag clan={item} />
            <Link to={`/clans/${item.clanId}`} className="cl-inbox-name">
              {item.clanName}
            </Link>
            <span className="faint">заявка отправлена</span>
            <span className="clan-actions">
              <button type="button" className="btn quiet sm" disabled={busy} onClick={() => act(() => api.del(`/clans/requests/${api.enc(item.id)}`), 'Заявка отозвана')}>
                Отозвать
              </button>
            </span>
          </div>
        ))}
      </div>
    </Reveal>
  )
}

export function ClansPage() {
  useTitle('Кланы')
  const session = useSession()
  const { user, isApproved } = session
  const { data, error } = useApi('/clans')
  const me = useApi(isApproved ? '/clans/me' : null, [isApproved])
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('size')
  const [accepting, setAccepting] = useState(false)

  const all = data?.clans || []
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return all
      .filter((clan) => !accepting || clan.joinMode !== 'invite')
      .filter((clan) => !needle || [clan.name, clan.tag, clan.leader].some((value) => String(value).toLowerCase().includes(needle)))
      .sort(sorters[sort])
  }, [all, query, sort, accepting])

  if (error) return <ErrorNote error={error} />
  if (!data) return <Loading />

  const mine = me.data?.clan
  const canCreate = Boolean(me.data?.canCreateClans) && !mine
  const filtered = Boolean(query.trim()) || accepting

  return (
    <div className="pp cl-dir">
      <header className="pagehead">
        <h1>Кланы</h1>
        <div className="row">
          {mine ? (
            <Link className="btn go" to={`/clans/${mine.id}`}>
              <ClanTag clan={mine} /> Мой клан
            </Link>
          ) : null}
          {canCreate ? (
            <Link className="btn go" to="/clans/new">
              <Icon name="plus" size={14} /> Создать клан
            </Link>
          ) : null}
          {!user ? (
            <Link className="btn" to="/login">
              Войти
            </Link>
          ) : null}
        </div>
      </header>

      {isApproved ? <Inbox me={me.data} onChanged={() => me.reload()} /> : null}

      {all.length ? (
        <div className="cl-toolbar">
          <label className="cl-search">
            <Icon name="search" size={15} />
            <input
              className="input"
              type="search"
              value={query}
              placeholder="Название, тег или глава"
              aria-label="Поиск по кланам"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <Segmented label="Сортировка" value={sort} onChange={setSort} items={SORTS} />
          <Checkbox checked={accepting} onChange={setAccepting} label="Принимают игроков" />
          <span className="cl-count faint mono">
            {shown.length} {clanWord(shown.length)}
          </span>
        </div>
      ) : null}

      {shown.length ? (
        <Stagger className="cl-grid" gap={0.04}>
          {shown.map((clan) => (
            <Item key={clan.id}>
              <ClanCard clan={clan} />
            </Item>
          ))}
        </Stagger>
      ) : (
        <div className="pp-block">
          <Empty title={filtered ? 'Ничего не нашлось' : 'Кланов пока нет'}>
            {filtered ? (
              <button type="button" className="btn sm" onClick={() => (setQuery(''), setAccepting(false))}>
                Сбросить поиск
              </button>
            ) : canCreate ? (
              <Link className="btn go sm" to="/clans/new">
                Создать первый
              </Link>
            ) : (
              'Первый появится здесь, как только его создадут.'
            )}
          </Empty>
        </div>
      )}
    </div>
  )
}

/* ---------------------------------------------------------------------------
   `/clans/:id` — публичная страница клана (id или тег)
   ------------------------------------------------------------------------ */

function Members({ members, leaderNick }) {
  return (
    <ul className="cl-members">
      {members.map((member) => (
        <li key={member.nickname} className={`cl-member is-${member.role}`}>
          <Link to={playerLink(member.nickname)} className="cl-member-link">
            <PlayerHead nickname={member.nickname} size={34} />
            <span className="cl-member-text">
              <b className="mono">{member.nickname}</b>
              <small className="faint">
                {member.online ? <><i className="dot on" aria-hidden="true" /> в игре</> : member.lastSeenAt ? `был ${ago(member.lastSeenAt)}` : 'не заходил'}
              </small>
            </span>
          </Link>
          <span className={`badge ${member.role === 'leader' ? 'warn' : member.role === 'officer' ? 'info' : ''}`}>{ROLE_LABEL[member.role] || 'Участник'}</span>
          <span className="cl-member-hours num faint">{member.playSeconds ? hours(member.playSeconds) : ''}</span>
          <span className="cl-member-date mono faint">с {new Date(member.joinedAt).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '')}</span>
        </li>
      ))}
    </ul>
  )
}

const MAP_KEY = { overworld: 'overworld', nether: 'nether' }

function centerOf(shape) {
  const xs = shape.map((p) => p.x)
  const zs = shape.map((p) => p.z)
  return { x: Math.round((Math.min(...xs) + Math.max(...xs)) / 2), z: Math.round((Math.min(...zs) + Math.max(...zs)) / 2) }
}

function niceStep(span) {
  const raw = span / 5
  const pow = 10 ** Math.floor(Math.log10(raw))
  const unit = raw / pow
  return pow * (unit < 1.5 ? 1 : unit < 3.5 ? 2 : unit < 7.5 ? 5 : 10)
}

/** Контуры всех регионов клана в одной плоскости: X вправо, Z вниз, как на карте. */
function TerritoryPlot({ regions, active, onActive }) {
  const points = regions.flatMap((r) => r.shape)
  if (!points.length) return null
  const minX = Math.min(...points.map((p) => p.x))
  const maxX = Math.max(...points.map((p) => p.x))
  const minZ = Math.min(...points.map((p) => p.z))
  const maxZ = Math.max(...points.map((p) => p.z))
  const bw = Math.max(maxX - minX, 32)
  const bh = Math.max(maxZ - minZ, 32)
  let w = bw * 1.28
  let h = bh * 1.28
  const target = 2.2
  if (w / h < target) w = h * target
  else h = w / target
  const x0 = (minX + maxX) / 2 - w / 2
  const z0 = (minZ + maxZ) / 2 - h / 2
  const step = niceStep(Math.max(w, h))
  const vlines = []
  for (let x = Math.ceil(x0 / step) * step; x <= x0 + w; x += step) vlines.push(x)
  const hlines = []
  for (let z = Math.ceil(z0 / step) * step; z <= z0 + h; z += step) hlines.push(z)
  return (
    <svg className="cl-plot" viewBox={`${x0} ${z0} ${w} ${h}`} role="img" aria-label="Контуры регионов клана" preserveAspectRatio="xMidYMid meet">
      {vlines.map((x) => (
        <line key={`x${x}`} x1={x} x2={x} y1={z0} y2={z0 + h} className="cl-plot-grid" vectorEffect="non-scaling-stroke" />
      ))}
      {hlines.map((z) => (
        <line key={`z${z}`} x1={x0} x2={x0 + w} y1={z} y2={z} className="cl-plot-grid" vectorEffect="non-scaling-stroke" />
      ))}
      {regions.map((region) => (
        <polygon
          key={region.id}
          points={region.shape.map((p) => `${p.x},${p.z}`).join(' ')}
          fill={region.color}
          fillOpacity={active === region.id ? 0.55 : 0.26}
          stroke={region.color}
          strokeWidth={active === region.id ? 3 : 2}
          vectorEffect="non-scaling-stroke"
          onMouseEnter={() => onActive(region.id)}
          onMouseLeave={() => onActive('')}
        >
          <title>{region.name}</title>
        </polygon>
      ))}
    </svg>
  )
}

function Territory({ clan, regions, mapPublicUrl, canClaim }) {
  const [active, setActive] = useState('')
  const base = mapLink(mapPublicUrl, { x: clan.baseX, y: clan.baseY, z: clan.baseZ, world: MAP_KEY[clan.baseWorld] || 'overworld' })
  const groups = ['overworld', 'nether', 'end'].map((id) => [id, regions.filter((r) => r.dimension === id)]).filter(([, list]) => list.length)
  return (
    <div className="cl-territory">
      {groups.map(([id, list]) => (
        <div key={id} className="cl-terr-group">
          {groups.length > 1 ? <h3 className="cl-sub">{list[0].dimensionLabel}</h3> : null}
          <TerritoryPlot regions={list} active={active} onActive={setActive} />
          <ul className="cl-regions">
            {list.map((region) => {
              const c = centerOf(region.shape)
              const href = MAP_KEY[region.dimension] ? mapLink(mapPublicUrl, { x: c.x, y: region.y, z: c.z, world: MAP_KEY[region.dimension] }) : ''
              return (
                <li key={region.id} className={active === region.id ? 'is-active' : ''} onMouseEnter={() => setActive(region.id)} onMouseLeave={() => setActive('')}>
                  <i className="cl-swatch" style={{ background: region.color }} aria-hidden="true" />
                  <span className="cl-region-text">
                    <b>{region.name}</b>
                    <small className="faint">
                      {region.kindLabel} · {Math.round(region.area).toLocaleString('ru-RU')} блоков · <Link to={playerLink(region.owner)}>{region.owner}</Link>
                    </small>
                  </span>
                  {href ? (
                    <a className="btn quiet sm" href={href} target="_blank" rel="noreferrer">
                      <Icon name="map" size={13} /> На карте
                    </a>
                  ) : null}
                </li>
              )
            })}
          </ul>
        </div>
      ))}
      {base ? (
        <a className="cl-base" href={base} target="_blank" rel="noreferrer">
          <Icon name="flag" size={15} />
          <span>
            <b>База</b>
            <small className="mono faint">
              {clan.baseX} {clan.baseY ?? ''} {clan.baseZ}
            </small>
          </span>
          <Icon name="external" size={13} />
        </a>
      ) : null}
      {!regions.length && !base ? (
        <Empty title="Территории нет">
          {canClaim ? (
            <Link className="btn sm" to="/map">
              Занять регион
            </Link>
          ) : (
            'Клан ещё не занял регионов.'
          )}
        </Empty>
      ) : null}
    </div>
  )
}

function Shots({ shots }) {
  return (
    <Stagger className="pp-shots" gap={0.05}>
      {shots.map((g) => (
        <Item key={g.id}>
          <motion.div {...press}>
            <Link className="shot" to="/about/gallery">
              <img src={g.imageUrl} alt={g.title || ''} loading="lazy" />
              <span className="shot-cap">
                <b>{g.title}</b>
                {g.author ? <span className="mono">{g.author}</span> : null}
              </span>
            </Link>
          </motion.div>
        </Item>
      ))}
    </Stagger>
  )
}

function RequestDialog({ clan, busy, onSend, onClose }) {
  const [message, setMessage] = useState('')
  useEffect(() => {
    const onKey = (event) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="backdrop" onClick={onClose}>
      <form
        className="dialog stack"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cl-req-title"
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault()
          onSend(message)
        }}
      >
        <h3 id="cl-req-title">Заявка в «{clan.name}»</h3>
        <div className="field">
          <label className="label" htmlFor="cl-req-text">
            Сообщение главе
          </label>
          <textarea id="cl-req-text" className="textarea" rows={4} maxLength={300} autoFocus value={message} onChange={(event) => setMessage(event.target.value)} />
        </div>
        <div className="row">
          <button type="button" className="btn" onClick={onClose}>
            Отмена
          </button>
          <button type="submit" className="btn go" disabled={busy}>
            Отправить заявку
          </button>
        </div>
      </form>
    </div>
  )
}

export function ClanPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const session = useSession()
  const { user, isApproved } = session
  const { data, error, reload } = useApi(`/clans/${api.enc(id)}`, [id])
  const me = useApi(isApproved ? '/clans/me' : null, [isApproved])
  const [run, busy] = useAction()
  const [confirm, dialog] = useConfirm()
  const [asking, setAsking] = useState(false)
  const clan = data?.clan
  useTitle(clan ? clan.name : 'Клан')

  if (error) return <ErrorNote error={error} />
  if (!clan) return <Loading />

  const { stats, regions = [], shots = [], mapPublicUrl } = data
  const shownShots = visibleShots(normalizeClanLook(clan.look), shots)
  const members = clan.members || []
  const mineClan = me.data?.clan
  const isMember = Boolean(mineClan && mineClan.id === clan.id)
  const role = isMember ? mineClan.role : ''
  const invite = me.data?.invites?.find((item) => item.clanId === clan.id)
  const request = me.data?.requests?.find((item) => item.clanId === clan.id)
  const pending = role === 'leader' || role === 'officer' ? mineClan.requests.length : 0
  const banner = bannerProps(clan)
  const [modeLabel, modeTone] = JOIN_BADGE[clan.joinMode] || JOIN_BADGE.request
  const online = stats.online

  const changed = async () => {
    await Promise.all([reload(), me.reload(), session.refresh()])
  }
  const act = async (fn, message) => {
    const result = await run(fn, message)
    if (result) await changed()
    return result
  }
  const leave = async () => {
    if (!(await confirm('Выйти из клана?', `Вы покинете «${clan.name}». Вернуться можно по приглашению или заявке.`, 'Выйти'))) return
    await act(() => api.post('/clans/leave'), 'Вы вышли из клана')
  }

  const actions = []
  if (role === 'leader') {
    actions.push(
      <motion.span key="edit" {...press} className="press-wrap">
        <Link className="btn pp-btn" to={`/clans/${clan.id}/edit`}>
          <Icon name="edit" size={14} /> Редактировать
        </Link>
      </motion.span>,
    )
  } else if (role === 'officer') {
    actions.push(
      <motion.span key="manage" {...press} className="press-wrap">
        <Link className="btn pp-btn" to={`/clans/${clan.id}/edit`}>
          <Icon name="shield" size={14} /> Управление{pending ? <span className="count">{pending}</span> : null}
        </Link>
      </motion.span>,
    )
  }
  if (isMember) {
    actions.push(
      <motion.span key="chat" {...press} className="press-wrap">
        <Link className="btn pp-btn" to="/messages?tab=clan">
          <Icon name="chat" size={14} /> Чат
        </Link>
      </motion.span>,
    )
  }
  if (isMember && role !== 'leader') {
    actions.push(
      <button key="leave" type="button" className="btn danger" disabled={busy} onClick={leave}>
        Выйти из клана
      </button>,
    )
  }
  if (!isMember && isApproved && me.data && !mineClan) {
    if (invite) {
      actions.push(
        <button key="accept" type="button" className="btn pp-btn" disabled={busy} onClick={() => act(() => api.post(`/clans/invites/${api.enc(invite.id)}/accept`), `Вы в клане ${clan.name}`)}>
          Принять приглашение
        </button>,
        <button key="decline" type="button" className="btn quiet" disabled={busy} onClick={() => act(() => api.post(`/clans/invites/${api.enc(invite.id)}/decline`), 'Приглашение отклонено')}>
          Отклонить
        </button>,
      )
    } else if (request) {
      actions.push(
        <span key="sent" className="badge info">
          Заявка отправлена
        </span>,
        <button key="withdraw" type="button" className="btn quiet" disabled={busy} onClick={() => act(() => api.del(`/clans/requests/${api.enc(request.id)}`), 'Заявка отозвана')}>
          Отозвать
        </button>,
      )
    } else if (clan.joinMode === 'open') {
      actions.push(
        <button key="join" type="button" className="btn pp-btn" disabled={busy} onClick={() => act(() => api.post('/clans/join', { clan: clan.id }), `Вы в клане ${clan.name}`)}>
          Вступить
        </button>,
      )
    } else if (clan.joinMode === 'request') {
      actions.push(
        <button key="ask" type="button" className="btn pp-btn" disabled={busy} onClick={() => setAsking(true)}>
          Подать заявку
        </button>,
      )
    } else {
      actions.push(
        <span key="closed" className="badge">
          Только по приглашению
        </span>,
      )
    }
  }
  if (!user) {
    actions.push(
      <Link key="login" className="btn pp-btn" to="/login">
        Войти, чтобы вступить
      </Link>,
    )
  }

  const about = (
    <Reveal as="section" className="pp-block pp-about">
      <h2 className="pp-h">О клане</h2>
      {clan.manifesto ? <div className="prose pp-bio" dangerouslySetInnerHTML={{ __html: renderMarkdown(clan.manifesto) }} /> : null}
      <dl className="cl-facts">
        <div>
          <dt>Глава</dt>
          <dd>
            <Link to={playerLink(clan.leader)}>{clan.leader}</Link>
          </dd>
        </div>
        <div>
          <dt>Вступление</dt>
          <dd>{modeLabel}</dd>
        </div>
        <div>
          <dt>Создан</dt>
          <dd><LocalDate value={clan.createdAt} /></dd>
        </div>
        <div>
          <dt>Тег в игре</dt>
          <dd>
            <ClanTag clan={clan} />
          </dd>
        </div>
      </dl>
    </Reveal>
  )

  return (
    <div className="pp cl pp-split pp-v-glow" style={accentStyle(clan)}>
      {dialog}
      {asking ? (
        <RequestDialog
          clan={clan}
          busy={busy}
          onClose={() => setAsking(false)}
          onSend={async (message) => {
            if (await act(() => api.post('/clans/join', { clan: clan.id, message }), 'Заявка отправлена')) setAsking(false)
          }}
        />
      ) : null}

      <section className="pp-hero" aria-labelledby="cl-name">
        <motion.div
          className={`pp-banner ${banner.className}`}
          style={banner.style}
          initial={{ opacity: 0, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.7, ease: EASE_OUT }}
          aria-hidden="true"
        />
        <div className="pp-id">
          <motion.span
            className="pp-portrait cl-portrait"
            initial={{ opacity: 0, y: 16, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.45, ease: EASE_OUT, delay: 0.1 }}
          >
            <ClanEmblem clan={clan} size={112} />
          </motion.span>
          <motion.div className="pp-ident" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE_OUT, delay: 0.16 }}>
            <span className="player-state">
              <span className={`dot ${online ? 'on' : ''}`} aria-hidden="true" />
              {online ? `${online} в игре` : 'никого в игре'}
              <span className={`badge ${modeTone}`}>{modeLabel}</span>
            </span>
            <h1 className="pp-name" id="cl-name">
              {clan.name}
            </h1>
            <div className="pp-badges">
              <span className="pp-badge">
                <ClanTag clan={clan} />
              </span>
              <span className="pp-badge">
                {members.length} {memberWord(members.length)}
              </span>
            </div>
            {clan.tagline ? <p className="pp-tagline">{clan.tagline}</p> : null}
          </motion.div>
          {actions.length ? (
            <motion.div className="pp-actions" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, delay: 0.24 }}>
              {actions}
            </motion.div>
          ) : null}
        </div>
      </section>

      <div className="pp-grid">
        <div className="pp-main">
          <Reveal as="section" className="pp-block">
            <h2 className="pp-h">
              Состав <span className="num">{members.length}</span>
            </h2>
            <Members members={members} leaderNick={clan.leader} />
          </Reveal>

          <Reveal as="section" className="pp-block">
            <h2 className="pp-h">
              Территория {regions.length ? <span className="num">{regions.length}</span> : null}
              {isMember ? (
                <Link className="cl-h-link" to="/map">
                  Занять регион
                </Link>
              ) : null}
            </h2>
            <Territory clan={clan} regions={regions} mapPublicUrl={mapPublicUrl} canClaim={isMember} />
          </Reveal>

          {shownShots.length ? (
            <Reveal as="section" className="pp-block">
              <h2 className="pp-h">
                Снимки <span className="num">{shownShots.length}</span>
              </h2>
              <Shots shots={shownShots} />
            </Reveal>
          ) : null}
        </div>
        <aside className="pp-side">{about}</aside>
      </div>
    </div>
  )
}
