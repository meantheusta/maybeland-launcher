import React from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  BookOpen,
  Box,
  Compass,
  Disc3,
  Globe,
  Headphones,
  HeadphoneOff,
  Image as ImageIcon,
  Inbox as InboxIcon,
  KeyRound,
  Layers,
  LifeBuoy,
  Lock,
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
  Square,
  Terminal,
  User,
  Users,
  Vote,
} from 'lucide-react'
import type { AuthMode, LauncherState, ProgressEvent, UpdateState } from '../../shared/types'
import { leaveVoice, setDeaf, setMuted, useVoiceSession } from '../../site/chat/voiceClient'
import { useSession } from '../../site/lib/state'

interface SidebarProps {
  state: LauncherState
  progress: ProgressEvent | null
  onLaunch: (packId: string) => void
  onUpdateAndLaunch: (packId: string) => void
  onKill: () => void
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
  progress,
  onLaunch,
  onUpdateAndLaunch,
  onKill,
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
  const { settings, msAccount, manifest, installed, runningPackId } = state
  const selectedSitePack = manifest?.packs.find((p) => p.id === settings.selectedPackId)
  const selectedInstalled = installed[settings.selectedPackId]
  const dockNeedsUpdate = Boolean(
    selectedSitePack?.files?.[0]?.sha256 &&
      selectedInstalled &&
      selectedInstalled.sha256 !== selectedSitePack.files[0].sha256
  )
  const siteUser = session.user || state.siteUser
  const unread = session.unread || {}

  const lockedNick = siteUser?.nickname?.trim() || ''
  const activeNick =
    settings.authMode === 'online'
      ? msAccount?.name || 'Microsoft'
      : lockedNick || settings.offlineNickname || 'Player'

  const mcVersion = manifest?.mcVersion || '26.4'
  const selectedPackTitle =
    settings.selectedPackId === 'vanilla-26.4'
      ? 'Ванилла ' + mcVersion
      : settings.selectedPackId === 'fabric-26.4'
      ? 'Fabric ' + mcVersion
      : manifest?.packs.find((p) => p.id === settings.selectedPackId)?.title || settings.selectedPackId

  const isRunning = runningPackId !== null
  const isBusy =
    progress !== null &&
    progress.stage !== 'idle' &&
    progress.stage !== 'error' &&
    progress.stage !== 'running'

  const msgBadge = (unread.messages || 0) + (unread.friends || 0)
  const clanBadge = (unread.clans || 0) + (unread.clanInvites || 0)
  const ticketBadge = (unread.ownTickets || 0) + (unread.tickets || 0)

  const navCls = ({ isActive }: { isActive: boolean }) =>
    'ml-nav-item' + (isActive ? ' active' : '')

