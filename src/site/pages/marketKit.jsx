import { LocalDate } from '../ui/LocalDate'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { plural } from '../lib/format'
import { searchItems } from '../lib/inventorySearch'
import { CURRENCIES, categoryOf, itemName, kindOf, priceText, stacks } from '../lib/market'
import { Icon, PlayerHead } from '../ui/kit'

/* ---- предметы: имена и иконки из атласа игры --------------------------- */

let catalog = null
let pending = null
const waiters = new Set()

function loadCatalog() {
  if (catalog || pending) return pending
  pending = api
    .get('/market/catalog')
    .then((data) => {
      catalog = data
      for (const wake of waiters) wake(data)
      return data
    })
    .catch(() => {
      pending = null
      return null
    })
  return pending
}

export function useCatalog() {
  const [data, setData] = useState(catalog)
  useEffect(() => {
    if (catalog) return undefined
    waiters.add(setData)
    loadCatalog()
    return () => waiters.delete(setData)
  }, [])
  return data
}

export const nameOf = (id, data) => itemName(id, data?.items)

/**
 * Клетка атласа предмета. Маяку генератор атласа записал текстуру стекла (совпадает с glass и glass_pane),
 * на тёмном фоне это пустая рамка, поэтому он считается предметом без иконки.
 */
const PLACEHOLDER_ICONS = new Set(['beacon'])
export const iconPos = (data, id) => (PLACEHOLDER_ICONS.has(id) ? null : data?.atlas?.index?.[id] || null)

export function ItemIcon({ id, size = 24, label }) {
  const data = useCatalog()
  const pos = iconPos(data, id)
  const name = label ?? nameOf(id, data)
  // Предмета нет в атласе или вместо иконки заглушка (маяк) — общая иконка блоков, как на обложке карточки.
  if (!pos) return data ? <span className="mkt-glyph is-generic" style={{ width: size, height: size }} role="img" aria-label={name} title={name}><Icon name="blocks" size={Math.round(size * 0.8)} /></span> : <span className="mkt-glyph is-blank" style={{ width: size, height: size }} aria-hidden="true" />
  const scale = size / data.atlas.cell
  return (
    <span
      className="mkt-glyph"
      role="img"
      aria-label={name}
      title={name}
      style={{
        width: size,
        height: size,
        backgroundImage: 'url(/market-atlas.png)',
        backgroundPosition: '-' + pos[0] * scale + 'px -' + pos[1] * scale + 'px',
        backgroundSize: data.atlas.width * scale + 'px ' + data.atlas.height * scale + 'px',
      }}
    />
  )
}

/** Поиск предмета по русскому или английскому названию. */
export function ItemPicker({ onPick, placeholder = 'Предмет: алмаз, элитры, шалкер…', autoFocus = false, onCancel }) {
  const data = useCatalog()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const list = useMemo(() => {
    if (!data) return []
    const items = Object.entries(data.items).map(([id, entry]) => ({ id, name: entry.ru || entry.en || id, nameEn: entry.en }))
    return query.trim() ? searchItems(items, query).slice(0, 40) : []
  }, [data, query])
  useEffect(() => setActive(0), [query])

  const pick = (item) => {
    if (!item) return
    onPick(item.id)
    setQuery('')
  }

  return (
    <div className="mkt-picker">
      <div className="mkt-picker-field">
        <Icon name="search" size={14} />
        <input
          className="input"
          value={query}
          autoFocus={autoFocus}
          placeholder={data ? placeholder : 'Загрузка предметов…'}
          aria-label="Поиск предмета"
          disabled={!data}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault()
              setActive((value) => Math.min(list.length - 1, value + 1))
            } else if (event.key === 'ArrowUp') {
              event.preventDefault()
              setActive((value) => Math.max(0, value - 1))
            } else if (event.key === 'Enter') {
              event.preventDefault()
              pick(list[active])
            } else if (event.key === 'Escape') {
              setQuery('')
              onCancel?.()
            }
          }}
        />
        {onCancel ? (
          <button type="button" className="btn quiet sm" onClick={onCancel} aria-label="Закрыть поиск предмета">
            <Icon name="x" size={12} />
          </button>
        ) : null}
      </div>
      {list.length ? (
        <ul className="mkt-picker-list" role="listbox" aria-label="Предметы">
          {list.map((item, index) => (
            <li key={item.id} role="option" aria-selected={index === active}>
              <button type="button" className={index === active ? 'on' : ''} onMouseEnter={() => setActive(index)} onClick={() => pick(item)}>
                <ItemIcon id={item.id} size={24} label="" />
                <span>{item.name}</span>
                <small className="mono">{item.id}</small>
              </button>
            </li>
          ))}
        </ul>
      ) : query.trim() && data ? (
        <p className="mkt-picker-none">Ничего не нашлось</p>
      ) : null}
    </div>
  )
}

/** Быстрый выбор валюты. */
export function CurrencyChips({ value, onChange }) {
  const data = useCatalog()
  return (
    <div className="mkt-currencies" role="radiogroup" aria-label="В чём цена">
      {CURRENCIES.map((id) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} className={value === id ? 'on' : ''} onClick={() => onChange(id)} title={nameOf(id, data)}>
          <ItemIcon id={id} size={20} label="" />
          <span>{nameOf(id, data)}</span>
        </button>
      ))}
    </div>
  )
}

