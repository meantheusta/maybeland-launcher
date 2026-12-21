import { LocalDate } from '../ui/LocalDate'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { ago, dimension, fmtTime, fmtStamp, plural } from '../lib/format'
import { renderRich, richPlain } from '../lib/rich.js'
import { useApi, useInterval, useLive, useSession, useTitle, useToast } from '../lib/state'
import { useMedia } from '../lib/useMedia'
import { ClanTag } from './Clans'
import { CIcon } from '../chat/icons'
import { Letters } from './Apply'
import { ChatLines } from '../chat/Lines'
import { presenceLabel, useFriends } from './Messages'
import '../chat/chat.css'
import { APPLICATION_STATUS, Composer, CopyAddress, DiscordLink, Empty, ErrorNote, Head, Icon, Loading, Stamp, Tip } from '../ui/kit'
import { Counter, EASE_OUT, Item, Reveal, Stagger, motion, press } from '../ui/motion'
import { Gate, gateCaption } from '../ui/Gate'
import './Home.css'

function GhostCensus() {
  return (
    <div className="census">
      {[64, 88, 72, 96, 58, 80].map((w, i) => (
        <span key={i} className="census-item ghost-chip">
          <span className="ghost-head" />
          <span className="ghost-bar" style={{ width: w }} />
        </span>
      ))}
    </div>
  )
}

function GhostChat() {
  return (
    <div className="chat-well ghost-chat">
      {[78, 52, 90, 64, 70].map((w, i) => (
        <span key={i} className="ghost-line">
          <span className="ghost-head" />
          <span className="ghost-bar" style={{ width: `${w}%` }} />
        </span>
      ))}
    </div>
  )
}

/* ---- сетка игроков в слотах --------------------------------------------- */

function Census({ players, loading }) {
  if (loading) return <Loading />
  const list = players || []
  if (!list.length) return <Empty title="Никого нет" />

  return (
    <Stagger className="census" gap={0.03}>
      {list.map((p) => (
        <Item key={p.nickname}>
          <Tip text={`${dimension(p.dimensionId)}${p.ping ? ` · ${p.ping} мс` : ''}`}>
            <motion.div {...press}>
              <Link className="census-item" to={`/players/${encodeURIComponent(p.nickname)}`}>
                <Head nickname={p.nickname} skin={p.skinTextureUrl} size={28} />
                <span className="mono">{p.nickname}</span>
              </Link>
            </motion.div>
          </Tip>
        </Item>
      ))}
    </Stagger>
  )
}

/* ---- лента новостей ----------------------------------------------------- */

function Chronicle({ news }) {
  const [open, setOpen] = useState(null)
  if (!news?.length) return <Empty title="Новостей пока нет" />

  return (
    <div className="chron">
      {news.map((entry) => {
        const expanded = open === entry.id
        const plain = richPlain(entry.body)
        const long = plain.length > 240
        return (
          <article key={entry.id} className="chron-item">
            <time dateTime={new Date(entry.createdAt).toISOString()}>
              <b className="num"><LocalDate format="dayOf" value={entry.createdAt} /></b>
              <span><LocalDate format="monthOf" value={entry.createdAt} /></span>
              <span className="num"><LocalDate format="year" value={entry.createdAt} /></span>
            </time>
            <div className="chron-body">
              <h3><Link to={`/news/${entry.id}`}>{entry.title}</Link></h3>
              <div className={long && !expanded ? 'dim prose clamp3' : 'dim prose'} dangerouslySetInnerHTML={{ __html: renderRich(entry.body) }} />
              <div className="row chron-meta">
                {long ? (
                  <button type="button" className="linkish" onClick={() => setOpen(expanded ? null : entry.id)}>
                    {expanded ? 'Свернуть' : 'Читать полностью'}
                  </button>
                ) : null}
                <span className="mono faint">{entry.author}</span>
              </div>
            </div>
          </article>
        )
      })}
    </div>
  )
}

/* ---- страница ----------------------------------------------------------- */



/* ---- витрина: снимок мира во всю ширину ---------------------------------- */

