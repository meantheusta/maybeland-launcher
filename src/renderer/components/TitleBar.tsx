import React, { useState } from 'react'
import { Check, Copy, Maximize2, Minus, Moon, RefreshCw, Sun, X } from 'lucide-react'
import type { ServerStatus, ThemeMode } from '../../shared/types'

interface TitleBarProps {
  theme: ThemeMode
  status: ServerStatus
  siteOnline: boolean
  onToggleTheme: () => void
  onRefresh: () => void
}

export const TitleBar: React.FC<TitleBarProps> = ({
  theme,
  status,
  siteOnline,
  onToggleTheme,
  onRefresh,
}) => {
  const [copied, setCopied] = useState(false)

  const copyAddr = () => {
    void navigator.clipboard.writeText(status.serverAddress || 'maybe-land.ru')
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <header className="titlebar">
      <div className="titlebar-left">
        <div className="brand-mark">
          <img src="./logo.svg" alt="MaybeLand" />
          <span className="brand-title">
            Maybe<span className="brand-accent">Land</span>
          </span>
        </div>

        <div className="status-pill no-drag" title={siteOnline ? 'Связь с сайтом есть' : 'Автономный режим'}>
          <span className={'status-dot ' + (siteOnline && status.online ? 'on' : 'off')} />
          {siteOnline ? (
            <span>
              <strong>{status.onlineCount}</strong>
              {status.maxPlayers ? '/' + status.maxPlayers : ''} в игре
            </span>
          ) : (
            <span>Оффлайн-кэш</span>
          )}
        </div>

        <button className="addr-btn no-drag" onClick={copyAddr} title="Копировать адрес сервера">
          <span>{status.serverAddress || 'maybe-land.ru'}</span>
          {copied ? <Check size={13} /> : <Copy size={13} />}
        </button>
      </div>

      <div className="titlebar-right no-drag">
        <button className="win-btn" onClick={onRefresh} title="Обновить данные с сайта">
          <RefreshCw size={14} />
        </button>
        <button className="win-btn" onClick={onToggleTheme} title="Сменить тему">
          {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
        </button>
        <div className="win-controls">
          <button className="win-btn" onClick={() => void window.maybeland.windowMinimize()} title="Свернуть">
            <Minus size={14} />
          </button>
          <button className="win-btn" onClick={() => void window.maybeland.windowMaximize()} title="Развернуть">
            <Maximize2 size={13} />
          </button>
          <button className="win-btn close" onClick={() => void window.maybeland.windowClose()} title="Закрыть">
            <X size={14} />
          </button>
        </div>
      </div>
    </header>
  )
}
