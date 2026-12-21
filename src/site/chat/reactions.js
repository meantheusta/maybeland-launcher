import { useCallback, useEffect } from 'react'
import { api } from '../lib/api'
import { onLive, useToast } from '../lib/state'

/** Reactions of one room: live updates from others and a toggle for the reader. */
export function useReactions(scope, patch, enabled = true) {
  const toast = useToast()
  useEffect(() => {
    if (!scope) return undefined
    return onLive((event, data) => {
      if (event === 'react' && data?.scope === scope) patch(data.id, { reactions: data.reactions })
    })
  }, [scope, patch])
  return useCallback(
    async (m, emoji) => {
      if (!enabled) return
      try {
        const res = await api.post('/reactions', { scope, id: String(m.id), emoji })
        patch(res.id, { reactions: res.reactions })
      } catch (error) {
        toast.error(error)
      }
    },
    [scope, patch, enabled, toast],
  )
}