function useSlide(count, delay = 8000) {
  const [index, setIndex] = useState(0)
  useEffect(() => {
    if (count < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    const t = setInterval(() => setIndex((i) => (i + 1) % count), delay)
    return () => clearInterval(t)
  }, [count, delay])
  return count ? index % count : 0
}

function Backdrop({ slides, index }) {
  return (
    <div className="hero-media" aria-hidden="true">
      {slides.map((s, i) => (
        <motion.img
          key={s.id}
          src={s.imageUrl}
          alt=""
          loading={i === 0 ? 'eager' : 'lazy'}
          fetchpriority={i === 0 ? 'high' : undefined}
          initial={false}
          animate={i === index ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 1.06 }}
          transition={{ opacity: { duration: 0.9, ease: 'linear' }, scale: { duration: 9, ease: 'linear' } }}
        />
      ))}
      <span className="hero-shade" />
    </div>
  )
}

function ShotCredit({ slide }) {
  if (!slide) return null
  return (
    <Link className="hero-credit" to="/about/gallery">
      <b>{slide.title}</b>
      {slide.author ? <span className="mono">{slide.author}</span> : null}
    </Link>
  )
}

/* ---- живая полоса: числа с сервера --------------------------------------- */

function uptimeOf(samples) {
  if (!samples?.length) return null
  const on = samples.filter((s) => s.online).length
  return Math.round((on / samples.length) * 1000) / 10
}

const pct = (n) => `${(Math.round(n * 10) / 10).toLocaleString('ru-RU')}%`
const tps = (n) => (Math.round(n * 10) / 10).toLocaleString('ru-RU')

function LiveStrip({ overview, online, uptime, closed, caption }) {
  const server = overview?.server
  const count = server?.onlineCount ?? 0
  const live = closed
    ? [
        { key: 'on', label: 'в игре', value: 0, tail: server?.maxPlayers ? `/${server.maxPlayers}` : '', dot: 'wait' },
        { key: 'up', label: 'онлайн за сутки', text: '—' },
        { key: 'tps', label: 'TPS', text: '—' },
      ]
    : [
        online === false
          ? { key: 'on', label: 'сервер', text: 'офлайн', dot: 'off' }
          : { key: 'on', label: 'в игре', value: count, tail: server?.maxPlayers ? `/${server.maxPlayers}` : '', dot: online ? 'on' : 'wait' },
        uptime != null ? { key: 'up', label: 'онлайн за сутки', value: uptime, format: pct } : null,
        online && server?.tps != null ? { key: 'tps', label: 'TPS', value: server.tps, format: tps } : null,
      ].filter(Boolean)
  const version = server?.version ? { key: 'ver', label: 'версия', text: `Java ${server.version}` } : null

  const body = (c) => (
    <>
      <span className="live-value">
        {c.dot ? <span className={`dot ${c.dot}`} /> : null}
        {c.text ? <span className="num">{c.text}</span> : c.value == null ? <span className="num">—</span> : <Counter value={c.value} format={c.format} />}
        {c.tail ? <span className="num faint">{c.tail}</span> : null}
      </span>
      <span className="live-label">{c.label}</span>
    </>
  )
  const cell = (c) => (
    <Item key={c.key} className="live-cell">
      {body(c)}
    </Item>
  )

  if (closed) {
    return (
      <Stagger className="live-strip is-gated" id="status" gap={0.06}>
        <Item className="live-gate">
          <Gate closed className="gate-strip" caption={caption}>
            <div className="live-gate-cells">{live.map((c) => <div key={c.key} className="live-cell">{body(c)}</div>)}</div>
          </Gate>
        </Item>
        {version ? cell(version) : null}
      </Stagger>
    )
  }

  return (
    <Stagger className="live-strip" id="status" gap={0.06}>
      {[...live, version].filter(Boolean).map(cell)}
    </Stagger>
  )
}

/* ---- заголовок секции: слово и число, как на minecraft.net --------------- */

function SectionHead({ title, count, to, more, note }) {
  return (
    <header className="sec-head">
      <h2>{title}</h2>
      {count != null ? <span className="sec-count num">{count}</span> : null}
      {note || null}
      {to ? (
        <Link className="sec-more" to={to}>
          {more} <Icon name="arrow" size={13} />
        </Link>
      ) : null}
    </header>
  )
}