  return (
    <aside className="ml-sidebar">
      <div className="ml-play-dock">
        <div className="ml-play-dock-row">
          {isRunning ? (
            <button
              type="button"
              className="ml-play-dock-btn running"
              onClick={onKill}
              title="Остановить игру"
            >
              <span className="ml-play-dock-left">
                <Square size={13} fill="currentColor" />
                <span>Стоп</span>
              </span>
              <span className="ml-play-dock-pack">{selectedPackTitle}</span>
            </button>
          ) : (
            <button
              type="button"
              className="ml-play-dock-btn"
              disabled={isBusy}
              onClick={() =>
                dockNeedsUpdate
                  ? onUpdateAndLaunch(settings.selectedPackId)
                  : onLaunch(settings.selectedPackId)
              }
              title={(dockNeedsUpdate ? 'Обновить и запустить: ' : 'Запустить: ') + selectedPackTitle}
            >
              <span className="ml-play-dock-left">
                <Play size={14} fill="currentColor" />
                <span>{isBusy ? 'Запуск…' : dockNeedsUpdate ? 'Обновить' : 'Играть'}</span>
              </span>
              <span className="ml-play-dock-pack">{selectedPackTitle}</span>
            </button>
          )}
          <button
            type="button"
            className="ml-play-dock-con"
            onClick={() => navigate('/console')}
            title="Консоль игры"
            aria-label="Консоль игры"
          >
            <Terminal size={14} />
          </button>
        </div>

        {progress && progress.stage !== 'idle' && progress.stage !== 'running' && (
          <div className="ml-dock-progress">
            <div className="ml-dock-progress-meta">
              <span>{progress.message}</span>
              {typeof progress.percent === 'number' && <span className="mono">{progress.percent}%</span>}
            </div>
            <div className="ml-dock-progress-track">
              <div
                className={'ml-dock-progress-fill' + (progress.stage === 'error' ? ' error' : '')}
                style={{ width: (progress.percent ?? 100) + '%' }}
              />
            </div>
          </div>
        )}
      </div>

      <nav className="ml-nav-scroll" aria-label="Разделы лаунчера и сайта">
        <div className="ml-nav-group">
          <div className="ml-nav-label">Лаунчер</div>
          <NavLink to="/play" className={navCls}>
            <Play size={15} />
            <span>Обзор</span>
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
          <NavLink to="/players" className={navCls}>
            <Users size={15} />
            <span>Игроки</span>
          </NavLink>
          <NavLink to="/news" className={navCls}>
            <Newspaper size={15} />
            <span>Новости</span>
          </NavLink>
          <NavLink to="/votes" className={navCls}>
            <Vote size={15} />
            <span>Совет</span>
          </NavLink>
          {siteUser?.approved && (
            <NavLink to="/tickets" className={navCls}>
              <LifeBuoy size={15} />
              <span>Тикеты</span>
              {ticketBadge > 0 && <span className="ml-nav-badge">{ticketBadge}</span>}
            </NavLink>
          )}
          {siteUser && (
            <NavLink to="/inbox" className={navCls}>
              <InboxIcon size={15} />
              <span>Уведомления</span>
            </NavLink>
          )}
        </div>

        <div className="ml-nav-group">
          <div className="ml-nav-label">Мастерская</div>
          <NavLink to="/models" className={navCls}>
            <Box size={15} />
            <span>Модели</span>
          </NavLink>
          <NavLink to="/stands" className={navCls}>
            <Layers size={15} />
            <span>Стойки</span>
          </NavLink>
          <NavLink to="/maps" className={navCls}>
            <MapIcon size={15} />
            <span>Карты</span>
          </NavLink>
          <NavLink to="/sounds" className={navCls}>
            <Disc3 size={15} />
            <span>Пластинки</span>
          </NavLink>
          <NavLink to="/regions" className={navCls}>
            <Compass size={15} />
            <span>Регионы</span>
          </NavLink>
        </div>

        <div className="ml-nav-group">
          <div className="ml-nav-label">Сервер</div>
          <NavLink to="/about" end className={navCls}>
            <BookOpen size={15} />
            <span>О сервере</span>
          </NavLink>
          <NavLink to="/about/gallery" className={navCls}>
            <ImageIcon size={15} />
            <span>Альбом</span>
          </NavLink>
          <NavLink to="/core" className={navCls}>
            <Terminal size={15} />
            <span>Ядро</span>
          </NavLink>
        </div>
      </nav>

      <div className="ml-sidebar-foot">
        {voice.active && (
          <div className="ml-voice-bar">
            <div
              className="ml-voice-meta"
              onClick={() => navigate('/messages/voice/' + encodeURIComponent(voice.channelId || ''))}
              title="Открыть голосовой канал"
            >
              <span className="ml-status-dot on" />
              <span>{voice.channelName || 'Голос'}</span>
            </div>
            <div className="ml-voice-actions">
              <button
                type="button"
                className="ml-icon-btn"
                title={voice.muted ? 'Включить микрофон' : 'Выключить микрофон'}
                onClick={() => setMuted(!voice.muted)}
              >
                {voice.muted ? <MicOff size={13} /> : <Mic size={13} />}
              </button>
              <button
                type="button"
                className="ml-icon-btn"
                title={voice.deaf ? 'Включить звук' : 'Выключить звук'}
                onClick={() => setDeaf(!voice.deaf)}
              >
                {voice.deaf ? <HeadphoneOff size={13} /> : <Headphones size={13} />}
              </button>
              <button
                type="button"
                className="ml-icon-btn danger"
                title="Выйти из голосового"
                onClick={() => void leaveVoice()}
              >
                <PhoneOff size={13} />
              </button>
            </div>
          </div>
        )}

        {updateState?.status === 'downloaded' && (
          <div className="ml-update-bar">
            <span className="mono">v{updateState.version}</span>
            <button type="button" className="btn go sm" onClick={onInstallUpdate}>
              Обновить
            </button>
          </div>
        )}

        <div className="ml-foot-section">
          <div className="ml-foot-head">
            <span>Minecraft</span>
            <div className="ml-seg">
              <button
                type="button"
                className={settings.authMode === 'offline' ? 'active' : ''}
                onClick={() => onAuthMode('offline')}
              >
                Оффлайн
              </button>
              <button
                type="button"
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
                <button
                  type="button"
                  className="ml-icon-btn danger"
                  title="Выйти из Microsoft"
                  aria-label="Выйти из Microsoft"
                  onClick={onMsLogout}
                >
                  <LogOut size={13} />
                </button>
              </div>
            ) : (
              <button type="button" className="btn sm" style={{ width: '100%' }} onClick={onOpenMsLogin}>
                Войти через Microsoft
              </button>
            )
          ) : (
            <div className="ml-account-row">
              <img className="ml-head-avatar" src={headUrl(activeNick)} alt={activeNick} />
              {lockedNick ? (
                <div
                  className="ml-nick-locked"
                  title="Ник привязан к аккаунту MaybeLand"
                >
                  <span>{lockedNick}</span>
                  <Lock size={12} />
                </div>
              ) : (
                <input
                  className={
                    'ml-nick-input' +
                    (settings.offlineNickname && !/^[A-Za-z0-9_]{3,16}$/.test(settings.offlineNickname)
                      ? ' invalid'
                      : '')
                  }
                  value={settings.offlineNickname}
                  maxLength={16}
                  spellCheck={false}
                  placeholder="Никнейм…"
                  aria-label="Игровой никнейм"
                  title="Латиница, цифры и _ (3–16 символов)"
                  onChange={(e) => onOfflineNick(e.target.value)}
                />
              )}
            </div>
          )}
        </div>

        <div className="ml-foot-section">
          {siteUser ? (
            <div className="ml-account-row">
              <NavLink to="/profile" className="ml-account-row ml-account-link" style={{ flex: 1, minWidth: 0 }}>
                <img
                  className="ml-head-avatar"
                  width={28}
                  height={28}
                  src={headUrl(siteUser.nickname)}
                  alt={siteUser.nickname}
                />
                <div className="ml-account-meta">
                  <div className="ml-account-name">{siteUser.nickname}</div>
                  <div className="ml-account-sub">
                    {siteUser.clan?.name ? siteUser.clan.name + ' · ' : ''}
                    {siteUser.approved ? 'MaybeLand' : 'Заявка'}
                  </div>
                </div>
              </NavLink>
              <button
                type="button"
                className="ml-icon-btn"
                title="Безопасность (2FA, Passkeys)"
                aria-label="Безопасность"
                onClick={() => navigate('/security')}
              >
                <KeyRound size={13} />
              </button>
              <button
                type="button"
                className="ml-icon-btn danger"
                title="Выйти из аккаунта"
                aria-label="Выйти из аккаунта"
                onClick={onSiteLogout}
              >
                <LogOut size={13} />
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn sm" style={{ flex: 1 }} onClick={() => navigate('/login')}>
                <User size={13} />
                <span>Войти</span>
              </button>
              <button type="button" className="btn go sm" style={{ flex: 1 }} onClick={() => navigate('/apply')}>
                <span>Заявка</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  )
}
