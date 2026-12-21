import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { CATEGORIES, KINDS, LIMITS, PRICE_KINDS, WORLDS, kindOf, stacks } from '../lib/market'
import { useAction, useSession, useTitle, useToast } from '../lib/state'
import { ErrorNote, Icon, Loading } from '../ui/kit'
import { CurrencyChips, ItemIcon, ItemPicker, ListingCard, nameOf, useCatalog } from './marketKit'
import './Market.css'
import { Select } from '../ui/Select.jsx'

const EMPTY = {
  kind: 'sell',
  category: '',
  title: '',
  body: '',
  priceKind: 'items',
  priceAmount: '',
  priceItem: 'diamond',
  priceNote: '',
  goods: [],
  photos: [],
  world: 'overworld',
  x: '',
  y: '',
  z: '',
}

const fromListing = (listing) => ({
  ...EMPTY,
  ...listing,
  priceAmount: listing.priceAmount ?? '',
  priceItem: listing.priceItem || 'diamond',
  world: listing.world || 'overworld',
  x: listing.x ?? '',
  y: listing.y ?? '',
  z: listing.z ?? '',
})

function Photos({ photos, onChange }) {
  const toast = useToast()
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const room = LIMITS.photos - photos.length

  const upload = async (files) => {
    const chosen = [...files].filter((file) => /^image\/(png|jpeg|gif|webp)$/.test(file.type)).slice(0, room)
    if (!chosen.length) return
    setBusy(true)
    try {
      const { attachments } = await api.upload(chosen)
      onChange([...photos, ...attachments.filter((item) => item.type === 'image').map((item) => item.url)].slice(0, LIMITS.photos))
    } catch (error) {
      toast.error(error)
    } finally {
      setBusy(false)
    }
  }
  const move = (index, step) => {
    const next = [...photos]
    const [item] = next.splice(index, 1)
    next.splice(index + step, 0, item)
    onChange(next)
  }

  return (
    <div
      className={'mkt-photos' + (over ? ' is-over' : '')}
      onDragOver={(event) => {
        if (!room) return
        event.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        setOver(false)
        upload(event.dataTransfer.files)
      }}
    >
      {photos.map((url, index) => (
        <figure key={url} className="mkt-photo">
          <img src={url} alt="" />
          {index === 0 ? <span className="mkt-photo-cover">Обложка</span> : null}
          <div className="mkt-photo-tools">
            <button type="button" disabled={index === 0} aria-label="Левее" onClick={() => move(index, -1)}>
              <Icon name="left" size={12} />
            </button>
            <button type="button" disabled={index === photos.length - 1} aria-label="Правее" onClick={() => move(index, 1)}>
              <Icon name="right" size={12} />
            </button>
            <button type="button" aria-label="Убрать фото" onClick={() => onChange(photos.filter((item) => item !== url))}>
              <Icon name="x" size={12} />
            </button>
          </div>
        </figure>
      ))}
      {room ? (
        <button type="button" className="mkt-photo-add" disabled={busy} onClick={() => input.current?.click()}>
          <Icon name="image" size={22} />
          <span>{busy ? 'Загрузка…' : photos.length ? 'Ещё фото' : 'Добавить фото'}</span>
          <small className="faint">{photos.length} из {LIMITS.photos}</small>
        </button>
      ) : null}
      <input
        ref={input}
        type="file"
        hidden
        multiple
        accept="image/png,image/jpeg,image/gif,image/webp"
        onChange={(event) => {
          const files = event.target.files
          upload(files).finally(() => {
            event.target.value = ''
          })
        }}
      />
    </div>
  )
}