function Shots({ gallery }) {
  if (!gallery?.length) return null
  return (
    <Reveal as="section" className="home-sec">
      <SectionHead title="Снимки" count={gallery.length} to="/about/gallery" more="Галерея" />
      <Stagger className="shot-row">
        {gallery.map((g) => (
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
    </Reveal>
  )
}

function Threads({ threads }) {
  if (!threads?.length) return null
  return (
    <Reveal as="section" className="home-sec">
      <SectionHead title="Форум" to="/forum" more="Все темы" />
      {threads?.length ? (
        <div className="line-list">
          {threads.map((t) => (
            <Link key={t.id} to={`/forum/${t.id}`} className="line-item">
              <Head nickname={t.author} size={28} />
              <span className="line-main">
                <b>{t.title}</b>
                {t.excerpt ? <span className="dim">{t.excerpt}</span> : null}
              </span>
              <span className="line-meta mono">
                {t.comments} {plural(t.comments, 'ответ', 'ответа', 'ответов')}
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <Empty title="Закреплённых тем нет" />
      )}
    </Reveal>
  )
}

function OnlineNow({ online, players, count, closed, caption, note }) {
  if (closed) {
    return (
      <Reveal as="section" className="home-sec">
        <SectionHead title="В игре" to="/players" more="Все игроки" />
        <Gate closed className="gate-block" caption={caption}>
          <GhostCensus />
        </Gate>
      </Reveal>
    )
  }
  return (
    <Reveal as="section" className="home-sec">
      <SectionHead title="В игре" count={online === false ? null : count} to="/players" more="Все игроки" note={note} />
      {online === false ? <Empty title="Сервер офлайн" /> : <Census players={players} loading={!players} />}
    </Reveal>
  )
}

function LiveChat({ chat, online, closed, caption, limit = 8 }) {
  if (closed) {
    return (
      <Reveal as="section" className="home-sec">
        <SectionHead title="Чат" to="/chat" more="Открыть" />
        <Gate closed className="gate-block" caption={caption}>
          <GhostChat />
        </Gate>
      </Reveal>
    )
  }
  if (online === false) return null
  return (
    <Reveal as="section" className="home-sec">
      <SectionHead title="Чат" to="/chat" more="Открыть" />
      <div className="chat-well">
        <ChatLines messages={chat} limit={limit} />
      </div>
    </Reveal>
  )
}

function VoiceDialog({ voice, onClose }) {
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={`Войс «${voice.name}»`} onClick={(e) => e.stopPropagation()}>
        <h3>Войс «{voice.name}»</h3>
        <p className="dim" style={{ fontSize: '0.9rem' }}>
          В игре откройте меню групп Simple Voice Chat (по умолчанию клавиша G), выберите «{voice.name}» и нажмите «Войти».
        </p>
        <div className="row">
          <button type="button" className="btn" autoFocus onClick={onClose}>Понятно</button>
        </div>
      </div>
    </div>
  )
}

function VoiceTag({ voice, onOpen }) {
  const label = `в войсе «${voice.name}»`
  if (voice.joined) return <span>{label}</span>
  return (
    <button
      type="button"
      className="voice-tag"
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onOpen(voice)
      }}
    >
      {label}
    </button>
  )
}

function FriendsOnline() {
  const { data } = useFriends()
  const [voice, setVoice] = useState(null)
  if (!data) return null
  const online = data.friends.filter((f) => f.game || f.site)
  const incoming = data.incoming.length
  if (!online.length) return null
  return (
    <Reveal as="section" className="home-sec">
      <SectionHead title="Друзья в сети" count={online.length || null} to="/messages/friends" more={incoming ? `Заявки · ${incoming}` : 'Все друзья'} />
      {online.length ? (
        <div className="line-list">
          {online.map((f) => (
            <Link key={f.nickname} to={`/messages/${encodeURIComponent(f.nickname)}`} className="line-item">
              <Head nickname={f.nickname} size={28} />
              <span className="line-main">
                <b>{f.nickname}</b>
                <span className="dim">
                  {presenceLabel(f)}
                  {f.voice ? (
                    <>
                      {' · '}
                      <VoiceTag voice={f.voice} onOpen={setVoice} />
                    </>
                  ) : null}
                </span>
              </span>
              <span className="line-meta">
                <Icon name="chat" size={14} />
              </span>
            </Link>
          ))}
        </div>
      ) : (
        null
      )}
      {voice ? <VoiceDialog voice={voice} onClose={() => setVoice(null)} /> : null}
    </Reveal>
  )
}

/* ---- гость ---------------------------------------------------------------- */

function GuestHome({ data, live, session }) {
  const closed = (live.open ?? data.open) === false
  const caption = gateCaption(closed ? (live.opensAt ?? data.opensAt) : null)
  const overview = live.overview ?? data.overview
  const online = live.online
  const chat = live.chat.length ? live.chat : data.chat || []
  const players = overview?.onlinePlayers || (online === false ? [] : null)
  const count = overview?.server?.onlineCount ?? 0
  const slides = data.gallery || []
  const index = useSlide(slides.length)
  const uptime = useMemo(() => uptimeOf(data.uptime), [data.uptime])
  const version = overview?.server?.version

  return (
    <div className="home">
      <section className={slides.length ? 'hero bleed' : 'hero bleed hero-bare'}>
        {slides.length ? <Backdrop slides={slides} index={index} /> : null}
        <div className="wrap hero-inner">
          <motion.div
            className="hero-panel notch"
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EASE_OUT, delay: 0.1 }}
          >
            <p className="hero-facts mono">
              {version ? `Java ${version}` : 'Java'} · SMP · вход по заявке
            </p>
            <h1 className="hero-title">MaybeLand</h1>
            <div className="hero-actions">
              <motion.span {...press} className="press-wrap">
                <Link className="btn go lg" to="/apply">
                  Подать заявку <Icon name="arrow" size={15} />
                </Link>
              </motion.span>
              <motion.span {...press} className="press-wrap">
                <Link className="btn lg" to="/map">
                  <Icon name="map" size={15} /> Карта мира
                </Link>
              </motion.span>
            </div>
            <div className="hero-ip">
              <CopyAddress address={session.serverAddress} />
              <DiscordLink url={session.discordUrl} />
            </div>
          </motion.div>
          <ShotCredit slide={slides[index]} />
        </div>
      </section>

      <LiveStrip overview={overview} online={online} uptime={uptime} closed={closed} caption={caption} />

      <div className="home-grid">
        <OnlineNow online={online} players={players} count={count} closed={closed} caption={caption} />
        <LiveChat chat={chat} online={online} closed={false} caption={caption} />
      </div>

      <Shots gallery={data.gallery} />

      <div className="home-grid">
        <Reveal as="section" className="home-sec">
          <SectionHead title="Новости" count={data.news?.length || null} to="/about#news" more="Все" />
          <Chronicle news={data.news} />
        </Reveal>
        <Threads threads={data.threads} />
      </div>

    </div>
  )
}

/* ---- игрок с заявкой на рассмотрении -------------------------------------- */

function ApplicantHome({ session }) {
  const { data: applicationData, error, setData, reload } = useApi('/application')
  const { refresh } = session
  const application = applicationData?.application
  const status = APPLICATION_STATUS[application?.status] || APPLICATION_STATUS.pending

  useInterval(() => {
    reload()
    refresh()
  }, 15000)

  if (error) return <ErrorNote error={error} />
  if (!applicationData) return <Loading />

  return (
    <div className="home">
      <Reveal as="section" className="me-head">
        <Head nickname={session.user.nickname} size={56} />
        <div className="me-name">
          <p className="mono faint">заявка от {fmtStamp(application.createdAt)}</p>
          <h1>{session.user.nickname}</h1>
        </div>
        <Stamp tone={status.tone}>{status.label}</Stamp>
      </Reveal>

      <div className="home-grid wide-left">
        <Reveal as="section" className="home-sec">
          <SectionHead title="Переписка" to="/apply" more="Открыть" />
          <div className="home-letters">
            <Letters messages={application.messages || []} me={session.user.nickname} empty="Пока пусто." />
          </div>
          <div className="home-composer">
            <Composer
              rows={2}
              placeholder="Сообщение администрации"
              onSend={async (payload) => {
                const res = await api.post('/application/messages', payload)
                setData((current) => ({ ...current, application: res.application }))
              }}
            />
          </div>
        </Reveal>
        <Reveal as="section" className="home-sec">
          <SectionHead title="После одобрения" />
          <ol className="join-steps compact">
            <li>
              <span className="num">01</span>
              <b className="mono">{session.serverAddress}</b>
              <CopyAddress address={session.serverAddress} />
            </li>
            <li>
              <span className="num">02</span>
              <b>/login</b>
              <span className="dim">пароль от сайта</span>
            </li>
          </ol>
          <div className="join-links">
            <Link to="/about/rules">Правила</Link>
            <Link to="/about/features">Фишки</Link>
            <Link to="/about/faq">FAQ</Link>
          </div>
        </Reveal>
      </div>
    </div>
  )
}

/* ---- игрок из вайтлиста --------------------------------------------------- */

/* ---- главная игрока: свои цифры, свои снимки, мастерская ------------------ */

const hoursFmt = (n) => (n < 10 ? (Math.round(n * 10) / 10).toLocaleString('ru-RU') : Math.round(n).toLocaleString('ru-RU'))

function MyStrip({ overview, online, mine, closed, caption }) {
  const server = overview?.server
  const stats = mine?.stats
  if (closed) {
    const ghost = [
      { key: 'on', label: 'на сервере', text: '—', dot: 'wait' },
      { key: 'hours', label: 'часов в игре', text: '—' },
      { key: 'adv', label: 'достижений', text: '—' },
    ]
    return (
      <div className="live-strip my-strip is-gated">
        <Gate closed className="gate-strip" caption={caption}>
          <div className="live-gate-cells">
            {ghost.map((c) => (
              <div key={c.key} className="live-cell">
                <span className="live-value">
                  {c.dot ? <span className={`dot ${c.dot}`} /> : null}
                  {c.text ? <span className="num live-text">{c.text}</span> : <span className="num">{c.value}</span>}
                  {c.tail ? <span className="num faint">{c.tail}</span> : null}
                </span>
                <span className="live-label">{c.label}</span>
              </div>
            ))}
          </div>
        </Gate>
      </div>
    )
  }
  const cells = [
    online === false
      ? { key: 'on', label: 'сервер', text: 'офлайн', dot: 'off' }
      : { key: 'on', label: 'на сервере', value: server?.onlineCount ?? 0, tail: server?.maxPlayers ? `/${server.maxPlayers}` : '', dot: online ? 'on' : 'wait' },
    stats?.playSeconds ? { key: 'hours', label: 'часов в игре', value: stats.playSeconds / 3600, format: hoursFmt } : null,
    stats?.advancements ? { key: 'adv', label: 'достижений', value: stats.advancements.done, tail: `/${stats.advancements.total}` } : null,
  ].filter(Boolean)

  return (
    <Stagger key={cells.map((c) => c.key).join()} className="live-strip my-strip" gap={0.06}>
      {cells.map((c) => (
        <Item key={c.key} className="live-cell">
          <span className="live-value">
            {c.dot ? <span className={`dot ${c.dot}`} /> : null}
            {c.text ? <span className="num live-text">{c.text}</span> : <Counter value={c.value} format={c.format} />}
            {c.tail ? <span className="num faint">{c.tail}</span> : null}
          </span>
          <span className="live-label">{c.label}</span>
        </Item>
      ))}
    </Stagger>
  )
}

function MyShots({ shots }) {
  if (!shots) return null
  return (
    <Reveal as="section" className="home-sec">
      <SectionHead title="Мои снимки" count={shots.length || null} to="/about/gallery#submit" more="Добавить" />
      {shots.length ? (
        <Stagger className="shot-row">
          {shots.map((g) => (
            <Item key={g.id}>
              <motion.div {...press}>
                <Link className="shot" to="/about/gallery">
                  <img src={g.imageUrl} alt={g.title || ''} loading="lazy" />
                  <span className="shot-cap">
                    <b>{g.title}</b>
                    {g.status === 'pending' ? <span className="badge warn">на проверке</span> : null}
                  </span>
                </Link>
              </motion.div>
            </Item>
          ))}
        </Stagger>
      ) : (
        <motion.div {...press} className="shot-add-wrap">
          <Link className="shot-add" to="/about/gallery#submit">
            <Icon name="plus" size={22} />
            <b>Добавить</b>
          </Link>
        </motion.div>
      )}
    </Reveal>
  )
}

const WORKSHOP = [
  ['/models', 'Модели', 'cube'],
  ['/stands', 'Стойки', 'blocks'],
  ['/maps', 'Мапарты', 'image'],
  ['/sounds', 'Звуки', 'note'],
  ['/regions', 'Регионы', 'map'],
]

function WorkshopMenu() {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const close = (event) => {
      if (event.type === 'keydown' ? event.key === 'Escape' : !ref.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])
  return (
    <span className="me-menu" ref={ref}>
      <motion.span {...press} className="press-wrap">
        <button type="button" className="btn" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((v) => !v)}>
          <Icon name="blocks" size={15} /> Мастерская
        </button>
      </motion.span>
      {open ? (
        <div className="menu-pop menu-right me-pop" role="menu">
          {WORKSHOP.map(([to, label, icon]) => (
            <Link key={to} to={to} role="menuitem" className="menu-item" onClick={() => setOpen(false)}>
              <Icon name={icon} size={14} /> <span className="menu-text"><b>{label}</b></span>
            </Link>
          ))}
        </div>
      ) : null}
    </span>
  )
}

