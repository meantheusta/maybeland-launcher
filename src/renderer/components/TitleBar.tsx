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
  refreshing?: boolean
  onRefresh: () => void
}

export const TitleBar: React.FC<TitleBarProps> = ({
  theme,
  status,
  siteOnline,
  onToggleTheme,
  refreshing,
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

        <div className="ml-server-chip ml-no-drag">
          <div
            className="ml-server-chip-status"
            title={siteOnline && status.online ? 'Сервер онлайн' + (typeof status.tps === 'number' ? ' · ' + status.tps.toFixed(1) + ' TPS' : '') : siteOnline ? 'Игровой сервер недоступен' : 'Автономный режим'}
          >
            <span className={'ml-status-dot ' + (siteOnline && status.online ? 'on' : '')} />
            {siteOnline ? (
              <span>
                <strong>{status.onlineCount}</strong>
                {status.maxPlayers ? '/' + status.maxPlayers : ''}
              </span>
            ) : (
              <span>Оффлайн</span>
            )}
          </div>

          <button
            type="button"
            className={'ml-addr-btn' + (copied ? ' copied' : '')}
            onClick={copyAddr}
            title="Копировать адрес сервера"
          >
            <span>{copied ? 'Скопировано' : status.serverAddress || 'maybe-land.ru'}</span>
            {copied ? <Check size={12} /> : <Copy size={12} />}
          </button>
        </div>
      </div>

      <div className="ml-titlebar-right ml-no-drag">
        <SiteSearch />
        <button
          type="button"
          className="ml-tb-icon-btn"
          onClick={onRefresh}
          title="Обновить данные"
          aria-label="Обновить данные"
        >
          <RefreshCw size={14} className={refreshing ? 'ml-spin' : ''} />
        </button>
        <button
          type="button"
          className="ml-tb-icon-btn"
          onClick={onToggleTheme}
          title="Сменить тему"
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
