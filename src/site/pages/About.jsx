import { LocalDate } from '../ui/LocalDate'
import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { renderRich } from '../lib/rich.js'
import { useApi, useSession, useTitle } from '../lib/state'
import { CopyAddress, DelayedLoading, DiscordLink, ErrorNote, Icon } from '../ui/kit'
import { Item, Reveal, Stagger, motion, press } from '../ui/motion'
import './About.css'

const BEFORE_PLAY = [
  ['/about/rules', 'Правила', 'book'],
  ['/about/faq', 'FAQ', 'chat'],
  ['/about/mods', 'Моды', 'cube'],
  ['/about/features', 'Фишки', 'star'],
]

export function AboutPage() {
  useTitle('О проекте')
  const { data, error } = useApi('/about')
  const { user, discordUrl } = useSession()
  const page = data?.page
  const guest = !user
  const news = data?.news || []
  const shots = data?.shots || []
  const { hash } = useLocation()

  useEffect(() => {
    if (!data || !hash) return
    const target = document.getElementById(decodeURIComponent(hash.slice(1)))
    target?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
  }, [data, hash])

  return (
    <div className="stack about-page">
      {error ? <ErrorNote error={error} /> : null}
      <DelayedLoading show={!data && !error} />

      {data ? (
        <>
          <header className="pagehead">
            <h1>{page?.title || 'О проекте'}</h1>
            
          </header>

          <div className="about-layout">
            <Reveal as="article" className="prose about-body">
              <div dangerouslySetInnerHTML={{ __html: renderRich(page?.body || '') }} />
            </Reveal>

            <aside className="about-side">
              {data.serverAddress || data.mapPublicUrl || guest ? (
                <Reveal as="section" className="side-block">
                  <h2 className="side-title">Подключение</h2>
                  {data.serverAddress ? (
                    <div className="about-addr">
                      <CopyAddress address={data.serverAddress} />
                    </div>
                  ) : null}
                  <div className="about-links">
                    {data.mapPublicUrl ? (
                      <a className="btn sm" href={data.mapPublicUrl} target="_blank" rel="noreferrer">
                        <Icon name="map" size={14} /> Карта мира
                      </a>
                    ) : null}
                    <DiscordLink url={discordUrl} />
                  </div>
                  {guest ? (
                    <motion.span {...press} className="press-wrap">
                      <Link className="btn go wide" to="/apply">
                        Подать заявку
                      </Link>
                    </motion.span>
                  ) : null}
                </Reveal>
              ) : null}

              <Reveal as="nav" className="side-block" delay={0.08} aria-label="Перед игрой">
                <h2 className="side-title">Перед игрой</h2>
                <ul className="about-nav">
                  {BEFORE_PLAY.map(([to, label, icon]) => (
                    <li key={to}>
                      <Link to={to}>
                        <Icon name={icon} size={14} />
                        <span>{label}</span>
                        <Icon name="arrow" size={12} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </Reveal>
            </aside>
          </div>

          {news.length ? (
            <Reveal as="section" className="about-sec" id="news">
              <header className="sec-head">
                <h2>Новости</h2>
                <span className="sec-count num">{news.length}</span>
              </header>
              <Stagger as="ol" className="about-timeline">
                {news.map((entry) => (
                  <Item as="li" key={entry.id}>
                    <time className="mono" dateTime={new Date(entry.createdAt).toISOString()}>
                      <LocalDate value={entry.createdAt} />
                    </time>
                    <div>
                      <b><Link to={`/news/${entry.id}`}>{entry.title}</Link></b>
                      {entry.body ? <div className="dim prose" dangerouslySetInnerHTML={{ __html: renderRich(entry.body) }} /> : null}
                    </div>
                  </Item>
                ))}
              </Stagger>
            </Reveal>
          ) : null}

          {shots.length ? (
            <Reveal as="section" className="about-sec">
              <header className="sec-head">
                <h2>Снимки</h2>
                <span className="sec-count num">{shots.length}</span>
                <Link className="sec-more" to="/about/gallery">
                  Галерея <Icon name="arrow" size={13} />
                </Link>
              </header>
              <Stagger className="about-shots" gap={0.04}>
                {shots.map((shot) => (
                  <Item key={shot.id}>
                    <motion.div {...press}>
                      <Link className="shot" to="/about/gallery">
                        <img src={shot.imageUrl} alt={shot.title || ''} loading="lazy" />
                        {shot.title ? (
                          <span className="shot-cap">
                            <b>{shot.title}</b>
                          </span>
                        ) : null}
                      </Link>
                    </motion.div>
                  </Item>
                ))}
              </Stagger>
            </Reveal>
          ) : null}

        </>
      ) : null}
    </div>
  )
}
