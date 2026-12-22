import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Copy, Maximize2, Minus, Moon, RefreshCw, Sun, X } from 'lucide-react'
import type { ServerStatus, ThemeMode } from '../../shared/types'

interface TitleBarProps {
  status: ServerStatus
  theme: ThemeMode
  refreshing: boolean
  onRefresh: () => void
  onToggleTheme: () => void
}

export const TitleBar: React.FC<TitleBarProps> = ({
  status,
  theme,
  refreshing,
  onRefresh,
  onToggleTheme,
}) => {
  const [copied, setCopied] = useState(false)

  const copyAddr = () => {
    const addr = status.serverAddress || 'maybe-land.ru'
    void navigator.clipboard?.writeText(addr).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    })
  }

  return (
    <header className="ml-titlebar">
      <div className="ml-tb-left ml-no-drag">
        <Link to="/play" className="ml-brand">
          <img src="/icon.png" alt="" className="ml-brand-icon" />
          <span>MaybeLand</span>
        </Link>

        <div className="ml-tb-status">
          <span className="ml-tb-online" title={status.online ? 'Сервер онлайн' : 'Сервер недоступен'}>
            <span className={'ml-dot' + (status.online ? ' on' : '')} />
            <span>
              {status.online ? status.onlineCount : 0}
              {status.maxPlayers ? '/' + status.maxPlayers : ''}
            </span>
          </span>
          <button
            type="button"
            className={'ml-tb-addr' + (copied ? ' copied' : '')}
            onClick={copyAddr}
            title="Копировать адрес сервера"
          >
            <span>{copied ? 'Скопировано' : status.serverAddress || 'maybe-land.ru'}</span>
            {copied ? <Check size={12} /> : <Copy size={12} />}
          </button>
        </div>
      </div>

      <div className="ml-tb-right ml-no-drag">
        <button
          type="button"
          className="ml-tb-btn"
          onClick={onRefresh}
          title="Обновить статус"
          aria-label="Обновить статус"
        >
          <RefreshCw size={14} className={refreshing ? 'ml-spin' : ''} />
        </button>
        <button
          type="button"
          className="ml-tb-btn"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
          aria-label="Сменить тему"
        >
          {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
        </button>

        <div className="ml-win-controls">
          <button
            type="button"
            className="ml-win-btn"
            onClick={() => void window.maybeland.windowMinimize()}
            title="Свернуть"
            aria-label="Свернуть"
          >
            <Minus size={14} />
          </button>
          <button
            type="button"
            className="ml-win-btn"
            onClick={() => void window.maybeland.windowMaximize()}
            title="Развернуть"
            aria-label="Развернуть"
          >
            <Maximize2 size={12} />
          </button>
          <button
            type="button"
            className="ml-win-btn close"
            onClick={() => void window.maybeland.windowClose()}
            title="Закрыть"
            aria-label="Закрыть"
          >
            <X size={14} />
          </button>
        </div>
      </div>
    </header>
  )
}
