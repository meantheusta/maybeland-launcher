import { Link } from 'react-router-dom'
import { MC_COLORS, renderMini } from '../lib/minimessage.js'

const COLOR = Object.fromEntries(MC_COLORS.map((c, i) => [i < 10 ? String(i) : 'abcdef'[i - 10], c.hex]))
const DECOR = { l: 'bold', o: 'italic', n: 'underline', m: 'strike' }

/** Splits «§a…§l…§r» into styled runs. Anything without a section sign is one plain run. */
export function legacyRuns(input) {
  const text = String(input ?? '')
  if (!text.includes('§')) return [{ text }]
  const runs = []
  let style = {}
  let buf = ''
  const flush = () => {
    if (buf) runs.push({ text: buf, ...style })
    buf = ''
  }
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '§' && i + 1 < text.length) {
      const code = text[i + 1].toLowerCase()
      if (COLOR[code] || DECOR[code] || code === 'r' || code === 'k') {
        flush()
        if (COLOR[code]) style = { color: COLOR[code] }
        else if (DECOR[code]) style = { ...style, [DECOR[code]]: true }
        else if (code === 'r') style = {}
        i += 1
        continue
      }
    }
    buf += text[i]
  }
  flush()
  return runs
}

const TOKEN = /(https?:\/\/[^\s<>"']+|\bmaybe-land\.ru(?:\/[^\s<>"']*)?|@[A-Za-z0-9_]{3,16}\b)/gi
const TRAIL = /[.,;:!?)\]»”]+$/u

function Token({ value, me, mentions }) {
  if (value.startsWith('@')) {
    const nick = value.slice(1)
    const mine = me && nick.toLowerCase() === me.toLowerCase()
    return (
      <Link to={`/players/${encodeURIComponent(nick)}`} className={mine ? 'cm-mention is-me' : 'cm-mention'}>
        {value}
      </Link>
    )
  }
  const href = /^https?:/i.test(value) ? value : `https://${value}`
  let url
  try {
    url = new URL(href)
  } catch {
    return value
  }
  const own = /(^|\.)maybe-land\.ru$/i.test(url.hostname)
  const shown = value.replace(/^https?:\/\//i, '').replace(/\/$/, '')
  if (own) {
    return (
      <Link to={`${url.pathname}${url.search}${url.hash}` || '/'} className="cm-link">
        {shown}
      </Link>
    )
  }
  return (
    <a href={url.href} className="cm-link" target="_blank" rel="noopener noreferrer nofollow">
      {shown}
    </a>
  )
}

function Linked({ text, me, mentions }) {
  const out = []
  let last = 0
  TOKEN.lastIndex = 0
  let match = TOKEN.exec(text)
  while (match) {
    let value = match[0]
    let start = match.index
    const trail = value.startsWith('@') ? '' : (value.match(TRAIL)?.[0] ?? '')
    if (trail) value = value.slice(0, -trail.length)
    if (!value) {
      match = TOKEN.exec(text)
      continue
    }
    if (start > last) out.push(text.slice(last, start))
    out.push(<Token key={`${start}-${value}`} value={value} me={me} mentions={mentions} />)
    last = start + value.length
    TOKEN.lastIndex = last
    match = TOKEN.exec(text)
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

/** Message text: Minecraft colour codes, links, @mentions. Never injects HTML. */
export function Rich({ text, me, mentions = true }) {
  return legacyRuns(text).map((run, index) => {
    const content = <Linked key="t" text={run.text} me={me} mentions={mentions} />
    if (!run.color && !run.bold && !run.italic && !run.underline && !run.strike) return <span key={index}>{content}</span>
    const cls = ['mc', run.bold && 'b', run.italic && 'i', run.underline && 'u', run.strike && 's'].filter(Boolean).join(' ')
    return (
      <span key={index} className={cls} style={run.color ? { '--mc': run.color } : undefined}>
        {content}
      </span>
    )
  })
}

/** In-game tag such as [⛏] before a nickname, drawn from the same MiniMessage the game uses. */
export function TagMark({ markup }) {
  if (!markup) return null
  const spans = renderMini(markup)
  if (!spans.length) return null
  return (
    <span className="cm-tag" aria-hidden="true">
      {spans.map((span, i) => (
        <span
          key={i}
          className={['mc', span.bold && 'b', span.italic && 'i'].filter(Boolean).join(' ')}
          style={span.color ? { '--mc': span.color } : undefined}
        >
          {span.text.trim() === '' ? '\u00a0' : span.text}
        </span>
      ))}
    </span>
  )
}

export const hasMention = (text, nick) => Boolean(nick) && new RegExp(`(^|[^A-Za-z0-9_])@${nick.replace(/[^A-Za-z0-9_]/g, '')}(?![A-Za-z0-9_])`, 'i').test(String(text || ''))
