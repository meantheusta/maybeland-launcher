// Preview of the MiniMessage subset the server actually draws:
// named colours, <#RRGGBB>, <bold>, <gradient:#a:#b>, <newline>, %placeholders%,
// legacy &a/§a (lower case), &l..&o, &r and &#RRGGBB.
// Unknown tags stay as text, the same way `/login <пароль>` does in game.

export const MC_COLORS = [
  { name: 'black', hex: '#000000', label: 'Чёрный' },
  { name: 'dark_blue', hex: '#0000AA', label: 'Тёмно-синий' },
  { name: 'dark_green', hex: '#00AA00', label: 'Тёмно-зелёный' },
  { name: 'dark_aqua', hex: '#00AAAA', label: 'Бирюзовый тёмный' },
  { name: 'dark_red', hex: '#AA0000', label: 'Тёмно-красный' },
  { name: 'dark_purple', hex: '#AA00AA', label: 'Фиолетовый тёмный' },
  { name: 'gold', hex: '#FFAA00', label: 'Золотой' },
  { name: 'gray', hex: '#AAAAAA', label: 'Серый' },
  { name: 'dark_gray', hex: '#555555', label: 'Тёмно-серый' },
  { name: 'blue', hex: '#5555FF', label: 'Синий' },
  { name: 'green', hex: '#55FF55', label: 'Зелёный' },
  { name: 'aqua', hex: '#55FFFF', label: 'Бирюзовый' },
  { name: 'red', hex: '#FF5555', label: 'Красный' },
  { name: 'light_purple', hex: '#FF55FF', label: 'Розовый' },
  { name: 'yellow', hex: '#FFFF55', label: 'Жёлтый' },
  { name: 'white', hex: '#FFFFFF', label: 'Белый' },
]

const NAMED = Object.fromEntries(MC_COLORS.flatMap((color) => [[color.name, color.hex]]))
NAMED.grey = NAMED.gray
NAMED.dark_grey = NAMED.dark_gray

const DECOR = {
  bold: 'bold',
  b: 'bold',
  italic: 'italic',
  i: 'italic',
  em: 'italic',
  underlined: 'underline',
  u: 'underline',
  strikethrough: 'strike',
  st: 'strike',
  obfuscated: 'obfuscated',
  obf: 'obfuscated',
}

export function parseHex(value) {
  const hex = String(value || '').trim().replace(/^#/, '')
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return null
  return `#${hex.toUpperCase()}`
}

function blank() {
  return { color: null, gradient: null, bold: false, italic: false, underline: false, strike: false, obfuscated: false }
}

function clone(style) {
  return { ...style, gradient: style.gradient ? [...style.gradient] : null }
}

function sampleGradient(colors, t) {
  const stops = colors.length - 1
  const pos = Math.min(Math.max(t, 0) * stops, stops - 1e-6)
  const index = Math.floor(pos)
  const local = pos - index
  const mix = (a, b) => Math.round(a + (b - a) * local)
  const from = rgb(colors[index])
  const to = rgb(colors[index + 1])
  return `#${[mix(from[0], to[0]), mix(from[1], to[1]), mix(from[2], to[2])].map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase()}`
}

function rgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]
}

function paint(text, style, token) {
  if (!text) return []
  if (style.gradient && style.gradient.length >= 2) {
    const chars = [...text]
    const last = Math.max(chars.length - 1, 1)
    return chars.map((ch, index) => ({
      text: ch,
      color: sampleGradient(style.gradient, chars.length <= 1 ? 0 : index / last),
      bold: style.bold,
      italic: style.italic,
      underline: style.underline,
      strike: style.strike,
      obfuscated: style.obfuscated,
      token,
    }))
  }
  return [{ text, color: style.color, bold: style.bold, italic: style.italic, underline: style.underline, strike: style.strike, obfuscated: style.obfuscated, token }]
}

