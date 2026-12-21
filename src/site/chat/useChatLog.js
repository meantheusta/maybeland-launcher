import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { same, mergeLines } from './model'

/**
 * One chat room: first page, older pages on demand, live lines, and the lines being sent.
 * `load(before)` resolves `{ messages, hasMore }` already in the feed shape.
 */
export function useChatLog({ load, me, roomKey }) {
  const [state, setState] = useState({ lines: [], hasMore: false, status: 'loading', error: null })
  const [older, setOlder] = useState(false)
  const [outbox, setOutbox] = useState([])
  const loadRef = useRef(load)
  loadRef.current = load
  const linesRef = useRef(state.lines)
  linesRef.current = state.lines
  const busy = useRef(false)

  const reload = useCallback(async () => {
    setState((s) => ({ ...s, status: s.lines.length ? s.status : 'loading', error: null }))
    try {
      const page = await loadRef.current('')
      setState((s) => ({ lines: mergeLines(s.lines, page.messages), hasMore: s.lines.length ? s.hasMore : page.hasMore, status: 'ready', error: null }))
    } catch (error) {
      setState((s) => ({ ...s, status: s.lines.length ? 'ready' : 'error', error }))
    }
  }, [])

  useEffect(() => {
    setState({ lines: [], hasMore: false, status: 'loading', error: null })
    setOutbox([])
    reload()
  }, [roomKey, reload])

  const loadOlder = useCallback(async () => {
    const first = linesRef.current[0]
    if (!first || busy.current) return
    busy.current = true
    setOlder(true)
    try {
      const page = await loadRef.current(first.id)
      setState((s) => ({ ...s, lines: mergeLines(s.lines, page.messages), hasMore: page.hasMore }))
    } catch {
      setState((s) => ({ ...s, hasMore: false }))
    } finally {
      busy.current = false
      setOlder(false)
    }
  }, [])

  const merge = useCallback((incoming) => {
    const list = Array.isArray(incoming) ? incoming : [incoming]
    setState((s) => ({ ...s, lines: mergeLines(s.lines, list) }))
    setOutbox((box) => box.filter((item) => !(item.status !== 'failed' && item.body && list.some((m) => same(m.nick, me) && (m.body === item.body || m.body.endsWith(` ${item.body}`))))))
  }, [me])

  const patch = useCallback((id, change) => setState((s) => ({ ...s, lines: s.lines.map((l) => (String(l.id) === String(id) ? { ...l, ...change } : l)) })), [])
  const remove = useCallback((id) => setState((s) => ({ ...s, lines: s.lines.filter((l) => String(l.id) !== String(id)) })), [])
  /** Adds lines loaded around an older message (jump from search or media). */
  const absorb = useCallback((incoming, hasMore) => setState((s) => ({ ...s, lines: mergeLines(s.lines, incoming), hasMore: Boolean(hasMore) })), [])

  const patchAll = useCallback((fn) => setState((s) => ({ ...s, lines: s.lines.map(fn) })), [])

  /** Sends `body`; shows it at once and swaps in the saved line (or the error) when the server answers. */
  const send = useCallback(
    async (body, replyTo, post, attachments = []) => {
      const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      const item = { id, ts: Date.now(), nick: me, body, attachments, source: 'web', status: 'sending', replyTo: replyTo ? { id: replyTo.id, nickname: replyTo.nickname, text: replyTo.text } : null, post }
      setOutbox((box) => [...box, item])
      try {
        const saved = await post()
        setOutbox((box) => (saved ? box.filter((i) => i.id !== id) : box.map((i) => (i.id === id ? { ...i, status: undefined, settled: true } : i))))
        if (saved) setState((s) => ({ ...s, lines: mergeLines(s.lines, [saved]) }))
        if (!saved) setTimeout(() => setOutbox((box) => box.filter((i) => i.id !== id)), 8000)
        return true
      } catch (error) {
        setOutbox((box) => box.map((i) => (i.id === id ? { ...i, status: 'failed', error: error?.message } : i)))
        return true
      }
    },
    [me],
  )

  const retry = useCallback(async (m) => {
    const item = outbox.find((i) => i.id === m.id)
    if (!item) return
    setOutbox((box) => box.map((i) => (i.id === m.id ? { ...i, status: 'sending', error: undefined } : i)))
    try {
      const saved = await item.post()
      setOutbox((box) => (saved ? box.filter((i) => i.id !== m.id) : box.map((i) => (i.id === m.id ? { ...i, status: undefined, settled: true } : i))))
      if (saved) setState((s) => ({ ...s, lines: mergeLines(s.lines, [saved]) }))
    } catch (error) {
      setOutbox((box) => box.map((i) => (i.id === m.id ? { ...i, status: 'failed', error: error?.message } : i)))
    }
  }, [outbox])

  const discard = useCallback((m) => setOutbox((box) => box.filter((i) => i.id !== m.id)), [])

  const messages = useMemo(() => [...state.lines, ...outbox.map(({ post, settled, ...rest }) => rest)], [state.lines, outbox])

  return { ...state, messages, loadingOlder: older, loadOlder, reload, merge, absorb, patch, patchAll, remove, send, retry, discard }
}