/* ---- цена и карточка ---------------------------------------------------- */

export const KIND_TONE = { sell: 'on', buy: 'info', trade: 'warn', service: '' }

export function KindBadge({ kind }) {
  return <span className={'badge mkt-kind ' + (KIND_TONE[kind] ?? '')}>{kindOf(kind).label}</span>
}

export function Price({ listing, size = 22, big = false }) {
  const data = useCatalog()
  const text = priceText(listing, data?.items)
  if (listing.priceKind !== 'items' || !listing.priceAmount) {
    return <span className={'mkt-price is-word' + (big ? ' is-big' : '')}>{text}</span>
  }
  const extra = stacks(listing.priceAmount)
  return (
    <span className={'mkt-price' + (big ? ' is-big' : '')}>
      <ItemIcon id={listing.priceItem} size={size} />
      <b className="num">{listing.priceAmount}</b>
      <span className="mkt-price-name">{nameOf(listing.priceItem, data)}</span>
      {extra ? <span className="mkt-price-stacks num">{extra}</span> : null}
    </span>
  )
}

export const doneLabel = (listing) => (listing.closedReason === 'done' ? kindOf(listing.kind).done : 'Закрыто')

export function ListingCard({ listing, preview = false }) {
  const data = useCatalog()
  const hasIcon = (id) => !data || Boolean(iconPos(data, id))
  const cover = listing.photos?.[0]
  const glyph = listing.goods?.[0]?.id || (listing.priceKind === 'items' ? listing.priceItem : '')
  const body = (
    <>
      <div className="mkt-cover">
        {cover ? <img src={cover} alt="" loading="lazy" /> : <span className="mkt-cover-glyph">{glyph && hasIcon(glyph) ? <ItemIcon id={glyph} size={64} /> : <Icon name="blocks" size={40} />}</span>}
        <KindBadge kind={listing.kind} />
        {listing.photos?.length > 1 ? <span className="mkt-cover-count num"><Icon name="image" size={11} /> {listing.photos.length}</span> : null}
        {listing.status === 'closed' ? <span className="mkt-cover-state">{doneLabel(listing)}</span> : null}
        {listing.status === 'removed' ? <span className="mkt-cover-state is-stop">Снято</span> : null}
      </div>
      <div className="mkt-card-body">
        <span className="mkt-card-cat">{categoryOf(listing.category).label}</span>
        <h3 className="mkt-card-title">{listing.title || 'Без заголовка'}</h3>
        <Price listing={listing} size={18} />
        <div className="mkt-card-meta">
          <PlayerHead nickname={listing.author} size={18} />
          <span className="mkt-card-author">{listing.author}</span>
          {listing.bumpedAt ? <span className="faint"><LocalDate format="ago" value={listing.bumpedAt} /></span> : null}
          {listing.saves ? (
            <span className={'mkt-card-saves num' + (listing.savedByMe ? ' is-mine' : '')} aria-label={listing.saves + ' ' + plural(listing.saves, 'отметка', 'отметки', 'отметок')}>
              <Icon name="heart" size={11} /> {listing.saves}
            </span>
          ) : null}
        </div>
      </div>
    </>
  )
  if (preview) return <article className="mkt-card is-preview">{body}</article>
  return (
    <Link className={'mkt-card' + (listing.status !== 'active' ? ' is-off' : '')} to={'/market/' + encodeURIComponent(listing.id)}>
      {body}
    </Link>
  )
}

/** Картинка во весь экран: стрелки листают, Esc закрывает. */
export function Lightbox({ photos, index, onIndex, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    ref.current?.focus()
    const onKey = (event) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'ArrowRight') onIndex((index + 1) % photos.length)
      if (event.key === 'ArrowLeft') onIndex((index - 1 + photos.length) % photos.length)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [index, photos.length, onClose, onIndex])
  return (
    <div className="mkt-lightbox" role="dialog" aria-modal="true" aria-label="Фото" tabIndex={-1} ref={ref} onClick={onClose}>
      <img src={photos[index]} alt="" onClick={(event) => event.stopPropagation()} />
      {photos.length > 1 ? (
        <>
          <button type="button" className="mkt-lightbox-nav is-prev" aria-label="Предыдущее фото" onClick={(event) => { event.stopPropagation(); onIndex((index - 1 + photos.length) % photos.length) }}>
            <Icon name="left" size={20} />
          </button>
          <button type="button" className="mkt-lightbox-nav is-next" aria-label="Следующее фото" onClick={(event) => { event.stopPropagation(); onIndex((index + 1) % photos.length) }}>
            <Icon name="right" size={20} />
          </button>
          <span className="mkt-lightbox-count num">{index + 1} / {photos.length}</span>
        </>
      ) : null}
      <button type="button" className="mkt-lightbox-close btn quiet" aria-label="Закрыть" onClick={onClose}>
        <Icon name="x" size={16} />
      </button>
    </div>
  )
}