/* ---- дела: сообщения, заявки, тикеты, приглашения в клан ----------------- */

function InviteChip({ invite, onDone }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const act = async (verb) => {
    setBusy(true)
    try {
      await api.post(`/clans/invites/${encodeURIComponent(invite.id)}/${verb}`)
      toast.ok(verb === 'accept' ? `Вы в клане ${invite.clanName}` : 'Приглашение отклонено')
      onDone()
    } catch (error) {
      toast.error(error.message)
      setBusy(false)
    }
  }
  return (
    <div className="todo todo-invite">
      <Icon name="shield" size={16} />
      <span>
        Клан <ClanTag clan={invite} /> <b className="todo-name">{invite.clanName}</b>
      </span>
      <span className="todo-acts">
        <button type="button" className="btn sm go" disabled={busy} onClick={() => act('accept')}>Принять</button>
        <button type="button" className="btn sm quiet" disabled={busy} onClick={() => act('decline')}>Отклонить</button>
      </span>
    </div>
  )
}

/* ---- активный бан или мут и апелляция ------------------------------------ */

const APPEAL_LABEL = {
  new: 'Апелляция на рассмотрении',
  working: 'Апелляция на рассмотрении',
  waiting: 'Модератор ждёт ответа',
  rejected: 'Апелляция отклонена',
  accepted: 'Апелляция принята',
  reduced: 'Наказание смягчено',
  closed: 'Апелляция закрыта',
}

