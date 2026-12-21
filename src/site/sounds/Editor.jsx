import { useEffect, useRef, useState } from 'react'
import { FileDrop, Range, Segmented } from '../ui/controls'
import { clock, peaksFromBuffer, PlayButton, Wave } from './kit.jsx'

const NAME_RE = /^[\p{L}\p{N} _\-'.,!?()]{1,32}$/u
const ACCEPT = 'audio/*,video/mp4,video/webm,video/quicktime,.mp3,.ogg,.oga,.opus,.wav,.flac,.m4a,.aac,.wma,.webm,.mp4,.mov'

/** Загрузка звука: файл, название, рог или пластинка, фрагмент для рога. */
export function SoundEditor({ limits, busy, progress, onSave, onError }) {
  const [file, setFile] = useState(null)
  const [name, setName] = useState('')
  const [kind, setKind] = useState(limits?.allowHorns === false ? 'disc' : 'horn')
  const [buffer, setBuffer] = useState(null)
  const [peaks, setPeaks] = useState(null)
  const [unreadable, setUnreadable] = useState(false)
  const [start, setStart] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [at, setAt] = useState(0)
  const [tried, setTried] = useState(false)
  const context = useRef(null)
  const source = useRef(null)
  const clockRef = useRef({ started: 0, from: 0, frame: 0 })
  const hornSeconds = limits?.hornSeconds || 7
  const maxBytes = limits?.maxUploadBytes || 25 * 1024 * 1024
  const duration = buffer ? buffer.duration : 0
  const horn = kind === 'horn'
  const span = horn ? Math.min(hornSeconds, duration || hornSeconds) : duration
  const maxStart = horn && duration > hornSeconds ? Math.floor((duration - hornSeconds) * 10) / 10 : 0

  const stop = () => {
    try {
      source.current?.stop()
    } catch {
      // already stopped
    }
    source.current = null
    cancelAnimationFrame(clockRef.current.frame)
    setPlaying(false)
  }

  useEffect(() => () => {
    stop()
    context.current?.close?.()
  }, [])

  useEffect(() => {
    stop()
    setAt(0)
  }, [kind, start, buffer])

  const load = async (picked) => {
    if (!picked) return
    stop()
    if (picked.size > maxBytes) {
      onError?.(`Файл больше ${Math.round(maxBytes / 1024 / 1024)} МБ.`)
      return
    }
    setFile(picked)
    setBuffer(null)
    setPeaks(null)
    setStart(0)
    setUnreadable(false)
    if (!name.trim()) setName(picked.name.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N} _\-'.,!?()]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 32))
    try {
      context.current ||= new (window.AudioContext || window.webkitAudioContext)()
      const decoded = await context.current.decodeAudioData(await picked.arrayBuffer())
      setBuffer(decoded)
      setPeaks(peaksFromBuffer(decoded))
    } catch {
      setUnreadable(true)
    }
  }

  const play = async () => {
    if (playing) {
      stop()
      return
    }
    if (!buffer || !context.current) return
    await context.current.resume()
    const node = context.current.createBufferSource()
    node.buffer = buffer
    node.connect(context.current.destination)
    const from = horn ? start : at * duration
    const length = horn ? span : duration - from
    node.start(0, from, length)
    node.onended = () => {
      if (source.current === node) {
        source.current = null
        cancelAnimationFrame(clockRef.current.frame)
        setPlaying(false)
        setAt(0)
      }
    }
    source.current = node
    clockRef.current.started = context.current.currentTime
    clockRef.current.from = from
    const tick = () => {
      const now = clockRef.current.from + (context.current.currentTime - clockRef.current.started)
      setAt(duration ? Math.min(1, now / duration) : 0)
      clockRef.current.frame = requestAnimationFrame(tick)
    }
    tick()
    setPlaying(true)
  }

  const nameError = !name.trim() ? 'Нужно название.' : NAME_RE.test(name.trim()) ? '' : 'Название: 1–32 символа — буквы, цифры, пробел и знаки _ - \' . , ! ? ( ).'
  const ready = file && !nameError && !busy
  const kinds = [
    limits?.allowHorns !== false ? ['horn', 'Козий рог'] : null,
    limits?.allowDiscs !== false ? ['disc', 'Пластинка'] : null,
  ].filter(Boolean)

  return (
    <form
      className="snd-editor"
      onSubmit={(event) => {
        event.preventDefault()
        setTried(true)
        if (!ready) return
        stop()
        onSave({ file, name: name.trim(), kind, start: horn ? start : 0 })
      }}
    >
      <div className="snd-stage">
        <div className="snd-stage-head">
          <PlayButton playing={playing} onClick={play} label={horn ? 'Слушать фрагмент' : 'Слушать'} />
          <div className="snd-stage-meta">
            <b>{file ? file.name : 'Файл не выбран'}</b>
            <span className="mono">
              {buffer ? (horn ? `${clock(start * 1000)} – ${clock((start + span) * 1000)} из ${clock(duration * 1000)}` : clock(duration * 1000)) : unreadable ? 'превью недоступно' : '—'}
            </span>
          </div>
        </div>
        <Wave
          peaks={peaks}
          tall
          progress={playing ? at : 0}
          window={horn && duration ? [start / duration, Math.min(1, (start + span) / duration)] : null}
          onSeek={
            buffer
              ? (ratio) => {
                  if (horn) setStart(Math.min(maxStart, Math.max(0, Math.round((ratio * duration - span / 2) * 10) / 10)))
                  else setAt(ratio)
                }
              : undefined
          }
          label={horn ? 'Фрагмент для рога' : 'Позиция'}
        />
        {unreadable ? <p className="hint">Браузер не смог прочитать файл. Сервер попробует сам.</p> : null}
        {horn && duration > hornSeconds ? (
          <Range label={`Начало фрагмента, с (рог звучит ${hornSeconds} с)`} min={0} max={maxStart} step={0.1} value={start} onChange={setStart} unit=" с" />
        ) : null}
      </div>

      <div className="stack">
        <FileDrop accept={ACCEPT} fileName={file?.name || ''} onFile={load} label="Перетащите звук или выберите файл" hint={`MP3, OGG, WAV, FLAC, M4A или видео со звуком · до ${Math.round(maxBytes / 1024 / 1024)} МБ`} />
        <label className="field">
          <span className="label">Название</span>
          <input className="input" value={name} maxLength={32} onChange={(event) => setName(event.target.value)} aria-invalid={Boolean(nameError && (name || tried))} />
          {nameError && (name || tried) ? <span className="hint stop">{nameError}</span> : null}
        </label>
        <div className="field">
          <span className="label">Предмет</span>
          {kinds.length ? <Segmented label="Предмет" value={kind} onChange={setKind} items={kinds} /> : <span className="hint stop">Рог и пластинки выключены.</span>}
          <span className="hint">{horn ? `Играет ${hornSeconds} с, как ванильный рог. Длиннее — выберите фрагмент.` : 'Играет в проигрывателе целиком.'}</span>
        </div>
        {busy ? (
          <div className="snd-progress" role="status">
            <span style={{ width: `${Math.round((progress ?? 1) * 100)}%` }} />
            <em>{progress != null && progress < 1 ? `Загрузка ${Math.round(progress * 100)}%` : 'Перекодирую…'}</em>
          </div>
        ) : null}
        <button className="btn go" type="submit" disabled={!ready || !kinds.length}>
          Загрузить
        </button>
      </div>
    </form>
  )
}
