import { LocalDate } from '../ui/LocalDate'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { api } from '../lib/api'
import { plural } from '../lib/format'
import { mapLink } from '../lib/mapLink'
import { renderMarkdown } from '../lib/markdown'
import { useAction, useApi, useSession, useTitle } from '../lib/state'
import { FileDrop, Segmented } from '../ui/controls'
import { DelayedLoading, Empty, ErrorNote, Icon } from '../ui/kit'
import './Album.css'
import { Select } from '../ui/Select.jsx'

const blankShot = () => ({ title: '', caption: '', seasonId: '', x: '', y: '', z: '' })

const seasonName = (season) => season.title

function seasonWhen(season) {
  if (season.current) return 'идёт'
  if (season.endedAt) return <>до <LocalDate value={season.endedAt} /></>
  if (season.startedAt) return <LocalDate value={season.startedAt} />
  return 'архив'
}

const coord = (value) => (value === '' ? null : Number(value))

/* ---- снимок в сетке ------------------------------------------------------ */

function Shot({ shot, mapPublicUrl, onOpen }) {
  const link = mapLink(mapPublicUrl, shot)
  return (
    <figure className="album-tile">
      <button
        type="button"
        className="slot"
        onClick={() => onOpen(shot.id)}
        aria-label={`Открыть снимок «${shot.title}»`}
      >
        <img src={shot.imageUrl} alt={shot.title || 'снимок'} loading="lazy" />
      </button>
      <figcaption className="album-caption">
        <span className="album-name">
          <b>{shot.title}</b>
          {shot.featured ? <span className="badge warn">постройка</span> : null}
        </span>
        {shot.caption ? <p className="dim">{shot.caption}</p> : null}
        <span className="album-meta">
          {shot.author || 'без подписи'}
          {shot.seasonTitle ? ` · ${shot.seasonTitle}` : ''}
        </span>
        {link ? (
          <a className="row album-map" href={link} target="_blank" rel="noreferrer">
            <Icon name="map" size={12} /> На карте
          </a>
        ) : null}
      </figcaption>
    </figure>
  )
}

/* ---- лайтбокс ------------------------------------------------------------ */

function Lightbox({ shot, index, total, mapPublicUrl, onClose, onStep }) {
  const closeRef = useRef(null)
  const link = mapLink(mapPublicUrl, shot)

  useEffect(() => {
    const opener = document.activeElement
    closeRef.current?.focus()
    return () => {
      if (opener && typeof opener.focus === 'function') opener.focus()
    }
  }, [])

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        onStep(-1)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        onStep(1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, onStep])

  return (
    <div
      className="backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="album-light" role="dialog" aria-modal="true" aria-label={shot.title || 'Снимок'}>
        <div className="album-light-bar">
          <span className="album-light-count mono">
            {index + 1} / {total}
          </span>
          <span className="hint hide-sm">← → листать · Esc закрыть</span>
          <button ref={closeRef} type="button" className="btn quiet sm" aria-label="Закрыть" onClick={onClose}>
            <Icon name="x" size={14} />
          </button>
        </div>

        <div className="album-light-stage">
          <button
            type="button"
            className="btn album-light-nav prev"
            aria-label="Предыдущий снимок"
            disabled={total < 2}
            onClick={() => onStep(-1)}
          >
            <Icon name="left" size={14} />
          </button>
          <img src={shot.imageUrl} alt={shot.title || 'снимок'} />
          <button
            type="button"
            className="btn album-light-nav next"
            aria-label="Следующий снимок"
            disabled={total < 2}
            onClick={() => onStep(1)}
          >
            <Icon name="right" size={14} />
          </button>
        </div>

        <div className="album-light-info">
          <div className="album-name">
            <b>{shot.title}</b>
            {shot.featured ? <span className="badge warn">постройка</span> : null}
          </div>
          {shot.caption ? <p className="dim">{shot.caption}</p> : null}
          <p className="faint">
            {shot.author || 'без подписи'}
            {shot.seasonTitle ? ` · ${shot.seasonTitle}` : ''}
          </p>
          {link ? (
            <a href={link} target="_blank" rel="noreferrer">
              Открыть на карте
            </a>
          ) : null}
        </div>
      </div>
    </div>
  )
}

/* ---- предложить снимок --------------------------------------------------- */