function AppealDialog({ title, onSend, onClose }) {
  const toast = useToast()
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const send = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      await onSend(body.trim())
      onClose()
    } catch (err) {
      toast.error(err.message)
      setBusy(false)
    }
  }
  return (
    <div className="backdrop" onClick={onClose}>
      <form className="dialog" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} onSubmit={send}>
        <h3>{title}</h3>
        <textarea className="textarea" rows={5} value={body} autoFocus onChange={(e) => setBody(e.target.value)} placeholder="Что произошло" />
        <div className="row">
          <button type="button" className="btn" onClick={onClose}>Отмена</button>
          <button type="submit" className="btn go" disabled={busy || !body.trim()}>Отправить</button>
        </div>
      </form>
    </div>
  )
}

function PunishmentCard({ item, onChange }) {
  const toast = useToast()
  const [dialog, setDialog] = useState(null)
  const ban = item.kind === 'ban'
  const until = item.expiresAt ? `до ${fmtStamp(item.expiresAt)}` : 'навсегда'
  const appeal = item.appeal
  const open = appeal && ['new', 'working'].includes(appeal.status)
  const canAppeal = !appeal || ['rejected', 'closed'].includes(appeal.status)
  return (
    <section className={`punish-card${ban ? ' is-ban' : ''}`}>
      {ban ? <Icon name="lock" size={18} /> : <CIcon name="mute" size={18} />}
      <div className="punish-main">
        <b>
          {ban ? 'Бан' : 'Мут'} {until}
        </b>
        {item.reason || item.rule ? (
          <span className="dim">
            {item.reason}
            {item.reason && item.rule ? ' · ' : ''}
            {item.rule ? `правило ${item.rule}` : ''}
          </span>
        ) : null}
        {appeal ? (
          <span className={`punish-appeal${open ? ' is-open' : ''}`}>
            {APPEAL_LABEL[appeal.status] || 'Апелляция'}
            {appeal.reply?.body ? <q>{appeal.reply.body}</q> : null}
          </span>
        ) : null}
      </div>
      {appeal?.status === 'waiting' ? (
        <button type="button" className="btn sm" onClick={() => setDialog('reply')}>Ответить</button>
      ) : canAppeal ? (
        <button type="button" className="btn sm" onClick={() => setDialog('appeal')}>Обжаловать</button>
      ) : null}
      {dialog ? (
        <AppealDialog
          title={dialog === 'reply' ? 'Ответ модератору' : `Обжаловать ${ban ? 'бан' : 'мут'}`}
          onClose={() => setDialog(null)}
          onSend={async (body) => {
            if (dialog === 'reply') await api.post(`/me/appeals/${appeal.id}/reply`, { body })
            else await api.post(`/me/punishments/${encodeURIComponent(item.id)}/appeal`, { body })
            toast.ok('Отправлено')
            onChange()
          }}
        />
      ) : null}
    </section>
  )
}

