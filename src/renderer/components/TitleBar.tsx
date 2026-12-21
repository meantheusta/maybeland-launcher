import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Copy, Maximize2, Minus, Moon, RefreshCw, Sun, X } from 'lucide-react'
import type { ServerStatus, ThemeMode } from '../../shared/types'
import { SiteSearch } from '../../site/frame/SiteSearch'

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
    <header className="ml-titlebar">
      <div className="ml-titlebar-left">
        <Link to="/play" className="ml-brand ml-no-drag">
          <img src="/logo.svg" alt="MaybeLand" />
          <span>
            Maybe<span className="ml-brand-accent">Land</span>
          </span>
        </Link>

        <div className="ml-status-pill ml-no-drag" title={siteOnline ? 'Связь с сайтом есть' : 'Автономный режим'}>
          <span className={'ml-status-dot ' + (siteOnline && status.online ? 'on' : '')} />
          {siteOnline ? (
            <span>
              <strong>{status.onlineCount}</strong>
              {status.maxPlayers ? '/' + status.maxPlayers : ''} в игре
            </span>
          ) : (
            <span>Оффлайн-кэш</span>
          )}
        </div>

        <button className="ml-addr-btn ml-no-drag" onClick={copyAddr} title="Копировать адрес сервера">
          <span>{status.serverAddress || 'maybe-land.ru'}</span>
          {copied ? <Check size={13} /> : <Copy size={13} />}
        </button>
      </div>

      <div className="ml-titlebar-right ml-no-drag">
        <SiteSearch />
        <button className="ml-win-btn" onClick={onRefresh} title="Обновить данные с сайта">
          <RefreshCw size={14} />
        </button>
        <button className="ml-win-btn" onClick={onToggleTheme} title="Сменить тему">
          {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
        </button>
        <div className="ml-win-controls">
          <button className="ml-win-btn" onClick={() => void window.maybeland.windowMinimize()} title="Свернуть">
            <Minus size={14} />
          </button>
          <button className="ml-win-btn" onClick={() => void window.maybeland.windowMaximize()} title="Развернуть">
            <Maximize2 size={13} />
          </button>
          <button className="ml-win-btn close" onClick={() => void window.maybeland.windowClose()} title="Закрыть">
            <X size={14} />
          </button>
        </div>
      </div>
    </header>
  )
}
