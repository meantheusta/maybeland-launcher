import React from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  BookOpen,
  Box,
  Compass,
  Cpu,
  Disc3,
  Globe,
  Headphones,
  HeadphoneOff,
  Home,
  Image as ImageIcon,
  Inbox as InboxIcon,
  KeyRound,
  Layers,
  LifeBuoy,
  LogOut,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  MessageSquare,
  Mic,
  MicOff,
  Newspaper,
  Package,
  PhoneOff,
  Play,
  Settings,
  Shield,
  ShoppingBag,
  Sparkles,
  Terminal,
  User,
  Users,
  Vote,
} from 'lucide-react'
import type { AuthMode, LauncherState, UpdateState } from '../../shared/types'
import { leaveVoice, setDeaf, setMuted, useVoiceSession } from '../../site/chat/voiceClient'
import { useSession } from '../../site/lib/state'

interface SidebarProps {
  state: LauncherState
  onAuthMode: (mode: AuthMode) => void
  onOfflineNick: (nick: string) => void
  onOpenMsLogin: () => void
  onMsLogout: () => void
  onSiteLogout: () => void
  updateState: UpdateState | null
  onInstallUpdate: () => void
}

function headUrl(nick: string): string {
  return '/heads/' + encodeURIComponent(nick || 'Steve') + '.png'
}