/* ---- как зайти: для того, кто ещё не был в игре --------------------------- */

function JoinSteps({ address }) {
  return (
    <Reveal as="section" className="home-sec">
      <SectionHead title="Как зайти" to="/about/faq" more="FAQ" />
      <ol className="join-steps compact home-join">
        <li>
          <span className="num">01</span>
          <b className="mono">{address}</b>
          <CopyAddress address={address} />
        </li>
        <li>
          <span className="num">02</span>
          <b>/login</b>
          <span className="dim">пароль от сайта</span>
        </li>
        <li>
          <span className="num">03</span>
          <Link to="/about/mods">Моды</Link>
          <Link to="/about/rules">Правила</Link>
        </li>
      </ol>
    </Reveal>
  )
}

/* ---- моё: регионы, мапарты, модели одной строкой --------------------------- */

function MineLine({ mine }) {
  if (!mine) return null
  const parts = [
    mine.regions ? { to: '/regions', icon: 'map', n: mine.regions, word: plural(mine.regions, 'регион', 'региона', 'регионов'), wait: mine.regionsPending } : null,
    mine.maparts ? { to: '/maps', icon: 'image', n: mine.maparts, word: plural(mine.maparts, 'мапарт', 'мапарта', 'мапартов'), wait: mine.mapartsPending } : null,
    mine.models ? { to: '/models', icon: 'cube', n: mine.models, word: plural(mine.models, 'модель', 'модели', 'моделей') } : null,
    mine.sounds ? { to: '/sounds', icon: 'note', n: mine.sounds, word: plural(mine.sounds, 'звук', 'звука', 'звуков'), wait: mine.soundsPending } : null,
  ].filter(Boolean)
  if (!parts.length) return null
  return (
    <nav className="me-mine" aria-label="Моё">
      {parts.map((p) => (
        <Link key={p.to} to={p.to} className="me-mine-item">
          <Icon name={p.icon} size={14} />
          <b className="num">{p.n}</b> {p.word}
          {p.wait ? <span className="badge warn">{p.wait} на проверке</span> : null}
        </Link>
      ))}
    </nav>
  )
}

