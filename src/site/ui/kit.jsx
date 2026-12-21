import { useEffect, useId, useRef, useState } from 'react'
import { api } from '../lib/api'
import { fileSize } from '../lib/format'
import {GifPanel,useGifConfig} from '../chat/Gifs'
import { MARKUP_TAGS,renderMarkup } from '../lib/markup'
import { useToast,useApi } from '../lib/state'
import { headMissing, headUrl, markHeadMissing, usePhotos } from '../lib/avatars'

/* ---------------------------------------------------------------------------
   Иконки: пиксельные, рубленые, 16×16 — под язык игры
   ------------------------------------------------------------------------ */

const ICONS = {
  bell: 'M7 1h2v2h2v1h1v2h1v5h1v2H2v-2h1V6h1V4h1V3h2zM6 14h4v2H6z',
  home: 'M2 7h2V5h2V3h4v2h2v2h2v7h-4v-3H8v3H2z',
  download: 'M7 1h2v6h2v2h-1v1H9v1H7v-1H6V9H5V7h2zM2 12h2v1h8v-1h2v3H2z',
  external: 'M9 2h5v5h-2V5.4l-4.3 4.3-1.4-1.4L10.6 4H9zM2 4h5v2H4v6h6V9h2v5H2z',
  trophy: 'M4 2h8v1h2v4h-1v1h-2v1h-1v2h2v3H4v-3h2V9H5V8H3V7H2V3h2z',
  map: 'M2 3h4v1h4V3h4v11h-4v-1H6v1H2zM6 4v9M10 4v9',
  chat: 'M2 3h12v8H6l-4 3z',
  users: 'M4 2h3l1 1v3L7 7H4L3 6V3zM1 14v-3l2-2h5l2 2v3zM11 3h2l1 1v2l-1 1h-2zM12 9h2l1 1v4h-3z',
  userPlus: 'M3 2h4l1 1v3L7 7H3L2 6V3zM1 14v-3l2-2h4l2 2v3zM12 4h2v2h2v2h-2v2h-2V8h-2V6h2z',
  cube: 'M8 1l6 3v8l-6 3-6-3V4zM8 1v7M2 4l6 4 6-4',
  book: 'M2 2h6v12H3V3H2zM8 2h6v12h-3V3H8z',
  heart: 'M8 14l-5-4V6h2V4h2v2h2V4h2v2h2v4z',
  star: 'M8 1l2 4h5l-4 3 1 5-4-3-4 3 1-5-4-3h5z',
  gear: 'M7 1h2v2h2v2h2v2h1v2h-1v2h-2v2H9v1H7v-1H5v-2H3V9H2V7h1V5h2V3h2zM7 6v4h2V6z',
  lock: 'M5 7V5h2V3h2v2h2v2h1v7H4V7zM7 9v3h2V9z',
  user: 'M8 2l2 1 1 2-1 2-2 1-2-1-1-2 1-2zM3 14v-2l2-2h6l2 2v2z',
  copy: 'M3 3h8v8H3zM5 1h8v8h-2V3H5z',
  send: 'M2 8l12-5-5 12-1-5z',
  clip: 'M12 3l-7 7v3l2 2 7-7zM4 9v4h4',
  plus: 'M7 2h2v5h5v2H9v5H7V9H2V7h5z',
  x: 'M3 3h2v2h2v2h2V5h2V3h2v2h-2v2H9v2h2v2h2v2h-2v-2H9v-2H7v2H5v2H3v-2h2V9h2V7H5V5H3z',
  check: 'M2 8h2v2h-2zM4 10h2v2h-2zM6 12h2v2h-2zM8 10h2v2h-2zM10 8h2v2h-2zM12 6h2v2h-2zM14 4h2v2h-2z',
  left: 'M10 2h2v2h-2zM8 4h2v2h-2zM6 6h2v2h-2zM6 8h2v2h-2zM8 10h2v2h-2zM10 12h2v2h-2z',
  right: 'M4 2h2v2h-2zM6 4h2v2h-2zM8 6h2v2h-2zM8 8h2v2h-2zM6 10h2v2h-2zM4 12h2v2h-2z',
  pin: 'M6 1h4v2h2v2h-2v3l2 2v2H8v3H6v-3H2V8l2-2V3H2V1z',
  edit: 'M2 12h2l8-8-2-2-8 8zM12 2l2 2-1 1-2-2z',
  trash: 'M3 3h10v2H3zM5 5h6v8H5zM6 2h4v1H6z',
  shield: 'M8 1l6 2v6l-6 6-6-6V3zM6 7h2v2h2V7h2',
  image: 'M1 3h14v10H1zM3 5v6h10V5zM4 10h2V9h1V8h1v1h1v1h1V9h1v2H4z',
  note: 'M6 2h8v9h-1v1h-3v-1H9V9h1V8h2V5H8v7H7v1H4v-1H3v-2h1V9h2z',
  terminal: 'M1 2h14v12H1zM3 4v8h10V4zM4 5h2v2h-2zM6 7h2v2h-2zM4 9h2v2h-2zM9 10h3v1H9z',
  clock: 'M8 1l5 3v4l-3 3h-4L3 8V4zM7 4v4h3',
  arrow: 'M2 7h12v2H2zM10 3h2v2h-2zM12 5h2v2h-2zM12 9h2v2h-2zM10 11h2v2h-2zM14 7h2v2h-2z',
  flame: 'M8 1l3 4 1 3-2 4H6L4 8l1-2 1 2 1-3z',
  globe: 'M8 1l4 2 2 3-2 5-4 2-4-2-2-5 2-3zM2 8h12M8 1v12',
  bolt: 'M9 1L3 9h4l-1 6 6-8H8z',
  menu: 'M2 4h12v2H2zM2 7h12v2H2zM2 10h12v2H2z',
  flag: 'M3 1h2v14H3zM5 2h8v2h-2v2h2v2H5z',
  blocks: 'M1 6h6v6H1zM9 2h6v6H9zM9 10h6v4H9z',
  sliders: 'M2 3h12v2H2zM2 11h12v2H2zM4 1h2v4H4zM10 9h2v4h-2z',
  key: 'M9 4h4v2h2v2h-2v1h-2v1H9v2H5V8h4zM6 7v2h1V7z',
  inbox: 'M1 3h14v10H1zM1 9h4l1 2h4l1-2h4',
  eye: 'M8 4l5 4-5 4-5-4zM7 7h2v2H7z',
  search: 'M6 2a4 4 0 1 0 2.8 6.8L13 13l1-1-4.2-4.2A4 4 0 0 0 6 2zm0 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
  coin: 'M6 1h4v1h2v1h1v2h1v6h-1v2h-1v1h-2v1H6v-1H4v-1H3v-2H2V5h1V3h1V2h2zM7 4v8h2V4z',
}

