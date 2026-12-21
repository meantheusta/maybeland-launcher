import { useEffect, useId, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { ago, dimension, fmtDate, hours, plural } from '../lib/format'
import { renderMarkdown } from '../lib/markdown'
import { inkOn, normalizeLook } from '../lib/profileLook'
import { onLive, useApi, useSession, useTitle, useToast } from '../lib/state'
import { Empty, ErrorNote, Icon, Loading, PlayerHead } from '../ui/kit'
import { Counter, EASE_OUT, Item, Reveal, Stagger, motion, press } from '../ui/motion'
import { RegionShape } from '../regions/Shape'
import { ClanTag } from './Clans'
import './Player.css'

const count = new Intl.NumberFormat('ru-RU')

/** Шесть характеристик игрока — плашки, как подписи под предметом. */
export function Ledger({ stats }) {
  if (!stats) {
    return <Empty title="Нет данных">Статистика появится после первого захода в игру</Empty>
  }

  const rows = [
    ['Наиграно', hours(stats.totalPlayTimeSeconds)],
    ['Заходов на сервер', count.format(stats.joinCount || 0)],
    ['Сообщений в чате', count.format(stats.chatMessagesSent || 0)],
    ['Сломано блоков', count.format(stats.blocksBroken || 0)],
    ['Где сейчас', stats.online ? dimension(stats.dimensionId) : '—'],
    ['Последний раз в игре', stats.online ? 'сейчас' : ago(stats.lastSeenAt)],
  ]

  return (
    <dl className="player-stats">
      {rows.map(([label, value]) => (
        <div key={label} className="player-stat">
          <dt className="label">{label}</dt>
          <dd className="player-stat-value pixel num">{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}


/* ---- публичный профиль: акцент игрока красит баннер, рамки, кнопки, плитки -- */

function Tiles({ stats }) {
  if (!stats) return null
  const tiles = [
    stats.totalPlayTimeSeconds ? { k: 'time', label: 'наиграно', value: stats.totalPlayTimeSeconds / 3600, format: (n) => (n < 10 ? (Math.round(n * 10) / 10).toLocaleString('ru-RU') : Math.round(n).toLocaleString('ru-RU')), tail: 'ч' } : null,
    { k: 'joins', label: 'заходов', value: stats.joinCount || 0 },
    { k: 'chat', label: 'сообщений', value: stats.chatMessagesSent || 0 },
    { k: 'blocks', label: 'сломано блоков', value: stats.blocksBroken || 0 },
    stats.online ? { k: 'where', label: 'где сейчас', text: dimension(stats.dimensionId) } : stats.lastSeenAt ? { k: 'seen', label: 'был в игре', text: ago(stats.lastSeenAt) } : null,
  ].filter(Boolean)
  return (
    <Stagger as="dl" className="pp-tiles" gap={0.05}>
      {tiles.map((t) => (
        <Item key={t.k} className="pp-tile">
          <dt>{t.label}</dt>
          <dd>
            {t.text ? <span className="pp-tile-text">{t.text}</span> : <Counter value={t.value} format={t.format} />}
            {t.tail ? <small>{t.tail}</small> : null}
          </dd>
        </Item>
      ))}
    </Stagger>
  )
}

function Achievements({ data }) {
  if (!data) return null
  return (
    <div className="pp-adv">
      <p className="pp-adv-total">
        <Counter value={data.done} />
        <span>/ {data.total}</span>
      </p>
      <Stagger as="ul" className="pp-adv-cats" gap={0.05}>
        {data.categories.map((c) => (
          <Item as="li" key={c.key}>
            <span className="pp-adv-name">{c.label}</span>
            <span className="pp-adv-bar">
              <motion.i
                initial={{ scaleX: 0 }}
                whileInView={{ scaleX: c.total ? c.done / c.total : 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8, ease: EASE_OUT, delay: 0.1 }}
              />
            </span>
            <span className="pp-adv-num num">
              {c.done}/{c.total}
            </span>
          </Item>
        ))}
      </Stagger>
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
                {g.seasonTitle ? <span className="mono">{g.seasonTitle}</span> : null}
              </span>
            </Link>
          </motion.div>
        </Item>
      ))}
    </Stagger>
  )
}

function Builds({ regions }) {
  return (
    <div className="rows pp-builds">
      {regions.map((region) => (
        <article key={region.id} className="player-region">
          <RegionShape shape={region.shape} color={region.color} className="player-region-svg" />
          <div className="player-region-text">
            <b>{region.name}</b>
            <p className="dim player-region-meta">
              {region.kindLabel} · {region.dimensionLabel}
              {region.clanTag ? ` · [${region.clanTag}]` : ''} · {Math.round(region.area).toLocaleString('ru-RU')} блоков
            </p>
          </div>
        </article>
      ))}
    </div>
  )
}

function ClanCard({ clan, nickname }) {
  return (
    <motion.div {...press}>
      <Link className="pp-clan" to={`/clans/${clan.id}`}>
        <ClanTag clan={clan} />
        <b>{clan.name}</b>
        <span className="dim">{clan.leader?.toLowerCase() === nickname.toLowerCase() ? 'глава' : 'участник'}</span>
        <Icon name="arrow" size={13} />
      </Link>
    </motion.div>
  )
}

const FRIEND_LABEL = { none: 'В друзья', outgoing: 'Заявка отправлена', incoming: 'Принять в друзья', friends: 'В друзьях' }

function FriendButton({ nickname }) {
  const toast = useToast()
  const [status, setStatus] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let live = true
    const load = () => api.get(`/friends/${api.enc(nickname)}`).then((res) => live && setStatus(res.status)).catch(() => live && setStatus('hidden'))
    load()
    const off = onLive((event) => event === 'friends' && load())
    return () => {
      live = false
      off()
    }
  }, [nickname])
  if (!status || status === 'hidden' || status === 'self') return null
  const act = async () => {
    setBusy(true)
    try {
      const res = status === 'none' || status === 'incoming' ? await api.post(`/friends/${api.enc(nickname)}`) : await api.del(`/friends/${api.enc(nickname)}`)
      setStatus(res.status)
    } catch (error) {
      toast.error(error)
    } finally {
      setBusy(false)
    }
  }
  const on = status === 'friends' || status === 'outgoing'
  return (
    <motion.span {...press} className="press-wrap">
      <button
        type="button"
        className={`btn pp-btn${status === 'incoming' ? ' go' : ''}${on ? ' is-friend' : ''}`}
        onClick={act}
        disabled={busy}
        title={status === 'friends' ? 'Удалить из друзей' : status === 'outgoing' ? 'Отменить заявку' : undefined}
      >
        <Icon name={on ? 'check' : 'plus'} size={14} /> <span>{FRIEND_LABEL[status]}</span>
      </button>
    </motion.span>
  )
}

const BLOCK_TITLE = { stats: 'Статистика', achievements: 'Достижения', shots: 'Любимые снимки', builds: 'Постройки', clan: 'Клан' }

/** Админ: войти от лица игрока — править его профиль и читать его сообщения. */
export function PlayerPage() {
  const { nickname } = useParams()
  const { user, isApproved } = useSession()
  const { data, error } = useApi(`/players/${api.enc(nickname)}`, [nickname])
  const titleId = useId()
  useTitle(nickname)

  const look = useMemo(() => normalizeLook(data?.profile?.look), [data?.profile?.look])

  if (error) return <ErrorNote error={error} />
  if (!data) return <Loading />

  const { profile, stats, clan, access, regions = [], advancements, shots: allShots = [], tag } = data
  const isMe = user?.nickname?.toLowerCase() === data.nickname.toLowerCase()
  const online = Boolean(stats?.online)
  const accent = /^#[0-9a-f]{6}$/i.test(profile?.accent || '') ? profile.accent : ''
  const canWrite = !isMe && isApproved
  const canManage = false

  // Один тег — тот, что игрок выбрал в «Моих тегах».
  const shownTag = tag?.kind === 'clan' ? (clan?.tag ? clan : null) : tag?.kind === 'custom' ? tag : null

  const favourite = look.shots.map((id) => allShots.find((s) => s.id === id)).filter(Boolean)
  const shots = (favourite.length ? favourite : allShots).slice(0, 6)

  const blocks = {
    stats: stats ? <Tiles stats={stats} /> : null,
    achievements: advancements ? <Achievements data={advancements} /> : null,
    shots: shots.length ? <Shots shots={shots} /> : null,
    builds: regions.length ? <Builds regions={regions} /> : null,
    clan: clan ? <ClanCard clan={clan} nickname={data.nickname} /> : null,
  }
  const shown = look.blocks.filter((id) => !look.hidden.includes(id) && blocks[id])
  const count = { shots: shots.length, builds: regions.length }

  const style = accent ? { '--acc': accent, '--acc-ink': inkOn(accent) } : undefined
  const bannerStyle = look.banner === 'image' && look.bannerUrl ? { backgroundImage: `url("${look.bannerUrl}")` } : undefined

  const bio = profile?.bio ? (
    look.bioMarkdown ? (
      <div className="prose pp-bio" dangerouslySetInnerHTML={{ __html: renderMarkdown(profile.bio) }} />
    ) : (
      <p className="pp-bio player-bio">{profile.bio}</p>
    )
  ) : null

  const about = bio || access || stats?.lastLoginAt ? (
    <Reveal as="section" className="pp-block pp-about">
      <h2 className="pp-h">О себе</h2>
      {bio}
      {access ? (
        <div className="row" style={{ gap: 6 }}>
          <span className={access.whitelisted ? 'badge on' : 'badge'}>{access.whitelisted ? 'в вайтлисте' : 'не в вайтлисте'}</span>
          {access.banned ? (
            <>
              <span className="badge stop">забанен</span>
              {access.ban?.reason ? <span className="hint stop">{access.ban.reason}</span> : null}
            </>
          ) : null}
        </div>
      ) : null}
      {stats?.lastLoginAt ? <p className="mono faint player-login">Последний вход: {fmtDate(stats.lastLoginAt)}</p> : null}
    </Reveal>
  ) : null

  const blockNodes = shown.map((id) => (
    <Reveal as="section" key={id} className={`pp-block pp-block-${id}`}>
      <h2 className="pp-h">
        {BLOCK_TITLE[id]}
        {count[id] ? <span className="num">{count[id]}</span> : null}
      </h2>
      {blocks[id]}
    </Reveal>
  ))

  return (
    <div className={`pp pp-${look.layout} pp-v-${look.variant}${accent ? ' has-acc' : ''}`} style={style}>
      <section className="pp-hero" aria-labelledby={titleId}>
        <motion.div
          className={`pp-banner pp-b-${look.banner}`}
          style={bannerStyle}
          initial={{ opacity: 0, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.7, ease: EASE_OUT }}
          aria-hidden="true"
        />
        <div className="pp-id">
          <motion.span
            className="pp-portrait"
            initial={{ opacity: 0, y: 16, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.45, ease: EASE_OUT, delay: 0.1 }}
          >
            <PlayerHead nickname={data.nickname} size={112} />
          </motion.span>
          <motion.div className="pp-ident" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE_OUT, delay: 0.16 }}>
            <span className="player-state">
              <span className={`dot ${online ? 'on' : ''}`} aria-hidden="true" />
              {online ? 'сейчас в игре' : 'не в игре'}
            </span>
            <h1 className="pp-name" id={titleId}>
              {data.nickname}
            </h1>
            {shownTag ? (
              <div className="pp-badges">
                <span className="pp-badge">
                  <ClanTag clan={shownTag} />
                </span>
              </div>
            ) : null}
            {profile?.tagline ? <p className="pp-tagline">{profile.tagline}</p> : null}
          </motion.div>
          {isMe || canWrite || canManage ? (
            <motion.div className="pp-actions" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, delay: 0.24 }}>
              {isMe ? (
                <motion.span {...press} className="press-wrap">
                  <Link className="btn pp-btn" to="/profile">
                    <Icon name="edit" size={14} /> Редактировать
                  </Link>
                </motion.span>
              ) : null}
              {canWrite ? (
                <motion.span {...press} className="press-wrap">
                  <Link className="btn pp-btn" to={`/messages/${encodeURIComponent(data.nickname)}`}>
                    Написать <Icon name="send" size={14} />
                  </Link>
                </motion.span>
              ) : null}
              {canWrite ? <FriendButton nickname={data.nickname} /> : null}
              {canManage ? (
                <motion.span {...press} className="press-wrap">
                  
                </motion.span>
              ) : null}
            </motion.div>
          ) : null}
        </div>
      </section>

      {look.layout === 'split' && about ? (
        <div className="pp-grid">
          <div className="pp-main">{blockNodes}</div>
          <aside className="pp-side">{about}</aside>
        </div>
      ) : (
        <div className="pp-flow">
          {about}
          {blockNodes}
        </div>
      )}
      {!shown.length && !about ? <Empty title="Пусто">Игрок ещё ничего не показал.</Empty> : null}
    </div>
  )
}
