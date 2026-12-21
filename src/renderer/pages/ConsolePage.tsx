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
  const [autoScroll, setAutoScroll] = useState(true)
  const [onlyErrors, setOnlyErrors] = useState(false)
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
    <div className="ml-console-page">
      <div className="ml-console-toolbar">
        <div className="row" style={{ gap: 10 }}>
          <span className="ml-map-title">Консоль</span>
          <span className="mono dim" style={{ fontSize: '0.74rem' }}>
            {visible.length} строк
          </span>
          <div className="ml-seg">
            <button
              type="button"
              className={!onlyErrors ? 'active' : ''}
              onClick={() => setOnlyErrors(false)}
            >
              Все
            </button>
            <button
              type="button"
              className={onlyErrors ? 'active' : ''}
              onClick={() => setOnlyErrors(true)}
            >
              Ошибки
            </button>
          </div>
        </div>

        <div className="row" style={{ gap: 6 }}>
          <button
            type="button"
            className={'ml-preset-btn' + (autoScroll ? ' active' : '')}
            onClick={() => setAutoScroll((v) => !v)}
          >
            Автопрокрутка
          </button>
          <button type="button" className="btn sm" onClick={copyAll}>
            <Copy size={13} />
            <span>Копировать</span>
          </button>
          <button type="button" className="btn sm" onClick={onClear}>
            <Trash2 size={13} />
            <span>Очистить</span>
          </button>
          {running && (
            <button type="button" className="btn danger sm" onClick={onKill}>
              <Square size={13} fill="currentColor" />
              <span>Остановить</span>
            </button>
          )}
        </div>
      </div>

      <div className="ml-console-viewport" ref={boxRef}>
        {visible.length === 0 ? (
          <div className="dim">Вывод процесса Minecraft появится здесь после запуска.</div>
        ) : (
          visible.map((line, i) => (
            <div key={i} className={'ml-console-line ' + line.stream}>
              {line.text}
            </div>
          ))
        )}
      </div>
    </div>
  )
}