export function Icon({ name, size = 16, ...rest }) {
  const d = ICONS[name] || ICONS.cube
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="currentColor"
      shapeRendering="crispEdges"
      aria-hidden="true"
      style={{ flex: 'none' }}
      {...rest}
    >
      <path d={d} />
    </svg>
  )
}

/* ---------------------------------------------------------------------------
   Голова игрока: 8×8 лицо из скина 64×64, иначе аватар, иначе монограмма
   ------------------------------------------------------------------------ */

const tint = (nickname = '') => {
  let h = 0
  for (const ch of nickname) h = (h * 31 + ch.charCodeAt(0)) % 360
  return `hsl(${h} 34% 40%)`
}

export function Head({ nickname, photo, size = 32, className = '' }) {
  const photos = usePhotos()
  const key = String(nickname || '').toLowerCase()
  const picture = photo !== undefined ? photo : photos?.[key] || ''
  const [brokenPhoto, setBrokenPhoto] = useState('')
  const [noHead, setNoHead] = useState(() => headMissing(key))
  useEffect(() => setNoHead(headMissing(key)), [key])
  const style = { '--s': `${size}px` }

  if (picture && brokenPhoto !== picture) {
    return (
      <span className={`head is-photo ${className}`} style={style}>
        <img src={picture} alt="" onError={() => setBrokenPhoto(picture)} />
      </span>
    )
  }

  const letter = (nickname || '?')[0].toUpperCase()
  const canHead = /^[A-Za-z0-9_]{3,16}$/.test(nickname || '') && !noHead
  return (
    <span className={`head mono ${className}`} style={{ ...style, background: tint(nickname) }} aria-hidden="true">
      {letter}
      {canHead ? (
        <img
          className="head-img"
          src={headUrl(nickname)}
          alt=""
          loading="lazy"
          onError={() => {
            markHeadMissing(key)
            setNoHead(true)
          }}
        />
      ) : null}
    </span>
  )
}

