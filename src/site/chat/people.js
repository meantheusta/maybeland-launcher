import { useMemo } from 'react'
import { useApi, useLive } from '../lib/state'

/** Known players by lower-case nickname: head, skin, in-game tag, online flag. */
export function usePeople() {
  const { overview } = useLive()
  const { data } = useApi('/players')
  return useMemo(() => {
    const map = new Map()
    const add = (p, online) => {
      if (!p?.nickname) return
      const key = p.nickname.toLowerCase()
      const prev = map.get(key)
      map.set(key, { ...prev, ...p, online: online || prev?.online || false })
    }
    for (const p of data?.players || []) add(p, Boolean(p.online))
    for (const p of overview?.recentPlayers || []) add(p, Boolean(p.online))
    for (const p of overview?.onlinePlayers || []) add(p, true)
    return map
  }, [overview, data])
}

/** Candidates for «@»: online first, then the rest, filtered by the typed prefix. */
export function mentionCandidates(people, query, me) {
  const needle = query.toLowerCase()
  return [...people.values()]
    .filter((p) => p.nickname.toLowerCase() !== (me || '').toLowerCase() && p.nickname.toLowerCase().startsWith(needle))
    .sort((a, b) => Number(Boolean(b.online)) - Number(Boolean(a.online)) || a.nickname.localeCompare(b.nickname))
    .slice(0, 6)
}