function ServerLine({ overview, online, uptime }) {
  const server = overview?.server
  const bits = [online && server?.tps != null ? `TPS ${tps(server.tps)}` : null, uptime != null ? `онлайн за сутки ${pct(uptime)}` : null].filter(Boolean)
  if (!bits.length) return null
  return <span className="sec-note mono">{bits.join(' · ')}</span>
}

function PlayerHome({ data, live, session }) {
  const { data: mine, reload: reloadMine } = useApi('/me/home')
  const narrow = useMedia('(max-width: 760px)')
  const closed = (live.open ?? data.open) === false
  const caption = gateCaption(closed ? (live.opensAt ?? data.opensAt) : null)
  const overview = live.overview ?? data.overview
  const online = live.online
  const count = overview?.server?.onlineCount ?? 0
  const chat = live.chat.length ? live.chat : data.chat || []
  const uptime = useMemo(() => uptimeOf(data.uptime), [data.uptime])
  const me = session.user
  const clan = me.clan
  const tagList = me.tags?.tags || []
  const unread = session.unread
  const todo = [
    unread.messages ? { to: '/messages', icon: 'chat', label: 'Сообщения', n: unread.messages } : null,
    unread.friends ? { to: '/messages/friends', icon: 'users', label: 'Заявки в друзья', n: unread.friends } : null,
    unread.ownTickets ? { to: '/tickets', icon: 'flag', label: 'Ответы в тикетах', n: unread.ownTickets } : null,
  ].filter(Boolean)
  const invites = mine?.invites || []
  const punishments = mine?.punishments || []
  const stats = mine?.stats
  const lastSeen = stats?.online ? 'в игре' : stats?.lastLoginAt ? `был ${ago(stats.lastLoginAt)}` : ''
  const refreshAll = () => {
    reloadMine()
    session.refresh()
  }

  return (
    <div className="home">
      <section className="me-head">
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.4, ease: EASE_OUT }}>
          <Head nickname={me.nickname} size={64} />
        </motion.div>
        <motion.div className="me-name" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.4, ease: EASE_OUT, delay: 0.06 }}>
          {tagList.length ? (
            <p className="me-tags">
              {tagList.map((t) => (
                <ClanTag key={t.id} clan={t} />
              ))}
            </p>
          ) : lastSeen ? (
            <p className="mono faint me-seen">
              {stats?.online ? <span className="dot on" /> : null}
              {lastSeen}
            </p>
          ) : null}
          <h1>{me.nickname}</h1>
        </motion.div>
        <div className="me-actions">
          <motion.span {...press} className="press-wrap">
            <Link className="btn" to={clan?.id ? `/clans/${clan.id}` : '/clans'}>
              {clan?.tag ? <ClanTag clan={clan} /> : <Icon name="shield" size={15} />} {clan?.name || 'Кланы'}
            </Link>
          </motion.span>
          <WorkshopMenu />
        </div>
      </section>

      {punishments.map((p) => (
        <PunishmentCard key={p.id} item={p} onChange={reloadMine} />
      ))}

      {todo.length || invites.length ? (
        <Stagger className="todo-row">
          {todo.map((t) => (
            <Item key={t.to}>
              <motion.div {...press}>
                <Link className="todo" to={t.to}>
                  <Icon name={t.icon} size={16} />
                  <span>{t.label}</span>
                  <b className="num">{t.n}</b>
                </Link>
              </motion.div>
            </Item>
          ))}
          {invites.map((invite) => (
            <Item key={`inv-${invite.id}`}>
              <InviteChip invite={invite} onDone={refreshAll} />
            </Item>
          ))}
        </Stagger>
      ) : null}

      {stats?.fresh && !closed ? <JoinSteps address={session.serverAddress} /> : <MyStrip overview={overview} online={online} mine={mine} closed={closed} caption={caption} />}
      <MineLine mine={mine?.mine} />

      <div className="home-grid">
        <OnlineNow online={online} players={overview?.onlinePlayers} count={count} closed={closed} caption={caption} note={closed ? null : <ServerLine overview={overview} online={online} uptime={uptime} />} />
        <FriendsOnline />
      </div>

      <div className="home-grid">
        {online === false ? null : <LiveChat chat={chat} online={online} closed={false} caption={caption} limit={narrow ? 4 : 8} />}
        <Threads threads={data.threads} />
      </div>

      {data.news?.length ? (
        <Reveal as="section" className="home-sec">
          <SectionHead title="Новости" count={data.news.length} to="/about#news" more="Все" />
          <Chronicle news={data.news} />
        </Reveal>
      ) : null}

      <MyShots shots={mine?.shots} />
    </div>
  )
}

export function HomePage() {
  useTitle('')
  const { data, error } = useApi('/home')
  const live = useLive()
  const session = useSession()
  if (error) return <ErrorNote error={error} />
  if (!data) return <Loading />
  if (session.user && !session.isApproved) return <ApplicantHome data={data} session={session} />
  if (session.isApproved) return <PlayerHome data={data} live={live} session={session} />
  return <GuestHome data={data} live={live} session={session} />
}
