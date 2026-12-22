import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  Download,
  FolderOpen,
  Globe,
  Loader2,
  MessageCircle,
  Play,
  Shield,
  Square,
  Terminal,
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
  ssoBusy: boolean
  onSelectPack: (packId: string) => void
  onLaunch: (packId: string) => void
  onUpdateAndLaunch: (packId: string) => void
  onKill: () => void
  onOpenConsole: () => void
  onBrowserSso: () => void
  onCancelBrowserSso: () => void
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
  unread?: number
  muted?: boolean
}

function headUrl(nick: string): string {
  return '/heads/' + encodeURIComponent(nick || 'Steve') + '.png'
}

function formatElapsed(sec: number): string {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? pad(h) + ':' + pad(m) + ':' + pad(s) : pad(m) + ':' + pad(s)
}

function formatNewsDate(raw: number | string | undefined): string {
  if (raw === undefined || raw === null || raw === '') return ''
  const date = typeof raw === 'number' ? new Date(raw > 1e12 ? raw : raw * 1000) : new Date(raw)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('ru-RU')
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
  ssoBusy,
  onSelectPack,
  onLaunch,
  onUpdateAndLaunch,
  onKill,
  onOpenConsole,
  onBrowserSso,
  onCancelBrowserSso,
  onCopyDiagnostics,
  onDismissCrash,
}) => {
  const navigate = useNavigate()
  const session = useSession()
  const { settings, manifest, installed, status, news, runningPackId, lastCrash } = state
  const siteUser = session.user || state.siteUser
  const mcVersion = manifest?.mcVersion || '26.4'

  const [packMenuOpen, setPackMenuOpen] = useState(false)
  const [friends, setFriends] = useState<FriendItem[]>([])
  const [conversations, setConversations] = useState<ConversationItem[]>([])
  const [elapsed, setElapsed] = useState(0)
  const [diagCopied, setDiagCopied] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setPackMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  useEffect(() => {
    if (!runningStartedAt || !runningPackId) {
      setElapsed(0)
      return
    }
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - runningStartedAt) / 1000)))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [runningStartedAt, runningPackId])

  const loadSocial = useCallback(() => {
    if (!siteUser) {
      setFriends([])
      setConversations([])
      return
    }
    void api
      .get('/friends')
      .then((res: unknown) => {
        const obj = res as { friends?: FriendItem[] } | FriendItem[] | null
        const list = Array.isArray(obj) ? obj : Array.isArray(obj?.friends) ? obj.friends : []
        setFriends(list)
      })
      .catch(() => {})

    void api
      .get('/dm/conversations')
      .then((res: unknown) => {
        const obj = res as { conversations?: ConversationItem[] } | ConversationItem[] | null
        const list = Array.isArray(obj)
          ? obj
          : Array.isArray(obj?.conversations)
          ? obj.conversations
          : []
        setConversations(list)
      })
      .catch(() => {})
  }, [siteUser])

  useEffect(() => {
    loadSocial()
    const off = onLive(() => loadSocial())
    return () => off()
  }, [loadSocial])

  const packChoices = [
    ...(manifest?.packs || []).map((p) => ({
      id: p.id,
      title: p.title,
      loader: (p.files?.[0]?.loader || 'fabric').toUpperCase(),
      installed: Boolean(installed[p.id]),
    })),
    { id: 'fabric-26.4', title: 'Fabric ' + mcVersion + ' (чистый)', loader: 'FABRIC', installed: true },
    { id: 'vanilla-26.4', title: 'Ванилла ' + mcVersion, loader: 'VANILLA', installed: true },
  ]

  const currentPack =
    packChoices.find((p) => p.id === settings.selectedPackId) || packChoices[0]

  const selectedSitePack = manifest?.packs.find((p) => p.id === settings.selectedPackId)
  const selectedInstalled = installed[settings.selectedPackId]
  const isBuiltin = settings.selectedPackId === 'vanilla-26.4' || settings.selectedPackId === 'fabric-26.4'
  const needsInstall = !isBuiltin && !selectedInstalled
  const needsUpdate = Boolean(
    selectedSitePack?.files?.[0]?.sha256 &&
      selectedInstalled &&
      selectedInstalled.sha256 !== selectedSitePack.files[0].sha256
  )

  const isRunning = runningPackId !== null
  const isBusy =
    progress !== null &&
    progress.stage !== 'idle' &&
    progress.stage !== 'error' &&
    progress.stage !== 'running'

  const handlePrimaryClick = () => {
    if (isRunning) {
      onKill()
    } else if (needsUpdate) {
      onUpdateAndLaunch(settings.selectedPackId)
    } else {
      onLaunch(settings.selectedPackId)
    }
  }

  const ctaLabel = isRunning
    ? 'Стоп · ' + formatElapsed(elapsed)
    : isBusy
    ? 'Подготовка…'
    : needsUpdate
    ? 'Обновить и играть'
    : needsInstall
    ? 'Установить'
    : 'Играть'

  const onlineFriends = friends
    .filter((f) => f.game || f.site)
    .sort((a, b) => Number(Boolean(b.game)) - Number(Boolean(a.game)))

  const recentConvs = [...conversations]
    .sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0))
    .slice(0, 4)

  const activeStep = progress ? stepIndexFor(progress.stage) : -1

  return (
    <div className="ml-page">
      {/* Hero Launch Stage */}
      <section className="ml-hero">
        <div className="ml-hero-top">
          <div className="ml-hero-meta">
            <div className="ml-hero-pills">
              <span className={'ml-pill' + (status.online ? ' live' : '')}>
                <span className={'ml-dot' + (status.online ? ' on' : '')} />
                <span>
                  {status.online
                    ? 'Сервер онлайн · ' + status.onlineCount + (status.maxPlayers ? '/' + status.maxPlayers : '')
                    : 'Сервер оффлайн'}
                </span>
              </span>
              <span className="ml-pill ml-mono">MC {mcVersion}</span>
              {typeof status.tps === 'number' && status.online && (
                <span className="ml-pill ml-mono">{status.tps.toFixed(1)} TPS</span>
              )}
            </div>

            <div>
              <h1 className="ml-hero-title">{currentPack?.title || settings.selectedPackId}</h1>
              <div style={{ fontSize: 12.5, color: 'var(--ml-muted)', marginTop: 4 }} className="ml-mono">
                {needsInstall
                  ? 'Требуется установка сборки'
                  : needsUpdate
                  ? 'Доступно обновление сборки'
                  : 'Готова к запуску · ' + (settings.maxMemoryMb / 1024).toFixed(settings.maxMemoryMb % 1024 === 0 ? 0 : 1) + ' ГБ RAM' + (state.detectedJava ? ' · Java ' + state.detectedJava.major : '')}
              </div>
            </div>

            <div className="ml-pack-bar" ref={menuRef}>
              <button
                type="button"
                className="ml-pack-trigger"
                onClick={() => setPackMenuOpen((v) => !v)}
                aria-expanded={packMenuOpen}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {currentPack?.title || settings.selectedPackId}
                  </span>
                </span>
                <ChevronDown size={15} style={{ color: 'var(--ml-muted)', flexShrink: 0 }} />
              </button>

              <button
                type="button"
                className="ml-btn"
                style={{ width: 36, padding: 0 }}
                title="Открыть папку сборки"
                aria-label="Открыть папку сборки"
                onClick={() => void window.maybeland.packOpenFolder(settings.selectedPackId)}
              >
                <FolderOpen size={15} />
              </button>

              {packMenuOpen && (
                <div className="ml-pack-menu" role="listbox">
                  {packChoices.map((p) => {
                    const active = p.id === settings.selectedPackId
                    return (
                      <button
                        key={p.id}
                        type="button"
                        className={'ml-pack-option' + (active ? ' active' : '')}
                        onClick={() => {
                          onSelectPack(p.id)
                          setPackMenuOpen(false)
                        }}
                      >
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {p.title}
                        </span>
                        <span className="ml-mono" style={{ fontSize: 11, color: active ? 'var(--ml-accent)' : 'var(--ml-faint)' }}>
                          {active ? '✓' : p.loader}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            className={'ml-play-cta' + (isRunning ? ' running' : '')}
            disabled={isBusy}
            onClick={handlePrimaryClick}
          >
            {isRunning ? (
              <Square size={17} fill="currentColor" />
            ) : isBusy ? (
              <Loader2 size={18} className="ml-spin" />
            ) : needsInstall || needsUpdate ? (
              <Download size={18} />
            ) : (
              <Play size={18} fill="currentColor" />
            )}
            <span>{ctaLabel}</span>
          </button>
        </div>

        {isBusy && progress && (
          <div className="ml-pipeline">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5 }}>
              <span style={{ color: 'var(--ml-text)' }}>{progress.message}</span>
              {typeof progress.percent === 'number' && (
                <span className="ml-mono" style={{ color: 'var(--ml-accent)' }}>{progress.percent}%</span>
              )}
            </div>
            <div className="ml-prog-track">
              <div className="ml-prog-fill" style={{ width: Math.max(4, progress.percent ?? 100) + '%' }} />
            </div>
            <div className="ml-pipeline-steps">
              {PIPELINE_STEPS.map((step, i) => (
                <span
                  key={step.id}
                  className={
                    'ml-pipeline-step' +
                    (i < activeStep ? ' done' : i === activeStep ? ' active' : '')
                  }
                >
                  {i + 1}. {step.label}
                </span>
              ))}
            </div>
          </div>
        )}

        {lastCrash && !isRunning && (
          <div className="ml-crash-strip">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <AlertTriangle size={15} style={{ flexShrink: 0 }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {lastCrash.summary}
              </span>
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              <button type="button" className="ml-btn sm" onClick={onOpenConsole}>
                <Terminal size={13} />
                <span>Консоль</span>
              </button>
              <button
                type="button"
                className="ml-btn sm"
                onClick={() => {
                  void onCopyDiagnostics().then((ok) => {
                    if (ok) {
                      setDiagCopied(true)
                      setTimeout(() => setDiagCopied(false), 1800)
                    }
                  })
                }}
              >
                {diagCopied ? <Check size={13} /> : <Copy size={13} />}
                <span>{diagCopied ? 'Скопировано' : 'Отчёт'}</span>
              </button>
              <button type="button" className="ml-icon-btn" onClick={onDismissCrash} aria-label="Скрыть">
                <X size={14} />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 2-Column Live Workspace */}
      <div className="ml-workspace">
        <div className="ml-col-main">
          {siteUser ? (
            <>
              {/* Friends Online */}
              <section>
                <div className="ml-section-head">
                  <h2 className="ml-section-title">
                    <Users size={13} />
                    <span>Друзья онлайн</span>
                    {onlineFriends.length > 0 && (
                      <span className="ml-mono" style={{ color: 'var(--ml-accent)' }}>
                        {onlineFriends.length}
                      </span>
                    )}
                  </h2>
                  <Link to="/messages/friends" className="ml-section-link">
                    <span>Все друзья</span>
                    <ArrowUpRight size={13} />
                  </Link>
                </div>

                {onlineFriends.length > 0 ? (
                  <div className="ml-list">
                    {onlineFriends.slice(0, 5).map((f) => (
                      <div key={f.nickname} className="ml-list-row">
                        <img className="ml-avatar" src={headUrl(f.nickname)} alt={f.nickname} />
                        <div className="ml-row-body">
                          <div className="ml-row-title">{f.nickname}</div>
                          <div className="ml-row-sub" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <span className={'ml-dot' + (f.game ? ' on' : '')} />
                            <span>{f.game ? 'В игре' : 'На сайте'}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="ml-btn sm"
                          onClick={() => navigate('/messages/' + encodeURIComponent(f.nickname))}
                        >
                          <MessageCircle size={13} />
                          <span>Написать</span>
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: 13, color: 'var(--ml-faint)', padding: '6px 0' }}>
                    Сейчас никто из друзей не в сети.
                  </div>
                )}
              </section>

              {/* Recent Messages + Clan Shortcut */}
              <section>
                <div className="ml-section-head">
                  <h2 className="ml-section-title">
                    <MessageCircle size={13} />
                    <span>Сообщения</span>
                  </h2>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    {siteUser.clan?.name && (
                      <Link to="/clans" className="ml-section-link" style={{ color: 'var(--ml-accent)' }}>
                        <Shield size={13} />
                        <span>{siteUser.clan.name}</span>
                      </Link>
                    )}
                    <Link to="/messages" className="ml-section-link">
                      <span>Открыть чат</span>
                      <ArrowUpRight size={13} />
                    </Link>
                  </div>
                </div>

                {recentConvs.length > 0 ? (
                  <div className="ml-list">
                    {recentConvs.map((c) => {
                      const peer = c.with || c.title || 'Чат'
                      const to = c.kind === 'group' && c.id ? '/messages/g/' + c.id : '/messages/' + encodeURIComponent(peer)
                      return (
                        <div
                          key={c.key}
                          className="ml-list-row"
                          style={{ cursor: 'pointer' }}
                          onClick={() => navigate(to)}
                        >
                          <img className="ml-avatar" src={headUrl(peer)} alt={peer} />
                          <div className="ml-row-body">
                            <div className="ml-row-title">{peer}</div>
                            <div className="ml-row-sub">{c.last || 'Открыть переписку'}</div>
                          </div>
                          {c.unread && c.unread > 0 ? (
                            <span className="ml-nav-badge">{c.unread}</span>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div style={{ fontSize: 13, color: 'var(--ml-faint)', padding: '6px 0' }}>
                    Нет недавних диалогов.
                  </div>
                )}
              </section>
            </>
          ) : (
            <section className="ml-sso-banner">
              <h2>Войдите в аккаунт MaybeLand</h2>
              <p>
                Откроется maybe-land.ru — если вы уже авторизованы на сайте, лаунчер и клиентский мод войдут автоматически.
              </p>
              <div className="ml-sso-actions">
                {ssoBusy ? (
                  <>
                    <button type="button" className="ml-btn primary" disabled>
                      <Loader2 size={14} className="ml-spin" />
                      <span>Ждём подтверждение из браузера…</span>
                    </button>
                    <button type="button" className="ml-btn ghost" onClick={onCancelBrowserSso}>
                      Отмена
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" className="ml-btn primary" onClick={onBrowserSso}>
                      <Globe size={14} />
                      <span>Войти через сайт</span>
                    </button>
                    <Link to="/login" className="ml-section-link">
                      Войти по логину и паролю
                    </Link>
                  </>
                )}
              </div>
            </section>
          )}

          {/* Compact News */}
          {news.length > 0 && (
            <section>
              <div className="ml-section-head">
                <h2 className="ml-section-title">Новости</h2>
                <Link to="/news" className="ml-section-link">
                  <span>Все</span>
                  <ArrowUpRight size={13} />
                </Link>
              </div>
              <div className="ml-list">
                {news.slice(0, 3).map((item) => (
                  <div
                    key={item.id}
                    className="ml-list-row"
                    style={{ cursor: 'pointer' }}
                    onClick={() => navigate('/news/' + item.id)}
                  >
                    <div className="ml-row-body">
                      <div className="ml-row-title">{item.title}</div>
                    </div>
                    <span className="ml-mono" style={{ fontSize: 11.5, color: 'var(--ml-faint)', flexShrink: 0 }}>
                      {formatNewsDate(item.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right Side Column: Live Server Roster */}
        <aside className="ml-col-side">
          <div className="ml-section-head" style={{ marginBottom: 4 }}>
            <h2 className="ml-section-title">
              <span>На сервере</span>
              <span className="ml-mono" style={{ color: 'var(--ml-text)' }}>
                {status.onlineCount}
                {status.maxPlayers ? '/' + status.maxPlayers : ''}
              </span>
            </h2>
            <Link to="/map" className="ml-section-link" title="Интерактивная карта мира">
              <span>Карта</span>
              <ArrowUpRight size={13} />
            </Link>
          </div>

          {status.onlinePlayers.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {status.onlinePlayers.map((p) => (
                <div key={p.nickname} className="ml-roster-row">
                  <img className="ml-avatar sm" src={headUrl(p.nickname)} alt={p.nickname} />
                  <span style={{ fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {p.nickname}
                  </span>
                  {typeof p.ping === 'number' && (
                    <span className="ml-ping">{p.ping} мс</span>
                  )}
                  {siteUser && p.nickname.toLowerCase() !== siteUser.nickname.toLowerCase() && (
                    <button
                      type="button"
                      className="ml-icon-btn ml-roster-dm"
                      style={{ width: 24, height: 24 }}
                      title={'Написать ' + p.nickname}
                      onClick={() => navigate('/messages/' + encodeURIComponent(p.nickname))}
                    >
                      <MessageCircle size={13} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div style={{ fontSize: 13, color: 'var(--ml-faint)' }}>
              {status.online ? 'На сервере пока пусто.' : 'Нет связи с сервером.'}
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
