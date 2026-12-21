import { LocalDate } from '../ui/LocalDate'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../lib/api'
import { fmtDayMonth, fmtTime, plural } from '../lib/format'
import { BUMP_MS, CATEGORIES, CURRENCIES, KINDS, REPORT_REASONS, SORTS, categoryOf, contactDraft, kindOf, placeLink, stacks, worldOf } from '../lib/market'
import { useAction, useInitialData, useSession, useTitle } from '../lib/state'
import { Empty, ErrorNote, Icon, Loading, PlayerHead, useConfirm } from '../ui/kit'
import { ItemIcon, KindBadge, Lightbox, ListingCard, Price, doneLabel, nameOf, useCatalog } from './marketKit'
import './Market.css'
import { Select } from '../ui/Select.jsx'

const word = (n) => n + ' ' + plural(n, 'объявление', 'объявления', 'объявлений')
const PAGE = 24

/* ---------------------------------------------------------------------------
   /market — лента с поиском и фильтрами
   ------------------------------------------------------------------------ */

function useMarketQuery() {
  const [params, setParams] = useSearchParams()
  const get = (key) => params.get(key) || ''
  const filters = {
    kind: get('kind'),
    category: get('category'),
    q: get('q'),
    sort: get('sort') || 'new',
    currency: get('currency'),
    item: get('item'),
    author: get('author'),
    photos: get('photos') === '1',
  }
  const set = (patch) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(patch)) {
      if (value === '' || value === false || value == null || (key === 'sort' && value === 'new')) next.delete(key)
      else next.set(key, value === true ? '1' : String(value))
    }
    setParams(next, { replace: true })
  }
  return [filters, set]
}

function toQuery(filters, offset) {
  const out = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value === '' || value === false) continue
    out.set(key, value === true ? '1' : value)
  }
  out.set('offset', String(offset))
  out.set('limit', String(PAGE))
  return out.toString()
}

