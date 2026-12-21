// Minecraft JSON text and legacy section-sign strings, for item names and lore.

const COLORS = {
  black: '#000', dark_blue: '#00a', dark_green: '#0a0', dark_aqua: '#0aa',
  dark_red: '#a00', dark_purple: '#a0a', gold: '#fa0', gray: '#aaa',
  dark_gray: '#555', blue: '#55f', green: '#5f5', aqua: '#5ff', red: '#f55',
  light_purple: '#f5f', yellow: '#ff5', white: '#fff',
}

const LEGACY = {
  0: 'black', 1: 'dark_blue', 2: 'dark_green', 3: 'dark_aqua', 4: 'dark_red',
  5: 'dark_purple', 6: 'gold', 7: 'gray', 8: 'dark_gray', 9: 'blue', a: 'green',
  b: 'aqua', c: 'red', d: 'light_purple', e: 'yellow', f: 'white',
}

export function textNodes(value, parent = {}) {
  if (value == null) return []
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        return textNodes(JSON.parse(trimmed), parent)
      } catch {
        return legacy(value, parent)
      }
    }
    return legacy(value, parent)
  }
  if (Array.isArray(value)) return value.flatMap((part) => textNodes(part, parent))
  const style = { ...parent }
  if (value.color) style.color = COLORS[value.color] || value.color
  if (value.bold != null) style.bold = value.bold
  if (value.italic != null) style.italic = value.italic
  if (value.underlined != null) style.underlined = value.underlined
  if (value.strikethrough != null) style.strikethrough = value.strikethrough
  if (value.obfuscated != null) style.obfuscated = value.obfuscated
  const own = value.text != null ? String(value.text) : value.translate ? String(value.translate) : ''
  const nodes = own ? [{ text: own, style }] : []
  for (const extra of value.extra || []) nodes.push(...textNodes(extra, style))
  return nodes
}

function legacy(value, parent) {
  const nodes = []
  let style = { ...parent }
  let buffer = ''
  const flush = () => {
    if (buffer) nodes.push({ text: buffer, style: { ...style } })
    buffer = ''
  }
  for (let i = 0; i < value.length; i += 1) {
    const mark = value[i] === '§' || value[i] === '&'
    if (mark && i + 1 < value.length) {
      flush()
      const code = value[i + 1].toLowerCase()
      if (LEGACY[code]) style = { ...style, color: COLORS[LEGACY[code]] }
      else if (code === 'l') style = { ...style, bold: true }
      else if (code === 'o') style = { ...style, italic: true }
      else if (code === 'n') style = { ...style, underlined: true }
      else if (code === 'm') style = { ...style, strikethrough: true }
      else if (code === 'k') style = { ...style, obfuscated: true }
      else if (code === 'r') style = { ...parent }
      i += 1
      continue
    }
    buffer += value[i]
  }
  flush()
  return nodes
}

export function plainText(value) {
  return textNodes(value).map((node) => node.text).join('')
}
