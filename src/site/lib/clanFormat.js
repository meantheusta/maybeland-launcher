// Minecraft named colours, the same set the game formatter accepts.
export const CLAN_COLORS = [
  { id: '', label: 'Как обычно', hex: '' },
  { id: 'black', label: 'Чёрный', hex: '#000000' },
  { id: 'dark_blue', label: 'Тёмно-синий', hex: '#0000aa' },
  { id: 'dark_green', label: 'Тёмно-зелёный', hex: '#00aa00' },
  { id: 'dark_aqua', label: 'Бирюзовый', hex: '#00aaaa' },
  { id: 'dark_red', label: 'Тёмно-красный', hex: '#aa0000' },
  { id: 'dark_purple', label: 'Фиолетовый', hex: '#aa00aa' },
  { id: 'gold', label: 'Золотой', hex: '#ffaa00' },
  { id: 'gray', label: 'Серый', hex: '#aaaaaa' },
  { id: 'dark_gray', label: 'Тёмно-серый', hex: '#555555' },
  { id: 'blue', label: 'Синий', hex: '#5555ff' },
  { id: 'green', label: 'Зелёный', hex: '#55ff55' },
  { id: 'aqua', label: 'Голубой', hex: '#55ffff' },
  { id: 'red', label: 'Красный', hex: '#ff5555' },
  { id: 'light_purple', label: 'Розовый', hex: '#ff55ff' },
  { id: 'yellow', label: 'Жёлтый', hex: '#ffff55' },
  { id: 'white', label: 'Белый', hex: '#ffffff' },
]

export const isClanName = (value) => {
  const name = String(value || '').trim()
  return name.length >= 2 && name.length <= 24 && /^[\p{L}\p{N} _-]+$/u.test(name) && /[\p{L}\p{N}]/u.test(name)
}

// Clan tag: 1–6 visible characters (grapheme clusters), each a letter/digit or an emoji.
// Mirrors valid_tag in server clan tag rules; keep the two in sync.
export const CLAN_TAG_MAX = 6
const graphemer = new Intl.Segmenter('en', { granularity: 'grapheme' })
export const clanTagGraphemes = (value) => [...graphemer.segment(String(value ?? ''))].map((part) => part.segment)
const PICTO_RANGES = [
  [0xa9, 0xa9], [0xae, 0xae], [0x203c, 0x203c], [0x2049, 0x2049], [0x2122, 0x2122], [0x2139, 0x2139],
  [0x2194, 0x21ff], [0x231a, 0x23ff], [0x24c2, 0x24c2], [0x25a0, 0x27bf], [0x2934, 0x2935],
  [0x2b00, 0x2bff], [0x3030, 0x3030], [0x303d, 0x303d], [0x3297, 0x3297], [0x3299, 0x3299],
  [0x1f000, 0x1f1e5], [0x1f200, 0x1f3fa], [0x1f400, 0x1faff], [0x1fc00, 0x1fffd],
]
const isPicto = (ch) => {
  const cp = ch.codePointAt(0)
  return /^\p{Extended_Pictographic}$/u.test(ch) && PICTO_RANGES.some(([a, b]) => cp >= a && cp <= b)
}
const LETTER = /^[\p{L}\p{N}][\u0300-\u036f]*$/u
const FLAG = /^\p{Regional_Indicator}{2}$/u
const KEYCAP = /^[#*0-9]\ufe0f?\u20e3$/u
const TAIL = /^(?:[\ufe0e\ufe0f]|[\u{1f3fb}-\u{1f3ff}]|[\u{e0020}-\u{e007f}])$/u
function isEmojiCluster(cluster) {
  if (FLAG.test(cluster) || KEYCAP.test(cluster)) return true
  return cluster.split('\u200d').every((unit) => {
    const chars = [...unit]
    return chars.length > 0 && isPicto(chars[0]) && chars.slice(1).every((ch) => TAIL.test(ch))
  })
}
export const isClanTagChar = (cluster) => (LETTER.test(cluster) && !isPicto([...cluster][0])) || isEmojiCluster(cluster)
export const clanTagLength = (value) => clanTagGraphemes(value).length
export function isClanTag(value) {
  const tag = String(value ?? '')
  if (tag !== tag.trim()) return false
  const parts = clanTagGraphemes(tag)
  return parts.length >= 1 && parts.length <= CLAN_TAG_MAX && parts.every(isClanTagChar)
}
export const CLAN_TAG_HINT = 'Тег: 1–6 символов (буквы, цифры или эмодзи), без пробелов.'

export function clanStyle(clan) {
  const named = CLAN_COLORS.find((c) => c.id === (clan?.color || ''))
  const hex = String(clan?.color || '').startsWith('#') ? clan.color : named?.hex
  const decorations = [clan?.underlined ? 'underline' : '', clan?.strikethrough ? 'line-through' : ''].filter(Boolean)
  return {
    color: hex || 'inherit',
    fontWeight: clan?.bold ? 800 : 650,
    fontStyle: clan?.italic ? 'italic' : 'normal',
    textDecoration: decorations.join(' ') || 'none',
  }
}
