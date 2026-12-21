import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { useAction, useApi, useSession, useTitle, useToast } from '../lib/state'
import { Checkbox, Segmented } from '../ui/controls'
import { Command, Head, Icon, ImageUploadButton, Loading } from '../ui/kit'
import { setPhoto } from '../lib/avatars'
import { Ledger } from './Player'
import { BLOCKS, LAYOUTS, PATTERNS, VARIANTS, normalizeLook } from '../lib/profileLook'
import { ShotPicker } from '../ui/ShotPicker'
import { ClanTag } from './Clans'
import './Profile.css'
import { PushSetting } from '../chat/PushSwitch'

// Пустая строка — «цвет сайта», остальное — прежние цвета карточки из v1.
const SWATCHES = [
  ['', 'Цвет сайта'],
  ['#1e6b43', 'Мох'],
  ['#8d4e2c', 'Медь'],
  ['#1c1914', 'Обсидиан'],
  ['#9d3a2c', 'Кирпич'],
  ['#3c5870', 'Лазурит'],
  ['#8a5a16', 'Золото'],
]

// Нативный пикер не умеет «цвет сайта» — показываем в нём бирюзу темы.
const SITE_ACCENT = '#8ad45a'


const move = (list, index, delta) => {
  const next = [...list]
  const [item] = next.splice(index, 1)
  next.splice(index + delta, 0, item)
  return next
}

/** Оформление публичного профиля: баннер, раскладка, вариант, блоки, снимки, значки. */
function LookEditor({ look, accent, nickname, onChange }) {
  const { data } = useApi(nickname ? `/players/${encodeURIComponent(nickname)}` : null, [nickname])
  const shots = data?.shots || []
  const set = (patch) => onChange({ ...look, ...patch })
  const acc = /^#[0-9a-f]{6}$/i.test(accent || '') ? accent : SITE_ACCENT

  return (
    <div className="stack prof-look" style={{ '--acc': acc }}>
      <div className="field">
        <span className="label">Баннер</span>
        <div className="prof-banners" role="group" aria-label="Баннер">
          {PATTERNS.map(([id, label]) => (
            <button key={id} type="button" className={`prof-banner pp-b-${id}`} aria-pressed={look.banner === id} onClick={() => set({ banner: id })}>
              <span>{label}</span>
            </button>
          ))}
          {look.bannerUrl ? (
            <button
              type="button"
              className="prof-banner"
              style={{ backgroundImage: `url("${look.bannerUrl}")`, backgroundSize: 'cover', backgroundPosition: 'center' }}
              aria-pressed={look.banner === 'image'}
              onClick={() => set({ banner: 'image' })}
            >
              <span>Своя картинка</span>
            </button>
          ) : null}
        </div>
        <div className="row" style={{ gap: 6 }}>
          <ImageUploadButton label="Загрузить баннер" onUploaded={(url) => set({ bannerUrl: url, banner: 'image' })} />
          {look.bannerUrl ? (
            <button type="button" className="btn quiet sm" onClick={() => set({ bannerUrl: '', banner: look.banner === 'image' ? 'blocks' : look.banner })}>
              Убрать картинку
            </button>
          ) : null}
        </div>
      </div>

      <div className="prof-look-row">
        <div className="field">
          <span className="label">Раскладка</span>
          <Segmented label="Раскладка" value={look.layout} onChange={(layout) => set({ layout })} items={LAYOUTS} />
        </div>
        <div className="field">
          <span className="label">Вид</span>
          <Segmented label="Вид" value={look.variant} onChange={(variant) => set({ variant })} items={VARIANTS} />
        </div>
      </div>

      <div className="field">
        <span className="label">Блоки</span>
        <ol className="prof-order">
          {look.blocks.map((id, index) => {
            const label = BLOCKS.find(([key]) => key === id)?.[1] || id
            const on = !look.hidden.includes(id)
            return (
              <li key={id} className={on ? '' : 'is-off'}>
                <Checkbox
                  checked={on}
                  label={label}
                  onChange={(value) => set({ hidden: value ? look.hidden.filter((h) => h !== id) : [...look.hidden, id] })}
                />
                <span className="spacer" />
                <button type="button" className="btn quiet sm" disabled={index === 0} aria-label={`${label} выше`} onClick={() => set({ blocks: move(look.blocks, index, -1) })}>
                  ↑
                </button>
                <button type="button" className="btn quiet sm" disabled={index === look.blocks.length - 1} aria-label={`${label} ниже`} onClick={() => set({ blocks: move(look.blocks, index, 1) })}>
                  ↓
                </button>
              </li>
            )
          })}
        </ol>
      </div>

      {shots.length ? (
        <div className="field">
          <span className="label">Любимые снимки · {look.shots.length}/6</span>
          <ShotPicker shots={shots} selected={look.shots} onChange={(next) => set({ shots: next })} />
        </div>
      ) : null}

    </div>
  )
}

