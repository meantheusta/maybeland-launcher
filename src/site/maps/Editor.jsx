import { useEffect, useMemo, useRef, useState } from 'react'
import { Checkbox, FileDrop, Range } from '../ui/controls'
import { decodeGif } from '../lib/gif.js'
import { BASES, byteToRgb, mapsToRgba, renderMaps } from '../lib/mapPalette.js'
import { Select } from '../ui/Select.jsx'

const FITS = [
  ['cover', 'Обрезать'],
  ['contain', 'Вписать'],
  ['stretch', 'Растянуть'],
]
const DITHERS = [
  ['floyd', 'Floyd–Steinberg'],
  ['ordered', 'Ordered'],
  ['none', 'Без дизеринга'],
]

/** Live editor: the canvas is the palette the game will show. */
export function MapartEditor({ limits, busy, onSave, onError }) {
  const [name, setName] = useState('')
  const [frames, setFrames] = useState(null)
  const [fileName, setFileName] = useState('')
  const [width, setWidth] = useState(1)
  const [height, setHeight] = useState(1)
  const [fit, setFit] = useState('cover')
  const [offsetX, setOffsetX] = useState(50)
  const [offsetY, setOffsetY] = useState(50)
  const [dither, setDither] = useState('floyd')
  const [brightness, setBrightness] = useState(0)
  const [contrast, setContrast] = useState(100)
  const [saturation, setSaturation] = useState(100)
  const [animate, setAnimate] = useState(false)
  const [shown, setShown] = useState(0)
  const [previewUrl, setPreviewUrl] = useState('')
  const [view, setView] = useState('maps')
  const [give, setGive] = useState('super')
  const [tried, setTried] = useState(false)
  const canvas = useRef(null)
  const maxW = limits?.maxWidth || 4
  const maxH = limits?.maxHeight || 4

  const options = useMemo(
    () => ({
      mapsW: width,
      mapsH: height,
      fit,
      offsetX: offsetX / 100,
      offsetY: offsetY / 100,
      dither,
      brightness,
      contrast,
      saturation,
    }),
    [width, height, fit, offsetX, offsetY, dither, brightness, contrast, saturation],
  )

  const rendered = useMemo(() => {
    if (!frames?.length) return null
    const useFrames = animate && frames.length > 1 ? frames : [frames[0]]
    return useFrames.map((frame) => ({
      delay: frame.delay || 10,
      bytes: renderMaps({ rgba: frame.rgba, width: frame.width, height: frame.height }, options),
    }))
  }, [frames, animate, options])

  useEffect(() => {
    if (!rendered?.length) return undefined
    let frame = 0
    let timer = 0
    const draw = () => {
      const current = rendered[frame % rendered.length]
      paint(canvas.current, current.bytes, width, height)
      setShown(frame % rendered.length)
      frame += 1
      if (rendered.length > 1) timer = window.setTimeout(draw, Math.max(40, (current.delay || 10) * 10))
    }
    draw()
    return () => window.clearTimeout(timer)
  }, [rendered, width, height])

  const loadFile = async (file) => {
    if (!file) return
    if (file.size > 8 * 1024 * 1024) {
      onError?.('Файл больше 8 МБ.')
      return
    }
    setFileName(file.name)
    setPreviewUrl(URL.createObjectURL(file))
    setView('maps')
    try {
      if (file.type === 'image/gif' || /\.gif$/i.test(file.name)) {
        const decoded = decodeGif(new Uint8Array(await file.arrayBuffer()))
        setFrames(decoded)
        setAnimate(decoded.length > 1)
        return
      }
      setFrames([await stillFrame(file)])
      setAnimate(false)
    } catch {
      try {
        setFrames([await stillFrame(file)])
        setAnimate(false)
      } catch {
        onError?.('Не удалось прочитать изображение. Нужен png, jpg, webp или gif.')
      }
    }
  }

  const nameError = !name.trim()
    ? 'Нужно название.'
    : /^[\p{L}\p{N} _-]{1,32}$/u.test(name.trim())
      ? ''
      : 'Название: 1–32 буквы, цифры, пробел, _ или -.'

  const save = (mode) => {
    if (!rendered?.length || nameError) return
    const bytes = new Uint8Array(rendered.reduce((sum, frame) => sum + frame.bytes.length, 0))
    let offset = 0
    for (const frame of rendered) {
      bytes.set(frame.bytes, offset)
      offset += frame.bytes.length
    }
    let binary = ''
    const chunk = 0x1000
    for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
    Promise.resolve(
      onSave({
        name,
        width,
        height,
        colors: btoa(binary),
        frameDelays: rendered.map((frame) => frame.delay || 10),
        animate: rendered.length > 1,
        mode,
      }),
    ).catch((error) => {
      onError?.(error?.message || 'Не удалось сохранить.')
    })
  }

  return (
    <form
      className="mapart-editor"
      onSubmit={(event) => {
        event.preventDefault()
        setTried(true)
        if (!rendered || nameError) return
        save(give)
      }}
    >
      <div className="mapart-layout">
        <div className="mapart-stage">
          {view === 'source' && previewUrl ? <img className="mapart-source" src={previewUrl} alt="Исходная картинка" /> : <canvas ref={canvas} className={rendered ? '' : 'empty'} />}
          {rendered ? (
            <p className="mapart-meta">
              {width} × {height} {width * height === 1 ? 'карта' : 'карт'} · {width * 128} × {height * 128} пикселей
              {rendered.length > 1 ? ` · кадр ${shown + 1} из ${rendered.length}` : ''}
            </p>
          ) : (
            <p className="mapart-meta">Пусто</p>
          )}
          {rendered ? (
            <div className="seg" role="group" aria-label="Что показано">
              <button type="button" aria-pressed={view === 'source'} onClick={() => setView('source')}>
                Оригинал
              </button>
              <button type="button" aria-pressed={view === 'maps'} onClick={() => setView('maps')}>
                В цветах карт
              </button>
            </div>
          ) : null}
        </div>
        <div className="stack">
          <h3>1. Картинка</h3>
          <FileDrop accept="image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif" fileName={fileName} preview={previewUrl} onFile={loadFile} />
          <label className="field">
            <span className="label">Название</span>
            <input
              className="input"
              value={name}
              maxLength={32}
              onChange={(event) => setName(event.target.value)}
              aria-invalid={Boolean(nameError && (name || tried))}
            />
            {nameError && (name || tried) ? <span className="hint stop">{nameError}</span> : null}
          </label>
          <fieldset className="stack" disabled={!rendered} style={{ border: 0, padding: 0, margin: 0 }}>
          <h3>2. Размер на стене</h3>
          <div className="cols" style={{ gap: 8 }}>
            <label className="field c6">
              <span className="label">Ширина, карт</span>
              <input className="input" type="number" min={1} max={maxW} value={width} onChange={(event) => setWidth(clamp(event.target.value, 1, maxW))} />
            </label>
            <label className="field c6">
              <span className="label">Высота, карт</span>
              <input className="input" type="number" min={1} max={maxH} value={height} onChange={(event) => setHeight(clamp(event.target.value, 1, maxH))} />
            </label>
          </div>
          <label className="field">
            <span className="label">Кадрирование</span>
            <Select className="select" value={fit} onChange={(event) => setFit(event.target.value)}>
              {FITS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </label>
          {fit !== 'stretch' ? (
            <>
              <Range label="Сдвиг по горизонтали" min={0} max={100} value={offsetX} reset={50} onChange={setOffsetX} />
              <Range label="Сдвиг по вертикали" min={0} max={100} value={offsetY} reset={50} onChange={setOffsetY} />
            </>
          ) : null}
          <h3>3. Цвета</h3>
          <div className="swatches" aria-hidden="true">
            {BASES.map(([id, r, g, b]) => (
              <i key={id} style={{ background: `rgb(${r} ${g} ${b})` }} />
            ))}
          </div>
          <label className="field">
            <span className="label">Дизеринг</span>
            <Select className="select" value={dither} onChange={(event) => setDither(event.target.value)}>
              {DITHERS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </label>
          <Range label="Яркость" min={-100} max={100} value={brightness} reset={0} onChange={setBrightness} />
          <Range label="Контраст" min={0} max={200} value={contrast} reset={100} onChange={setContrast} />
          <Range label="Насыщенность" min={0} max={200} value={saturation} reset={100} onChange={setSaturation} />
          <button type="button" className="btn quiet sm" onClick={() => { setBrightness(0); setContrast(100); setSaturation(100); setDither('floyd') }}>
            Сбросить цвета
          </button>
          {frames && frames.length > 1 ? <Checkbox checked={animate} onChange={setAnimate} label={`Анимировать gif, ${frames.length} кадр.`} /> : null}
          </fieldset>
          <div className="stack">
            <div className="seg" role="group" aria-label="Как выдать в игре">
              <button type="button" aria-pressed={give === 'super'} onClick={() => setGive('super')}>
                Одной суперкартой
              </button>
              <button type="button" aria-pressed={give === 'separate'} onClick={() => setGive('separate')}>
                Набором карт
              </button>
            </div>
            <button className="btn diamond wide" type="submit" disabled={busy || !rendered || Boolean(nameError)}>
              Сохранить и получить в игре
            </button>
            {!rendered ? <p className="hint">Сначала выберите картинку.</p> : null}
            {!limits?.allowed ? <p className="hint stop">Загрузка мапартов для вас выключена.</p> : null}
          </div>
        </div>
      </div>
    </form>
  )
}

function clamp(value, min, max) {
  const n = Number(value)
  if (!Number.isInteger(n)) return min
  return Math.min(max, Math.max(min, n))
}

function paint(node, bytes, mapsW, mapsH) {
  if (!node) return
  const width = mapsW * 128
  const height = mapsH * 128
  node.width = width
  node.height = height
  const ctx = node.getContext('2d')
  const image = ctx.createImageData(width, height)
  image.data.set(mapsToRgba(bytes, mapsW, mapsH))
  ctx.putImageData(image, 0, 0)
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let x = 1; x < mapsW; x += 1) {
    ctx.moveTo(x * 128 + 0.5, 0)
    ctx.lineTo(x * 128 + 0.5, height)
  }
  for (let y = 1; y < mapsH; y += 1) {
    ctx.moveTo(0, y * 128 + 0.5)
    ctx.lineTo(width, y * 128 + 0.5)
  }
  ctx.stroke()
}

function stillFrame(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      const node = document.createElement('canvas')
      node.width = image.naturalWidth || image.width
      node.height = image.naturalHeight || image.height
      const ctx = node.getContext('2d')
      ctx.drawImage(image, 0, 0)
      const data = ctx.getImageData(0, 0, node.width, node.height)
      URL.revokeObjectURL(url)
      resolve({ rgba: data.data, width: node.width, height: node.height, delay: 10 })
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('unreadable'))
    }
    image.src = url
  })
}

/** Small list preview from the 16px-per-map thumbnail. */
export function Thumb({ art }) {
  const ref = useRef(null)
  useEffect(() => {
    const node = ref.current
    if (!node || !art?.thumb) return
    const raw = Uint8Array.from(atob(art.thumb), (ch) => ch.charCodeAt(0))
    const cell = art.thumbCell || 16
    const width = art.width * cell
    const height = art.height * cell
    node.width = width
    node.height = height
    const ctx = node.getContext('2d')
    const image = ctx.createImageData(width, height)
    for (let i = 0; i < raw.length; i += 1) {
      const [r, g, b] = byteToRgb(raw[i])
      const at = i * 4
      image.data[at] = r
      image.data[at + 1] = g
      image.data[at + 2] = b
      image.data[at + 3] = 255
    }
    ctx.putImageData(image, 0, 0)
  }, [art])
  return <canvas ref={ref} className="thumb" />
}
