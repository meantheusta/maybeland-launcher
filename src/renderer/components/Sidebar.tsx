import React from 'react'
import {
  BookOpen,
  Globe,
  LifeBuoy,
  LogIn,
  LogOut,
  Map as MapIcon,
  MessageSquare,
  MessagesSquare,
  Newspaper,
  Package,
  Play,
  Settings,
  Shield,
  ShoppingBag,
  Terminal,
  User,
  Users,
  Vote,
} from 'lucide-react'
import type { AuthMode, LauncherState } from '../../shared/types'

export type NativeTab = 'home' | 'packs' | 'settings' | 'console'
export type NavTab = NativeTab | 'site'

export interface SiteRouteItem {
  path: string
  label: string
  icon: React.ReactNode
}

export const SITE_ROUTES: SiteRouteItem[] = [
  { path: '/messages', label: 'ЛС и Войс', icon: <MessageSquare size={15} /> },
  { path: '/map', label: 'Карта мира', icon: <MapIcon size={15} /> },
  { path: '/votes', label: 'Голосования', icon: <Vote size={15} /> },
  { path: '/clans', label: 'Кланы', icon: <Shield size={15} /> },
  { path: '/forum', label: 'Форум', icon: <MessagesSquare size={15} /> },
  { path: '/market', label: 'Объявления', icon: <ShoppingBag size={15} /> },
  { path: '/news', label: 'Новости', icon: <Newspaper size={15} /> },
  { path: '/players', label: 'Игроки', icon: <Users size={15} /> },
  { path: '/tickets', label: 'Тикеты', icon: <LifeBuoy size={15} /> },
  { path: '/about/rules', label: 'Правила', icon: <BookOpen size={15} /> },
  { path: '/profile', label: 'Профиль', icon: <User size={15} /> },
  { path: '/', label: 'Сайт', icon: <Globe size={15} /> },
]

interface SidebarProps {
  tab: NavTab
  sitePath: string
  state: LauncherState
  onNativeTab: (tab: NativeTab) => void
  onSiteRoute: (path: string) => void
  onAuthMode: (mode: AuthMode) => void
  onOfflineNick: (nick: string) => void
  onOpenSiteLogin: () => void
  onSiteLogout: () => void
  onOpenMsLogin: () => void
  onMsLogout: () => void
}

export const Sidebar: React.FC<SidebarProps> = ({
  tab,
  sitePath,
  state,
  onNativeTab,
  onSiteRoute,
  onAuthMode,
  onOfflineNick,
  onOpenSiteLogin,
  onSiteLogout,
  onOpenMsLogin,
  onMsLogout,
}) => {
  const { settings, siteUser, msAccount } = state
  const siteBase = settings.siteUrl.replace(/\/+$/, '')
  const activeNick =
    settings.authMode === 'online'
      ? msAccount?.name || 'Не выполнен вход'
      : settings.offlineNickname || siteUser?.nickname || 'Player'

  const isRouteActive = (routePath: string) => {
    if (tab !== 'site') return false
    if (routePath === '/') return sitePath === '/' || sitePath === ''
    return sitePath === routePath || sitePath.startsWith(routePath + '/')
  }

  return (
    <aside className="sidebar">
      <div className="stack" style={{ gap: '10px' }}>
        <div className="sidebar-group">
          <div className="section-label">Лаунчер</div>
          <nav className="nav-list">
            <button className={'nav-item' + (tab === 'home' ? ' active' : '')} onClick={() => onNativeTab('home')}>
              <Play size={15} />
              <span>Играть</span>
            </button>
            <button className={'nav-item' + (tab === 'packs' ? ' active' : '')} onClick={() => onNativeTab('packs')}>
              <Package size={15} />
              <span>Сборки</span>
            </button>
            <button
              className={'nav-item' + (tab === 'settings' ? ' active' : '')}
              onClick={() => onNativeTab('settings')}
            >
              <Settings size={15} />
              <span>Настройки</span>
            </button>
            <button
              className={'nav-item' + (tab === 'console' ? ' active' : '')}
              onClick={() => onNativeTab('console')}
            >
              <Terminal size={15} />
              <span>Консоль</span>
            </button>
          </nav>
        </div>

        <div className="sidebar-group">
          <div className="section-label">Сообщество</div>
          <nav className="nav-list">
            {SITE_ROUTES.map((item) => (
              <button
                key={item.path}
                className={'nav-item' + (isRouteActive(item.path) ? ' active' : '')}
                onClick={() => onSiteRoute(item.path)}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </div>
      </div>

      <div className="stack" style={{ gap: '10px' }}>
        <div className="sidebar-section">
          <div className="section-label" style={{ padding: 0 }}>
            Режим запуска
          </div>
          <div className="seg">
            <button aria-pressed={settings.authMode === 'online'} onClick={() => onAuthMode('online')}>
              Онлайн
            </button>
            <button aria-pressed={settings.authMode === 'offline'} onClick={() => onAuthMode('offline')}>
              Оффлайн
            </button>
          </div>

          {settings.authMode === 'online' ? (
            msAccount ? (
              <div className="stack" style={{ gap: '6px' }}>
                <div className="account-row">
                  <img
                    className="head-avatar"
                    src={'https://mc-heads.net/avatar/' + encodeURIComponent(msAccount.name) + '/32'}
                    alt={msAccount.name}
                  />
                  <div className="account-meta">
                    <div className="account-name">{msAccount.name}</div>
                    <div className="account-sub">Microsoft</div>
                  </div>
                </div>
                <button className="btn sm wide" onClick={onMsLogout}>
                  <LogOut size={13} />
                  <span>Выйти из Microsoft</span>
                </button>
              </div>
            ) : (
              <button className="btn diamond sm wide" onClick={onOpenMsLogin}>
                <LogIn size={13} />
                <span>Войти через Microsoft</span>
              </button>
            )
          ) : (
            <div className="account-row">
              <img
                className="head-avatar"
                src={siteBase + '/heads/' + encodeURIComponent(activeNick) + '.png'}
                alt={activeNick}
              />
              <input
                className="input"
                value={settings.offlineNickname}
                maxLength={16}
                placeholder={siteUser?.nickname || 'Никнейм'}
                onChange={(e) => onOfflineNick(e.target.value)}
              />
            </div>
          )}
        </div>

        <div className="sidebar-section">
          <div className="section-label" style={{ padding: 0 }}>
            Аккаунт MaybeLand
          </div>
          {siteUser ? (
            <div className="stack" style={{ gap: '6px' }}>
              <div className="account-row">
                <img
                  className="head-avatar"
                  src={siteBase + '/heads/' + encodeURIComponent(siteUser.nickname) + '.png'}
                  alt={siteUser.nickname}
                />
                <div className="account-meta">
                  <div className="account-name">{siteUser.nickname}</div>
                  <div className="account-sub">
                    {siteUser.clan?.name ? siteUser.clan.name + ' · ' : ''}
                    {siteUser.approved ? 'одобрен' : 'на проверке'}
                  </div>
                </div>
              </div>
              <button className="btn sm wide" onClick={onSiteLogout}>
                <LogOut size={13} />
                <span>Выйти</span>
              </button>
            </div>
          ) : (
            <button className="btn sm wide" onClick={onOpenSiteLogin}>
              <User size={13} />
              <span>Войти на сайт</span>
            </button>
          )}
        </div>
      </div>
    </aside>
  )
}
