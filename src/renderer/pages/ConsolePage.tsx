import React, { useEffect, useRef, useState } from 'react'
import { Copy, Square, Trash2 } from 'lucide-react'
import type { ConsoleLine } from '../../shared/types'

interface ConsolePageProps {
  lines: ConsoleLine[]
  running: boolean
  onClear: () => void
  onKill: () => void
}

export const ConsolePage: React.FC<ConsolePageProps> = ({ lines, running, onClear, onKill }) => {
  const [onlyErrors, setOnlyErrors] = useState(false)
  const [autoScroll, setAutoScroll] = useState(true)
  const boxRef = useRef<HTMLDivElement>(null)

  const visible = onlyErrors ? lines.filter((l) => l.stream === 'stderr') : lines

  useEffect(() => {
    if (autoScroll && boxRef.current) {
      boxRef.current.scrollTop = boxRef.current.scrollHeight
    }
  }, [visible.length, autoScroll])

  const copyAll = () => {
    void navigator.clipboard.writeText(visible.map((l) => l.text).join('\n'))
  }

  return (
    <div className="stack" style={{ height: '100%' }}>
      <div className="row between">
        <h2 className="pixel">Консоль</h2>
        <div className="row">
          <button
            className={'btn sm' + (onlyErrors ? ' danger' : '')}
            onClick={() => setOnlyErrors((v) => !v)}
          >
            {onlyErrors ? 'Только ошибки' : 'Все строки'}
          </button>
          <button
            className={'btn sm' + (autoScroll ? ' diamond' : '')}
            onClick={() => setAutoScroll((v) => !v)}
          >
            Автопрокрутка
          </button>
          <button className="btn sm" onClick={copyAll}>
            <Copy size={13} />
            <span>Копировать</span>
          </button>
          <button className="btn sm" onClick={onClear}>
            <Trash2 size={13} />
            <span>Очистить</span>
          </button>
          {running && (
            <button className="btn danger sm" onClick={onKill}>
              <Square size={13} />
              <span>Остановить</span>
            </button>
          )}
        </div>
      </div>

      <div className="console-box" ref={boxRef}>
        {visible.length === 0 ? (
          <div className="dim">Вывод процесса Minecraft появится здесь после запуска.</div>
        ) : (
          visible.map((line, i) => (
            <div key={i} className={'console-line ' + line.stream}>
              {line.text}
            </div>
          ))
        )}
      </div>
    </div>
  )
}
