// Раскладка строки сервера так, как её рисует клиент: шрифт 8 px, перенос по словам
// на ширине 271 px, видно две строки. Ширина символа — advance из шрифта игры.

export const MOTD_WIDTH = 271
export const MOTD_LINES = 2

export function splitMotd(motd) {
  const parts = String(motd || '').split(/<newline>|<br>/i)
  return [parts[0] || '', parts.slice(1).join('<newline>')]
}

export function joinMotd(first, second) {
  return second ? `${first}<newline>${second}` : first
}

/** Ширина спанов в пикселях игры. Жирный — на пиксель шире каждый символ. */
export function spanWidth(spans, measure) {
  let width = 0
  for (const span of spans) for (const ch of span.text) width += measure(ch) + (span.bold ? 1 : 0)
  return width
}

/**
 * Режет спаны на строки: `\n` — новая строка, длинная строка переносится по последнему
 * пробелу, слово длиннее строки — посимвольно. Пробел на месте переноса пропадает.
 * @returns {{ lines: Array<Array<object>>, widths: number[] }}
 */
export function wrapSpans(spans, measure, maxWidth = MOTD_WIDTH) {
  const chars = []
  for (const span of spans) for (const ch of span.text) chars.push({ ch, span })
  const lines = []
  let start = 0
  while (start <= chars.length) {
    let width = 0
    let lastSpace = -1
    let end = start
    let cut = -1
    for (; end < chars.length; end += 1) {
      const { ch, span } = chars[end]
      if (ch === '\n') break
      const w = measure(ch) + (span.bold ? 1 : 0)
      if (width + w > maxWidth && end > start) {
        cut = lastSpace > start ? lastSpace : end
        break
      }
      if (ch === ' ') lastSpace = end
      width += w
    }
    if (cut >= 0) {
      lines.push(chars.slice(start, cut))
      start = chars[cut]?.ch === ' ' ? cut + 1 : cut
    } else {
      lines.push(chars.slice(start, end))
      start = end + 1
      if (end >= chars.length) break
    }
  }
  const grouped = lines.map((line) => {
    const out = []
    for (const { ch, span } of line) {
      const last = out[out.length - 1]
      if (last && last.source === span) last.text += ch
      else out.push({ ...span, text: ch, source: span })
    }
    return out.map(({ source, ...rest }) => rest)
  })
  return { lines: grouped, widths: grouped.map((line) => spanWidth(line, measure)) }
}

/** Цвет тени, как в игре: каждый канал делится на 4. */
export function shadowOf(hex) {
  const value = String(hex || '#FFFFFF').replace('#', '')
  const n = parseInt(value, 16)
  const channel = (shift) => (((n >> shift) & 255) >> 2).toString(16).padStart(2, '0')
  return `#${channel(16)}${channel(8)}${channel(0)}`
}

/** Квадрат из картинки: сдвиг `x`, `y` и масштаб `zoom` относительно «вписать по меньшей стороне». */
export function cropRect(width, height, zoom = 1, x = 0.5, y = 0.5) {
  const side = Math.min(width, height) / Math.max(zoom, 1)
  return {
    sx: Math.max(0, Math.min(width - side, (width - side) * x)),
    sy: Math.max(0, Math.min(height - side, (height - side) * y)),
    side,
  }
}
