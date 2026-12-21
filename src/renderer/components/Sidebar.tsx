import React from 'react'
import {
  BookOpen,
  HeadphoneOff,
  Headphones,
  LifeBuoy,
  LogOut,
  Map as MapIcon,
  MessageSquare,
  MessagesSquare,
  Mic,
  MicOff,
  Newspaper,
  Package,
  PhoneOff,
  Play,
  Settings,
  Shield,
  Store,
  Terminal,
  User,
  Users,
  Vote,
} from 'lucide-react'
import type { AuthMode, LauncherState } from '../../shared/types'
import { headUrl } from '../lib/api'
import { useLive } from '../lib/live'
import { useVoice } from '../voice/VoiceContext'

export type NavTab =
  | 'home'
  | 'packs'
  | 'messages'
  | 'map'
  | 'votes'
  | 'clans'
  | 'forum'
  | 'market'
  | 'news'
  | 'players'
  | 'tickets'
  | 'rules'
  | 'profile'
  | 'console'
  | 'settings'

interface SidebarProps {
  tab: NavTab
  state: LauncherState
  onTab: (t: NavTab) => void
  onAuthMode: (m: AuthMode) => void
  onOfflineNick: (n: string) => void
  onOpenSiteLogin: () => void
  onSiteLogout: () => void
  onOpenMsLogin: () => void
  onMsLogout: () => void
}

const COMMUNITY_ITEMS: Array<{ id: NavTab; label: string; Icon: React.ComponentType<{ size?: number | string }> }> = [
  { id: 'votes', label: 'Голосования', Icon: Vote },
  { id: 'clans', label: 'Кланы', Icon: Shield },
  { id: 'forum', label: 'Форум', Icon: MessagesSquare },
  { id: 'market', label: 'Объявления', Icon: Store },
  { id: 'news', label: 'Новости', Icon: Newspaper },
  { id: 'players', label: 'Игроки', Icon: Users },
  { id: 'tickets', label: 'Тикеты', Icon: LifeBuoy },
  { id: 'rules', label: 'Правила', Icon: BookOpen },
]

