import { markdownToc, renderMarkdown } from './markdown.js'
import { isEmptyRich, isRichHtml, richPlain, sanitizeRich } from './html.js'

export { isEmptyRich, isRichHtml, richPlain, sanitizeRich }

export function toEditableHtml(source) {
  const text = String(source || '')
  if (!text.trim()) return ''
  if (isRichHtml(text)) return sanitizeRich(text)
  return renderMarkdown(text)
}

export function renderRich(source) {
  return toEditableHtml(source)
}

export function richToc(source) {
  const text = String(source || '')
  if (!isRichHtml(text)) return markdownToc(text)
  const matches = []
  const html = sanitizeRich(text)
  const re = /<h2\b[^>]*(?:id="([^"]*)")?[^>]*>([\s\S]*?)<\/h2>/gi
  let match
  while ((match = re.exec(html))) {
    const raw = richPlain(match[2])
    if (!raw) continue
    const id = match[1] || raw.toLowerCase().replace(/\s+/g, '-').replace(/[^\p{L}\p{N}-]+/gu, '').slice(0, 60) || 's'
    matches.push({ id, text: raw })
  }
  return matches
}
