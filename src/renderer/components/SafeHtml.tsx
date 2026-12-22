import React, { useMemo } from 'react'
import { sanitizeHtml } from '../../shared/sanitizeHtml'

export { sanitizeHtml }

export const SafeHtml: React.FC<{ html: string; className?: string }> = ({ html, className }) => {
  const clean = useMemo(() => sanitizeHtml(html), [html])
  return <div className={className} dangerouslySetInnerHTML={{ __html: clean }} />
}