/** Форма карточки: одна и та же для владельца и для админки. */
export function ProfileForm({ initial, nickname, skin, onSave, busy }) {
  const [form, setForm] = useState(() => ({ ...initial, look: normalizeLook(initial.look) }))
  const initialKey = JSON.stringify(initial)
  const id = useId()

  useEffect(() => {
    const next = JSON.parse(initialKey)
    setForm({ ...next, look: normalizeLook(next.look) })
  }, [initialKey])

  const set = (patch) => setForm((current) => ({ ...current, ...patch }))
  const preview = { ...form, useMinecraftAvatar: form.useMinecraftAvatar || !form.avatarUrl }
  const pickerValue = /^#[0-9a-f]{6}$/i.test(form.accent || '') ? form.accent : SITE_ACCENT

  return (
    <form
      className="stack prof-form"
      onSubmit={(event) => {
        event.preventDefault()
        onSave(form)
      }}
    >
      <div className="prof-avatar">
        <span className="prof-portrait">
          <Head nickname={nickname} photo={preview.useMinecraftAvatar ? '' : preview.avatarUrl || ''} size={64} />
        </span>
        <div className="prof-avatar-side stack" style={{ gap: 8 }}>
          <Checkbox
            checked={Boolean(form.useMinecraftAvatar)}
            onChange={(value) => set({ useMinecraftAvatar: value })}
            label="Голова из скина в игре"
            hint={form.useMinecraftAvatar ? 'Скин подтягивается с сервера' : 'Показывается картинка с сайта'}
          />
          {form.useMinecraftAvatar ? null : (
            <div className="row" style={{ gap: 6 }}>
              <ImageUploadButton label="Загрузить аватар" onUploaded={(url) => set({ avatarUrl: url })} />
              {form.avatarUrl ? (
                <button
                  type="button"
                  className="btn quiet sm"
                  onClick={() => set({ avatarUrl: '', useMinecraftAvatar: true })}
                >
                  Сбросить
                </button>
              ) : null}
            </div>
          )}
        </div>
      </div>

      {form.useMinecraftAvatar ? null : (
        <div className="field">
          <label htmlFor={`${id}-avatar`}>Или ссылка на картинку</label>
          <input
            id={`${id}-avatar`}
            className="input"
            placeholder="https://…"
            value={form.avatarUrl}
            onChange={(event) => set({ avatarUrl: event.target.value })}
          />
        </div>
      )}

      <div className="field">
        <label htmlFor={`${id}-tagline`}>Девиз</label>
        <input
          id={`${id}-tagline`}
          className="input"
          maxLength={80}
          placeholder="Строю мосты, которые никуда не ведут"
          value={form.tagline}
          onChange={(event) => set({ tagline: event.target.value })}
        />
      </div>

      <div className="field">
        <label htmlFor={`${id}-bio`}>О себе</label>
        <textarea
          id={`${id}-bio`}
          className="textarea"
          rows={6}
          maxLength={600}
          value={form.bio}
          onChange={(event) => set({ bio: event.target.value })}
        />
        <span className="hint prof-counter">{(form.bio || '').length} / 600</span>
        <Checkbox
          checked={form.look.bioMarkdown}
          onChange={(value) => set({ look: { ...form.look, bioMarkdown: value } })}
          label="Разметка"
          hint="**жирный**, *курсив*, [ссылка](https://…), списки через «- »"
        />
      </div>

      <div className="field">
        <span className="label" id={`${id}-accent`}>
          Цвет карточки
        </span>
        <div className="prof-swatches" role="group" aria-labelledby={`${id}-accent`}>
          {SWATCHES.map(([value, label]) => (
            <button
              key={value || 'auto'}
              type="button"
              className={value ? 'prof-swatch' : 'prof-swatch prof-swatch-auto'}
              style={value ? { background: value } : undefined}
              aria-label={label}
              title={label}
              aria-pressed={(form.accent || '') === value}
              onClick={() => set({ accent: value })}
            />
          ))}
          <input
            type="color"
            className="prof-color"
            aria-label="Свой цвет"
            title="Свой цвет"
            value={pickerValue}
            onChange={(event) => set({ accent: event.target.value })}
          />
        </div>
      </div>

      <h2 className="title prof-look-title">Оформление профиля</h2>
      <LookEditor look={form.look} accent={form.accent} nickname={nickname} onChange={(look) => set({ look })} />

      <div className="row prof-actions">
        <button type="submit" className="btn go" disabled={busy}>
          <Icon name="check" size={14} />
          Сохранить
        </button>
      </div>
    </form>
  )
}

