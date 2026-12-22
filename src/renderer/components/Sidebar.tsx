import React from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
  Download,
  Globe,
  Loader2,
  LogOut,
  MessageCircle,
  Package,
  Play,
  Settings,
} from 'lucide-react'
import type { LauncherState, UpdateState } from '../../shared/types'
import { useSession } from '../../site/lib/state'

interface SidebarProps {
  state: LauncherState
  ssoBusy: boolean
  onBrowserSso: () => void
  onSiteLogout: () => void
  updateState: UpdateState | null
  onOpenUpdateModal: () => void
}

function headUrl(nick: string): string {
  return '/heads/' + encodeURIComponent(nick || 'Steve') + '.png'
}

export const Sidebar: React.FC<SidebarProps> = ({
  state,
  ssoBusy,
  onBrowserSso,
  onSiteLogout,
  updateState,
  onOpenUpdateModal,
}) => {
  const location = useLocation()
  const session = useSession()
  const siteUser = session.user || state.siteUser
  const unread = session.unread || {}
  const socialUnread = (unread.messages || 0) + (unread.friends || 0)

  const onMessages =
    location.pathname.startsWith('/messages') || location.pathname === '/chat'

  const showUpdateChip =
    updateState &&
    (updateState.status === 'available' ||
      updateState.status === 'downloading' ||
      updateState.status === 'downloaded')

  const navCls = ({ isActive }: { isActive: boolean }) =>
    'ml-nav-item' + (isActive ? ' active' : '')

  return (
    <aside className="ml-sidebar">
      <nav className="ml-nav" aria-label="Разделы лаунчера">
        <NavLink to="/play" className={navCls}>
          <Play size={16} />
          <span>Играть</span>
        </NavLink>

        <NavLink
          to="/messages"
          className={() => 'ml-nav-item' + (onMessages ? ' active' : '')}
        >
          <MessageCircle size={16} />
          <span>Сообщения</span>
          {socialUnread > 0 && <span className="ml-nav-badge">{socialUnread}</span>}
        </NavLink>

        <NavLink to="/packs" className={navCls}>
          <Package size={16} />
          <span>Сборки</span>
        </NavLink>

        <NavLink to="/settings" className={navCls}>
          <Settings size={16} />
          <span>Настройки</span>
          {updateState?.status === 'downloaded' && <span className="ml-nav-dot" />}
        </NavLink>
      </nav>

      <div className="ml-sidebar-foot">
        {showUpdateChip && (
          <button
            type="button"
            className="ml-upd-chip"
            onClick={onOpenUpdateModal}
          >
            <div className="ml-upd-chip-row">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Download size={13} />
                {updateState.status === 'downloaded'
                  ? 'Обновить v' + (updateState.version || '')
                  : updateState.status === 'downloading'
                  ? 'Загрузка v' + (updateState.version || '')
                  : 'Доступна v' + (updateState.version || '')}
              </span>
              {updateState.status === 'downloading' && typeof updateState.percent === 'number' && (
                <span className="ml-mono">{Math.round(updateState.percent)}%</span>
              )}
            </div>
            {updateState.status === 'downloading' && (
              <div className="ml-upd-track">
                <div
                  className="ml-upd-fill"
                  style={{ width: Math.min(100, Math.max(4, updateState.percent || 0)) + '%' }}
                />
              </div>
            )}
          </button>
        )}

        {siteUser ? (
          <div className="ml-account-pill">
            <img
              className="ml-avatar"
              src={headUrl(siteUser.nickname)}
              alt={siteUser.nickname}
            />
            <div className="ml-account-info">
              <div className="ml-account-name">{siteUser.nickname}</div>
              <div className="ml-account-sub">
                {siteUser.clan?.name || (siteUser.approved ? 'Аккаунт MaybeLand' : 'На проверке')}
              </div>
            </div>
            <button
              type="button"
              className="ml-icon-btn danger"
              title="Выйти из аккаунта"
              aria-label="Выйти из аккаунта"
              onClick={onSiteLogout}
            >
              <LogOut size={14} />
            </button>
          </div>
        ) : location.pathname === '/login' || location.pathname === '/play' ? (
          <div style={{ padding: '6px 8px', fontSize: 12, color: 'var(--ml-faint)', display: 'flex', alignItems: 'center', gap: 7 }}>
            <span className="ml-dot" />
            <span>Гостевой режим</span>
          </div>
        ) : (
          <button
            type="button"
            className="ml-sso-sidebar-btn"
            disabled={ssoBusy}
            onClick={onBrowserSso}
          >
            {ssoBusy ? <Loader2 size={14} className="ml-spin" /> : <Globe size={14} />}
            <span>{ssoBusy ? 'Ждём браузер…' : 'Войти через сайт'}</span>
          </button>
        )}
      </div>
    </aside>
  )
}
