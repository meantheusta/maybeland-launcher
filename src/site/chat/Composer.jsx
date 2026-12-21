import { useBrowserLayoutEffect } from '../lib/layout'
import { useCallback, useEffect, useRef, useState } from 'react'
import { fileSize } from '../lib/format'
import { uploadFile } from '../lib/upload'
import { Icon } from '../ui/kit'
import { CIcon } from './icons'
import { GifPanel, useGifConfig } from './Gifs'
import { mentionCandidates } from './people'

const MAX_FILES = 10
const ACCEPT = '.png,.jpg,.jpeg,.gif,.webp,.mp4,.webm,.mov,.mp3,.ogg,.oga,.opus,.wav,.m4a,.flac,.pdf,.txt,.md,.log,.json,.csv,.yml,.yaml,.toml,.zip,.7z,.rar,.gz,.tar,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.rtf,.litematic,.schem,.schematic,.nbt,.mcstructure,.mcpack,.mcworld'

const readDraft = (key) => {
  try {
    return (key && localStorage.getItem(`ml-draft:${key}`)) || ''
  } catch {
    return ''
  }
}
const saveDraft = (key, value) => {
  try {
    if (!key) return
    if (value) localStorage.setItem(`ml-draft:${key}`, value)
    else localStorage.removeItem(`ml-draft:${key}`)
  } catch {
    /* private mode */
  }
}

const MENTION = /(^|\s)@([A-Za-z0-9_]{0,16})$/

/** Composer buttons: one size, one stroke. */
function ToolIcon({ name }) {
  if (name === 'send') {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor">
        <path d="M3.4 20.4l17.45-7.48a1 1 0 0 0 0-1.84L3.4 3.6a1 1 0 0 0-1.39.91L2 9.12c0 .5.37.93.87.99L17 12 2.87 13.88c-.5.07-.87.5-.87 1l.01 4.61c0 .71.73 1.2 1.39.91z" />
      </svg>
    )
  }
  if (name === 'gif') {
    return (
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2.75" y="5.75" width="18.5" height="12.5" rx="2.5" strokeWidth="1.7" />
        <path d="M10 9.75H8a1.5 1.5 0 0 0-1.5 1.5v1.5a1.5 1.5 0 0 0 1.5 1.5h2V12H8.6M12.75 9.75v4.5M15.5 14.25v-4.5H18M15.5 12h2" strokeWidth="1.6" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20.5 11.3l-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.85 1.85 0 0 1-2.6-2.6l7.9-7.9" />
    </svg>
  )
}