export function MarketPage() {
  useTitle('Объявления')
  const { user, isApproved } = useSession()
  const data = useCatalog()
  const [filters, setFilters] = useMarketQuery()
  const [text, setText] = useState(filters.q)
  const key = toQuery(filters, 0)
  const initial = useInitialData('/market?' + key)
  const [state, setState] = useState(initial || { listings: [], total: 0, counts: null, me: null, loading: true, error: null })
  const [more, setMore] = useState(false)
  const seq = useRef(0)

  useEffect(() => setText(filters.q), [filters.q])
  useEffect(() => {
    const id = setTimeout(() => {
      if (text.trim() !== filters.q) setFilters({ q: text.trim() })
    }, 300)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text])

  useEffect(() => {
    const mine = ++seq.current
    setState((s) => ({ ...s, loading: true, error: null }))
    api
      .get('/market?' + key)
      .then((res) => mine === seq.current && setState({ ...res, loading: false, error: null }))
      .catch((error) => mine === seq.current && setState((s) => ({ ...s, loading: false, error })))
  }, [key])

  const loadMore = async () => {
    setMore(true)
    try {
      const res = await api.get('/market?' + toQuery(filters, state.listings.length))
      setState((s) => ({ ...s, listings: [...s.listings, ...res.listings], total: res.total }))
    } finally {
      setMore(false)
    }
  }

  const counts = state.counts
  const filtered = Boolean(filters.kind || filters.category || filters.q || filters.currency || filters.item || filters.author || filters.photos)
  const canPost = Boolean(state.me?.canPost)

  return (
    <div className="stack mkt-page" style={{ gap: 14 }}>
      <header className="pagehead">
        <h1>Объявления</h1>
        <div className="row" style={{ gap: 8 }}>
          {isApproved ? (
            <Link className="btn" to="/market/mine">
              <Icon name="user" size={13} /> Мои
            </Link>
          ) : null}
          {isApproved ? (
            canPost ? (
              <Link className="btn go" to="/market/new">
                <Icon name="plus" size={13} /> Разместить
              </Link>
            ) : state.me ? (
              <button type="button" className="btn go" disabled title={state.me.reason}>
                <Icon name="plus" size={13} /> Разместить
              </button>
            ) : null
          ) : user ? null : (
            <Link className="btn" to="/login" state={{ from: '/market' }}>
              Войти
            </Link>
          )}
        </div>
      </header>

      {state.me && !state.me.canPost ? <div className="notice mkt-refusal" role="status">{state.me.reason}</div> : null}

      <div className="mkt-filters">
        <div className="seg mkt-kinds" role="group" aria-label="Вид">
          <button type="button" aria-pressed={!filters.kind} onClick={() => setFilters({ kind: '' })}>
            Все{counts ? <span className="num">{counts.all}</span> : null}
          </button>
          {KINDS.map((kind) => (
            <button key={kind.id} type="button" aria-pressed={filters.kind === kind.id} onClick={() => setFilters({ kind: filters.kind === kind.id ? '' : kind.id })}>
              {kind.label}
              {counts?.kinds?.[kind.id] ? <span className="num">{counts.kinds[kind.id]}</span> : null}
            </button>
          ))}
        </div>

        <div className="mkt-filter-row">
          <label className="mkt-search">
            <Icon name="search" size={14} />
            <input type="search" value={text} placeholder="Название, предмет или ник" aria-label="Поиск по объявлениям" onChange={(event) => setText(event.target.value)} />
          </label>
          <Select className="select" aria-label="Категория" value={filters.category} onChange={(event) => setFilters({ category: event.target.value })}>
            <option value="">Все категории</option>
            {CATEGORIES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}{counts?.categories?.[item.id] ? ' · ' + counts.categories[item.id] : ''}
              </option>
            ))}
          </Select>
          <Select className="select" aria-label="Цена в" value={filters.currency} onChange={(event) => setFilters({ currency: event.target.value })}>
            <option value="">Цена в чём угодно</option>
            {CURRENCIES.map((id) => (
              <option key={id} value={id}>Цена: {nameOf(id, data)}</option>
            ))}
          </Select>
          <Select className="select" aria-label="Сортировка" value={filters.sort} onChange={(event) => setFilters({ sort: event.target.value })}>
            {SORTS.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </Select>
          <label className="toggle">
            <input type="checkbox" checked={filters.photos} onChange={(event) => setFilters({ photos: event.target.checked })} />
            С фото
          </label>
        </div>

        {filters.item || filters.author ? (
          <div className="mkt-active-filters">
            {filters.item ? (
              <button type="button" className="mkt-chip" onClick={() => setFilters({ item: '' })} aria-label={'Убрать фильтр: ' + nameOf(filters.item, data)}>
                <ItemIcon id={filters.item} size={18} label="" /> {nameOf(filters.item, data)} <Icon name="x" size={10} />
              </button>
            ) : null}
            {filters.author ? (
              <button type="button" className="mkt-chip" onClick={() => setFilters({ author: '' })} aria-label={'Убрать фильтр: ' + filters.author}>
                <PlayerHead nickname={filters.author} size={18} /> {filters.author} <Icon name="x" size={10} />
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {state.error ? <ErrorNote error={state.error} /> : null}
      {state.loading && !state.listings.length ? <Loading /> : null}

      {!state.loading || state.listings.length ? (
        state.listings.length ? (
          <>
            <p className="mkt-total faint">{word(state.total)}</p>
            <div className={'mkt-grid' + (state.loading ? ' is-loading' : '')}>
              {state.listings.map((listing) => (
                <ListingCard key={listing.id} listing={listing} />
              ))}
            </div>
            {state.listings.length < state.total ? (
              <div className="row" style={{ justifyContent: 'center' }}>
                <button type="button" className="btn" disabled={more} onClick={loadMore}>
                  {more ? 'Загрузка…' : 'Показать ещё'}
                </button>
              </div>
            ) : null}
          </>
        ) : !state.error ? (
          filtered ? (
            <Empty title="Ничего не нашлось">
              <button type="button" className="btn sm" onClick={() => { setText(''); setFilters({ kind: '', category: '', q: '', currency: '', item: '', author: '', photos: false }) }}>
                Сбросить фильтры
              </button>
            </Empty>
          ) : (
            <Empty title="Объявлений пока нет">
              {canPost ? (
                <Link className="btn go sm" to="/market/new">
                  Разместить первое
                </Link>
              ) : null}
            </Empty>
          )
        ) : null
      ) : null}
    </div>
  )
}

/* ---------------------------------------------------------------------------
   /market/:id — объявление
   ------------------------------------------------------------------------ */

function ReportDialog({ onSend, onClose, busy }) {
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  useEffect(() => {
    const onKey = (event) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="backdrop" onClick={onClose}>
      <form
        className="dialog mkt-report"
        role="dialog"
        aria-modal="true"
        aria-label="Жалоба"
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault()
          if (reason) onSend({ reason, note })
        }}
      >
        <h3>Жалоба на объявление</h3>
        <div className="mkt-report-reasons" role="radiogroup" aria-label="Причина">
          {REPORT_REASONS.map((item) => (
            <label key={item.id} className={'mkt-radio' + (reason === item.id ? ' on' : '')}>
              <input type="radio" name="reason" value={item.id} checked={reason === item.id} onChange={() => setReason(item.id)} />
              {item.label}
            </label>
          ))}
        </div>
        <label className="field">
          <span className="label">Подробности</span>
          <textarea className="textarea" rows={3} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
        <div className="row">
          <button type="button" className="btn" onClick={onClose}>
            Отмена
          </button>
          <button type="submit" className="btn danger" disabled={!reason || busy}>
            Отправить
          </button>
        </div>
      </form>
    </div>
  )
}

function CloseDialog({ listing, onPick, onClose }) {
  useEffect(() => {
    const onKey = (event) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="dialog" role="alertdialog" aria-modal="true" aria-label="Закрыть объявление" onClick={(event) => event.stopPropagation()}>
        <h3>Закрыть объявление</h3>
        <div className="mkt-close-options">
          <button type="button" className="btn go" autoFocus onClick={() => onPick('done')}>
            <Icon name="check" size={13} /> {kindOf(listing.kind).done}
          </button>
          <button type="button" className="btn" onClick={() => onPick('cancelled')}>
            Больше не актуально
          </button>
        </div>
        <div className="row">
          <button type="button" className="btn quiet" onClick={onClose}>
            Отмена
          </button>
        </div>
      </div>
    </div>
  )
}

function StaffRemove({ onDone, onClose, busy }) {
  const [reason, setReason] = useState('')
  const options = ['Продажа за реальные деньги', 'Обман', 'Дюп или запрещённые предметы', 'Спам или дубль', 'Оскорбления']
  return (
    <div className="backdrop" onClick={onClose}>
      <form className="dialog" role="dialog" aria-modal="true" aria-label="Снять объявление" onClick={(event) => event.stopPropagation()} onSubmit={(event) => { event.preventDefault(); if (reason.trim()) onDone(reason.trim()) }}>
        <h3>Снять с публикации</h3>
        <label className="field">
          <span className="label">Причина — её увидит автор</span>
          <input className="input" autoFocus maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} />
        </label>
        <div className="mkt-reason-options">
          {options.map((option) => (
            <button key={option} type="button" className={reason === option ? 'on' : ''} onClick={() => setReason(option)}>
              {option}
            </button>
          ))}
        </div>
        <div className="row">
          <button type="button" className="btn" onClick={onClose}>
            Отмена
          </button>
          <button type="submit" className="btn danger" disabled={!reason.trim() || busy}>
            Снять
          </button>
        </div>
      </form>
    </div>
  )
}

export function MarketItemPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, isApproved } = useSession()
  const data = useCatalog()
  const initial = useInitialData('/market/' + api.enc(id))
  const [state, setState] = useState(initial)
  const [error, setError] = useState(null)
  const [photo, setPhoto] = useState(0)
  const [zoom, setZoom] = useState(false)
  const [dialog, setDialog] = useState('')
  const [run, busy] = useAction()
  const [confirm, confirmDialog] = useConfirm()

  const load = useCallback(() => {
    api
      .get('/market/' + api.enc(id))
      .then((res) => {
        setState(res)
        setError(null)
      })
      .catch(setError)
  }, [id])
  useEffect(() => {
    setState(initial || null)
    setPhoto(0)
    load()
  }, [load, initial])

  const listing = state?.listing
  useTitle(listing?.title || 'Объявление')

  if (error) {
    return (
      <div className="stack" style={{ gap: 12 }}>
        <div className="crumb"><Link to="/market">← Объявления</Link></div>
        <ErrorNote error={error} />
      </div>
    )
  }
  if (!listing) return <Loading />

  const me = state.me
  const own = Boolean(me?.own)
  const kind = kindOf(listing.kind)
  const photos = listing.photos || []
  const apply = (res) => res?.listing && setState((s) => ({ ...s, listing: res.listing }))
  const nextBump = listing.bumpedAt + BUMP_MS
  const canBump = Date.now() >= nextBump
  const map = placeLink(state.mapPublicUrl, listing)

  const contact = () => {
    const key = 'ml-draft:dm:' + listing.author.toLowerCase()
    try {
      if (!localStorage.getItem(key)) localStorage.setItem(key, contactDraft(listing, 'https://maybe-land.ru'))
    } catch {
      /* без localStorage просто откроем диалог */
    }
    navigate('/messages/' + encodeURIComponent(listing.author))
  }

  const remove = async () => {
    if (!(await confirm('Удалить объявление?', 'Оно пропадёт насовсем, вместе с отметками.'))) return
    if (await run(() => api.del('/market/' + api.enc(listing.id)), 'Объявление удалено')) navigate('/market/mine')
  }

  return (
    <div className="stack mkt-item" style={{ gap: 14 }}>
      {confirmDialog}
      {dialog === 'report' ? (
        <ReportDialog
          busy={busy}
          onClose={() => setDialog('')}
          onSend={async (body) => {
            if (await run(() => api.post('/market/' + api.enc(listing.id) + '/report', body), 'Жалоба отправлена')) {
              setDialog('')
              setState((s) => ({ ...s, me: { ...s.me, reported: true } }))
            }
          }}
        />
      ) : null}
      {dialog === 'close' ? (
        <CloseDialog
          listing={listing}
          onClose={() => setDialog('')}
          onPick={async (reason) => {
            setDialog('')
            apply(await run(() => api.post('/market/' + api.enc(listing.id) + '/close', { reason }), 'Объявление закрыто'))
          }}
        />
      ) : null}
      {dialog === 'takedown' ? (
        <StaffRemove
          busy={busy}
          onClose={() => setDialog('')}
          onDone={async (reason) => {
            const res = null
            if (res) {
              setDialog('')
              apply(res)
            }
          }}
        />
      ) : null}
      {zoom && photos.length ? <Lightbox photos={photos} index={photo} onIndex={setPhoto} onClose={() => setZoom(false)} /> : null}

      <div className="crumb">
        <Link to="/market">← Объявления</Link>
      </div>

      {listing.status === 'removed' ? (
        <div className="notice mkt-removed" role="status">
          <b>Снято модератором</b>
          {listing.removedReason ? <span>{listing.removedReason}</span> : null}
        </div>
      ) : null}
      {listing.status === 'closed' ? (
        <div className="notice" role="status">
          <b>{doneLabel(listing)}</b>
          {listing.closedAt ? <span className="num"><LocalDate value={listing.closedAt} /></span> : null}
        </div>
      ) : null}

      <div className="mkt-item-layout">
        <section className="mkt-gallery">
          {photos.length ? (
            <>
              <button type="button" className="mkt-gallery-main" onClick={() => setZoom(true)} aria-label="Открыть фото">
                <img src={photos[photo]} alt="" />
              </button>
              {photos.length > 1 ? (
                <div className="mkt-gallery-thumbs">
                  {photos.map((url, index) => (
                    <button key={url} type="button" className={index === photo ? 'on' : ''} aria-label={'Фото ' + (index + 1)} aria-pressed={index === photo} onClick={() => setPhoto(index)}>
                      <img src={url} alt="" loading="lazy" />
                    </button>
                  ))}
                </div>
              ) : null}
            </>
          ) : (
            <div className="mkt-gallery-empty">
              {listing.goods?.length ? listing.goods.slice(0, 4).map((item) => <ItemIcon key={item.id} id={item.id} size={listing.goods.length > 1 ? 56 : 96} />) : listing.priceKind === 'items' ? <ItemIcon id={listing.priceItem} size={96} /> : <Icon name="blocks" size={56} />}
            </div>
          )}
        </section>

        <section className="mkt-summary panel">
          <div className="mkt-summary-badges">
            <KindBadge kind={listing.kind} />
            <Link className="badge" to={'/market?category=' + listing.category}>{categoryOf(listing.category).label}</Link>
          </div>
          <h1 className="mkt-item-title">{listing.title}</h1>

          <div className="mkt-price-block">
            <span className="label">{kind.price}</span>
            <Price listing={listing} size={28} big />
            {listing.priceNote ? <p className="mkt-price-note">{listing.priceNote}</p> : null}
          </div>

          <div className="mkt-actions">
            {own ? (
              <>
                {listing.status !== 'removed' ? (
                  <Link className="btn" to={'/market/' + encodeURIComponent(listing.id) + '/edit'}>
                    <Icon name="edit" size={13} /> Править
                  </Link>
                ) : null}
                {listing.status === 'active' ? (
                  <>
                    <button type="button" className="btn" disabled={busy || !canBump} title={canBump ? '' : 'Поднять снова можно ' + fmtDayMonth(nextBump) + ' в ' + fmtTime(nextBump)} onClick={async () => apply(await run(() => api.post('/market/' + api.enc(listing.id) + '/bump'), 'Объявление поднято'))}>
                      <Icon name="arrow" size={13} style={{ transform: 'rotate(-90deg)' }} /> Поднять
                    </button>
                    <button type="button" className="btn" disabled={busy} onClick={() => setDialog('close')}>
                      <Icon name="check" size={13} /> Закрыть
                    </button>
                  </>
                ) : null}
                {listing.status === 'closed' ? (
                  <button type="button" className="btn go" disabled={busy || !me.canPost} title={me.canPost ? '' : me.reason} onClick={async () => apply(await run(() => api.post('/market/' + api.enc(listing.id) + '/reopen'), 'Объявление снова открыто'))}>
                    Открыть снова
                  </button>
                ) : null}
                {listing.status !== 'removed' ? (
                  <button type="button" className="btn quiet" disabled={busy} onClick={remove}>
                    <Icon name="trash" size={13} /> Удалить
                  </button>
                ) : null}
                {listing.status === 'active' && !canBump ? <p className="hint mkt-actions-hint">Поднять снова — {fmtDayMonth(nextBump)} в {fmtTime(nextBump)}</p> : null}
              </>
            ) : (
              <>
                {listing.status === 'active' ? (
                  isApproved ? (
                    <button type="button" className="btn go" onClick={contact}>
                      <Icon name="send" size={13} /> Написать автору
                    </button>
                  ) : (
                    <Link className="btn go" to={user ? '/apply' : '/login'} state={{ from: '/market/' + listing.id }}>
                      <Icon name="send" size={13} /> Написать автору
                    </Link>
                  )
                ) : null}
                <button
                  type="button"
                  className={listing.savedByMe ? 'btn diamond' : 'btn'}
                  aria-pressed={Boolean(listing.savedByMe)}
                  disabled={!isApproved || busy}
                  title={isApproved ? '' : 'Отмечать могут игроки с одобренной заявкой'}
                  onClick={async () => apply(await run(() => api.post('/market/' + api.enc(listing.id) + '/save')))}
                >
                  <Icon name="heart" size={13} /> {listing.savedByMe ? 'В избранном' : 'В избранное'}
                  {listing.saves ? <span className="num">{listing.saves}</span> : null}
                </button>
                {isApproved && listing.status === 'active' ? (
                  <button type="button" className="btn quiet" disabled={Boolean(me?.reported)} onClick={() => setDialog('report')}>
                    <Icon name="flag" size={13} /> {me?.reported ? 'Жалоба отправлена' : 'Пожаловаться'}
                  </button>
                ) : null}
              </>
            )}
          </div>

          <Link className="mkt-author" to={'/players/' + encodeURIComponent(listing.author)}>
            <PlayerHead nickname={listing.author} size={40} />
            <span>
              <b>{listing.author}</b>
              <small className="faint">{word(state.authorActive)}</small>
            </span>
          </Link>

          <dl className="mkt-facts">
            <div>
              <dt>Опубликовано</dt>
              <dd className="num"><LocalDate value={listing.createdAt} /></dd>
            </div>
            {listing.updatedAt - listing.createdAt > 60_000 ? (
              <div>
                <dt>Изменено</dt>
                <dd className="num"><LocalDate value={listing.updatedAt} /></dd>
              </div>
            ) : null}
            <div>
              <dt>Просмотры</dt>
              <dd className="num">{listing.views}</dd>
            </div>
          </dl>
        </section>
      </div>

      {listing.goods?.length ? (
        <section className="panel flush">
          <h2 className="title">
            {kind.goods}
            <span className="aside">{listing.goods.length}</span>
          </h2>
          <ul className="mkt-goods">
            {listing.goods.map((item) => (
              <li key={item.id}>
                <Link to={'/market?item=' + item.id} title="Другие объявления с этим предметом">
                  <ItemIcon id={item.id} size={32} />
                  <span className="mkt-goods-name">{nameOf(item.id, data)}</span>
                  <span className="mkt-goods-count num">
                    × {item.count}
                    {stacks(item.count) ? <small className="faint"> · {stacks(item.count)}</small> : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {listing.body ? (
        <section className="panel">
          <h2 className="title">Описание</h2>
          <p className="mkt-body">{listing.body}</p>
        </section>
      ) : null}

      {listing.x !== null ? (
        <section className="panel mkt-place">
          <h2 className="title">Где забрать</h2>
          <div className="mkt-place-row">
            <span className="badge">{worldOf(listing.world)?.label || 'Верхний мир'}</span>
            <code className="mono">
              {listing.x} {listing.y ?? '~'} {listing.z}
            </code>
            {map ? (
              <a className="btn sm" href={map} target="_blank" rel="noreferrer">
                <Icon name="map" size={13} /> На карте
              </a>
            ) : null}
          </div>
        </section>
      ) : null}

      {state.more?.length ? (
        <section className="stack" style={{ gap: 10 }}>
          <div className="row between">
            <h2 className="mkt-subhead">Ещё у {listing.author}</h2>
            {state.authorActive > state.more.length + (listing.status === 'active' ? 1 : 0) ? (
              <Link to={'/market?author=' + encodeURIComponent(listing.author)} className="faint">
                Все
              </Link>
            ) : null}
          </div>
          <div className="mkt-grid">
            {state.more.map((item) => (
              <ListingCard key={item.id} listing={item} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  )
}

/* ---------------------------------------------------------------------------
   /market/mine — мои объявления и избранное
   ------------------------------------------------------------------------ */

const TABS = [
  ['active', 'Активные'],
  ['closed', 'Закрытые'],
  ['removed', 'Снятые'],
  ['saved', 'Избранное'],
]

export function MarketMinePage() {
  useTitle('Мои объявления')
  const [params, setParams] = useSearchParams()
  const tab = TABS.some(([id]) => id === params.get('tab')) ? params.get('tab') : 'active'
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  useEffect(() => {
    api.get('/market/mine').then(setData).catch(setError)
  }, [])
  const list = data?.[tab] || []
  const visible = useMemo(() => TABS.filter(([id]) => id !== 'removed' || data?.removed?.length), [data])

  return (
    <div className="stack mkt-page" style={{ gap: 14 }}>
      <div className="crumb">
        <Link to="/market">← Объявления</Link>
      </div>
      <header className="pagehead">
        <h1>Мои объявления</h1>
        {data?.me?.canPost ? (
          <Link className="btn go" to="/market/new">
            <Icon name="plus" size={13} /> Разместить
          </Link>
        ) : null}
      </header>
      {data?.me && !data.me.canPost ? <div className="notice mkt-refusal" role="status">{data.me.reason}</div> : null}
      {error ? <ErrorNote error={error} /> : null}
      {!data && !error ? <Loading /> : null}
      {data ? (
        <>
          <div className="seg mkt-kinds" role="group" aria-label="Раздел">
            {visible.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={tab === id} onClick={() => setParams(id === 'active' ? {} : { tab: id }, { replace: true })}>
                {label}
                {data[id]?.length ? <span className="num">{data[id].length}</span> : null}
              </button>
            ))}
          </div>
          {list.length ? (
            <div className="mkt-grid">
              {list.map((listing) => (
                <div key={listing.id} className="mkt-mine-cell">
                  <ListingCard listing={listing} />
                  {listing.status === 'removed' && listing.removedReason ? <p className="mkt-mine-reason">Снято: {listing.removedReason}</p> : null}
                </div>
              ))}
            </div>
          ) : (
            <Empty title={{ active: 'Активных объявлений нет', closed: 'Закрытых нет', removed: 'Снятых нет', saved: 'В избранном пусто' }[tab]}>
              {tab === 'active' && data.me?.canPost ? (
                <Link className="btn go sm" to="/market/new">
                  Разместить
                </Link>
              ) : tab === 'saved' ? (
                <Link className="btn sm" to="/market">
                  К объявлениям
                </Link>
              ) : null}
            </Empty>
          )}
        </>
      ) : null}
    </div>
  )
}