function Submit({ seasons, onDone }) {
  const [run, busy] = useAction()
  const [form, setForm] = useState(blankShot)
  const [file, setFile] = useState(null)
  const set = (patch) => setForm((current) => ({ ...current, ...patch }))

  const submit = async (event) => {
    event.preventDefault()
    if (!file || !form.title.trim()) return
    const uploaded = await run(() => api.upload([file]))
    if (!uploaded) return
    const imageUrl = uploaded.attachments?.[0]?.url
    if (!imageUrl) return
    const saved = await run(
      () =>
        api.post('/album', {
          ...form,
          imageUrl,
          x: coord(form.x),
          y: coord(form.y),
          z: coord(form.z),
        }),
      'Снимок отправлен на проверку',
    )
    if (!saved) return
    setForm(blankShot())
    setFile(null)
    onDone?.()
  }

  return (
    <form className="panel stack album-submit" id="submit" onSubmit={submit}>
      <h2 className="title">
        Предложить снимок <span className="aside faint">появится после проверки</span>
      </h2>
      <label className="field">
        <span className="label">Название</span>
        <input
          className="input"
          maxLength={120}
          value={form.title}
          onChange={(event) => set({ title: event.target.value })}
          required
        />
      </label>
      <label className="field">
        <span className="label">Подпись</span>
        <textarea
          className="textarea"
          maxLength={1000}
          value={form.caption}
          onChange={(event) => set({ caption: event.target.value })}
        />
      </label>
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <label className="field" style={{ flex: 1, minWidth: 180 }}>
          <span className="label">Сезон</span>
          <Select className="select" value={form.seasonId} onChange={(event) => set({ seasonId: event.target.value })}>
            <option value="">Без сезона</option>
            {seasons.map((season) => (
              <option key={season.id} value={season.id}>
                {season.title}
              </option>
            ))}
          </Select>
        </label>
        <div className="field" style={{ flex: 1, minWidth: 180 }}>
          <span className="label">Файл</span>
          <FileDrop
            accept="image/png,image/jpeg,image/gif,image/webp"
            fileName={file?.name || ''}
            onFile={setFile}
          />
        </div>
      </div>
      <div className="album-coords">
        {['x', 'y', 'z'].map((key) => (
          <label key={key} className="field">
            <span className="label">{key.toUpperCase()}</span>
            <input
              className="input"
              inputMode="numeric"
              value={form[key]}
              onChange={(event) => set({ [key]: event.target.value })}
            />
          </label>
        ))}
      </div>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn go" type="submit" disabled={busy || !form.title.trim() || !file}>
          {busy ? 'Отправка…' : 'Отправить'}
        </button>
      </div>
    </form>
  )
}

/* ---- страница ------------------------------------------------------------ */

export function AlbumPage() {
  useTitle('Галерея')
  const { isApproved } = useSession()
  const [season, setSeason] = useState('')
  const [openId, setOpenId] = useState(null)
  const { data, error, reload } = useApi(
    `/album${season ? `?season=${encodeURIComponent(season)}` : ''}`,
    [season],
  )

  const navRef = useRef({ shown: [], index: -1 })
  const { hash } = useLocation()
  const loaded = Boolean(data)

  // «Добавить» с главной: сразу к форме и в поле названия.
  useEffect(() => {
    if (!loaded || hash !== '#submit') return
    const form = document.getElementById('submit')
    if (!form) return
    form.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
    form.querySelector('input')?.focus({ preventScroll: true })
  }, [loaded, hash])

  const close = useCallback(() => setOpenId(null), [])
  const step = useCallback((delta) => {
    const { shown, index } = navRef.current
    if (shown.length < 2) return
    setOpenId(shown[(index + delta + shown.length) % shown.length].id)
  }, [])

  const seasons = data?.seasons || []
  const shots = data?.shots || []
  const featured = season ? [] : shots.filter((shot) => shot.featured)
  const rest = season ? shots : shots.filter((shot) => !shot.featured)
  const shown = [...featured, ...rest]
  const openIndex = shown.findIndex((shot) => shot.id === openId)
  const open = openIndex >= 0 ? shown[openIndex] : null
  const current = seasons.find((item) => item.id === season)
  navRef.current = { shown, index: openIndex }

  const chooseSeason = (value) => {
    setSeason(value)
    setOpenId(null)
  }

  return (
    <div className="album-page">
      {error ? <ErrorNote error={error} /> : null}
      <DelayedLoading show={!data && !error} />

      <header className="pagehead">
        <h1>Галерея</h1>
        
      </header>

      {data ? <>
      {seasons.length ? (
        <section className="stack" style={{ gap: 8 }}>
          <div className="album-rail">
            <Segmented
              label="Сезоны"
              value={season}
              onChange={chooseSeason}
              items={[['', 'Все сезоны'], ...seasons.map((item) => [item.id, seasonName(item)])]}
            />
          </div>
          <p className="hint">
            {current
              ? <>{seasonWhen(current)} · {current.shots} {plural(current.shots, 'снимок', 'снимка', 'снимков')}</>
              : `${shots.length} ${plural(shots.length, 'снимок', 'снимка', 'снимков')}`}
          </p>
          {current?.summary ? (
            <div className="panel">
              <div
                className="prose album-season-note"
                dangerouslySetInnerHTML={{ __html: renderMarkdown(current.summary) }}
              />
            </div>
          ) : null}
        </section>
      ) : null}

      {featured.length ? (
        <section className="stack" style={{ gap: 8 }}>
          <h2 className="title">
            Избранные постройки <span className="aside faint">{featured.length}</span>
          </h2>
          <div className="slots album-grid">
            {featured.map((shot) => (
              <Shot key={shot.id} shot={shot} mapPublicUrl={data.mapPublicUrl} onOpen={setOpenId} />
            ))}
          </div>
        </section>
      ) : null}

      <section className="stack" style={{ gap: 8 }}>
        <h2 className="title">
          {current ? current.title : 'Все снимки'}
          <span className="aside faint">{rest.length}</span>
        </h2>
        {rest.length ? (
          <div className="slots album-grid">
            {rest.map((shot) => (
              <Shot key={shot.id} shot={shot} mapPublicUrl={data.mapPublicUrl} onOpen={setOpenId} />
            ))}
          </div>
        ) : (
          <Empty title="Пусто">В этом сезоне пока нет снимков.</Empty>
        )}
      </section>

      {isApproved ? <Submit seasons={seasons} onDone={reload} /> : null}

      {open ? (
        <Lightbox
          shot={open}
          index={openIndex}
          total={shown.length}
          mapPublicUrl={data.mapPublicUrl}
          onClose={close}
          onStep={step}
        />
      ) : null}
      </> : null}
    </div>
  )
}