function Goods({ goods, onChange }) {
  const data = useCatalog()
  const [picking, setPicking] = useState(false)
  const setCount = (id, value) => onChange(goods.map((item) => (item.id === id ? { ...item, count: value } : item)))
  return (
    <div className="stack" style={{ gap: 8 }}>
      {goods.length ? (
        <ul className="mkt-goods-edit">
          {goods.map((item) => (
            <li key={item.id}>
              <ItemIcon id={item.id} size={28} />
              <span className="mkt-goods-name">{nameOf(item.id, data)}</span>
              <label className="mkt-count">
                <span className="sr-only">Количество: {nameOf(item.id, data)}</span>
                <input className="input num" type="number" min={1} inputMode="numeric" value={item.count} onChange={(event) => setCount(item.id, event.target.value)} />
              </label>
              <span className="mkt-stacks faint num">{stacks(item.count)}</span>
              <button type="button" className="btn quiet sm" aria-label={'Убрать ' + nameOf(item.id, data)} onClick={() => onChange(goods.filter((row) => row.id !== item.id))}>
                <Icon name="x" size={12} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {picking ? (
        <ItemPicker
          autoFocus
          onCancel={() => setPicking(false)}
          onPick={(id) => {
            if (!goods.some((item) => item.id === id)) onChange([...goods, { id, count: 1 }])
            setPicking(false)
          }}
        />
      ) : goods.length < LIMITS.goods ? (
        <button type="button" className="btn sm mkt-add-item" onClick={() => setPicking(true)}>
          <Icon name="plus" size={12} /> Добавить предмет
        </button>
      ) : null}
    </div>
  )
}

export function MarketEditPage() {
  const { id } = useParams()
  const editing = Boolean(id)
  useTitle(editing ? 'Правка объявления' : 'Новое объявление')
  const navigate = useNavigate()
  const { user } = useSession()
  const data = useCatalog()
  const [form, setForm] = useState(editing ? null : EMPTY)
  const [rights, setRights] = useState(null)
  const [error, setError] = useState(null)
  const [otherItem, setOtherItem] = useState(false)
  const [run, busy] = useAction()

  useEffect(() => {
    api.get('/market/rights').then(setRights).catch(setError)
    if (!editing) return
    api
      .get('/market/' + api.enc(id))
      .then((res) => {
        if (!res.me?.own && !res.me?.staff) throw new Error('Это чужое объявление.')
        setForm(fromListing(res.listing))
      })
      .catch(setError)
  }, [id, editing])

  if (error) return <ErrorNote error={error} />
  if (!form || !rights) return <Loading />

  const set = (patch) => setForm((current) => ({ ...current, ...patch }))
  const kind = kindOf(form.kind)
  const staffEdit = editing && form.author && user && form.author.toLowerCase() !== user.nickname.toLowerCase()

  if (!rights.canPost && !staffEdit) {
    return (
      <div className="stack mkt-page" style={{ gap: 14 }}>
        <div className="crumb"><Link to="/market">← Объявления</Link></div>
        <header className="pagehead"><h1>{editing ? 'Правка объявления' : 'Новое объявление'}</h1></header>
        <div className="notice mkt-refusal" role="status">{rights.reason}</div>
      </div>
    )
  }

  const payload = () => ({
    ...form,
    priceAmount: form.priceKind === 'items' ? Number(form.priceAmount) : null,
    goods: form.goods.map((item) => ({ id: item.id, count: Number(item.count) })),
    x: form.x === '' ? null : Number(form.x),
    y: form.y === '' ? null : Number(form.y),
    z: form.z === '' ? null : Number(form.z),
  })

  const submit = async (event) => {
    event.preventDefault()
    const res = await run(
      () => (editing ? api.patch('/market/' + api.enc(id), payload()) : api.post('/market', payload())),
      editing ? 'Сохранено' : 'Объявление опубликовано',
    )
    if (res?.listing) navigate('/market/' + encodeURIComponent(res.listing.id))
  }

  const ready = form.title.trim().length >= 3 && form.category && (form.priceKind !== 'items' || (Number(form.priceAmount) >= 1 && form.priceItem)) && (form.body.trim() || form.goods.length || form.photos.length)
  const preview = { ...payload(), id: 'preview', author: form.author || user?.nickname || '', status: 'active', saves: 0, bumpedAt: 0 }
  const customCurrency = form.priceItem && !['diamond', 'diamond_block', 'netherite_ingot', 'netherite_scrap', 'emerald', 'emerald_block', 'gold_ingot', 'iron_ingot', 'iron_block', 'experience_bottle'].includes(form.priceItem)

  return (
    <div className="stack mkt-page" style={{ gap: 14 }}>
      <div className="crumb">
        <Link to={editing ? '/market/' + encodeURIComponent(id) : '/market'}>{editing ? '← К объявлению' : '← Объявления'}</Link>
      </div>
      <header className="pagehead">
        <h1>{editing ? 'Правка объявления' : 'Новое объявление'}</h1>
      </header>

      <div className="mkt-edit-layout">
        <form className="stack mkt-form" style={{ gap: 14 }} onSubmit={submit}>
          <section className="panel stack" style={{ gap: 14 }}>
            <div className="field">
              <span className="label">Вид</span>
              <div className="seg mkt-kinds" role="radiogroup" aria-label="Вид">
                {KINDS.map((item) => (
                  <button key={item.id} type="button" role="radio" aria-checked={form.kind === item.id} aria-pressed={form.kind === item.id} onClick={() => set({ kind: item.id, category: item.id === 'service' && !form.category ? 'services' : form.category })}>
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span className="label">Категория</span>
              <div className="mkt-cats" role="radiogroup" aria-label="Категория">
                {CATEGORIES.map((item) => (
                  <button key={item.id} type="button" role="radio" aria-checked={form.category === item.id} className={form.category === item.id ? 'on' : ''} onClick={() => set({ category: item.id })}>
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="field">
              <span className="label">
                Заголовок <small className="faint num">{form.title.length}/{LIMITS.title}</small>
              </span>
              <input className="input" maxLength={LIMITS.title} value={form.title} onChange={(event) => set({ title: event.target.value })} placeholder={{ sell: 'Незеритовая кирка на эффективность V', buy: 'Куплю 10 стаков железа', trade: 'Меняю элитры на маяк', service: 'Построю дом под ключ' }[form.kind]} />
            </label>

            <label className="field">
              <span className="label">
                Описание <small className="faint num">{form.body.length}/{LIMITS.body}</small>
              </span>
              <textarea className="textarea" rows={6} maxLength={LIMITS.body} value={form.body} onChange={(event) => set({ body: event.target.value })} placeholder="Состояние, чары, сколько есть, когда удобно встретиться" />
            </label>
          </section>

          <section className="panel stack" style={{ gap: 10 }}>
            <h2 className="title">{kind.goods}</h2>
            <Goods goods={form.goods} onChange={(goods) => set({ goods })} />
          </section>

          <section className="panel stack" style={{ gap: 12 }}>
            <h2 className="title">{kind.price}</h2>
            <div className="seg" role="radiogroup" aria-label="Цена">
              {PRICE_KINDS.map((item) => (
                <button key={item.id} type="button" role="radio" aria-checked={form.priceKind === item.id} aria-pressed={form.priceKind === item.id} onClick={() => set({ priceKind: item.id })}>
                  {item.label}
                </button>
              ))}
            </div>
            {form.priceKind === 'items' ? (
              <>
                <div className="mkt-price-edit">
                  <label className="mkt-count is-wide">
                    <span className="sr-only">Сколько</span>
                    <input className="input num" type="number" min={1} inputMode="numeric" placeholder="32" value={form.priceAmount} onChange={(event) => set({ priceAmount: event.target.value })} />
                  </label>
                  <span className="mkt-times">×</span>
                  <span className="mkt-price-item">
                    <ItemIcon id={form.priceItem} size={28} />
                    {nameOf(form.priceItem, data)}
                  </span>
                  <span className="faint num">{stacks(form.priceAmount)}</span>
                </div>
                <CurrencyChips value={form.priceItem} onChange={(priceItem) => set({ priceItem })} />
                {otherItem ? (
                  <ItemPicker autoFocus onCancel={() => setOtherItem(false)} onPick={(priceItem) => { set({ priceItem }); setOtherItem(false) }} />
                ) : (
                  <button type="button" className={'btn sm mkt-add-item' + (customCurrency ? ' diamond' : '')} onClick={() => setOtherItem(true)}>
                    <Icon name="search" size={12} /> Другой предмет
                  </button>
                )}
              </>
            ) : null}
            <label className="field">
              <span className="label">Уточнение к цене</span>
              <input className="input" maxLength={LIMITS.note} value={form.priceNote} onChange={(event) => set({ priceNote: event.target.value })} placeholder="Например: за стак, торг уместен, можно железом" />
            </label>
          </section>

          <section className="panel stack" style={{ gap: 10 }}>
            <h2 className="title">Фото</h2>
            <Photos photos={form.photos} onChange={(photos) => set({ photos })} />
          </section>

          <section className="panel stack" style={{ gap: 10 }}>
            <h2 className="title">Где забрать</h2>
            <div className="mkt-coords">
              <Select className="select" aria-label="Мир" value={form.world} onChange={(event) => set({ world: event.target.value })}>
                {WORLDS.map((item) => (
                  <option key={item.id} value={item.id}>{item.label}</option>
                ))}
              </Select>
              {['x', 'y', 'z'].map((axis) => (
                <label key={axis} className="mkt-axis">
                  <span className="mono">{axis.toUpperCase()}</span>
                  <input className="input num" inputMode="numeric" value={form[axis]} onChange={(event) => set({ [axis]: event.target.value.replace(/[^0-9-]/g, '') })} />
                </label>
              ))}
              {form.x !== '' || form.z !== '' || form.y !== '' ? (
                <button type="button" className="btn quiet sm" onClick={() => set({ x: '', y: '', z: '' })}>
                  Очистить
                </button>
              ) : null}
            </div>
          </section>

          <div className="row mkt-submit" style={{ justifyContent: 'flex-end' }}>
            <Link className="btn quiet" to={editing ? '/market/' + encodeURIComponent(id) : '/market'}>
              Отмена
            </Link>
            <button type="submit" className="btn go" disabled={busy || !ready}>
              {editing ? 'Сохранить' : 'Опубликовать'}
            </button>
          </div>
        </form>

        <aside className="mkt-preview" aria-label="Как увидят другие">
          <span className="label">Как увидят другие</span>
          <ListingCard listing={preview} preview />
        </aside>
      </div>
    </div>
  )
}
