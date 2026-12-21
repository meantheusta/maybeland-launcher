// Дата открытия сервера: гражданская дата (и необязательное время) по Москве.
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME = /^(\d{2}):(\d{2})$/

const realDate = (y, m, d) => {
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

const moscowYear = (at = Date.now()) =>
  Number(new Intl.DateTimeFormat('en', { timeZone: 'Europe/Moscow', year: 'numeric' }).format(new Date(at)))

/** `null` — даты нет; `undefined` — значение некорректно. */
export function parseOpensAt(value) {
  if (value == null || value === '' || value === false) return null
  let date = ''
  let time = ''
  if (typeof value === 'string') {
    const m = value.trim().match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?$/)
    if (!m) return undefined
    date = m[1]
    time = m[2] || ''
  } else if (typeof value === 'object') {
    date = String(value.date || '').trim()
    time = String(value.time || '').trim()
    if (!date && !time) return null
    if (!date) return undefined
  } else return undefined

  const dm = DATE.exec(date)
  if (!dm) return undefined
  const y = Number(dm[1])
  const mo = Number(dm[2])
  const d = Number(dm[3])
  if (!realDate(y, mo, d)) return undefined
  if (time) {
    const tm = TIME.exec(time)
    if (!tm) return undefined
    const hh = Number(tm[1])
    const mm = Number(tm[2])
    if (hh > 23 || mm > 59) return undefined
  }
  return { date, time: time || null }
}

/** «15 декабря» или «15 декабря в 18:00»; другой год — с номером года. */
export function formatOpensAt(opensAt, now = Date.now()) {
  const v = parseOpensAt(opensAt)
  if (!v) return ''
  const [, y, mo, d] = DATE.exec(v.date)
  let text = `${Number(d)} ${MONTHS[Number(mo) - 1]}`
  if (Number(y) !== moscowYear(now)) text += ` ${y}`
  if (v.time) text += ` в ${v.time}`
  return text
}

export function gateCaption(opensAt, now = Date.now()) {
  const label = formatOpensAt(opensAt, now)
  return label ? `Откроется ${label}` : 'Появится после открытия'
}
