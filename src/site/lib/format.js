const time = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' })
const dayMonth = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' })
const full = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
const stamp = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
const monthShort = new Intl.DateTimeFormat('ru-RU', { month: 'short' })

const safe = (formatter, value) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : formatter.format(date)
}

export const fmtTime = (ts) => safe(time, ts)
export const fmtDate = (ts) => safe(full, ts)
export const fmtStamp = (ts) => safe(stamp, ts)
export const fmtDayMonth = (ts) => safe(dayMonth, ts)
export const dayOf = (ts) => new Date(ts).getDate()
export const monthOf = (ts) => safe(monthShort, ts).replace('.', '')

/** «5 минут назад», «вчера», or a date. */
export function ago(ts) {
  if (!ts) return '—'
  const diff = Date.now() - ts
  const min = Math.round(diff / 60_000)
  if (min < 1) return 'только что'
  if (min < 60) return `${min} ${plural(min, 'минуту', 'минуты', 'минут')} назад`
  const h = Math.round(min / 60)
  if (h < 24) return `${h} ${plural(h, 'час', 'часа', 'часов')} назад`
  const d = Math.round(h / 24)
  if (d === 1) return 'вчера'
  if (d < 7) return `${d} ${plural(d, 'день', 'дня', 'дней')} назад`
  return fmtDayMonth(ts)
}

export function plural(n, one, few, many) {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

export function hours(seconds = 0) {
  const h = Math.floor(seconds / 3600)
  if (h >= 1) return `${h} ч`
  return `${Math.round(seconds / 60)} мин`
}

const DIMENSIONS = { 'minecraft:overworld': 'Верхний мир', 'minecraft:the_nether': 'Незер', 'minecraft:the_end': 'Энд' }
export const dimension = (id) => DIMENSIONS[id] || (id ? id.replace(/^minecraft:/, '') : '—')

const ROMAN = [
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
]
export function roman(n) {
  let out = ''
  for (const [value, glyph] of ROMAN) {
    while (n >= value) {
      out += glyph
      n -= value
    }
  }
  return out
}

export function fileSize(bytes) {
  if (bytes > 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} МБ`
  return `${Math.max(1, Math.round(bytes / 1024))} КБ`
}
