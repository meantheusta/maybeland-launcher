import React, { useMemo } from 'react'

const ALLOWED_TAGS = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'u', 'ul', 'ol', 'li', 'span', 'code', 'a'])

export function sanitizeHtml(input: string): string {
  if (!input) return ''
  // Strip script/style blocks completely
  let clean = input.replace(/<(script|style|iframe|object|embed)[^>]*>[\s\S]*?<\/\1>/gi, '')
  // Strip event handlers and javascript: urls
  clean = clean.replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
  clean = clean.replace(/javascript:/gi, '')
  // Keep only safe tags
  clean = clean.replace(/<\/?([a-z0-9]+)([^>]*)>/gi, (full, tag: string, attrs: string) => {
    const t = tag.toLowerCase()
    if (!ALLOWED_TAGS.has(t)) return ''
    if (full.startsWith('</')) return '</' + t + '>'
    if (t === 'a') {
      const m = attrs.match(/href\s*=\s*("https?:\/\/[^"]*"|'https?:\/\/[^']*')/i)
      return m ? '<a href=' + m[1] + ' target="_blank" rel="noreferrer">' : '<a>'
    }
    if (t === 'span') {
      const m = attrs.match(/style\s*=\s*"(color\s*:\s*rgb\(\d+,\s*\d+,\s*\d+\)|color\s*:\s*#[0-9a-fA-F]{3,6})"/i)
      return m ? '<span style="' + m[1] + '">' : '<span>'
    }
    return '<' + t + '>'
  })
  return clean
}

export const SafeHtml: React.FC<{ html: string; className?: string }> = ({ html, className }) => {
  const clean = useMemo(() => sanitizeHtml(html), [html])
  return <div className={className} dangerouslySetInnerHTML={{ __html: clean }} />
}