export function ChatComposer({
  onSend,
  reply = null,
  onCancelReply,
  maxLength = 256,
  placeholder = 'Сообщение',
  locked = null,
  people,
  me = '',
  draftKey = '',
  enterSends = true,
  autoFocus = false,
  sendLabel = 'Отправить',
  files = false,
  gifs = false,
}) {
  const field = useRef(null)
  const [text, setText] = useState(() => readDraft(draftKey))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [pick, setPick] = useState(null)
  const [active, setActive] = useState(0)

  const items = pick && people ? mentionCandidates(people, pick.query, me) : []
  const [queue, setQueue] = useState([])
  const [gifOpen, setGifOpen] = useState(false)
  const [drag, setDrag] = useState(false)
  const picker = useRef(null)
  const gifConfig = useGifConfig()
  const canGif = gifs && gifConfig?.enabled
  const uploading = queue.some((f) => f.status === 'uploading')
  const ready = queue.filter((f) => f.status === 'ready').map((f) => f.attachment)

  const addFiles = useCallback(
    (list) => {
      if (!files) return
      const chosen = [...list].slice(0, Math.max(0, MAX_FILES - queue.length))
      for (const file of chosen) {
        const key = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
        const local = file.type.startsWith('image/') ? URL.createObjectURL(file) : ''
        setQueue((q) => [...q, { key, name: file.name, size: file.size, local, status: 'uploading', progress: 0 }])
        uploadFile('/chat/files', file, {
          field: 'file',
          limitBytes: 50 * 1024 * 1024,
          onProgress: ({ loaded, total }) => setQueue((q) => q.map((f) => (f.key === key ? { ...f, progress: total ? loaded / total : 0 } : f))),
        })
          .then((res) => setQueue((q) => q.map((f) => (f.key === key ? { ...f, status: 'ready', attachment: res.attachment } : f))))
          .catch((err) => setQueue((q) => q.map((f) => (f.key === key ? { ...f, status: 'failed', error: err.message } : f))))
      }
      field.current?.focus()
    },
    [files, queue.length],
  )

  const dropFile = (key) =>
    setQueue((q) => {
      const gone = q.find((f) => f.key === key)
      if (gone?.local) URL.revokeObjectURL(gone.local)
      return q.filter((f) => f.key !== key)
    })

  useBrowserLayoutEffect(() => {
    const el = field.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`
  }, [text, locked])

  useEffect(() => {
    if (reply) field.current?.focus()
  }, [reply])

  useEffect(() => {
    if (autoFocus) field.current?.focus()
  }, [autoFocus])

  const update = (value, caret) => {
    setText(value)
    saveDraft(draftKey, value)
    setError('')
    const head = value.slice(0, caret ?? value.length)
    const match = MENTION.exec(head)
    if (match) {
      setPick({ query: match[2], start: head.length - match[2].length - 1 })
      setActive(0)
    } else setPick(null)
  }

  const choose = (nickname) => {
    if (!pick) return
    const el = field.current
    const caret = el?.selectionStart ?? text.length
    const next = `${text.slice(0, pick.start)}@${nickname} ${text.slice(caret)}`
    const at = pick.start + nickname.length + 2
    setText(next)
    saveDraft(draftKey, next)
    setPick(null)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(at, at)
    })
  }

  const send = useCallback(async () => {
    const value = text.trim()
    if ((!value && !ready.length) || busy || uploading) return
    setBusy(true)
    setError('')
    try {
      const ok = await onSend(value, reply, ready)
      if (ok !== false) {
        setText('')
        saveDraft(draftKey, '')
        setPick(null)
        for (const f of queue) if (f.local) URL.revokeObjectURL(f.local)
        setQueue([])
        onCancelReply?.()
      }
    } catch (err) {
      setError(err?.message || 'Не отправилось')
    } finally {
      setBusy(false)
      field.current?.focus()
    }
  }, [text, busy, uploading, ready, queue, onSend, reply, draftKey, onCancelReply])

  const sendGif = async (gif) => {
    setGifOpen(false)
    try {
      await onSend('', reply, [{ type: 'gif', url: gif.url, preview: gif.preview, width: gif.width, height: gif.height, name: gif.title }])
      onCancelReply?.()
    } catch (err) {
      setError(err?.message || 'Не отправилось')
    }
  }

  const onKeyDown = (event) => {
    if (items.length && pick) {
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        setActive((i) => (i + 1) % items.length)
        return
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        setActive((i) => (i - 1 + items.length) % items.length)
        return
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault()
        choose(items[active].nickname)
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        setPick(null)
        return
      }
    }
    if (event.key === 'Escape' && reply) {
      onCancelReply?.()
      return
    }
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && (enterSends ? true : !coarse)) {
      event.preventDefault()
      send()
    }
  }

  if (locked) return <div className="cm-locked">{locked}</div>

  const limit = maxLength - (reply ? reply.nickname.length + 2 : 0)
  const left = limit - text.length

  const dropProps = files
    ? {
        onDragOver: (event) => {
          if ([...(event.dataTransfer?.types || [])].includes('Files')) {
            event.preventDefault()
            setDrag(true)
          }
        },
        onDragLeave: (event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setDrag(false)
        },
        onDrop: (event) => {
          if (!event.dataTransfer?.files?.length) return
          event.preventDefault()
          setDrag(false)
          addFiles(event.dataTransfer.files)
        },
      }
    : {}

  return (
    <div className={drag ? 'cm-composer is-drag' : 'cm-composer'} {...dropProps}>
      {gifOpen && canGif ? <GifPanel config={gifConfig} onPick={sendGif} onClose={() => setGifOpen(false)} /> : null}
      {queue.length ? (
        <ul className="cm-queue" aria-label="Вложения">
          {queue.map((f) => (
            <li key={f.key} className={`cm-qitem is-${f.status}`} title={f.error || f.name}>
              {f.local ? <img src={f.local} alt="" /> : <span className="cm-qext">{(/\.([a-z0-9]+)$/i.exec(f.name)?.[1] || '').slice(0, 5)}</span>}
              <span className="cm-qname">
                <b>{f.name}</b>
                <small>{f.status === 'uploading' ? `${Math.round(f.progress * 100)}%` : f.status === 'failed' ? f.error || 'Ошибка' : fileSize(f.size)}</small>
              </span>
              {f.status === 'uploading' ? <i className="cm-qbar" style={{ width: `${Math.round(f.progress * 100)}%` }} /> : null}
              <button type="button" onClick={() => dropFile(f.key)} aria-label={`Убрать ${f.name}`}>
                <Icon name="x" size={12} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {reply ? (
        <div className="cm-replying">
          <CIcon name="reply" />
          <span className="cm-replying-text">
            <b>{reply.nickname}</b>
            {reply.text ? <span>{reply.text}</span> : null}
          </span>
          <button type="button" onClick={onCancelReply} aria-label="Отменить ответ">
            <Icon name="x" size={12} />
          </button>
        </div>
      ) : null}
      {items.length ? (
        <ul className="cm-suggest" role="listbox" aria-label="Игроки">
          {items.map((p, i) => (
            <li key={p.nickname} role="option" aria-selected={i === active}>
              <button
                type="button"
                className={i === active ? 'is-active' : ''}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(p.nickname)}
              >
                <span className={p.online ? 'cm-dot on' : 'cm-dot'} aria-hidden="true" />
                {p.nickname}
                {p.online ? <small>в игре</small> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="cm-row">
        <div className="cm-field" onClick={(event) => event.target === event.currentTarget && field.current?.focus()}>
          {files ? (
            <>
              <input ref={picker} type="file" multiple accept={ACCEPT} hidden onChange={(event) => {
                addFiles(event.target.files)
                event.target.value = ''
              }} />
              <button type="button" className="cm-tool cm-attach" onClick={() => picker.current?.click()} aria-label="Прикрепить файл" title="Прикрепить файл" disabled={queue.length >= MAX_FILES}>
                <ToolIcon name="clip" />
              </button>
            </>
          ) : null}
          {canGif ? (
            <button type="button" className={gifOpen ? 'cm-tool cm-gif-btn is-on' : 'cm-tool cm-gif-btn'} onClick={() => setGifOpen((v) => !v)} aria-label="GIF" aria-expanded={gifOpen} title="GIF">
              <ToolIcon name="gif" />
            </button>
          ) : null}
          <textarea
            ref={field}
            className="cm-input"
            rows={1}
            value={text}
            maxLength={Math.max(limit, 1)}
            placeholder={placeholder}
            aria-label={placeholder}
            enterKeyHint="send"
            autoComplete="off"
            autoCapitalize="sentences"
            onChange={(event) => update(event.target.value, event.target.selectionStart)}
            onKeyDown={onKeyDown}
            onPaste={(event) => {
              const pasted = [...(event.clipboardData?.files || [])]
              if (files && pasted.length) {
                event.preventDefault()
                addFiles(pasted)
              }
            }}
            onClick={(event) => update(text, event.currentTarget.selectionStart)}
          />
          <button
            type="button"
            className="cm-send"
            onMouseDown={(event) => event.preventDefault()}
            onClick={send}
            disabled={busy || uploading || (!text.trim() && !ready.length)}
            aria-label={sendLabel}
            title={sendLabel}
          >
            <ToolIcon name="send" />
            <span className="cm-send-label">{sendLabel}</span>
          </button>
        </div>
      </div>
      {error ? (
        <p className="cm-error" role="alert">{error}</p>
      ) : left < 50 ? (
        <p className={left < 0 ? 'cm-count is-over' : 'cm-count'}>{left}</p>
      ) : null}
    </div>
  )
}