export const Sidebar: React.FC<SidebarProps> = ({
  state,
  onAuthMode,
  onOfflineNick,
  onOpenMsLogin,
  onMsLogout,
  onSiteLogout,
  updateState,
  onInstallUpdate,
}) => {
  const navigate = useNavigate()
  const session = useSession()
  const voice = useVoiceSession()
  const { settings, msAccount } = state
  const siteUser = session.user || state.siteUser
  const unread = session.unread || {}

  const activeNick =
    settings.authMode === 'online'
      ? msAccount?.name || 'Microsoft'
      : settings.offlineNickname || siteUser?.nickname || 'Player'

  const msgBadge = (unread.messages || 0) + (unread.friends || 0)
  const clanBadge = (unread.clans || 0) + (unread.clanInvites || 0)
  const ticketBadge = (unread.ownTickets || 0) + (unread.tickets || 0)

  const navCls = ({ isActive }: { isActive: boolean }) =>
    'ml-nav-item' + (isActive ? ' active' : '')

  return (
    <aside className="ml-sidebar">
      <nav className="ml-nav-scroll" aria-label="Разделы лаунчера и сайта">
        <div className="ml-nav-group">
          <div className="ml-nav-label">Лаунчер</div>
          <NavLink to="/play" className={({ isActive }) => 'ml-nav-item play-item' + (isActive ? ' active' : '')}>
            <Play size={15} />
            <span>Играть</span>
          </NavLink>
          <NavLink to="/packs" className={navCls}>
            <Package size={15} />
            <span>Сборки</span>
          </NavLink>
          <NavLink to="/console" className={navCls}>
            <Terminal size={15} />
            <span>Консоль</span>
          </NavLink>
          <NavLink to="/settings" className={navCls}>
            <Settings size={15} />
            <span>Настройки</span>
          </NavLink>
        </div>

        <div className="ml-nav-group">
          <div className="ml-nav-label">Сообщество</div>
          <NavLink to="/" end className={navCls}>
            <Home size={15} />
            <span>Главная сайта</span>
          </NavLink>
          <NavLink to="/messages" className={navCls}>
            <MessageCircle size={15} />
            <span>Сообщения и Войс</span>
            {msgBadge > 0 && <span className="ml-nav-badge">{msgBadge}</span>}
          </NavLink>
          <NavLink to="/map" className={navCls}>
            <Globe size={15} />
            <span>Карта мира</span>
          </NavLink>
          <NavLink to="/clans" className={navCls}>
            <Shield size={15} />
            <span>Кланы</span>
            {clanBadge > 0 && <span className="ml-nav-badge">{clanBadge}</span>}
          </NavLink>
          <NavLink to="/forum" className={navCls}>
            <MessageSquare size={15} />
            <span>Форум</span>
          </NavLink>
          <NavLink to="/market" className={navCls}>
            <ShoppingBag size={15} />
            <span>Рынок</span>
          </NavLink>
          <NavLink to="/places" className={navCls}>
            <MapPin size={15} />
            <span>Места</span>
          </NavLink>
          <NavLink to="/votes" className={navCls}>
            <Vote size={15} />
            <span>Совет</span>
          </NavLink>
          <NavLink to="/players" className={navCls}>
            <Users size={15} />
            <span>Игроки</span>
          </NavLink>
          {siteUser?.approved && (
            <NavLink to="/inbox" className={navCls}>
              <InboxIcon size={15} />
              <span>Уведомления</span>
            </NavLink>
          )}
        </div>

        <div className="ml-nav-group">
          <div className="ml-nav-label">Мастерская</div>
          <NavLink to="/regions" className={navCls}>
            <Compass size={15} />
            <span>Регионы</span>
          </NavLink>
          <NavLink to="/maps" className={navCls}>
            <MapIcon size={15} />
            <span>Карты-арты</span>
          </NavLink>
          <NavLink to="/models" className={navCls}>
            <Box size={15} />
            <span>3D-модели</span>
          </NavLink>
          <NavLink to="/stands" className={navCls}>
            <Layers size={15} />
            <span>Стойки</span>
          </NavLink>
          <NavLink to="/sounds" className={navCls}>
            <Disc3 size={15} />
            <span>Пластинки</span>
          </NavLink>
        </div>

        <div className="ml-nav-group">
          <div className="ml-nav-label">О проекте</div>
          <NavLink to="/news" className={navCls}>
            <Newspaper size={15} />
            <span>Новости</span>
          </NavLink>
          <NavLink to="/about/rules" className={navCls}>
            <BookOpen size={15} />
            <span>Правила</span>
          </NavLink>
          <NavLink to="/about" end className={navCls}>
            <Sparkles size={15} />
            <span>О сервере</span>
          </NavLink>
          <NavLink to="/about/gallery" className={navCls}>
            <ImageIcon size={15} />
            <span>Галерея</span>
          </NavLink>
          <NavLink to="/core" className={navCls}>
            <Cpu size={15} />
            <span>Ядро</span>
          </NavLink>
          <NavLink to="/tickets" className={navCls}>
            <LifeBuoy size={15} />
            <span>Тикеты</span>
            {ticketBadge > 0 && <span className="ml-nav-badge">{ticketBadge}</span>}
          </NavLink>
        </div>
      </nav>

      {/* Постоянная плашка голосового канала */}
      {voice.channel && (
        <div className="ml-voice-dock">
          <div
            className="ml-voice-head"
            onClick={() => navigate('/messages/voice/' + encodeURIComponent(voice.channel.id))}
            title="Перейти в голосовой канал"
          >
            <div style={{ minWidth: 0 }}>
              <div className="ml-voice-title">{voice.channel.name || 'Голосовой канал'}</div>
              <div className="ml-voice-sub">
                {voice.status === 'connected' ? 'В голосе' : voice.status === 'connecting' ? 'Подключение…' : 'Переподключение…'}
              </div>
            </div>
          </div>
          <div className="ml-voice-actions">
            <button
              className={'ml-voice-btn' + (voice.muted ? ' off' : '')}
              onClick={() => setMuted(!voice.muted)}
              title={voice.muted ? 'Включить микрофон' : 'Выключить микрофон'}
            >
              {voice.muted ? <MicOff size={14} /> : <Mic size={14} />}
            </button>
            <button
              className={'ml-voice-btn' + (voice.deaf ? ' off' : '')}
              onClick={() => setDeaf(!voice.deaf)}
              title={voice.deaf ? 'Включить звук' : 'Выключить звук'}
            >
              {voice.deaf ? <HeadphoneOff size={14} /> : <Headphones size={14} />}
            </button>
            <button
              className="ml-voice-btn leave"
              onClick={() => leaveVoice()}
              title="Отключиться от войса"
            >
              <PhoneOff size={14} />
            </button>
          </div>
        </div>
      )}

      {updateState && (updateState.status === 'downloaded' || updateState.status === 'downloading') && (
        <div className="ml-voice-dock" style={{ marginBottom: 8 }}>
          <div className="ml-voice-title">
            {updateState.status === 'downloaded'
              ? 'Обновление v' + (updateState.version || '') + ' готово'
              : 'Загрузка v' + (updateState.version || '') + '… '+ (updateState.percent ?? 0) + '%'}
          </div>
          {updateState.status === 'downloaded' && (
            <button className="btn go sm" style={{ width: '100%' }} onClick={onInstallUpdate}>
              Установить и перезапустить
            </button>
          )}
        </div>
      )}

      {/* Нижний блок: Аккаунт Minecraft + Аккаунт MaybeLand */}
      <div className="ml-sidebar-foot">
        <div className="ml-foot-block">
          <div className="ml-foot-head">
            <span>Minecraft</span>
            <div className="ml-seg">
              <button
                className={settings.authMode === 'offline' ? 'active' : ''}
                onClick={() => onAuthMode('offline')}
              >
                Оффлайн
              </button>
              <button
                className={settings.authMode === 'online' ? 'active' : ''}
                onClick={() => onAuthMode('online')}
              >
                MS
              </button>
            </div>
          </div>

          {settings.authMode === 'online' ? (
            msAccount ? (
              <div className="ml-account-row">
                <img className="ml-head-avatar" src={headUrl(msAccount.name)} alt={msAccount.name} />
                <div className="ml-account-meta">
                  <div className="ml-account-name">{msAccount.name}</div>
                  <div className="ml-account-sub">Microsoft</div>
                </div>
                <button className="ml-icon-btn" title="Выйти из Microsoft" onClick={onMsLogout}>
                  <LogOut size={13} />
                </button>
              </div>
            ) : (
              <button className="btn sm" style={{ width: '100%' }} onClick={onOpenMsLogin}>
                Войти через Microsoft
              </button>
            )
          ) : (
            <div className="ml-account-row">
              <img className="ml-head-avatar" src={headUrl(activeNick)} alt={activeNick} />
              <input
                className="input"
                style={{ padding: '4px 8px', fontSize: '0.8rem', minHeight: 28 }}
                value={settings.offlineNickname}
                maxLength={16}
                placeholder={siteUser?.nickname || 'Никнейм'}
                onChange={(e) => onOfflineNick(e.target.value)}
              />
            </div>
          )}
        </div>

        <div className="ml-foot-block">
          <div className="ml-foot-head">
            <span>Аккаунт MaybeLand</span>
          </div>
          {siteUser ? (
            <div className="ml-account-row">
              <img
                className="ml-head-avatar"
                src={headUrl(siteUser.nickname)}
                alt={siteUser.nickname}
                style={{ cursor: 'pointer' }}
                onClick={() => navigate('/profile')}
              />
              <div className="ml-account-meta" style={{ cursor: 'pointer' }} onClick={() => navigate('/profile')}>
                <div className="ml-account-name">{siteUser.nickname}</div>
                <div className="ml-account-sub">
                  {siteUser.clan?.name ? siteUser.clan.name + ' · ' : ''}
                  {siteUser.approved ? 'одобрен' : 'заявка'}
                </div>
              </div>
              <button className="ml-icon-btn" title="Безопасность (2FA, Passkeys)" onClick={() => navigate('/security')}>
                <KeyRound size={13} />
              </button>
              <button className="ml-icon-btn" title="Выйти" onClick={onSiteLogout}>
                <LogOut size={13} />
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn sm" style={{ flex: 1 }} onClick={() => navigate('/login')}>
                <User size={13} />
                <span>Войти</span>
              </button>
              <button className="btn go sm" style={{ flex: 1 }} onClick={() => navigate('/apply')}>
                <span>Заявка</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  )
}
