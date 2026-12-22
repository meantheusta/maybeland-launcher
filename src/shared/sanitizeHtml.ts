export interface DomNodeLike {
  readonly nodeType: number
  readonly nodeName: string
  readonly textContent: string | null
  readonly childNodes: ArrayLike<DomNodeLike>
  getAttribute?(name: string): string | null
}

export interface DomParserLike {
  parseFromString(input: string, type: string): { body: DomNodeLike | null }
}

export const ALLOWED_HTML_TAGS = new Set([
  'p',
  'br',
  'ul',
  'ol',
  'li',
  'strong',
  'b',
  'em',
  'i',
  'code',
  'a',
  'span',
])

const DROP_SUBTREE_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'noscript',
  'template',
  'textarea',
  'title',
  'head',
  'img',
  'video',
  'audio',
  'source',
  'form',
  'input',
  'button',
  'select',
  'meta',
  'link',
  'base',
])

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function sanitizeSafeHref(raw: string | null | undefined): string | null {
  if (!raw) return null
  const trimmed = raw.replace(/[\u0000-\u001F\u007F]+/g, '').trim()
  if (!/^https?:\/\//i.test(trimmed)) return null
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    return parsed.toString()
  } catch {
    return null
  }
}

function walkNode(node: DomNodeLike): string {
  // Text node
  if (node.nodeType === 3) {
    return escapeHtmlText(node.textContent ?? '')
  }

  // Element node
  if (node.nodeType === 1) {
    const tag = node.nodeName.toLowerCase()
    if (DROP_SUBTREE_TAGS.has(tag)) {
      return ''
    }

    let children = ''
    const list = node.childNodes
    for (let i = 0; i < list.length; i++) {
      const child = list[i]
      if (child) children += walkNode(child)
    }

    if (!ALLOWED_HTML_TAGS.has(tag)) {
      return children
    }

    if (tag === 'br') {
      return '<br>'
    }

    if (tag === 'a') {
      const safeHref = sanitizeSafeHref(node.getAttribute?.('href'))
      if (safeHref) {
        return (
          '<a href="' +
          escapeHtmlText(safeHref) +
          '" target="_blank" rel="noopener noreferrer">' +
          children +
          '</a>'
        )
      }
      return '<a>' + children + '</a>'
    }

    return '<' + tag + '>' + children + '</' + tag + '>'
  }

  return ''
}

export function sanitizeHtml(input: string, parser?: DomParserLike): string {
  if (!input) return ''
  const activeParser: DomParserLike | undefined =
    parser ??
    (typeof DOMParser !== 'undefined'
      ? (new DOMParser() as unknown as DomParserLike)
      : undefined)

  if (!activeParser) {
    return escapeHtmlText(input)
  }

  const doc = activeParser.parseFromString(input, 'text/html')
  if (!doc || !doc.body) return ''

  let out = ''
  const list = doc.body.childNodes
  for (let i = 0; i < list.length; i++) {
    const child = list[i]
    if (child) out += walkNode(child)
  }
  return out
}
