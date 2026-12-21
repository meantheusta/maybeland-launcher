import { useContext, useSyncExternalStore } from 'react'
import { InitialData } from '../lib/state'
import { fmtStamp, ago, dayOf, fmtDate, monthOf } from '../lib/format'

const formats = { fmtStamp, ago, dayOf, fmtDate, monthOf, year: (ts) => new Date(ts).getFullYear() }
const subscribe = () => () => {}
const client = () => true
const server = () => false

// Hydration must reuse the exact string (time zone, locale and relative minute).
// Once mounted, render in the visitor's time zone without adding a DOM wrapper.
export function LocalDate({ value, format = 'fmtDate' }) {
  const read = useContext(InitialData)
  const mounted = useSyncExternalStore(subscribe, client, server)
  const local = () => formats[format](value)
  return mounted || !read ? local() : read(`date:${format}:${value}`, local)
}
