import { useEffect } from 'react'

/**
 * Keeps a chat pane inside the visible screen: under the top bar, above the bottom tab bar,
 * and above the on-screen keyboard. `pane` is the element that gets `--pane-h`.
 * On phones the pane is pinned (class `is-pinned` is set by CSS); on wide screens it is a block with a height.
 */
export function useFit(ref, { enabled = true } = {}) {
  useEffect(() => {
    const el = ref.current
    if (!enabled || !el) return undefined
    const root = document.documentElement
    let frame = 0
    const apply = () => {
      frame = 0
      const vv = window.visualViewport
      const viewport = vv ? vv.height : window.innerHeight
      const keyboard = vv ? window.innerHeight - vv.height - vv.offsetTop > 120 : false
      root.classList.toggle('kb-open', keyboard)
      const topbar = document.querySelector('.topbar')
      const tabbar = document.querySelector('.tabbar')
      const top = topbar ? topbar.getBoundingClientRect().bottom : 0
      const tabs = tabbar && getComputedStyle(tabbar).display !== 'none' && !keyboard ? tabbar.getBoundingClientRect().height : 0
      const pinned = matchMedia('(max-width: 760px)').matches
      if (pinned) {
        el.style.setProperty('--pane-top', `${Math.max(top, 0) + (vv ? vv.offsetTop : 0)}px`)
        el.style.setProperty('--pane-h', `${Math.max(240, viewport - Math.max(top, 0) - tabs)}px`)
      } else {
        const rect = el.getBoundingClientRect()
        const free = window.innerHeight - Math.max(rect.top, top) - 24
        el.style.removeProperty('--pane-top')
        el.style.setProperty('--pane-h', `${Math.min(Math.max(free, 420), 860)}px`)
      }
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(apply)
    }
    apply()
    window.addEventListener('resize', schedule)
    window.visualViewport?.addEventListener('resize', schedule)
    window.visualViewport?.addEventListener('scroll', schedule)
    window.addEventListener('orientationchange', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', schedule)
      window.visualViewport?.removeEventListener('resize', schedule)
      window.visualViewport?.removeEventListener('scroll', schedule)
      window.removeEventListener('orientationchange', schedule)
      document.documentElement.classList.remove('kb-open')
    }
  }, [ref, enabled])
}