export const Sidebar: React.FC<SidebarProps> = ({
  tab,
  state,
  onTab,
  onAuthMode,
  onOfflineNick,
  onOpenSiteLogin,
  onSiteLogout,
  onOpenMsLogin,
  onMsLogout,
}) => {
  const { settings, siteUser, msAccount } = state
  const { unread } = useLive()
  const voice = useVoice()

  const activeNick =
    settings.authMode === 'online'
      ? msAccount?.name || 'Microsoft'
      : settings.offlineNickname.trim() || siteUser?.nickname || 'Player'

  const dmUnread = (unread.dm || 0) + (unread.friends || 0)

  return (
    <aside className="sidebar">
      <div className="sidebar-scroll">
        <div className="sidebar-group">
          <div className="section-label">Лаунчер</div>
          <button className={'nav-item' + (tab === 'home' ? ' active' : '')} onClick={() => onTab('home')}>
            <Play size={15} />
            <span>Играть</span>
          </button>
          <button className={'nav-item' + (tab === 'packs' ? ' active' : '')} onClick={() => onTab('packs')}>
            <Package size={15} />
            <span>Сборки</span>
          </button>
        </div>

        <div className="sidebar-group">
          <div className="section-label">Общение</div>
          <button
            className={'nav-item' + (tab === 'messages' ? ' active' : '')}
            onClick={() => onTab('messages')}
          >
            <MessageSquare size={15} />
            <span style={{ flex: 1, textAlign: 'left' }}>ЛС и Войс</span>
            {voice.session.status === 'live' && <span className="voice-live-dot" title="В голосе" />}
            {dmUnread > 0 && <span className="mini-badge">{dmUnread}</span>}
          </button>
          <button className={'nav-item' + (tab === 'map' ? ' active' : '')} onClick={() => onTab('map')}>
            <MapIcon size={15} />
            <span>Карта мира</span>
          </button>
        </div>

        <div className="sidebar-group">
          <div className="section-label">Сообщество</div>
          {COMMUNITY_ITEMS.map(({ id, label, Icon }) => (
            <button
              key={id}
              className={'nav-item' + (tab === id ? ' active' : '')}
              onClick={() => onTab(id)}
            >
              <Icon size={15} />
              <span style={{ flex: 1, textAlign: 'left' }}>{label}</span>
              {id === 'tickets' && (unread.tickets || 0) > 0 && (
                <span className="mini-badge">{unread.tickets}</span>
              )}
            </button>
          ))}
        </div>

        <div className="sidebar-group">
          <div className="section-label">Система</div>
          <button className={'nav-item' + (tab === 'profile' ? ' active' : '')} onClick={() => onTab('profile')}>
            <User size={15} />
            <span>Профиль</span>
          </button>
          <button className={'nav-item' + (tab === 'console' ? ' active' : '')} onClick={() => onTab('console')}>
            <Terminal size={15} />
            <span>Консоль</span>
          </button>
          <button className={'nav-item' + (tab === 'settings' ? ' active' : '')} onClick={() => onTab('settings')}>
            <Settings size={15} />
            <span>Настройки</span>
          </button>
        </div>
      </div>

      {/* Persistent Active Voice Bar — stays live across all tabs */}
      {voice.session.status !== 'idle' && (
        <div className="voice-sidebar-bar">
          <button className="voice-sidebar-info" onClick={() => onTab('messages')}>
            <span className={'voice-live-dot' + (voice.session.selfSpeaking ? ' talking' : '')} />
            <div style={{ minWidth: 0, textAlign: 'left' }}>
              <div className="voice-sidebar-status">
                {voice.session.status === 'live' ? 'Голос активен' : 'Подключение...'}
              </div>
              <div className="voice-sidebar-channel">{voice.session.channelName}</div>
            </div>
          </button>
          <div className="row" style={{ gap: '2px' }}>
            <button
              className={'icon-btn' + (voice.session.muted ? ' danger' : '')}
              title={voice.session.muted ? 'Включить микрофон' : 'Выключить микрофон'}
              onClick={voice.toggleMute}
            >
              {voice.session.muted ? <MicOff size={14} /> : <Mic size={14} />}
            </button>
            <button
              className={'icon-btn' + (voice.session.deaf ? ' danger' : '')}
              title={voice.session.deaf ? 'Включить звук' : 'Выключить звук'}
              onClick={voice.toggleDeaf}
            >
              {voice.session.deaf ? <HeadphoneOff size={14} /> : <Headphones size={14} />}
            </button>
            <button className="icon-btn danger" title="Выйти из голоса" onClick={voice.leave}>
              <PhoneOff size={14} />
            </button>
          </div>
        </div>
      )}

      <div className="sidebar-footer">
        <div className="sidebar-section">
          <div className="row between" style={{ marginBottom: '6px' }}>
            <div className="section-label" style={{ padding: 0 }}>Вход в игру</div>
            <div className="mode-toggle">
              <button
                className={settings.authMode === 'offline' ? 'active' : ''}
                onClick={() => onAuthMode('offline')}
              >
                Ник
              </button>
              <button
                className={settings.authMode === 'online' ? 'active' : ''}
                onClick={() => onAuthMode('online')}
              >
                Лицензия
              </button>
            </div>
          </div>

          {settings.authMode === 'online' ? (
            msAccount ? (
              <div className="account-row">
                <img className="head-avatar" src={headUrl(msAccount.name)} alt={msAccount.name} />
                <div className="account-meta">
                  <div className="account-name">{msAccount.name}</div>
                  <div className="account-sub">Microsoft</div>
                </div>
                <button className="icon-btn" title="Выйти из Microsoft" onClick={onMsLogout}>
                  <LogOut size={13} />
                </button>
              </div>
            ) : (
              <button className="btn sm wide" onClick={onOpenMsLogin}>
                Войти через Microsoft
              </button>
            )
          ) : (
            <div className="account-row">
              <img className="head-avatar" src={headUrl(activeNick)} alt={activeNick} />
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
          <div className="section-label" style={{ padding: 0 }}>Аккаунт MaybeLand</div>
          {siteUser ? (
            <div className="account-row">
              <img
                className="head-avatar"
                src={headUrl(siteUser.nickname)}
                alt={siteUser.nickname}
                style={{ cursor: 'pointer' }}
                onClick={() => onTab('profile')}
              />
              <div className="account-meta" style={{ cursor: 'pointer' }} onClick={() => onTab('profile')}>
                <div className="account-name">{siteUser.nickname}</div>
                <div className="account-sub">
                  {siteUser.clan?.name ? siteUser.clan.name + ' · ' : ''}
                  {siteUser.approved ? 'одобрен' : 'на проверке'}
                </div>
              </div>
              <button className="icon-btn" title="Выйти" onClick={onSiteLogout}>
                <LogOut size={13} />
              </button>
            </div>
          ) : (
            <button className="btn sm wide" onClick={onOpenSiteLogin}>
              <User size={13} />
              <span>Войти в аккаунт</span>
            </button>
          )}
        </div>
      </div>
    </aside>
  )
}