/** То же, что Head: картинка игрока везде одна (фото с сайта, голова скина, буква). */
export function PlayerHead({ nickname, size, className }) {
  return <Head nickname={nickname} size={size} className={className} />
}

/* ---------------------------------------------------------------------------
   Подсказка как в игре
   ------------------------------------------------------------------------ */

export function Tip({ text, children }) {
  if (!text) return children
  return (
    <span className="tipwrap">
      {children}
      <span className="tip" role="tooltip">
        {text}
      </span>
    </span>
  )
}

/* ---------------------------------------------------------------------------
   Пинг-полоски
   ------------------------------------------------------------------------ */

export function PingBars({ ping }) {
  const value = Number(ping) || 0
  const tone = value === 0 ? 'good' : value < 90 ? 'good' : value < 200 ? 'ok' : 'bad'
  return (
    <span className={`ping ${tone}`} title={value ? `${value} мс` : 'нет данных'} aria-label={value ? `${value} мс` : 'нет данных'}>
      <i />
      <i />
      <i />
      <i />
      <i />
    </span>
  )
}

/* ---------------------------------------------------------------------------
   Состояния
   ------------------------------------------------------------------------ */

export const Loading = ({ children = 'Загрузка' }) => <div className="loading">{children}</div>

/** «Загрузка» только если запрос длится дольше `delay` мс. При кэше не показывается. */
export function DelayedLoading({ show, delay = 300, children = 'Загрузка' }) {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (!show) {
      setVisible(false)
      return undefined
    }
    const id = setTimeout(() => setVisible(true), delay)
    return () => clearTimeout(id)
  }, [show, delay])
  if (!show || !visible) return null
  return <Loading>{children}</Loading>
}

export function Empty({ title, children }) {
  return (
    <div className="empty">
      {title ? <b>{title}</b> : null}
      {children ? <div style={{ marginTop: 4 }}>{children}</div> : null}
    </div>
  )
}

export const ErrorNote = ({ error }) => (
  <div className="error-page" role="alert">
    {error?.message || String(error)}
  </div>
)

/** Мостик моста не отвечает: показываем это одинаково везде, где ждём живой статус. */
export function OfflineNotice({ since, children }) {
  const when = since
    ? new Date(since).toLocaleString('ru-RU', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })
    : ''
  return (
    <div className="notice" role="status">
      <b>Сервер офлайн</b>
      {children ? <span>{children}</span> : null}
      {when ? <span className="mono faint">{when}</span> : null}
    </div>
  )
}

/* ---------------------------------------------------------------------------
   Адрес сервера
   ------------------------------------------------------------------------ */

/* Official Discord Clyde mark — used only as a link to the configured channel. */
const DISCORD_PATH =
  'M107.7 8.07A105.15 105.15 0 0 0 81.47 0a72.06 72.06 0 0 0-3.36 6.83 97.68 97.68 0 0 0-26.22 0A72.06 72.06 0 0 0 45.64 0 105.19 105.19 0 0 0 19.39 8.07C2.79 35.57-1.71 62.47.59 89.05a105.73 105.73 0 0 0 32.17 10.27 77.7 77.7 0 0 0 6.89-11.11 68.42 68.42 0 0 1-10.85-5.18c.91-.66 1.8-1.35 2.66-2.06a75.57 75.57 0 0 0 64.32 0c.87.71 1.76 1.4 2.66 2.06a68.42 68.42 0 0 1-10.87 5.19 77 77 0 0 0 6.89 11.1 105.25 105.25 0 0 0 32.19-10.26c2.54-29.06-4.35-55.78-18.26-80.99zM42.45 65.69C37.18 65.69 32.88 60.82 32.88 54.78s4.17-11 9.57-11c5.42 0 9.71 4.94 9.57 11-.14 5.98-4.37 10.91-9.57 10.91zm42.24 0c-5.28 0-9.57-4.87-9.57-10.91s4.17-11 9.57-11c5.42 0 9.71 4.94 9.57 11-.14 5.98-4.35 10.91-9.57 10.91z'

