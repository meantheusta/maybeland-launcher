import { useRef, useState } from 'react'

/** Квадратный чекбокс в стиле переключателя из игры. */
export function Checkbox({ checked, onChange, label, hint, disabled = false }) {
  return (
    <label className={`toggle ${disabled ? 'is-off' : ''}`}>
      <input type="checkbox" checked={Boolean(checked)} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      <span className="stack" style={{ gap: 1 }}>
        <span>{label}</span>
        {hint ? <span className="hint">{hint}</span> : null}
      </span>
    </label>
  )
}

/** Ползунок с числовым полем справа. Двойной клик возвращает значение по умолчанию. */
export function Range({ label, min, max, step = 1, value, onChange, reset, unit = '' }) {
  const numeric = Number(value)
  const commit = (next) => {
    const n = Number(next)
    if (!Number.isFinite(n)) return
    const clamped = Math.min(max, Math.max(min, n))
    onChange(step >= 1 ? Math.round(clamped) : Math.round(clamped / step) * step)
  }

  return (
    <div className="field">
      {label ? <span className="label">{label}</span> : null}
      <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
        <input
          className="range"
          type="range"
          min={min}
          max={max}
          step={step}
          value={numeric}
          aria-label={label || 'Значение'}
          aria-valuetext={`${numeric}${unit}`}
          onChange={(event) => commit(event.target.value)}
          onDoubleClick={() => reset !== undefined && onChange(reset)}
        />
        <input
          className="input"
          type="number"
          min={min}
          max={max}
          step={step}
          value={numeric}
          aria-label={label ? `${label}, число` : 'Значение'}
          style={{ width: 78, flex: 'none' }}
          onChange={(event) => commit(event.target.value)}
        />
      </div>
    </div>
  )
}

/** Зона перетаскивания файла. */
export function FileDrop({ accept, fileName, onFile, hint = 'PNG, JPG, WebP или GIF', preview, label = 'Перетащите картинку или выберите файл' }) {
  const [over, setOver] = useState(false)
  const input = useRef(null)
  const take = (file) => {
    if (file) onFile(file)
  }

  return (
    <div
      className={`drop ${over ? 'over' : ''} ${fileName ? 'filled' : ''}`}
      onDragOver={(event) => {
        event.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        setOver(false)
        take(event.dataTransfer.files?.[0])
      }}
    >
      <input
        ref={input}
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(event) => {
          take(event.target.files?.[0])
          event.target.value = ''
        }}
      />
      {preview ? <img className="drop-preview" src={preview} alt="" /> : null}
      <p className="mono" style={{ fontSize: '0.82rem' }}>
        {fileName || label}
      </p>
      <span className="hint">{hint}</span>
      <button type="button" className="btn sm" onClick={() => input.current?.click()}>
        {fileName ? 'Заменить' : 'Выбрать файл'}
      </button>
    </div>
  )
}

/** Дата ДД.ММ.ГГГГ; наружу отдаёт ISO `YYYY-MM-DD`. */
export function DateField({ label, value, onChange }) {
  const [text, setText] = useState(isoToRu(value))

  const commit = (raw) => {
    const digits = raw.replace(/\D/g, '').slice(0, 8)
    const masked = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean).join('.')
    setText(masked)
    if (!digits) {
      onChange('')
      return
    }
    if (digits.length < 8) return
    const [dd, mm, yyyy] = masked.split('.')
    const iso = `${yyyy}-${mm}-${dd}`
    const date = new Date(`${iso}T00:00:00`)
    if (Number.isNaN(date.getTime()) || String(date.getDate()).padStart(2, '0') !== dd) return
    onChange(iso)
  }

  return (
    <label className="field">
      {label ? <span className="label">{label}</span> : null}
      <input className="input" inputMode="numeric" placeholder="ДД.ММ.ГГГГ" value={text} onChange={(event) => commit(event.target.value)} />
    </label>
  )
}

function isoToRu(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''))
  return match ? `${match[3]}.${match[2]}.${match[1]}` : ''
}

/** Переключатель из двух-трёх вариантов, как вкладки инвентаря. */
export function Segmented({ value, onChange, items, label }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {items.map(([key, text]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>
          {text}
        </button>
      ))}
    </div>
  )
}
