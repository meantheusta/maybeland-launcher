import { useTitle } from '../lib/state'
import { useFit } from '../chat/useFit'
import { GlobalRoom } from '../chat/GlobalRoom'
import { useRef } from 'react'
import '../chat/chat.css'

export function ChatPage() {
  useTitle('Чат')
  const pane = useRef(null)
  useFit(pane)
  return (
    <section className="cm-room is-pinned" ref={pane} aria-label="Чат">
      <GlobalRoom />
    </section>
  )
}