export function DiscordMark({ size = 16, ...rest }) {
  return (
    <svg
      viewBox="0 0 127.14 96.36"
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden="true"
      style={{ flex: 'none' }}
      {...rest}
    >
      <path d={DISCORD_PATH} />
    </svg>
  )
}

export function DiscordLink({ url }) {
  if (!url) return null
  return (
    <a className="btn sm discord-link" href={url} target="_blank" rel="noopener noreferrer" aria-label="Discord" title="Discord">
      <DiscordMark size={16} />
    </a>
  )
}

export function CopyAddress({ address }) {
  const toast = useToast()
  const [done, setDone] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address)
      toast.ok(`Адрес ${address} скопирован`)
      setDone(true)
      setTimeout(() => setDone(false), 1400)
    } catch {
      toast.error('Не удалось скопировать — выделите адрес вручную')
    }
  }

  return (
    <button type="button" className="btn sm ip-chip" onClick={copy} title="Скопировать адрес сервера">
      <b className="mono" style={{ fontSize: '0.9em' }}>
        {address}
      </b>
      <Icon name={done ? 'check' : 'copy'} size={13} />
    </button>
  )
}

/* ---------------------------------------------------------------------------
   Команда для игры: чип с копированием и пояснением, куда её вставлять
   ------------------------------------------------------------------------ */

export function Command({ children, label = 'Скопировать', hint, size = 'md' }) {
  const toast = useToast()
  const [done, setDone] = useState(false)
  const text = String(children ?? '').trim()

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      toast.ok('Команда скопирована')
      setDone(true)
      setTimeout(() => setDone(false), 1400)
    } catch {
      toast.error('Не удалось скопировать — выделите строку вручную')
    }
  }

  return (
    <div className="stack" style={{ gap: 4 }}>
      <div className={size === 'sm' ? 'cmd sm' : 'cmd'}>
        <code>{text}</code>
        <button type="button" className="btn sm" onClick={copy} aria-label={`${label}: ${text}`}>
          <Icon name={done ? 'check' : 'copy'} size={13} />
          <span className="hide-sm">{done ? 'Готово' : label}</span>
        </button>
      </div>
      {hint ? <span className="hint">{hint}</span> : null}
    </div>
  )
}

/** Три шага «что сделать на сайте → что сделать в игре». */
export function Steps({ items }) {
  return (
    <ol className="steps">
      {items.map((item, index) => (
        <li key={item.title || index}>
          <span className="steps-n" aria-hidden="true">
            {index + 1}
          </span>
          <span className="menu-text">
            <b>{item.title}</b>
            {item.text ? <small>{item.text}</small> : null}
          </span>
        </li>
      ))}
    </ol>
  )
}

/* ---------------------------------------------------------------------------
   Вложения и композер
   ------------------------------------------------------------------------ */

export function Attachments({ items }) {
  if (!items?.length) return null
  return (
    <div className="thumbs">
      {items.map((a) =>
        a.type === 'video' ? (
          <video key={a.url} src={a.url} controls preload="metadata" />
        ) : (
          <a key={a.url} href={a.url} target="_blank" rel="noreferrer" title={a.name}>
            <img src={a.url} alt={a.name || ''} loading="lazy" />
          </a>
        ),
      )}
    </div>
  )
}