function openTag(raw, style) {
  const tag = raw.trim().toLowerCase()
  if (tag === 'reset' || tag === 'r') return { kind: 'reset' }
  if (tag === 'newline' || tag === 'br') return { kind: 'newline' }
  if (tag.startsWith('gradient:')) {
    const parts = tag.slice('gradient:'.length).split(':').map((part) => part.trim()).filter(Boolean)
    const colors = parts.map(parseHex)
    if (colors.length >= 2 && colors.every(Boolean)) return { kind: 'open', name: 'gradient', style: { ...clone(style), gradient: colors, color: null } }
    return null
  }
  if (tag.startsWith('/')) {
    const name = tag.slice(1).split(':')[0]
    const canon = DECOR[name] || (name === 'gradient' ? 'gradient' : name === 'color' || name === 'c' || parseHex(name) || NAMED[name] ? 'color' : null)
    return canon ? { kind: 'close', name: canon } : null
  }
  if (DECOR[tag]) return { kind: 'open', name: DECOR[tag], style: { ...clone(style), [DECOR[tag]]: true } }
  const value = tag.startsWith('color:') ? tag.slice(6) : tag.startsWith('c:') ? tag.slice(2) : tag
  const hex = parseHex(value) || NAMED[value]
  if (!hex) return null
  return { kind: 'open', name: 'color', style: { ...clone(style), color: hex, gradient: null } }
}

const LEGACY_FLAGS = { k: 'obfuscated', l: 'bold', m: 'strike', n: 'underline', o: 'italic' }

/** `&a` — цвет со сбросом стиля, `&l` — жирный, `&r` — сброс. Только строчные, чтобы `R&D` осталось текстом. */
function legacyCode(code, style) {
  if (/^[0-9a-f]$/.test(code)) return { ...blank(), color: MC_COLORS[parseInt(code, 16)].hex }
  if (code === 'r') return blank()
  if (LEGACY_FLAGS[code]) return { ...clone(style), [LEGACY_FLAGS[code]]: true }
  return null
}

/** Ближайший из 16 цветов: так игра рисует строки ховера и текст версии. */
export function nearestNamed(hex) {
  if (!hex) return hex
  const [r, g, b] = rgb(hex)
  let best = MC_COLORS[15].hex
  let bestDistance = Infinity
  for (const color of MC_COLORS) {
    const [cr, cg, cb] = rgb(color.hex)
    const distance = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2
    if (distance < bestDistance) {
      bestDistance = distance
      best = color.hex
    }
  }
  return best
}

/**
 * @param {string} input
 * @param {Record<string, string | object | object[]>} placeholders
 * @returns {Array<{text: string, color: string | null, bold: boolean, italic: boolean, underline: boolean, strike: boolean, obfuscated: boolean, token?: string}>}
 */
export function renderMini(input, placeholders = {}) {
  const chars = [...String(input || '')]
  const spans = []
  const stack = []
  let style = blank()
  let buf = ''
  const flush = () => {
    spans.push(...paint(buf, style))
    buf = ''
  }
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i]
    if (ch === '\\' && ['<', '%', '&', '§'].includes(chars[i + 1])) {
      buf += chars[i + 1]
      i += 1
      continue
    }
    if (ch === '<') {
      const end = chars.slice(i + 1, i + 65).indexOf('>')
      if (end >= 0) {
        const raw = chars.slice(i + 1, i + 1 + end).join('')
        const tag = !raw.includes('<') ? openTag(raw, style) : null
        if (tag) {
          flush()
          if (tag.kind === 'open') {
            stack.push([tag.name, style])
            style = tag.style
          } else if (tag.kind === 'close') {
            const pos = stack.findLastIndex(([name]) => name === tag.name)
            if (pos >= 0) {
              style = stack[pos][1]
              stack.length = pos
            }
          } else if (tag.kind === 'reset') {
            stack.length = 0
            style = blank()
          } else buf += '\n'
          i += end + 1
          continue
        }
      }
    }
    if ((ch === '&' || ch === '§') && i + 1 < chars.length) {
      const hex = chars[i + 1] === '#' ? parseHex(chars.slice(i + 2, i + 8).join('')) : null
      const next = hex ? { ...blank(), color: hex } : legacyCode(chars[i + 1], style)
      if (next) {
        flush()
        style = next
        i += hex ? 7 : 1
        continue
      }
    }
    if (ch === '%') {
      const end = chars.slice(i + 1, i + 66).indexOf('%')
      if (end > 0) {
        const key = chars.slice(i + 1, i + 1 + end).join('')
        if (/^[A-Za-z0-9_:]{1,64}$/.test(key) && Object.prototype.hasOwnProperty.call(placeholders, key)) {
          flush()
          const value = placeholders[key]
          if (Array.isArray(value)) spans.push(...value.map((span) => ({ ...span, token: key })))
          else if (value && typeof value === 'object') spans.push(...paint(value.text || '', { ...style, color: value.color || style.color, bold: value.bold || style.bold }, key))
          else spans.push(...paint(String(value), style, key))
          i += end + 1
          continue
        }
      }
    }
    buf += ch
  }
  flush()
  return spans.filter((span) => span.text)
}

