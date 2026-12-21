// Sanitized HTML for the site editor. Markdown still works: if the text is not
// HTML, callers leave it as-is and render it with renderMarkdown.
import sanitizeHtml from 'sanitize-html'

const TAGS = [
  'h1', 'h2', 'h3', 'h4', 'p', 'br', 'hr', 'ul', 'ol', 'li', 'blockquote',
  'pre', 'code', 'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'del',
  'a', 'img', 'span', 'div',
]

const STYLE = {
  '*': {
    color: [/^#[0-9a-fA-F]{3,8}$/, /^rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)$/, /^rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*[\d.]+\s*\)$/],
    'text-align': [/^(left|center|right|justify)$/],
  },
}

function safeHref(value) {
  const href = String(value || '').trim()
  if (/^https?:\/\//i.test(href) || href.startsWith('/') || href.startsWith('mailto:')) return href
  return ''
}

function safeSrc(value) {
  const src = String(value || '').trim()
  if (/^https:\/\//i.test(src)) return src
  if (/^\/uploads\/[\w./-]+$/i.test(src)) return src
  return ''
}

export function isRichHtml(value) {
  const text = String(value || '').trim()
  return /^<[a-z][\s\S]*>/i.test(text) || /<\/[a-z][a-z0-9]*>/i.test(text)
}

export function isEmptyRich(value) {
  const text = String(value || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()
  return !text
}

export function sanitizeRich(value) {
  return sanitizeHtml(String(value || ''), {
    allowedTags: TAGS,
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
      img: ['src', 'alt', 'loading'],
      '*': ['style', 'class', 'id'],
    },
    allowedClasses: { '*': ['prose', 'fill'] },
    allowedStyles: STYLE,
    allowedSchemes: ['http', 'https', 'mailto'],
    allowProtocolRelative: false,
    transformTags: {
      a: (tag, attrs) => {
        const href = safeHref(attrs.href)
        if (!href) return { tagName: 'span', attribs: {} }
        const external = /^https?:\/\//i.test(href)
        return { tagName: 'a', attribs: { href, ...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {}) } }
      },
      img: (tag, attrs) => {
        const src = safeSrc(attrs.src)
        if (!src) return { tagName: 'span', attribs: {} }
        return { tagName: 'img', attribs: { src, alt: String(attrs.alt || '').slice(0, 200), loading: 'lazy' } }
      },
    },
  })
}

export function prepareRich(value, max = 50_000) {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (isEmptyRich(raw)) return ''
  const out = isRichHtml(raw) ? sanitizeRich(raw) : raw
  return out.slice(0, max)
}

export function richPlain(value) {
  return String(value || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}