export function Composer({ onSend, placeholder = 'Сообщение…', allowFiles = false, sendLabel = 'Отправить', rows = 3, autoFocus = false }) {
  const toast = useToast()
  const [text, setText] = useState('')
  const [files, setFiles] = useState([])
  const [busy, setBusy] = useState(false)
  const input = useRef(null)

  const pick = async (event) => {
    const chosen = [...event.target.files]
    event.target.value = ''
    if (!chosen.length) return
    setBusy(true)
    try {
      const { attachments } = await api.upload(chosen)
      setFiles((list) => [...list, ...attachments].slice(0, 8))
    } catch (error) {
      toast.error(error)
    } finally {
      setBusy(false)
    }
  }

  const send = async () => {
    if (busy || (!text.trim() && !files.length)) return
    setBusy(true)
    try {
      const ok = await onSend({ body: text.trim(), attachments: files })
      if (ok !== false) {
        setText('')
        setFiles([])
      }
    } catch (error) {
      toast.error(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack" style={{ gap: 6 }}>
      <textarea
        className="textarea"
        rows={rows}
        value={text}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            send()
          }
        }}
      />
      {files.length ? (
        <div className="row" style={{ gap: 6 }}>
          {files.map((f) => (
            <span key={f.url} className="badge">
              {f.name || 'файл'} · {fileSize(f.size)}
              <button
                type="button"
                className="btn quiet sm"
                style={{ minHeight: 0, padding: '0 3px' }}
                aria-label="Убрать файл"
                onClick={() => setFiles((list) => list.filter((x) => x.url !== f.url))}
              >
                <Icon name="x" size={11} />
              </button>
            </span>
          ))}
        </div>
      ) : null}
      <div className="row between" style={{ gap: 8 }}>
        <span className="hint hide-sm">Enter — отправить, Shift+Enter — новая строка</span>
        <div className="row" style={{ gap: 6 }}>
          {allowFiles ? (
            <>
              <input
                ref={input}
                type="file"
                hidden
                multiple
                accept="image/*,video/mp4,video/webm,video/quicktime"
                onChange={pick}
              />
              <button type="button" className="btn sm" onClick={() => input.current?.click()} disabled={busy}>
                <Icon name="clip" size={13} /> Файл
              </button>
            </>
          ) : null}
          <button
            type="button"
            className="btn diamond sm"
            onClick={send}
            disabled={busy || (!text.trim() && !files.length)}
          >
            {sendLabel} <Icon name="send" size={13} />
          </button>
        </div>
      </div>
    </div>
  )
}

/** Текстоваяarea с кнопками BBCode, оборачивающими выделение. */
export function MarkupEditor({ value, onChange, rows = 8, placeholder }) {
  const ref = useRef(null)

  const config=useGifConfig()
  const stickers=useApi('/forum-media').data?.stickers||[]
  const toast=useToast()
  const [gifs,show]=useState(false)
  const [preview,toggle]=useState(false)
  const [busy,uploading]=useState(false)
  const upload=async files=>{
    if(!files.length||busy)return
    uploading(true)
    const el=ref.current
    try{
      const data={attachments:[]}
      for(const file of files){
        const result=await api.upload([file],/\.(?:schem|litematic|bbmodel|bdengine)$/i.test(file.name))
        data.attachments.push(...result.attachments)
      }
      if(el?.isConnected) wrap(data.attachments.map(a=>a.type==='project'?'[project]'+a.url+'[/project]':a.type==='video'?'[video]'+a.url+'[/video]':'[img]'+a.url+'[/img]').join('\n'),'')
    }catch(error){toast.error(error)}finally{uploading(false)}
  }
  const wrap = (open, close) => {
    const el = ref.current
    if (!el) return
    const { selectionStart: a, selectionEnd: b } = el
    const next = el.value.slice(0, a) + open + el.value.slice(a, b) + close + el.value.slice(b)
    onChange(next)
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(a + open.length, b + open.length)
    })
  }

  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="cv-tabs" style={{position:'relative'}} role="toolbar" aria-label="Оформление">
        <label className="btn sm"> {busy?'Загрузка…':'＋ Файл'}<input type="file" hidden disabled={busy} multiple accept="image/gif,image/png,image/webp,image/jpeg,video/mp4,video/webm,video/quicktime,.bbmodel,.bdengine,.schem,.litematic" onChange={e=>{upload([...e.target.files]);e.target.value=''}}/></label>
        {stickers.map(url=><button type="button" className="btn quiet sm" key={url} onClick={()=>wrap('[img]'+url+'[/img]','')}><img src={url} width="26" height="26" alt="Стикер"/></button>)}
        {config?.enabled&&<button type="button" className="btn sm cm-gif-btn" onClick={()=>show(!gifs)}>GIF</button>}
        {gifs&&<GifPanel config={config} onClose={()=>show(false)} onPick={g=>{wrap('[img]'+g.url+'[/img]','');show(false)}}/>}
        <select className="btn sm" aria-label="Эмодзи" value="" onChange={e=>wrap(e.target.value,'')}><option value="">🙂</option>{['🔥','👍','❤️','😂','😮','💎','👀','🎉','😎','😭'].map(x=><option key={x}>{x}</option>)}</select>
        <button type="button" className="btn sm quiet" onClick={()=>toggle(!preview)} aria-pressed={preview}>Просмотр</button>
        {MARKUP_TAGS.map((tag) => (
          <button key={tag.label} type="button" className="btn sm quiet" title={tag.title} onClick={() => wrap(tag.open, tag.close)}>
            {tag.label}
          </button>
        ))}
      </div>
      <textarea
        ref={ref}
        className="textarea"
        rows={rows}
        disabled={busy}
        onPaste={e=>{if(e.clipboardData.files.length){e.preventDefault();upload([...e.clipboardData.files])}}}
        onDragOver={e=>e.preventDefault()}
        onDrop={e=>{if(e.dataTransfer.files.length){e.preventDefault();upload([...e.dataTransfer.files])}}}
        onKeyDown={e=>{if(e.key==='Escape')show(false);if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();e.target.form?.requestSubmit()}}}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      {preview&&<div className="prose cv-body" dangerouslySetInnerHTML={{__html:renderMarkup(value)}}/>}
    </div>
  )
}