export function plain(spans) {
  return spans.map((span) => span.text).join('')
}

/** Values the live preview substitutes. Hover-only tokens are marked. */
function bracketed(text, color) {
  const plain = { bold: false, italic: false, underline: false, strike: false, obfuscated: false }
  return [
    { text: '[', color: '#FFFFFF', ...plain },
    { text, color, ...plain, bold: true },
    { text: '] ', color: '#FFFFFF', ...plain },
  ]
}

export function samplePlaceholders(extra = {}) {
  return {
    online: '12',
    max_players: '20',
    tps: '19.8',
    mspt: '8.4',
    version: '26.4',
    uptime: '3 д 4 ч',
    head_image_url: 'https://mc-heads.net/avatar/Steve',
    ping: '24',
    nickname: 'Steve',
    player: 'Steve',
    colorednickname: { text: 'Steve', color: '#55FF55' },
    clan: 'MaybeLand',
    clan_tag: bracketed('ML', '#FFAA00'),
    custom_tag: bracketed('ADM', '#FF5555'),
    message: 'привет',
    chat_prefix: { text: '[G]', color: '#FFAA00' },
    dimension_name: 'Обычный мир',
    dimension_short: 'OW',
    dimension_key: 'minecraft:overworld',
    min_password_length: '4',
    retry_after_seconds: '42',
    time_left: '1:23',
    website: 'maybe-land.ru',
    login_command: '/login',
    attempts_left: '3',
    minutes_left: '12',
    playtime: '2 ч 5 мин',
    playtime_seconds: '7500',
    joins: '14',
    messages: '320',
    blocks: '1540',
    last_login: '21.11.2026 18:04 UTC',
    last_seen: '21.11.2026 18:40 UTC',
    registered: '02.04.2026 12:00 UTC',
    status: 'в игре',
    dimension: 'Обычный мир',
    ...extra,
  }
}

export const PREVIEW_PLAYERS = [
  { nick: 'Steve', color: '#55FF55', short: 'OW', world: 'Обычный мир', ping: '24', clan: 'ML' },
  { nick: 'Alex', color: '#FF5555', short: 'NETHER', world: 'Незер', ping: '61', clan: '' },
  { nick: 'Notch', color: '#AA55FF', short: 'END', world: 'Энд', ping: '12', clan: 'ML' },
]

export function playerPlaceholders(player, extra = {}) {
  return samplePlaceholders({
    nickname: player.nick,
    player: player.nick,
    colorednickname: { text: player.nick, color: player.color },
    clan: player.clan ? 'MaybeLand' : '—',
    clan_tag: player.clan ? bracketed(player.clan, '#FFAA00') : '',
    custom_tag: bracketed('ADM', '#FF5555'),
    ping: player.ping,
    dimension_name: player.world,
    dimension_short: player.short,
    dimension: player.world,
    ...extra,
  })
}
