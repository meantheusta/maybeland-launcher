import React, { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FolderOpen,
  Globe,
  MessageCircle,
  Package,
  Play,
  RefreshCw,
  Shield,
  Square,
  Terminal,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import type { LauncherState, LaunchStage, ProgressEvent } from '../../shared/types'
import { api } from '../../site/lib/api'
import { onLive, useSession } from '../../site/lib/state'

interface PlayPageProps {
  state: LauncherState
  progress: ProgressEvent | null
  runningStartedAt: number | null
  onSelectPack: (packId: string) => void
  onLaunch: (packId: string) => void
  onUpdateAndLaunch: (packId: string) => void
  onKill: () => void
  onOpenPacks: () => void
  onOpenConsole: () => void
  onOpenSiteLogin: () => void
  onCopyDiagnostics: () => Promise<boolean>
  onDismissCrash: () => void
}

interface FriendItem {
  nickname: string
  game?: boolean
  site?: boolean
}

interface ConversationItem {
  key: string
  kind?: 'dm' | 'group'
  id?: string
  title?: string
  with?: string
  game?: boolean
  site?: boolean
  last?: string
  lastAt?: number
  lastFrom?: string
  lastFromMe?: boolean
  unread?: number
  muted?: boolean
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return ''
  const mb = bytes / (1024 * 1024)
  return mb >= 1 ? mb.toFixed(1) + ' МБ' : Math.round(bytes / 1024) + ' КБ'
}

function formatElapsed(sec: number): string {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? pad(h) + ':' + pad(m) + ':' + pad(s) : pad(m) + ':' + pad(s)
}

function headUrl(nick: string): string {
  return '/heads/' + encodeURIComponent(nick || 'Steve') + '.png'
}

const PIPELINE_STEPS: { id: string; label: string; stages: LaunchStage[] }[] = [
  { id: 'pack', label: 'Сборка', stages: ['download-pack', 'extract-pack'] },
  { id: 'java', label: 'Java', stages: ['install-java'] },
  { id: 'mc', label: 'Клиент', stages: ['install-minecraft', 'install-fabric'] },
  { id: 'run', label: 'Запуск', stages: ['launching', 'running'] },
]

function stepIndexFor(stage: LaunchStage): number {
  return PIPELINE_STEPS.findIndex((s) => s.stages.includes(stage))
}

export const PlayPage: React.FC<PlayPageProps> = ({
  state,
  progress,
  runningStartedAt,
  onSelectPack,
  onLaunch,
  onUpdateAndLaunch,
  onKill,
  onOpenPacks,
  onOpenConsole,
  onOpenSiteLogin,
  onCopyDiagnostics,
  onDismissCrash,
}) => {
  const navigate = useNavigate()
  const session = useSession()
  const { settings, manifest, installed, status, news, runningPackId, lastCrash } = state
  const siteUser = session.user || state.siteUser
  const isApproved = Boolean(siteUser?.approved)
  const unread = session.unread || {}

  const mcVersion = manifest?.mcVersion || '26.4'
  const [diagCopied, setDiagCopied] = useState(false)
  const [elapsedSec, setElapsedSec] = useState(0)

  const [friends, setFriends] = useState<FriendItem[]>([])
  const [incomingCount, setIncomingCount] = useState(0)
  const [conversations, setConversations] = useState<ConversationItem[]>([])
  const [socialLoaded, setSocialLoaded] = useState(false)

  const isRunning = runningPackId !== null

  useEffect(() => {
    if (!isRunning || !runningStartedAt) {
      setElapsedSec(0)
      return
    }
    const update = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - runningStartedAt) / 1000)))
    update()
    const timer = window.setInterval(update, 1000)
    return () => window.clearInterval(timer)
  }, [isRunning, runningStartedAt])

  const loadSocial = useCallback(async () => {
    if (!isApproved) {
      setFriends([])
      setIncomingCount(0)
      setConversations([])
      setSocialLoaded(false)
      return
    }
    try {
      const [frRes, inRes] = await Promise.all([
        api.get('/friends').catch(() => null),
        api.get('/inbox').catch(() => null),
      ])
      if (frRes) {
        const list: FriendItem[] = Array.isArray(frRes.friends) ? frRes.friends : []
        setFriends(list)
        setIncomingCount(Array.isArray(frRes.incoming) ? frRes.incoming.length : 0)
      }
      if (inRes) {
        const convs: ConversationItem[] = Array.isArray(inRes.conversations) ? inRes.conversations : []
        setConversations(convs)
      }
      setSocialLoaded(true)
    } catch {
      setSocialLoaded(true)
    }
  }, [isApproved])

  useEffect(() => {
    void loadSocial()
  }, [loadSocial])

  useEffect(() => {
    if (!isApproved) return
    let timer = 0
    const refreshLater = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => void loadSocial(), 350)
    }
    const off = onLive((event: string) => {
      if (
        event === 'friends' ||
        event === 'presence' ||
        event === 'status' ||
        event === 'dm' ||
        event === 'group-message'
      ) {
        refreshLater()
      }
    })
    return () => {
      window.clearTimeout(timer)
      off()
    }
  }, [isApproved, loadSocial])

  const packOptions = [
    { id: 'vanilla-26.4', label: 'Ванилла ' + mcVersion, builtin: true },
    { id: 'fabric-26.4', label: 'Fabric ' + mcVersion + ' (чистый)', builtin: true },
    ...(manifest?.packs || []).map((p) => ({ id: p.id, label: p.title, builtin: false })),
  ]
  if (settings.selectedPackId && !packOptions.some((o) => o.id === settings.selectedPackId)) {
    const instFallback = installed[settings.selectedPackId]
    packOptions.push({
      id: settings.selectedPackId,
      label: instFallback?.title || settings.selectedPackId,
      builtin: false,
    })
  }

  const selectedSitePack = manifest?.packs.find((p) => p.id === settings.selectedPackId)
  const selectedInstalled = installed[settings.selectedPackId]
  const isBuiltin =
    settings.selectedPackId === 'vanilla-26.4' || settings.selectedPackId === 'fabric-26.4'
  const mainFile = selectedSitePack?.files?.[0]
  const needsUpdate = Boolean(
    !isBuiltin && selectedInstalled && mainFile?.sha256 && selectedInstalled.sha256 !== mainFile.sha256
  )
  const needsInstall = !isBuiltin && !selectedInstalled && Boolean(selectedSitePack)
  const offlineBlocked = !state.siteOnline && needsInstall

  const isBusy =
    progress !== null &&
    progress.stage !== 'idle' &&
    progress.stage !== 'error' &&
    progress.stage !== 'running'

  const activeStep = progress ? stepIndexFor(progress.stage) : -1

  const handleCopyDiag = async () => {
    const ok = await onCopyDiagnostics()
    if (ok) {
      setDiagCopied(true)
      window.setTimeout(() => setDiagCopied(false), 1800)
    }
  }

  const handlePrimaryClick = () => {
    if (needsUpdate) {
      onUpdateAndLaunch(settings.selectedPackId)
    } else {
      onLaunch(settings.selectedPackId)
    }
  }

  const ctaLabel = isBusy
    ? 'Подготовка…'
    : needsUpdate
    ? 'Обновить и играть'
    : needsInstall
    ? 'Установить и играть'
    : 'Играть'

  const onlineFriends = friends
    .filter((f) => f.game || f.site)
    .sort((a, b) => Number(Boolean(b.game)) - Number(Boolean(a.game)))

  const recentConvs = [...conversations]
    .sort((a, b) => {
      const ua = a.unread && !a.muted ? 1 : 0
      const ub = b.unread && !b.muted ? 1 : 0
      if (ua !== ub) return ub - ua
      return (b.lastAt || 0) - (a.lastAt || 0)
    })
    .slice(0, 4)

  const meLower = (siteUser?.nickname || '').toLowerCase()

  return (
    <div className="ml-play-page">
      <section className={'ml-launch-hero' + (isRunning ? ' running' : '')}>
        <div className="ml-launch-top">
          <div className="ml-launch-meta">
            <div className="ml-chip-row">
              <span className={'ml-chip' + (status.online ? ' live' : '')}>
                <span className={'ml-status-dot' + (status.online ? ' on' : '')} />
                {status.online
                  ? status.onlineCount + (status.maxPlayers ? '/' + status.maxPlayers : '') + ' онлайн'
                  : 'Сервер недоступен'}
              </span>
              <span className="ml-chip accent">MC {mcVersion}</span>
              {needsUpdate && <span className="badge warn">Доступно обновление</span>}
              {isRunning && (
                <span className="ml-chip live">В игре · {formatElapsed(elapsedSec)}</span>
              )}
            </div>

            <div className="ml-pack-bar">
              {selectedSitePack?.image && (
                <img
                  className="ml-pack-thumb"
                  src={selectedSitePack.image}
                  alt={selectedSitePack.title}
                  width={36}
                  height={36}
                  onError={(e) => {
                    e.currentTarget.style.display = 'none'
                  }}
                />
              )}
              <select
                className="ml-pack-select"
                value={settings.selectedPackId}
                onChange={(e) => onSelectPack(e.target.value)}
                disabled={isRunning || isBusy}
                aria-label="Выбор сборки"
              >
                {packOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn sm"
                onClick={onOpenPacks}
                title="Сборки и моды"
              >
                <Package size={14} />
                <span>Сборки</span>
              </button>
              <button
                type="button"
                className="btn sm"
                onClick={() => void window.maybeland.packOpenFolder(settings.selectedPackId)}
                title="Открыть папку выбранной сборки"
              >
                <FolderOpen size={14} />
                <span>Папка</span>
              </button>
            </div>
          </div>

          <div className="ml-launch-cta-wrap">
            {isRunning ? (
              <button type="button" className="ml-launch-cta stop" onClick={onKill}>
                <Square size={15} fill="currentColor" />
                <span>Остановить</span>
              </button>
            ) : (
              <button
                type="button"
                className="ml-launch-cta"
                disabled={isBusy || offlineBlocked}
                title={offlineBlocked ? 'Нужен интернет для первой установки сборки' : undefined}
                onClick={handlePrimaryClick}
              >
                {isBusy ? (
                  <RefreshCw size={16} className="ml-spin" />
                ) : needsUpdate || needsInstall ? (
                  <Download size={16} />
                ) : (
                  <Play size={16} fill="currentColor" />
                )}
                <span>{offlineBlocked ? 'Нужна сеть' : ctaLabel}</span>
              </button>
            )}
          </div>
        </div>

        {progress && progress.stage !== 'idle' && progress.stage !== 'running' && (
          <div className="ml-progress-block" role="status" aria-live="polite">
            {progress.stage !== 'error' && activeStep >= 0 && (
              <div className="ml-pipeline" aria-label="Этапы запуска">
                {PIPELINE_STEPS.map((step, i) => (
                  <span
                    key={step.id}
                    className={
                      'ml-pipeline-step' +
                      (i < activeStep ? ' done' : i === activeStep ? ' active' : '')
                    }
                  >
                    <span className="ml-pipeline-num">{i + 1}</span>
                    <span>{step.label}</span>
                  </span>
                ))}
              </div>
            )}
            <div className="row between" style={{ fontSize: '0.8rem', gap: 10 }}>
              <span>{progress.message}</span>
              <span className="mono dim" style={{ flexShrink: 0 }}>
                {progress.current && progress.total
                  ? formatBytes(progress.current) + ' / ' + formatBytes(progress.total) + ' · '
                  : ''}
                {typeof progress.percent === 'number' ? progress.percent + '%' : ''}
              </span>
            </div>
            <div className="ml-progress-track">
              <div
                className={
                  'ml-progress-fill' +
                  (progress.stage === 'error'
                    ? ' error'
                    : typeof progress.percent !== 'number'
                    ? ' indeterminate'
                    : '')
                }
                style={{ width: (progress.percent ?? 100) + '%' }}
              />
            </div>
          </div>
        )}

        {lastCrash && !isRunning && !isBusy && (
          <div className="ml-crash-box" role="alert">
            <div className="ml-crash-head">
              <span className="row" style={{ gap: 8 }}>
                <AlertTriangle size={15} />
                <strong>Игра завершилась с ошибкой</strong>
                {lastCrash.exitCode !== null && (
                  <span className="mono dim" style={{ fontSize: '0.75rem' }}>
                    код {lastCrash.exitCode}
                  </span>
                )}
              </span>
              <button
                type="button"
                className="ml-icon-btn"
                onClick={onDismissCrash}
                title="Скрыть"
                aria-label="Скрыть сообщение об ошибке"
              >
                <X size={13} />
              </button>
            </div>
            <div className="ml-crash-summary">{lastCrash.summary}</div>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="btn sm" onClick={() => void handleCopyDiag()}>
                {diagCopied ? <Check size={13} /> : <Copy size={13} />}
                <span>{diagCopied ? 'Диагностика скопирована' : 'Скопировать диагностику'}</span>
              </button>
              <button type="button" className="btn sm" onClick={onOpenConsole}>
                <Terminal size={13} />
                <span>Открыть консоль</span>
              </button>
              <button
                type="button"
                className="btn go sm"
                onClick={() => onLaunch(settings.selectedPackId)}
              >
                <RefreshCw size={13} />
                <span>Повторить запуск</span>
              </button>
            </div>
          </div>
        )}
      </section>

      <div className="ml-play-grid">
        <div className="ml-social-stack">
          {isApproved ? (
            <>
              <section className="ml-social-card">
                <div className="ml-card-head">
                  <span className="ml-section-title ml-title-ic">
                    <UserCheck size={15} />
                    <span>Друзья онлайн</span>
                  </span>
                  <div className="row" style={{ gap: 6 }}>
                    {incomingCount > 0 && (
                      <Link to="/messages/friends?tab=incoming" className="btn go sm">
                        Заявки ({incomingCount})
                      </Link>
                    )}
                    <Link to="/messages/friends" className="btn sm">
                      Все друзья
                    </Link>
                  </div>
                </div>

                {onlineFriends.length > 0 ? (
                  <div className="ml-social-list">
                    {onlineFriends.slice(0, 6).map((f) => (
                      <div key={f.nickname} className="ml-social-row">
                        <Link
                          to={'/players/' + encodeURIComponent(f.nickname)}
                          className="ml-social-person"
                        >
                          <span className="ml-avatar-wrap">
                            <img
                              className="ml-head-avatar"
                              src={headUrl(f.nickname)}
                              alt={f.nickname}
                              width={28}
                              height={28}
                            />
                            <span className={'ml-presence-dot' + (f.game ? ' game' : ' site')} />
                          </span>
                          <span className="ml-social-meta">
                            <span className="ml-social-name">{f.nickname}</span>
                            <span className="ml-social-sub">
                              {f.game ? 'В игре' : 'На сайте'}
                            </span>
                          </span>
                        </Link>
                        <button
                          type="button"
                          className="btn sm"
                          onClick={() => navigate('/messages/' + encodeURIComponent(f.nickname))}
                        >
                          <MessageCircle size={13} />
                          <span>Написать</span>
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="ml-social-empty">
                    <span>
                      {socialLoaded
                        ? friends.length > 0
                          ? 'Из друзей сейчас никто не в сети.'
                          : 'Добавь друзей — здесь сразу будет видно, кто в игре.'
                        : 'Загрузка…'}
                    </span>
                    <Link to="/players" className="btn sm">
                      Игроки
                    </Link>
                  </div>
                )}

                {siteUser?.clan && (
                  <div className="ml-clan-strip">
                    <span className="ml-clan-label">
                      <Shield size={14} />
                      <strong>{siteUser.clan.name}</strong>
                    </span>
                    <div className="row" style={{ gap: 6 }}>
                      <Link to="/messages/clan" className="btn sm">
                        Чат клана
                      </Link>
                      <Link
                        to={'/clans/' + encodeURIComponent(siteUser.clan.id)}
                        className="btn sm"
                      >
                        Клан
                      </Link>
                    </div>
                  </div>
                )}
              </section>

              <section className="ml-social-card">
                <div className="ml-card-head">
                  <span className="ml-section-title ml-title-ic">
                    <MessageCircle size={15} />
                    <span>Сообщения</span>
                    {(unread.messages || 0) > 0 && (
                      <span className="ml-nav-badge">{unread.messages}</span>
                    )}
                  </span>
                  <Link to="/messages" className="btn sm">
                    Открыть чат
                  </Link>
                </div>

                {recentConvs.length > 0 ? (
                  <div className="ml-social-list">
                    {recentConvs.map((c) => {
                      const isGroup = c.kind === 'group'
                      const to = isGroup
                        ? '/messages/c/' + encodeURIComponent(c.id || '')
                        : '/messages/' + encodeURIComponent(c.with || '')
                      const title = isGroup ? c.title || 'Группа' : c.with || 'Диалог'
                      const mine = isGroup
                        ? Boolean(c.lastFrom && c.lastFrom.toLowerCase() === meLower)
                        : Boolean(c.lastFromMe)
                      const preview = c.last
                        ? (mine ? 'Вы: ' : isGroup && c.lastFrom ? c.lastFrom + ': ' : '') +
                          String(c.last).replace(/\s+/g, ' ')
                        : ''

                      return (
                        <Link
                          key={c.key}
                          to={to}
                          className={'ml-msg-row' + (c.unread && !c.muted ? ' unread' : '')}
                        >
                          {!isGroup && (
                            <span className="ml-avatar-wrap">
                              <img
                                className="ml-head-avatar"
                                src={headUrl(c.with || '')}
                                alt={title}
                                width={28}
                                height={28}
                              />
                              {(c.game || c.site) && (
                                <span className={'ml-presence-dot' + (c.game ? ' game' : ' site')} />
                              )}
                            </span>
                          )}
                          <span className="ml-social-meta">
                            <span className="ml-social-name">{title}</span>
                            {preview && <span className="ml-social-sub">{preview}</span>}
                          </span>
                          {c.unread ? (
                            <span className="ml-nav-badge">{c.unread}</span>
                          ) : null}
                        </Link>
                      )
                    })}
                  </div>
                ) : (
                  <div className="ml-social-empty">
                    <span>{socialLoaded ? 'Диалогов пока нет.' : 'Загрузка…'}</span>
                    <Link to="/messages" className="btn sm">
                      Написать
                    </Link>
                  </div>
                )}
              </section>
            </>
          ) : siteUser ? (
            <section className="ml-social-card">
              <div className="ml-card-head">
                <span className="ml-section-title">Заявка на рассмотрении</span>
                <Link to="/apply" className="btn go sm">
                  Статус заявки
                </Link>
              </div>
              <div className="ml-social-empty">
                <span>После одобрения здесь появятся друзья онлайн, личные сообщения и чат клана.</span>
                <Link to="/chat" className="btn sm">
                  Чат
                </Link>
              </div>
            </section>
          ) : (
            <section className="ml-social-card">
              <div className="ml-card-head">
                <span className="ml-section-title ml-title-ic">
                  <MessageCircle size={15} />
                  <span>Друзья, сообщения и клан</span>
                </span>
              </div>
              <div className="ml-social-empty">
                <span>Войди в аккаунт MaybeLand, чтобы видеть друзей онлайн и общаться прямо из лаунчера.</span>
                <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                  <button type="button" className="btn go sm" onClick={onOpenSiteLogin}>
                    Войти
                  </button>
                  <Link to="/apply" className="btn sm">
                    Заявка
                  </Link>
                </div>
              </div>
            </section>
          )}

          {news.length > 0 && (
            <section className="ml-social-card">
              <div className="ml-card-head">
                <span className="ml-section-title">Новости</span>
                <Link to="/news" className="btn sm">
                  Все новости
                </Link>
              </div>
              <div className="ml-news-compact">
                {news.slice(0, 3).map((item) => (
                  <Link
                    key={item.id}
                    to={'/news/' + encodeURIComponent(item.id)}
                    className="ml-news-compact-row"
                  >
                    <span className="ml-news-compact-title">{item.title}</span>
                    <span className="ml-news-entry-date">
                      {new Date(
                        item.createdAt > 1e12 ? item.createdAt : item.createdAt * 1000
                      ).toLocaleDateString('ru-RU')}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="ml-rail">
          <section className="ml-rail-box">
            <div className="row between">
              <span className="ml-section-title ml-title-ic">
                <Users size={14} />
                <span>На сервере</span>
              </span>
              <span className="mono dim" style={{ fontSize: '0.8rem' }}>
                {status.onlineCount}
                {status.maxPlayers ? '/' + status.maxPlayers : ''}
              </span>
            </div>

            {status.onlinePlayers.length > 0 ? (
              <div className="ml-online-list">
                {status.onlinePlayers.map((p) => {
                  const isMe = p.nickname.toLowerCase() === meLower
                  return (
                    <div key={p.nickname} className="ml-online-row">
                      <Link
                        to={'/players/' + encodeURIComponent(p.nickname)}
                        className="ml-online-player"
                      >
                        <span className="row" style={{ gap: 8, minWidth: 0 }}>
                          <img
                            src={headUrl(p.nickname)}
                            alt={p.nickname}
                            width={20}
                            height={20}
                            loading="lazy"
                          />
                          <span className="ml-online-nick">{p.nickname}</span>
                        </span>
                        {p.dimensionId && (
                          <span className="mono dim" style={{ fontSize: '0.7rem', flexShrink: 0 }}>
                            {p.dimensionId.replace('minecraft:', '')}
                          </span>
                        )}
                      </Link>
                      {isApproved && !isMe && (
                        <button
                          type="button"
                          className="ml-icon-btn ml-online-msg-btn"
                          title={'Написать ' + p.nickname}
                          aria-label={'Написать ' + p.nickname}
                          onClick={() => navigate('/messages/' + encodeURIComponent(p.nickname))}
                        >
                          <MessageCircle size={13} />
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="dim" style={{ fontSize: '0.84rem' }}>
                {status.online ? 'Сейчас никого нет.' : 'Сервер недоступен.'}
              </div>
            )}

            <Link to="/map" className="btn sm" style={{ width: '100%', justifyContent: 'center' }}>
              <Globe size={14} />
              <span>Открыть карту мира</span>
            </Link>
          </section>
        </aside>
      </div>
    </div>
  )
}