/** Загружает одну картинку и отдаёт её URL. */
export function ImageUploadButton({ onUploaded, label = 'Загрузить картинку' }) {
  const toast = useToast()
  const input = useRef(null)
  const [busy, setBusy] = useState(false)

  return (
    <>
      <input
        ref={input}
        type="file"
        hidden
        accept="image/png,image/jpeg,image/gif,image/webp"
        onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          setBusy(true)
          try {
            const { attachments } = await api.upload([file])
            onUploaded(attachments[0].url)
          } catch (error) {
            toast.error(error)
          } finally {
            setBusy(false)
          }
        }}
      />
      <button type="button" className="btn sm" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? 'Загрузка…' : label}
      </button>
    </>
  )
}

/* ---------------------------------------------------------------------------
   Подтверждение
   ------------------------------------------------------------------------ */

export function useConfirm() {
  const [ask, setAsk] = useState(null)

  useEffect(() => {
    if (!ask) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') {
        ask.resolve(false)
        setAsk(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ask])

  const confirm = (title, text, action = 'Удалить', tone = 'danger') =>
    new Promise((resolve) => setAsk({ title, text, action, tone, resolve }))

  const close = (result) => {
    ask.resolve(result)
    setAsk(null)
  }

  const dialog = ask ? (
    <div className="backdrop" onClick={() => close(false)}>
      <div className="dialog" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h3>{ask.title}</h3>
        {ask.text ? <p className="dim" style={{ fontSize: '0.9rem' }}>{ask.text}</p> : null}
        <div className="row">
          <button type="button" className="btn" onClick={() => close(false)}>
            Отмена
          </button>
          <button type="button" className={`btn ${ask.tone === 'primary' ? 'diamond' : 'danger'}`} autoFocus onClick={() => close(true)}>
            {ask.action}
          </button>
        </div>
      </div>
    </div>
  ) : null

  return [confirm, dialog]
}

/* ---------------------------------------------------------------------------
   Мелочи
   ------------------------------------------------------------------------ */

/** Полоса из сегментов; `value` из `total`. */
export function Meter({ value = 0, total = 100, tone = '' }) {
  const pct = total > 0 ? Math.max(0, Math.min(100, (value / total) * 100)) : 0
  return (
    <div className="bars" role="img" aria-label={`${value} из ${total}`}>
      {Array.from({ length: 40 }, (_, i) => (
        <i key={i} className={i < Math.round((pct / 100) * 40) ? tone || 'on' : ''} />
      ))}
    </div>
  )
}

/** Заголовок панели с необязательной ссылкой справа. */
export function PanelTitle({ children, aside }) {
  return (
    <h2 className="title">
      {children}
      {aside}
    </h2>
  )
}

export function Stamp({ tone = '', children }) {
  return <span className={`badge ${tone}`}>{children}</span>
}

export const TICKET_STATUS = {
  open: { label: 'Открыт', tone: 'on' },
  closed: { label: 'Закрыт', tone: '' },
  archived: { label: 'В архиве', tone: 'info' },
}

export const APPLICATION_STATUS = {
  pending: { label: 'На рассмотрении', tone: 'info' },
  approved: { label: 'Одобрена', tone: 'on' },
  rejected: { label: 'Отклонена', tone: 'stop' },
}
