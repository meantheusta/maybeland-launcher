import { fmtDate, fmtDayMonth } from '../lib/format'

const DAY = 86_400_000
export const GROUP_GAP = 5 * 60_000

export const startOfDay = (ts) => {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

export function dayLabel(ts, nowTs = Date.now()) {
  const today = startOfDay(nowTs)
  const day = startOfDay(ts)
  if (day === today) return 'Сегодня'
  if (day === today - DAY) return 'Вчера'
  return new Date(ts).getFullYear() === new Date(nowTs).getFullYear() ? fmtDayMonth(ts) : fmtDate(ts)
}

export const same = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase()

/** Adds or replaces lines by id and keeps the order of the server (`seq`), then time. */
export function mergeLines(list, incoming) {
  if (!incoming?.length) return list
  const byId = new Map(list.map((m) => [String(m.id), m]))
  for (const m of incoming) byId.set(String(m.id), { ...byId.get(String(m.id)), ...m })
  return [...byId.values()].sort((a, b) => (a.seq ?? Infinity) - (b.seq ?? Infinity) || a.ts - b.ts)
}

/**
 * Rows for the feed: day separators, an optional «new» divider and the grouping flags.
 * `seenTs` is the moment the reader last looked; lines from others after it are new.
 */
export function buildRows(messages, { me = '', seenTs = 0, group = true } = {}) {
  const rows = []
  let prev = null
  let divided = !seenTs
  for (const m of messages) {
    const day = startOfDay(m.ts)
    const newDay = !prev || startOfDay(prev.ts) !== day
    if (newDay) rows.push({ type: 'day', key: `d${day}`, ts: m.ts })
    if (!divided && m.ts > seenTs && !same(m.nick, me)) {
      divided = true
      rows.push({ type: 'new', key: 'new' })
    }
    const joined = group && prev && !newDay && rows.at(-1)?.type === 'msg' && same(prev.nick, m.nick) && prev.source === m.source && prev.kind !== 'system' && m.kind !== 'system' && m.ts - prev.ts < GROUP_GAP && !m.replyTo && !m.divided
    rows.push({ type: 'msg', key: String(m.id), m, joined: Boolean(joined) })
    prev = m
  }
  return rows
}

/* ---- server shapes -> the one shape the feed draws ---------------------------------------- */

export const fromGlobal = (m) => ({
  id: m.id,
  seq: m.seq,
  ts: m.ts,
  nick: m.nickname,
  name: m.displayName || m.nickname,
  body: m.message,
  source: m.source,
  head: m.head,
  skin: m.skin,
  replyTo: m.replyTo,
  hidden: Boolean(m.hidden),
  ...(m.reactions ? { reactions: m.reactions } : {}),
})

export const fromClan = (m) => ({
  id: m.id,
  seq: m.seq,
  ts: m.ts,
  nick: m.nickname,
  body: m.message,
  source: m.source,
  replyTo: m.replyTo,
  hidden: Boolean(m.hidden),
  ...(m.reactions ? { reactions: m.reactions } : {}),
})

export const fromDm = (m) => ({
  id: m.id,
  seq: m.seq,
  ts: m.createdAt,
  nick: m.author,
  body: m.body,
  readAt: m.readAt,
  deleted: Boolean(m.deleted),
  replyTo: m.replyTo,
  attachments: m.attachments || [],
  ...(m.reactions ? { reactions: m.reactions } : {}),
})

/** Message of a group conversation; system lines («добавил …») keep `kind`. */
export const fromGroup = (m) => ({
  id: m.id,
  seq: m.seq,
  ts: m.createdAt,
  nick: m.author,
  body: m.body,
  kind: m.kind,
  deleted: Boolean(m.deleted),
  replyTo: m.replyTo,
  attachments: m.attachments || [],
  ...(m.reactions ? { reactions: m.reactions } : {}),
})

export const fromLetter = (m) => ({
  id: m.id,
  ts: m.createdAt,
  nick: m.author,
  body: m.body,
  role: m.role,
  attachments: m.attachments,
})
