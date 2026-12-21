import { useMemo } from 'react'
import { MessageRows } from './Thread'
import { fromGlobal } from './model'
import { usePeople } from './people'
import { Empty } from '../ui/kit'
import { useSession } from '../lib/state'

/** Compact lines for widgets: last `limit` messages, no scrolling of its own. */
export function ChatLines({ messages, limit = 8 }) {
  const { user } = useSession()
  const people = usePeople()
  const list = useMemo(() => (limit ? messages.slice(-limit) : messages).map((m) => (m.nick ? m : fromGlobal(m))), [messages, limit])
  if (!list.length) return <Empty title="Тишина" />
  return (
    <div className="cm-lines">
      <MessageRows messages={list} me={user?.nickname || ''} variant="compact" people={people} />
    </div>
  )
}