/** Мои теги: один выбранный тег — свой выданный или клановый. Он и в профиле, и в игре. */
function MyTags({ tags, busy, run, onSaved }) {
  const toast = useToast()
  const current = tags?.choice ?? ''
  const [choice, setChoice] = useState(current)
  useEffect(() => setChoice(current), [current])
  const options = [
    ...(tags?.clanTag ? [{ id: 'clan', tag: tags.clanTag, note: 'клан' }] : []),
    ...(tags?.tags || []).map((t) => ({ id: t.id, tag: t, note: '' })),
  ]
  const pick = async (id) => {
    if (id === choice) return
    setChoice(id)
    const saved = await run(() => api.put('/me/tag', { choice: id }), 'Сохранено')
    if (!saved) return setChoice(current)
    if (saved.synced === false) toast.error('Сервер Minecraft не ответил — тег встанет, когда он вернётся.')
    onSaved()
  }
  return (
    <section className="panel stack" style={{ gap: 8 }}>
      <h2 className="title">Мои теги</h2>
      {options.length ? (
        <div className="prof-tags" role="radiogroup" aria-label="Мои теги">
          {[{ id: '', tag: null, note: '' }, ...options].map((o) => (
            <label key={o.id || 'none'} className={`prof-tag${choice === o.id ? ' is-on' : ''}`}>
              <input type="radio" name="my-tag" checked={choice === o.id} disabled={busy} onChange={() => pick(o.id)} />
              <span className="prof-tag-box" aria-hidden="true" />
              {o.tag ? <ClanTag clan={o.tag} /> : <span className="dim">Без тега</span>}
              {o.note ? <span className="dim prof-tag-note">{o.note}</span> : null}
            </label>
          ))}
        </div>
      ) : (
        <p className="dim">Тегов пока нет</p>
      )}
    </section>
  )
}

export function ProfilePage() {
  useTitle('Редактирование профиля')
  const session = useSession()
  const user = session?.user
  const [run, busy] = useAction()

  if (!user) return <Loading />

  const profile = user.profile || {}
  const initial = {
    tagline: profile.tagline || '',
    bio: profile.bio || '',
    accent: profile.accent || '',
    avatarUrl: profile.avatarUrl || '',
    useMinecraftAvatar: profile.useMinecraftAvatar !== false,
    look: profile.look || {},
  }

  const saveProfile = async (form) => {
    const saved = await run(() => api.patch('/profile', form), 'Профиль сохранён')
    if (saved) {
      setPhoto(session.user.nickname, saved.profile && !saved.profile.useMinecraftAvatar ? saved.profile.avatarUrl : '')
      session.refresh()
    }
  }

  return (
    <div className="stack" style={{ gap: 12 }}>
      <header className="pagehead">
        <h1>{user.nickname}</h1>
        <div className="row">
          <Link className="btn sm" to={`/players/${encodeURIComponent(user.nickname)}`}>
            Мой профиль
          </Link>
          <Link className="btn sm" to="/tickets">
            Тикеты
          </Link>
          <button type="button" className="btn quiet sm" onClick={() => run(() => session.logout(), 'Вы вышли')}>
            Выйти
          </button>
        </div>
      </header>

      <div className="cols">
        <section className="c7 panel">
          <h2 className="title">Карточка</h2>
          <ProfileForm
            initial={initial}
            nickname={user.nickname}
            skin={user.stats?.skinTextureUrl}
            busy={busy}
            onSave={saveProfile}
          />
        </section>

        <div className="c5 stack">
          <MyTags tags={user.tags} busy={busy} run={run} onSaved={() => session.refresh()} />

          <PushSetting />
          <Link className="btn quiet" to="/inbox">Уведомления сообщества</Link>

          <section className="panel">
            <h2 className="title">Статистика</h2>
            <Ledger stats={user.stats} />
          </section>
        </div>
      </div>
    </div>
  )
}
