import { LocalDate } from '../ui/LocalDate'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../lib/api'
import { plural } from '../lib/format'
import { renderMarkup } from '../lib/markup'
import { useAction, useApi, useSession, useTitle, useToast } from '../lib/state'
import { Command, DelayedLoading, Empty, ErrorNote, Icon, Loading, MarkupEditor, PlayerHead, Stamp, useConfirm } from '../ui/kit'
import { Segmented } from '../ui/controls'
import { MAP_SOURCE, knownMap, mapOrigin, postMap } from '../regions/mapChannel'
import {
  PLACE_KINDS, PLACE_LIMITS, PLACE_REPORT_REASONS, PLACE_SORTS, PLACE_WORLDS,
  cleanTags, coordsText, kindLabel, parseCoords, placeHash, placeMark, worldLabel,
} from '../lib/places.js'
import './Places.css'
import { Select } from '../ui/Select.jsx'

const MARK_COLOR = '#e0a526'
const playerLink = (nickname) => '/players/' + encodeURIComponent(nickname)
const placeLink = (id) => '/places/' + encodeURIComponent(id)
const comments = (n) => n + ' ' + plural(n, 'комментарий', 'комментария', 'комментариев')
const viewerWith = (viewerUrl, hash) => String(viewerUrl || '').replace(/#.*$/, '') + (hash ? '#' + hash : '')

function useRights() {
  const { user } = useSession()
  const { data, reload } = useApi(user ? '/places/rights' : null, [user?.nickname])
  return { rights: user ? data : { signedIn: false, canPublish: false, canComment: false }, reload }
}

/* ---------------------------------------------------------------------------
   /places — список
   ------------------------------------------------------------------------ */

function PlaceCard({ item }) {
  const team = item.coauthors?.length || 0
  return (
    <Link className="place-card" to={placeLink(item.id)}>
      <div className="place-cover">
        {item.cover ? (
          <img src={item.cover} alt="" loading="lazy" />
        ) : (
          <span className="place-cover-none" aria-hidden="true">
            <Icon name="pin" size={28} />
          </span>
        )}
        <span className="place-kind">{kindLabel(item.kind)}</span>
        {item.photos > 1 ? (
          <span className="place-photos num" aria-label={item.photos + ' фото'}>
            <Icon name="image" size={11} /> {item.photos}
          </span>
        ) : null}
      </div>
      <div className="place-card-body">
        {item.status === 'hidden' ? <Stamp tone="stop">Скрыто модерацией</Stamp> : null}
        <h2>{item.title}</h2>
        <p className="place-where mono">
          {worldLabel(item.world)} · {coordsText(item)}
        </p>
        {item.excerpt ? <p className="place-excerpt">{item.excerpt}</p> : null}
        <div className="place-card-foot">
          <span className="place-by">
            <PlayerHead nickname={item.author} size={18} />
            <span>{item.author}</span>
            {team ? <span className="faint">+{team}</span> : null}
          </span>
          <span className="place-counts num">
            <span className={item.liked ? 'is-on' : ''} aria-label={'Нравится: ' + item.likes}>
              <Icon name="heart" size={12} /> {item.likes}
            </span>
            <span aria-label={comments(item.comments)}>
              <Icon name="chat" size={12} /> {item.comments}
            </span>
          </span>
        </div>
      </div>
    </Link>
  )
}

export function PlacesPage() {
  useTitle('Места')
  const { user } = useSession()
  const { rights } = useRights()
  const [params, setParams] = useSearchParams()
  const mine = params.get('mine') === '1' && Boolean(user)
  const kind = params.get('kind') || ''
  const world = params.get('world') || ''
  const tag = params.get('tag') || ''
  const sort = params.get('sort') || 'new'
  const author = params.get('author') || ''
  const [query, setQuery] = useState(params.get('q') || '')
  const [debounced, setDebounced] = useState(query)
  const [extra, setExtra] = useState([])
  const [loadingMore, setLoadingMore] = useState(false)
  const toast = useToast()

  useEffect(() => {
    const id = setTimeout(() => setDebounced(query.trim()), 250)
    return () => clearTimeout(id)
  }, [query])

  const set = (key, value) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  useEffect(() => {
    if ((params.get('q') || '') !== debounced) set('q', debounced)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced])

  const search = useMemo(() => {
    const s = new URLSearchParams()
    if (mine) s.set('mine', '1')
    for (const [key, value] of [['kind', kind], ['world', world], ['tag', tag], ['sort', sort], ['author', author], ['q', debounced]]) if (value) s.set(key, value)
    return s.toString()
  }, [mine, kind, world, tag, sort, author, debounced])

  const { data, error } = useApi('/places?' + search, [search])
  useEffect(() => setExtra([]), [search])

  const list = [...(data?.places || []), ...extra]
  const total = data?.total || 0
  const more = list.length < total

  const loadMore = async () => {
    setLoadingMore(true)
    try {
      const res = await api.get('/places?' + search + '&offset=' + list.length)
      setExtra((current) => [...current, ...res.places])
    } catch (e) {
      toast.error(e)
    } finally {
      setLoadingMore(false)
    }
  }

  const filtered = Boolean(kind || world || tag || author || debounced)

  return (
    <div className="stack place-page">
      <header className="pagehead">
        <h1>Места</h1>
        <div className="row" style={{ gap: 8 }}>
          {rights?.canPublish ? (
            <Link className="btn go" to="/places/new">
              <Icon name="plus" size={14} /> Добавить место
            </Link>
          ) : !user ? (
            <Link className="btn" to="/login" state={{ from: '/places' }}>
              Войти
            </Link>
          ) : rights?.reason ? (
            <span className="hint">{rights.reason}</span>
          ) : null}
        </div>
      </header>

      <div className="place-filters">
        {user ? (
          <Segmented
            label="Чьи места"
            value={mine ? 'mine' : 'all'}
            onChange={(value) => set('mine', value === 'mine' ? '1' : '')}
            items={[['all', 'Все'], ['mine', 'Мои']]}
          />
        ) : null}
        <label className="place-search">
          <Icon name="search" size={14} />
          <input type="search" className="input" placeholder="Название, автор, тег" aria-label="Поиск по местам" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <Select className="select" aria-label="Тип" value={kind} onChange={(event) => set('kind', event.target.value)}>
          <option value="">Все типы</option>
          {PLACE_KINDS.map(([id, label]) => (
            <option key={id} value={id}>{label}</option>
          ))}
        </Select>
        <Select className="select" aria-label="Мир" value={world} onChange={(event) => set('world', event.target.value)}>
          <option value="">Все миры</option>
          {PLACE_WORLDS.map(([id, label]) => (
            <option key={id} value={id}>{label}</option>
          ))}
        </Select>
        <Select className="select" aria-label="Порядок" value={sort} onChange={(event) => set('sort', event.target.value === 'new' ? '' : event.target.value)}>
          {PLACE_SORTS.map(([id, label]) => (
            <option key={id} value={id}>{label}</option>
          ))}
        </Select>
      </div>

      {data?.tags?.length || tag || author ? (
        <div className="place-tags" aria-label="Теги">
          {author ? (
            <button type="button" className="place-tag is-on" onClick={() => set('author', '')} aria-label={'Убрать фильтр по автору ' + author}>
              {author} <Icon name="x" size={10} />
            </button>
          ) : null}
          {tag ? (
            <button type="button" className="place-tag is-on" onClick={() => set('tag', '')} aria-label={'Убрать тег ' + tag}>
              #{tag} <Icon name="x" size={10} />
            </button>
          ) : null}
          {(data?.tags || []).filter((item) => item.name !== tag).map((item) => (
            <button key={item.name} type="button" className="place-tag" onClick={() => set('tag', item.name)}>
              #{item.name} <span className="faint num">{item.count}</span>
            </button>
          ))}
        </div>
      ) : null}

      {error ? <ErrorNote error={error} /> : null}
      <DelayedLoading show={!data && !error} />

      {data ? (
        list.length ? (
          <>
            <p className="faint place-total num">
              {total} {plural(total, 'место', 'места', 'мест')}
            </p>
            <div className="place-grid">
              {list.map((item) => (
                <PlaceCard key={item.id} item={item} />
              ))}
            </div>
            {more ? (
              <div className="row" style={{ justifyContent: 'center' }}>
                <button type="button" className="btn" disabled={loadingMore} onClick={loadMore}>
                  {loadingMore ? 'Загрузка…' : 'Показать ещё'}
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <div className="panel">
            <Empty title={filtered ? 'Ничего не найдено' : mine ? 'У вас пока нет мест' : 'Мест пока нет'}>
              {filtered ? 'Измените фильтры или поиск.' : rights?.canPublish ? <Link to="/places/new">Добавить место</Link> : null}
            </Empty>
          </div>
        )
      ) : null}
    </div>
  )
}

/* ---------------------------------------------------------------------------
   Карта BlueMap: просмотр точки и выбор точки
   ------------------------------------------------------------------------ */

function useMapViewer() {
  const { data } = useApi('/map')
  return data?.viewerUrl || ''
}

/** Карта с отметкой места. Камера открывается над точкой, отметка — квадрат вокруг неё. */
function PlaceMap({ place, viewerUrl, height = 320 }) {
  const frame = useRef(null)
  const [src] = useState(() => viewerWith(viewerUrl, placeHash(place, 160)))
  // BlueMap switches worlds asynchronously: a preview sent before the switch ends is drawn on the old world.
  const show = () => postMap(frame.current, viewerUrl, { type: 'preview', shape: placeMark(place), y: place.y ?? 80, color: MARK_COLOR, label: place.title })

  useEffect(() => {
    const origin = mapOrigin(viewerUrl)
    const onMessage = (event) => {
      if (event.origin !== origin || event.data?.source !== MAP_SOURCE) return
      const type = event.data.type
      if ((type === 'ready' || type === 'map') && !frame.current?.dataset.marked) {
        if (event.data.map && event.data.map !== place.world) {
          postMap(frame.current, viewerUrl, { type: 'hello', map: place.world })
          return
        }
        frame.current.dataset.marked = '1'
        show()
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewerUrl, place.x, place.z, place.world])

  return (
    <div className="place-map" style={{ height }}>
      <iframe
        ref={frame}
        title={'Карта: ' + place.title}
        src={src}
        loading="lazy"
        onLoad={() => postMap(frame.current, viewerUrl, { type: 'hello', map: place.world })}
      />
    </div>
  )
}

/**
 * Выбор точки: «Указать на карте», затем клик по карте. Точка приходит из карты
 * (режим point скрипта карты), после клика выбор выключается, на карте остаётся отметка.
 * Карта показывает мир из формы; для Энда карты нет — компонент не рисуется.
 */
function MapPicker({ viewerUrl, value, title, onPick }) {
  const frame = useRef(null)
  const [picking, setPicking] = useState(false)
  const pickingRef = useRef(false)
  pickingRef.current = picking
  const valueRef = useRef(value)
  valueRef.current = value
  const pickRef = useRef(onPick)
  pickRef.current = onPick
  const [src] = useState(() => viewerWith(viewerUrl, value.x !== null && value.z !== null ? placeHash(value, 220) : '#' + value.world))
  const loaded = useRef(false)
  const origin = mapOrigin(viewerUrl)
  const tell = (message) => postMap(frame.current, viewerUrl, message)

  const mark = (point) => {
    if (point.x === null || point.z === null) return
    tell({ type: 'preview', shape: placeMark(point), y: point.y ?? 80, color: MARK_COLOR, label: title || 'Место' })
  }
  const arm = () => tell({ type: 'select', mode: 'point', color: MARK_COLOR })

  useEffect(() => {
    if (!origin) return undefined
    const onMessage = (event) => {
      if (event.origin !== origin || event.data?.source !== MAP_SOURCE) return
      const map = knownMap(event.data.map)
      const type = event.data.type
      if (type === 'ready' || type === 'map') {
        const want = valueRef.current.world
        if (map && map !== want) {
          tell({ type: 'hello', map: want })
          return
        }
        if (pickingRef.current && !event.data.armed) arm()
        else if (frame.current?.dataset.remark) {
          delete frame.current.dataset.remark
          mark(valueRef.current)
        }
      }
      if (type === 'point' && pickingRef.current) {
        const point = {
          x: Math.round(event.data.x),
          z: Math.round(event.data.z),
          // Low-res tiles answer with height 0: keep Y only from a real block hit.
          y: Number.isInteger(event.data.y) && event.data.y !== 0 ? event.data.y : null,
          world: map || valueRef.current.world,
        }
        setPicking(false)
        tell({ type: 'select', mode: null })
        mark(point)
        pickRef.current(point)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origin, title])

  // Мир в форме сменился: переключить карту, отметку поставить заново уже в новом мире.
  useEffect(() => {
    if (!loaded.current || !frame.current) return
    frame.current.dataset.remark = '1'
    tell({ type: 'select', mode: null })
    setPicking(false)
    tell({ type: 'hello', map: value.world })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.world])

  const start = () => {
    setPicking(true)
    arm()
  }
  const cancel = () => {
    setPicking(false)
    tell({ type: 'select', mode: null })
    mark(value)
  }
  const look = () => {
    if (value.x === null || value.z === null) return
    setPicking(false)
    tell({ type: 'select', mode: null })
    frame.current.src = viewerWith(viewerUrl, placeHash(value, 220))
  }

  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="row place-pick-bar">
        {picking ? (
          <>
            <span className="place-pick-live">
              <span className="dot on" /> Кликните по карте
            </span>
            <button type="button" className="btn sm quiet" onClick={cancel}>
              Отмена
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn sm go" onClick={start}>
              <Icon name="pin" size={13} /> Указать на карте
            </button>
            <button type="button" className="btn sm" disabled={value.x === null || value.z === null} onClick={look}>
              Показать координаты на карте
            </button>
          </>
        )}
      </div>
      <div className={'place-map' + (picking ? ' is-picking' : '')} style={{ height: 420 }}>
        <iframe
          ref={frame}
          title="Карта: выбор точки"
          src={src}
          onLoad={() => {
            loaded.current = true
            tell({ type: 'hello', map: valueRef.current.world })
            if (!pickingRef.current) mark(valueRef.current)
          }}
        />
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------------------
   Галерея
   ------------------------------------------------------------------------ */

function Gallery({ images, title }) {
  const [index, setIndex] = useState(0)
  const [open, setOpen] = useState(false)
  const count = images.length
  const go = (step) => setIndex((current) => (current + step + count) % count)

  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false)
      if (event.key === 'ArrowRight') go(1)
      if (event.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, count])

  if (!count) return null
  const current = images[Math.min(index, count - 1)]
  return (
    <div className="place-gallery">
      <div className="place-shot">
        <button type="button" className="place-shot-open" onClick={() => setOpen(true)} aria-label="Открыть фото во весь экран">
          <img src={current} alt={title} />
        </button>
        {count > 1 ? (
          <>
            <button type="button" className="place-nav is-prev" aria-label="Предыдущее фото" onClick={() => go(-1)}>
              <Icon name="left" size={16} />
            </button>
            <button type="button" className="place-nav is-next" aria-label="Следующее фото" onClick={() => go(1)}>
              <Icon name="right" size={16} />
            </button>
            <span className="place-shot-count num">
              {index + 1} / {count}
            </span>
          </>
        ) : null}
      </div>
      {count > 1 ? (
        <div className="place-thumbs">
          {images.map((src, i) => (
            <button key={src} type="button" className={i === index ? 'is-on' : ''} aria-label={'Фото ' + (i + 1)} aria-pressed={i === index} onClick={() => setIndex(i)}>
              <img src={src} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      ) : null}
      {open ? (
        <div className="place-viewer" role="dialog" aria-modal="true" aria-label={title} onClick={() => setOpen(false)}>
          <img src={current} alt={title} onClick={(event) => event.stopPropagation()} />
          {count > 1 ? (
            <>
              <button type="button" className="place-nav is-prev" aria-label="Предыдущее фото" onClick={(event) => (event.stopPropagation(), go(-1))}>
                <Icon name="left" size={18} />
              </button>
              <button type="button" className="place-nav is-next" aria-label="Следующее фото" onClick={(event) => (event.stopPropagation(), go(1))}>
                <Icon name="right" size={18} />
              </button>
            </>
          ) : null}
          <button type="button" className="place-viewer-close" aria-label="Закрыть" onClick={() => setOpen(false)}>
            <Icon name="x" size={18} />
          </button>
        </div>
      ) : null}
    </div>
  )
}

/* ---------------------------------------------------------------------------
   Жалоба
   ------------------------------------------------------------------------ */

function ReportDialog({ target, onClose, onSent }) {
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [run, busy] = useAction()
  const send = async (event) => {
    event.preventDefault()
    const res = await run(() => api.post('/places/' + api.enc(target.placeId) + '/report', { reason, note, commentId: target.commentId || '' }), 'Жалоба отправлена')
    if (res) onSent()
  }
  return (
    <div className="backdrop" onClick={onClose}>
      <form className="dialog place-report" role="dialog" aria-modal="true" aria-labelledby="place-report-title" onClick={(event) => event.stopPropagation()} onSubmit={send}>
        <h3 id="place-report-title">{target.commentId ? 'Жалоба на комментарий' : 'Жалоба на место'}</h3>
        <div className="place-reasons" role="radiogroup" aria-label="Причина">
          {PLACE_REPORT_REASONS.map(([id, label]) => (
            <label key={id} className={reason === id ? 'is-on' : ''}>
              <input type="radio" name="place-report-reason" value={id} checked={reason === id} onChange={() => setReason(id)} />
              <span>{label}</span>
            </label>
          ))}
        </div>
        <textarea className="input" rows={3} maxLength={PLACE_LIMITS.note} placeholder="Подробности" aria-label="Подробности" value={note} onChange={(event) => setNote(event.target.value)} />
        <div className="row">
          <button type="button" className="btn" onClick={onClose}>
            Отмена
          </button>
          <button type="submit" className="btn danger" disabled={busy || !reason}>
            Отправить
          </button>
        </div>
      </form>
    </div>
  )
}

/* ---------------------------------------------------------------------------
   /places/:id
   ------------------------------------------------------------------------ */

export function PlacePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, isApproved } = useSession()
  const { rights } = useRights()
  const { data, error, setData } = useApi('/places/' + api.enc(id), [id])
  const viewerUrl = useMapViewer()
  const [comment, setComment] = useState('')
  const [report, setReport] = useState(null)
  const [run, busy] = useAction()
  const [confirm, dialog] = useConfirm()
  const place = data?.place
  useTitle(place?.title || 'Места')

  if (error) {
    return (
      <div className="stack">
        <div className="crumb">
          <Link to="/places">← Места</Link>
        </div>
        <ErrorNote error={error} />
      </div>
    )
  }
  if (!place) return <Loading />

  const reload = async () => {
    try {
      setData(await api.get('/places/' + api.enc(place.id)))
    } catch {
      /* the page keeps what it has */
    }
  }
  const own = Boolean(user) && place.author.toLowerCase() === user.nickname.toLowerCase()
  const mapUrl = viewerUrl ? viewerWith(viewerUrl, placeHash(place, 160)) : ''

  const like = async () => {
    const res = await run(() => api.post('/places/' + api.enc(place.id) + '/like'))
    if (res) setData({ place: { ...place, liked: res.liked, likes: res.likes } })
  }
  const remove = async () => {
    if (!(await confirm('Удалить место?', '«' + place.title + '» пропадёт вместе с комментариями.', 'Удалить'))) return
    if (await run(() => api.del('/places/' + api.enc(place.id)), 'Место удалено')) navigate('/places?mine=1')
  }
  const send = async (event) => {
    event.preventDefault()
    if (!comment.trim()) return
    const res = await run(() => api.post('/places/' + api.enc(place.id) + '/comments', { body: comment }))
    if (!res) return
    setData(res)
    setComment('')
  }
  const removeComment = async (item) => {
    if (!(await confirm('Удалить комментарий?', item.body.slice(0, 180)))) return
    const res = await run(() => api.del('/places/' + api.enc(place.id) + '/comments/' + api.enc(item.id)), 'Комментарий удалён')
    if (res) setData(res)
  }

  return (
    <div className="stack place-page">
      {dialog}
      {report ? <ReportDialog target={report} onClose={() => setReport(null)} onSent={() => (setReport(null), reload())} /> : null}

      <div className="crumb">
        <Link to="/places">← Места</Link>
      </div>

      {place.status === 'hidden' ? (
        <div className="panel place-hidden" role="status">
          <b>Скрыто модерацией</b>
          {place.hiddenReason ? <span>{place.hiddenReason}</span> : null}
          <span className="faint">Видят только авторы и модерация.</span>
        </div>
      ) : null}

      <header className="place-head">
        <div className="place-stamps">
          <Stamp tone="info">{kindLabel(place.kind)}</Stamp>
          <Stamp>{worldLabel(place.world)}</Stamp>
        </div>
        <h1>{place.title}</h1>
        <div className="place-byline">
          <PlayerHead nickname={place.author} size={22} />
          <Link to={playerLink(place.author)} className="mono">
            {place.author}
          </Link>
          <span className="num faint"><LocalDate value={place.createdAt} /></span>
          {place.updatedAt - place.createdAt > 60_000 ? <span className="faint">изменено <LocalDate format="ago" value={place.updatedAt} /></span> : null}
        </div>
      </header>

      <div className="place-layout">
        <div className="stack place-main">
          <Gallery images={place.images} title={place.title} />
          {place.description ? (
            <div className="panel">
              <article className="prose" dangerouslySetInnerHTML={{ __html: renderMarkup(place.description) }} />
            </div>
          ) : null}

          <div className="row place-actions">
            <button
              type="button"
              className={place.liked ? 'btn sm diamond' : 'btn sm'}
              aria-pressed={Boolean(place.liked)}
              aria-label={'Нравится: ' + place.likes}
              disabled={!isApproved || busy || place.status !== 'published'}
              onClick={like}
            >
              <Icon name="heart" size={13} /> <span className="num">{place.likes}</span>
            </button>
            {place.canEdit ? (
              <Link className="btn sm quiet" to={placeLink(place.id) + '/edit'}>
                <Icon name="edit" size={13} /> Править
              </Link>
            ) : null}
            {place.canDelete ? (
              <button type="button" className="btn sm quiet" disabled={busy} onClick={remove}>
                <Icon name="trash" size={13} /> Удалить
              </button>
            ) : null}
            {isApproved && !own ? (
              place.reported.place ? (
                <span className="hint">Жалоба отправлена</span>
              ) : (
                <button type="button" className="btn sm quiet" onClick={() => setReport({ placeId: place.id })}>
                  <Icon name="flag" size={13} /> Пожаловаться
                </button>
              )
            ) : null}
          </div>

          <section className="panel flush">
            <h2 className="title">
              Комментарии
              <span className="aside">{place.commentList.length ? comments(place.commentList.length) : 'пока нет'}</span>
            </h2>
            <div className="body stack" style={{ gap: 12 }}>
              {place.commentList.length ? (
                <div className="rows">
                  {place.commentList.map((item) => {
                    const mineComment = Boolean(user) && item.author.toLowerCase() === user.nickname.toLowerCase()
                    return (
                      <article key={item.id} className="place-comment">
                        <PlayerHead nickname={item.author} size={28} />
                        <div className="place-comment-body">
                          <div className="place-comment-head">
                            <Link to={playerLink(item.author)} className="mono">
                              {item.author}
                            </Link>
                            <span className="faint num"><LocalDate format="ago" value={item.createdAt} /></span>
                            <span className="place-comment-tools">
                              {isApproved && !mineComment ? (
                                place.reported.comments.includes(item.id) ? (
                                  <span className="hint">Жалоба отправлена</span>
                                ) : (
                                  <button type="button" className="btn quiet sm" aria-label={'Пожаловаться на комментарий ' + item.author} onClick={() => setReport({ placeId: place.id, commentId: item.id })}>
                                    <Icon name="flag" size={12} />
                                  </button>
                                )
                              ) : null}
                              {item.canDelete ? (
                                <button type="button" className="btn quiet sm" disabled={busy} aria-label={'Удалить комментарий ' + item.author} onClick={() => removeComment(item)}>
                                  <Icon name="trash" size={12} />
                                </button>
                              ) : null}
                            </span>
                          </div>
                          <p className="place-comment-text">{item.body}</p>
                        </div>
                      </article>
                    )
                  })}
                </div>
              ) : null}

              {place.status !== 'published' ? null : rights?.canComment ? (
                <form className="stack" style={{ gap: 8 }} onSubmit={send}>
                  <textarea className="input" rows={3} maxLength={PLACE_LIMITS.comment} placeholder="Комментарий" aria-label="Комментарий" value={comment} onChange={(event) => setComment(event.target.value)} />
                  <div className="row" style={{ justifyContent: 'flex-end' }}>
                    <button type="submit" className="btn go" disabled={busy || !comment.trim()}>
                      Отправить
                    </button>
                  </div>
                </form>
              ) : (
                <p className="dim place-note">{user ? rights?.commentReason || rights?.reason || '' : <Link to="/login">Войдите, чтобы комментировать.</Link>}</p>
              )}
            </div>
          </section>
        </div>

        <aside className="stack place-side">
          <section className="panel stack" style={{ gap: 10 }}>
            <h2 className="place-side-title">Координаты</h2>
            <p className="faint">{worldLabel(place.world)}</p>
            <Command label="Копировать" size="sm">{coordsText(place)}</Command>
            {mapUrl && place.world !== 'end' ? (
              <a className="btn sm" href={mapUrl} target="_blank" rel="noreferrer">
                <Icon name="map" size={13} /> Открыть на карте
              </a>
            ) : null}
          </section>
          {viewerUrl && place.world !== 'end' ? <PlaceMap key={place.world} place={place} viewerUrl={viewerUrl} height={260} /> : null}
          <section className="panel stack" style={{ gap: 8 }}>
            <h2 className="place-side-title">{place.coauthors.length ? 'Авторы' : 'Автор'}</h2>
            {[place.author, ...place.coauthors].map((name) => (
              <Link key={name} className="place-person" to={playerLink(name)}>
                <PlayerHead nickname={name} size={22} />
                <span className="mono">{name}</span>
              </Link>
            ))}
            <Link className="faint place-more" to={'/places?author=' + encodeURIComponent(place.author)}>
              Все места {place.author}
            </Link>
          </section>
          {place.tags.length ? (
            <section className="panel stack" style={{ gap: 8 }}>
              <h2 className="place-side-title">Теги</h2>
              <div className="place-tags">
                {place.tags.map((name) => (
                  <Link key={name} className="place-tag" to={'/places?tag=' + encodeURIComponent(name)}>
                    #{name}
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------------------
   /places/new и /places/:id/edit
   ------------------------------------------------------------------------ */

const blank = { title: '', kind: 'build', world: 'overworld', x: '', y: '', z: '', description: '', images: [], tags: '', coauthors: '' }
const numberText = (value) => (value === null || value === undefined ? '' : String(value))
const toNumber = (text) => {
  const raw = String(text ?? '').trim()
  if (!/^-?\d+$/.test(raw)) return null
  return Number(raw)
}

function ImagesField({ images, onChange }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const left = PLACE_LIMITS.images - images.length

  const add = async (files) => {
    const list = [...files].filter((file) => /^image\/(png|jpeg|gif|webp)$/.test(file.type)).slice(0, left)
    if (!list.length) {
      if (files.length) toast.error('Подойдут PNG, JPG, GIF или WebP.')
      return
    }
    setBusy(true)
    try {
      const uploaded = []
      for (let i = 0; i < list.length; i += 8) {
        const { attachments } = await api.upload(list.slice(i, i + 8))
        uploaded.push(...attachments.filter((a) => a.type === 'image').map((a) => a.url))
      }
      onChange([...images, ...uploaded].slice(0, PLACE_LIMITS.images))
    } catch (error) {
      toast.error(error)
    } finally {
      setBusy(false)
    }
  }
  const move = (index, step) => {
    const next = [...images]
    const [item] = next.splice(index, 1)
    next.splice(index + step, 0, item)
    onChange(next)
  }

  return (
    <div className="stack" style={{ gap: 8 }}>
      <div
        className="place-drop"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault()
          add(event.dataTransfer.files || [])
        }}
      >
        <input ref={input} type="file" hidden multiple accept="image/png,image/jpeg,image/gif,image/webp" onChange={(event) => (add(event.target.files || []), (event.target.value = ''))} />
        <button type="button" className="btn sm" disabled={busy || left <= 0} onClick={() => input.current?.click()}>
          <Icon name="image" size={13} /> {busy ? 'Загрузка…' : 'Добавить фото'}
        </button>
        <span className="hint">
          {images.length} из {PLACE_LIMITS.images}. Первое фото — обложка.
        </span>
      </div>
      {images.length ? (
        <div className="place-edit-shots">
          {images.map((src, index) => (
            <figure key={src} className={index === 0 ? 'is-cover' : ''}>
              <img src={src} alt="" />
              {index === 0 ? <figcaption>Обложка</figcaption> : null}
              <div className="place-edit-tools">
                {index > 0 ? (
                  <button type="button" className="btn quiet sm" aria-label="Сделать обложкой" title="Сделать обложкой" onClick={() => onChange([src, ...images.filter((item) => item !== src)])}>
                    <Icon name="star" size={12} />
                  </button>
                ) : null}
                <button type="button" className="btn quiet sm" aria-label="Левее" disabled={index === 0} onClick={() => move(index, -1)}>
                  <Icon name="left" size={12} />
                </button>
                <button type="button" className="btn quiet sm" aria-label="Правее" disabled={index === images.length - 1} onClick={() => move(index, 1)}>
                  <Icon name="right" size={12} />
                </button>
                <button type="button" className="btn quiet sm" aria-label="Убрать фото" onClick={() => onChange(images.filter((item) => item !== src))}>
                  <Icon name="x" size={12} />
                </button>
              </div>
            </figure>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export function PlaceEditPage() {
  const { id } = useParams()
  const editing = Boolean(id)
  const navigate = useNavigate()
  const { user } = useSession()
  const { rights } = useRights()
  const { data, error } = useApi(editing ? '/places/' + api.enc(id) : null, [id])
  const viewerUrl = useMapViewer()
  const [form, setForm] = useState(editing ? null : blank)
  const [paste, setPaste] = useState('')
  const [run, busy] = useAction()
  useTitle(editing ? 'Правка места' : 'Новое место')

  useEffect(() => {
    const p = data?.place
    if (!p) return
    setForm({ title: p.title, kind: p.kind, world: p.world, x: numberText(p.x), y: numberText(p.y), z: numberText(p.z), description: p.description, images: p.images, tags: p.tags.join(', '), coauthors: p.coauthors.join(', ') })
  }, [data])

  if (error) return <ErrorNote error={error} />
  if (editing && data?.place && !data.place.canEdit) return <ErrorNote error={{ message: 'Править может автор, соавторы и модерация.' }} />
  if (!form || !rights) return <Loading />
  const staffEdit = editing && data?.place && user && ![data.place.author, ...data.place.coauthors].some((n) => n.toLowerCase() === user.nickname.toLowerCase())
  if (!rights.canPublish && !staffEdit) {
    return (
      <div className="stack place-page">
        <div className="crumb">
          <Link to="/places">← Места</Link>
        </div>
        <div className="panel">
          <Empty title={editing ? 'Править нельзя' : 'Публиковать нельзя'}>{rights.reason}</Empty>
        </div>
      </div>
    )
  }

  const set = (patch) => setForm((current) => ({ ...current, ...patch }))
  const isAuthor = !editing || (user && data?.place?.author.toLowerCase() === user.nickname.toLowerCase()) || staffEdit
  const point = { x: toNumber(form.x), y: toNumber(form.y), z: toNumber(form.z), world: form.world }
  const hasPoint = point.x !== null && point.z !== null
  const ready = form.title.trim() && hasPoint
  const tagList = cleanTags(form.tags)

  const applyPaste = () => {
    const found = parseCoords(paste)
    if (!found || found.x === null || found.z === null) return
    set({ x: String(found.x), z: String(found.z), ...(found.y !== null ? { y: String(found.y) } : {}) })
    setPaste('')
  }

  const submit = async (event) => {
    event.preventDefault()
    const body = {
      title: form.title,
      kind: form.kind,
      world: form.world,
      x: point.x,
      y: point.y,
      z: point.z,
      description: form.description,
      images: form.images,
      tags: tagList,
      ...(isAuthor ? { coauthors: String(form.coauthors || '').split(/[\s,;]+/).filter(Boolean) } : {}),
    }
    const res = editing
      ? await run(() => api.patch('/places/' + api.enc(id), body), 'Сохранено')
      : await run(() => api.post('/places', body), 'Место опубликовано')
    if (res?.place) navigate(placeLink(res.place.id), { replace: editing })
  }

  const numberField = (key, label, required) => (
    <label className="field place-num">
      <span className="label">
        {label}
        {required ? null : <span className="faint"> · можно пусто</span>}
      </span>
      <input
        className="input num"
        inputMode="numeric"
        value={form[key]}
        onChange={(event) => {
          const raw = event.target.value.replace(/[^\d-]/g, '').replace(/(?!^)-/g, '')
          set({ [key]: raw })
        }}
        aria-label={label}
      />
    </label>
  )

  return (
    <form className="stack place-page place-form" onSubmit={submit}>
      <div className="crumb">
        <Link to={editing ? placeLink(id) : '/places'}>← {editing ? 'К месту' : 'Места'}</Link>
      </div>
      <header className="pagehead">
        <h1>{editing ? 'Правка места' : 'Новое место'}</h1>
      </header>

      <div className="place-layout">
        <div className="stack place-main">
          <section className="panel stack">
            <label className="field">
              <span className="label">Название</span>
              <input className="input" maxLength={PLACE_LIMITS.title} value={form.title} onChange={(event) => set({ title: event.target.value })} autoFocus={!editing} />
            </label>
            <div className="place-two">
              <label className="field">
                <span className="label">Тип</span>
                <Select className="select" value={form.kind} onChange={(event) => set({ kind: event.target.value })}>
                  {PLACE_KINDS.map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </Select>
              </label>
              <label className="field">
                <span className="label">Мир</span>
                <Select className="select" value={form.world} onChange={(event) => set({ world: event.target.value })}>
                  {PLACE_WORLDS.map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </Select>
              </label>
            </div>
          </section>

          <section className="panel stack">
            <h2 className="place-side-title">Где</h2>
            <div className="place-coords">
              {numberField('x', 'X', true)}
              {numberField('y', 'Y', false)}
              {numberField('z', 'Z', true)}
            </div>
            <div className="row place-paste">
              <input className="input" placeholder="Вставьте координаты: 120 64 -300" aria-label="Вставить координаты" value={paste} onChange={(event) => setPaste(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && (event.preventDefault(), applyPaste())} />
              <button type="button" className="btn sm" disabled={!paste.trim()} onClick={applyPaste}>
                Подставить
              </button>
            </div>
            {viewerUrl && form.world !== 'end' ? (
              <MapPicker
                viewerUrl={viewerUrl}
                value={point}
                title={form.title}
                onPick={(picked) =>
                  setForm((current) => ({
                    ...current,
                    world: picked.world || current.world,
                    ...(picked.x !== undefined ? { x: String(picked.x), z: String(picked.z), y: picked.y === null ? current.y : String(picked.y) } : {}),
                  }))
                }
              />
            ) : null}
          </section>

          <section className="panel stack">
            <h2 className="place-side-title">Фото</h2>
            <ImagesField images={form.images} onChange={(images) => set({ images })} />
          </section>

          <section className="panel stack">
            <h2 className="place-side-title">Описание</h2>
            <MarkupEditor value={form.description} onChange={(description) => set({ description })} rows={8} placeholder="Как найти, что внутри, чем пользоваться" />
          </section>
        </div>

        <aside className="stack place-side">
          <section className="panel stack">
            <label className="field">
              <span className="label">Теги</span>
              <input className="input" placeholder="ферма, железо" value={form.tags} onChange={(event) => set({ tags: event.target.value })} />
            </label>
            {tagList.length ? (
              <div className="place-tags">
                {tagList.map((name) => (
                  <span key={name} className="place-tag">#{name}</span>
                ))}
              </div>
            ) : null}
            {isAuthor ? (
              <label className="field">
                <span className="label">Соавторы</span>
                <input className="input" placeholder="Ники через запятую" value={form.coauthors} onChange={(event) => set({ coauthors: event.target.value })} />
                <span className="hint">Соавторы могут править место.</span>
              </label>
            ) : null}
          </section>
          <div className="place-save">
            <button type="submit" className="btn go" disabled={busy || !ready}>
              {editing ? 'Сохранить' : 'Опубликовать'}
            </button>
            {!hasPoint ? <span className="hint">Нужны X и Z.</span> : null}
          </div>
        </aside>
      </div>
    </form>
  )
}
