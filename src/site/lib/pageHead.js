import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'

// The first document already has the right head. Keep it current on client-side
// navigation without fetching another HTML document or rerendering the page.
export function usePageHead() {
  const { pathname } = useLocation()
  const previous = useRef(pathname)
  useEffect(() => {
    if (previous.current === pathname) return
    previous.current = pathname
    const controller = new AbortController()
    const { signal } = controller
    const update = async () => {
      const response = await fetch(window.location.pathname, {
        headers: { Accept: 'application/vnd.maybeland.head+json' },
        signal,
      })
      if (!response.headers.get('content-type')?.includes('application/json')) return
      const head = await response.json()
      if (signal.aborted || !head.url) return
      const set = (selector, value) => document.head.querySelector(selector)?.setAttribute('content', value)
      document.head.querySelector('link[rel="canonical"]').href = head.url
      set('meta[name="description"]', head.description)
      set('meta[name="robots"]', head.robots)
      set('meta[property="og:url"]', head.url)
      set('meta[property="og:title"]', head.ogTitle)
      set('meta[property="og:description"]', head.ogDescription)
      set('meta[property="og:image"]', head.ogImage)
      set('meta[property="og:type"]', pathname === '/' ? 'website' : 'article')
      if (head.title) document.title = head.title
    }
    update().catch(() => { /* Keep the current view usable offline. */ })
    return () => controller.abort()
  }, [pathname])
}
