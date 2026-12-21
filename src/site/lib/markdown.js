// A small safe subset: headings, lists, quotes, code, links, emphasis.
// HTML in the source is escaped before any markup is applied.

const escape = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function slugify(value) {
  const slug = String(value || '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}-]+/gu, '')
    .slice(0, 60)
  return slug || 's'
}

function inline(value) {
  return escape(value)
    .replace(/\[\[заполнить:[^\]]+\]\]/g, '<mark class="fill">$&</mark>')
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/!\[([^\]]*)\]\((https?:\/\/[^)\s]+|\/uploads\/[^)\s]+)\)/g, '<img src="$2" alt="$1" loading="lazy" />')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>')
}

export function markdownToc(source) {
  return String(source || '')
    .split('\n')
    .flatMap((line) => {
      const match = /^##\s+(.+)$/.exec(line.trim())
      if (!match) return []
      const text = match[1].trim()
      return [{ id: slugify(text), text }]
    })
}

export function renderMarkdown(source) {
  const lines = String(source || '').replace(/\r\n/g, '\n').split('\n')
  const html = []
  const para = []
  const flush = () => {
    if (!para.length) return
    html.push(`<p>${inline(para.join(' '))}</p>`)
    para.length = 0
  }
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) {
      flush()
      i += 1
      continue
    }
    const heading = /^(#{1,3})\s+(.+)$/.exec(line)
    if (heading) {
      flush()
      const level = heading[1].length
      const text = heading[2].trim()
      html.push(`<h${level} id="${slugify(text)}">${inline(text)}</h${level}>`)
      i += 1
      continue
    }
    if (/^(-{3,}|\*{3,})$/.test(line.trim())) {
      flush()
      html.push('<hr />')
      i += 1
      continue
    }
    if (line.startsWith('```')) {
      flush()
      const buf = []
      i += 1
      while (i < lines.length && !lines[i].startsWith('```')) {
        buf.push(lines[i])
        i += 1
      }
      if (i < lines.length) i += 1
      html.push(`<pre><code>${escape(buf.join('\n'))}</code></pre>`)
      continue
    }
    if (/^>\s?/.test(line)) {
      flush()
      const buf = []
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        buf.push(lines[i].replace(/^>\s?/, ''))
        i += 1
      }
      html.push(`<blockquote><p>${inline(buf.join(' '))}</p></blockquote>`)
      continue
    }
    if (/^[-*]\s+/.test(line)) {
      flush()
      const items = []
      while (i < lines.length && /^[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^[-*]\s+/, ''))
        i += 1
      }
      html.push(`<ul>${items.map((item) => `<li>${inline(item)}</li>`).join('')}</ul>`)
      continue
    }
    if (/^\d+\.\s+/.test(line)) {
      flush()
      const items = []
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\d+\.\s+/, ''))
        i += 1
      }
      html.push(`<ol>${items.map((item) => `<li>${inline(item)}</li>`).join('')}</ol>`)
      continue
    }
    para.push(line.trim())
    i += 1
  }
  flush()
  return html.join('\n')
}
