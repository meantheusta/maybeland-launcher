import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, Check, Copy, FileText, Search, Square, Trash2, X } from 'lucide-react'
import type { ConsoleLine } from '../../shared/types'

interface ConsolePageProps {
  lines: ConsoleLine[]
  running: boolean
  onClear: () => void
  onKill: () => void
  onCopyDiagnostics: () => Promise<boolean>
}

function isErrorLine(line: ConsoleLine): boolean {
  if (line.stream === 'stderr') return true
  return /\b(ERROR|FATAL|Exception|Error:|Caused by:)\b/.test(line.text)
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export const ConsolePage: React.FC<ConsolePageProps> = ({
  lines,
  running,
  onClear,
  onKill,
  onCopyDiagnostics,
}) => {
  const [autoScroll, setAutoScroll] = useState(true)
  const [onlyErrors, setOnlyErrors] = useState(false)
  const [showTimestamps, setShowTimestamps] = useState(true)
  const [query, setQuery] = useState('')
  const [copiedMode, setCopiedMode] = useState<null | 'log' | 'diag'>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        searchRef.current?.focus()
        searchRef.current?.select()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const errorCount = useMemo(() => lines.filter(isErrorLine).length, [lines])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return lines.filter((l) => {
      if (onlyErrors && !isErrorLine(l)) return false
      if (q && !l.text.toLowerCase().includes(q)) return false
      return true
    })
  }, [lines, onlyErrors, query])

  useEffect(() => {
    if (autoScroll && boxRef.current) {
      boxRef.current.scrollTop = boxRef.current.scrollHeight
    }
  }, [visible.length, autoScroll])

  const handleScroll = () => {
    const el = boxRef.current
    if (!el) return
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 36
    if (!atBottom && autoScroll) setAutoScroll(false)
    else if (atBottom && !autoScroll) setAutoScroll(true)
  }

  const jumpBottom = () => {
    setAutoScroll(true)
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight
  }

  const copyRaw = async () => {
    await navigator.clipboard.writeText(visible.map((l) => l.text).join('\n'))
    setCopiedMode('log')
    window.setTimeout(() => setCopiedMode(null), 1600)
  }

  const copyDiag = async () => {
    const ok = await onCopyDiagnostics()
    if (ok) {
      setCopiedMode('diag')
      window.setTimeout(() => setCopiedMode(null), 1800)
    }
  }

  return (
    <div className="ml-console-page">
      <div className="ml-console-toolbar">
        <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
          <span className="ml-map-title">Консоль</span>
          <span className={'ml-chip' + (running ? ' live' : '')}>
            {running ? 'Процесс активен' : 'Остановлена'}
          </span>
          <span className="mono dim" style={{ fontSize: '0.74rem' }}>
            {visible.length}
            {visible.length !== lines.length ? '/' + lines.length : ''} строк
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
              Ошибки{errorCount > 0 ? ' (' + errorCount + ')' : ''}
            </button>
          </div>
          <div className="ml-search-input-wrap compact">
            <Search size={12} />
            <input
              ref={searchRef}
              className="ml-search-input"
              value={query}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && query) {
                  e.stopPropagation()
                  setQuery('')
                }
              }}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Фильтр…"
              spellCheck={false}
              aria-label="Фильтр по тексту консоли"
            />
            {query && (
              <button
                type="button"
                className="ml-icon-btn"
                onClick={() => setQuery('')}
                aria-label="Сбросить фильтр"
              >
                <X size={11} />
              </button>
            )}
          </div>
        </div>

        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={'ml-preset-btn' + (showTimestamps ? ' active' : '')}
            onClick={() => setShowTimestamps((v) => !v)}
            title="Показывать время каждой строки"
          >
            Время
          </button>
          <button
            type="button"
            className={'ml-preset-btn' + (autoScroll ? ' active' : '')}
            onClick={() => setAutoScroll((v) => !v)}
          >
            Автопрокрутка
          </button>
          <button
            type="button"
            className="btn go sm"
            onClick={() => void copyDiag()}
            title="Скопировать отчёт с версией Java, ОЗУ, сборкой и логами для поддержки"
          >
            {copiedMode === 'diag' ? <Check size={13} /> : <FileText size={13} />}
            <span>{copiedMode === 'diag' ? 'Отчёт скопирован' : 'Копировать отчёт'}</span>
          </button>
          <button type="button" className="btn sm" onClick={() => void copyRaw()} disabled={visible.length === 0}>
            {copiedMode === 'log' ? <Check size={13} /> : <Copy size={13} />}
            <span>{copiedMode === 'log' ? 'Скопировано' : 'Лог'}</span>
          </button>
          <button type="button" className="btn sm" onClick={onClear} disabled={lines.length === 0}>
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

      <div className="ml-console-stage">
        <div className="ml-console-viewport" ref={boxRef} onScroll={handleScroll}>
          {visible.length === 0 ? (
            <div className="dim">
              {lines.length === 0
                ? 'Вывод процесса Minecraft появится здесь после запуска.'
                : 'По текущему фильтру строк нет.'}
            </div>
          ) : (
            visible.map((line, i) => (
              <div
                key={i}
                className={'ml-console-line ' + (isErrorLine(line) ? 'stderr' : line.stream)}
              >
                {showTimestamps && <span className="ml-console-ts">{formatTime(line.ts)}</span>}
                <span>{line.text}</span>
              </div>
            ))
          )}
        </div>

        {!autoScroll && visible.length > 0 && (
          <button
            type="button"
            className="ml-console-jump"
            onClick={jumpBottom}
            title="Перейти к последним строкам"
          >
            <ArrowDown size={13} />
            <span>Вниз</span>
          </button>
        )}
      </div>
    </div>
  )
}
