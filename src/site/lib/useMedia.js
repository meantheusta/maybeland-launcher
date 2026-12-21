import { useEffect, useState } from 'react'

/** true, пока выполняется медиазапрос, например '(max-width: 760px)'. */
export function useMedia(query) {
  const get = () => typeof matchMedia === 'function' && matchMedia(query).matches
  const [match, setMatch] = useState(get)
  useEffect(() => {
    if (typeof matchMedia !== 'function') return undefined
    const list = matchMedia(query)
    const on = () => setMatch(list.matches)
    on()
    list.addEventListener('change', on)
    return () => list.removeEventListener('change', on)
  }, [query])
  return match
}
