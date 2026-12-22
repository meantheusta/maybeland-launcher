import { Minus, X } from 'lucide-react'
import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import type {
  AuthMode,
  ConsoleLine,
  DeviceCodePrompt,
  LauncherSettings,
  LauncherState,
  ProgressEvent,
  UpdateState,
} from '../shared/types'
import { setVoiceSiteOrigin } from '../site/chat/voiceClient'
import { usePageHead } from '../site/lib/pageHead'
import { InitialData, onLive, useSession } from '../site/lib/state'
import { Loading } from '../site/ui/kit'

// Полные пользовательские страницы сайта (1:1 с maybe-land.ru, без админки)
import { AboutPage } from '../site/pages/About'
import { AlbumPage } from '../site/pages/Album'
import { ApplyPage } from '../site/pages/Apply'
import { ChatPage } from '../site/pages/Chat'
import { ClanCreatePage, ClanEditPage } from '../site/pages/ClanEdit'
import { ClanPage, ClansPage } from '../site/pages/Clans'
import { Inbox, VotesPage } from '../site/pages/Council'
import { DocPage } from '../site/pages/Doc'
import { FeaturesPage } from '../site/pages/Features'
import { ForumPage, ThreadPage } from '../site/pages/Forum'
import { HomePage as SiteHomePage } from '../site/pages/Home'
import { LoginPage } from '../site/pages/Login'
import { MapPage } from '../site/pages/Map'
import { MarketItemPage, MarketMinePage, MarketPage } from '../site/pages/Market'
import { MarketEditPage } from '../site/pages/MarketEdit'
import { MessagesPage } from '../site/pages/Messages'
import { ModsPage } from '../site/pages/Mods'
import { NewsEntryPage, NewsPage } from '../site/pages/News'
import { PlaceEditPage, PlacePage, PlacesPage } from '../site/pages/Places'
import { PlayerPage } from '../site/pages/Player'
import { PlayersPage } from '../site/pages/Players'
import { ProfilePage } from '../site/pages/Profile'
import { SecurityPage } from '../site/pages/Security'
import { TicketsPage } from '../site/pages/Tickets'

// Тяжёлые мастерские (Three.js, редакторы) грузим лениво
const ModelsPage = lazy(() => import('../site/pages/Models').then((m) => ({ default: m.ModelsPage })))
const StandsPage = lazy(() => import('../site/pages/Stands').then((m) => ({ default: m.StandsPage })))
const MapsPage = lazy(() => import('../site/pages/Maps').then((m) => ({ default: m.MapsPage })))
const SoundsPage = lazy(() => import('../site/pages/Sounds').then((m) => ({ default: m.SoundsPage })))
const RegionsPage = lazy(() => import('../site/pages/Regions').then((m) => ({ default: m.RegionsPage })))
const CorePage = lazy(() => import('../site/pages/Core').then((m) => ({ default: m.CorePage })))

// Нативные разделы лаунчера
import { MsLoginModal } from './components/LoginModal'
import { UpdateModal } from './components/UpdateModal'
import { Sidebar } from './components/Sidebar'
import { TitleBar } from './components/TitleBar'
import { ConsolePage } from './pages/ConsolePage'
import { LauncherLoginPage } from './pages/LauncherLoginPage'
import { PacksPage } from './pages/PacksPage'
import { PlayPage } from './pages/PlayPage'
import { SettingsPage } from './pages/SettingsPage'

function Gate({ level, children }: { level?: 'approved'; children: React.ReactNode }) {
  const { loading, user, isApproved } = useSession()
  const location = useLocation()
  if (loading) return <Loading />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (level === 'approved' && !isApproved) return <Navigate to="/apply" replace />
  return <>{children}</>
}

function ChatRoute() {
  const { loading, isApproved } = useSession()
  if (loading) return <Loading />
  return isApproved ? <MessagesPage /> : <ChatPage />
}

const Deferred: React.FC<{ label?: string; children: React.ReactNode }> = ({ label = 'Загрузка…', children }) => (
  <Suspense fallback={<Loading>{label}</Loading>}>{children}</Suspense>
)

function NotFound() {
  return (
    <div className="panel stack" style={{ alignItems: 'flex-start' }}>
      <h1 style={{ fontSize: '1.8rem' }}>Нет такой страницы</h1>
      <p className="dim">Возможно, адрес устарел или в нём опечатка.</p>
      <Link className="btn go" to="/play">
        К запуску игры
      </Link>
    </div>
  )
}

function LegacyThread() {
  const id = useLocation().pathname.split('/').pop() || ''
  return <Navigate to={'/forum/' + id} replace />
}

class RouteErrorBoundary extends React.Component<
  { resetKey: string; children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { resetKey: string; children: React.ReactNode }) {
    super(props)
    this.state = { error: null }
  }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null })
    }
  }
  render() {
    if (this.state.error) {
      return (
        <div className="panel" style={{ margin: 20, padding: 20 }}>
          <h2 style={{ marginTop: 0 }}>Ошибка при открытии раздела</h2>
          <p className="dim" style={{ marginBottom: 12 }}>
            {this.state.error.message || 'Неизвестная ошибка интерфейса'}
          </p>
          <button
            type="button"
            className="btn go sm"
            onClick={() => this.setState({ error: null })}
          >
            Попробовать снова
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
export const App: React.FC = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const session = useSession()
  usePageHead()

  const [state, setState] = useState<LauncherState | null>(null)
  const [progress, setProgress] = useState<ProgressEvent | null>(null)
  const [logs, setLogs] = useState<ConsoleLine[]>([])
  const [errorBanner, setErrorBanner] = useState<string | null>(null)
  const [msModal, setMsModal] = useState(false)
  const [msPrompt, setMsPrompt] = useState<DeviceCodePrompt | null>(null)
  const [msError, setMsError] = useState('')
  const [ssoBusy, setSsoBusy] = useState(false)
  const [ssoError, setSsoError] = useState<string | null>(null)
  const [updateState, setUpdateState] = useState<UpdateState | null>(null)
  const [updateModalOpen, setUpdateModalOpen] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [bannerDiagCopied, setBannerDiagCopied] = useState(false)
  const [runningStartedAt, setRunningStartedAt] = useState<number | null>(null)

  useEffect(() => {
    void window.maybeland.getState().then((s) => setState(s))
    void window.maybeland.getUpdateState().then((u) => setUpdateState(u))
    const offState = window.maybeland.onStateChanged((s) => setState(s))
    const offProg = window.maybeland.onProgress((ev) => {
      setProgress(ev.stage === 'idle' ? null : ev)
      if (ev.stage === 'error') setErrorBanner(ev.message)
      else if (ev.stage === 'running' || ev.stage === 'idle') setErrorBanner(null)
    })
    const offCon = window.maybeland.onConsole((line) => {
      setLogs((prev) => (prev.length > 1500 ? [...prev.slice(-1200), line] : [...prev, line]))
    })
    const offMs = window.maybeland.onMsAuthDone((res) => {
      if (res.ok) {
        setMsModal(false)
        setMsPrompt(null)
        setMsError('')
      } else {
        setMsError(res.error || 'Ошибка входа в Microsoft')
      }
    })
    const offUpd = window.maybeland.onUpdateStatus((u) => {
      setUpdateState((prev) => {
        if ((u.status === 'available' || u.status === 'downloaded') && prev?.status !== u.status) {
          setUpdateModalOpen(true)
        }
        return u
      })
    })
    const offNav = window.maybeland.onNavigate((route) => {
      if (route && route.startsWith('/')) navigate(route)
    })
    return () => {
      offState()
      offProg()
      offCon()
      offMs()
      offUpd()
      offNav()
    }
  }, [navigate])

  // Фиксируем время старта игры на уровне App, чтобы таймер не сбрасывался при переключении вкладок
  useEffect(() => {
    if (state?.runningPackId) {
      setRunningStartedAt((prev) => prev ?? Date.now())
    } else {
      setRunningStartedAt(null)
    }
  }, [state?.runningPackId])

  // Первый запуск открывает вкладку «Играть»
  useEffect(() => {
    if (location.pathname === '/index.html') {
      navigate('/play', { replace: true })
    }
  }, [location.pathname, navigate])

  // Перехват кликов по ссылкам на map.maybe-land.ru — открываем встроенную вкладку «Карта мира»
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const target = e.target as HTMLElement | null
      const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!anchor) return
      const href = anchor.getAttribute('href') || ''
      if (!/^https?:\/\//i.test(href)) return
      try {
        const u = new URL(href)
        if (u.hostname === 'map.maybe-land.ru') {
          e.preventDefault()
          e.stopPropagation()
          navigate('/map?target=' + encodeURIComponent(u.toString()))
        }
      } catch {}
    }
    document.addEventListener('click', onDocClick, true)
    return () => document.removeEventListener('click', onDocClick, true)
  }, [navigate])

  // Синхронизируем сайт-пользователя в main-процесс после входа/выхода через встроенный сайт
  useEffect(() => {
    if (!state || session.loading) return
    const sessNick = session.user?.nickname || null
    const mainNick = state.siteUser?.nickname || null
    if (sessNick !== mainNick) {
      void window.maybeland.refreshSite()
    }
  }, [session.loading, session.user?.nickname, state?.siteUser?.nickname])

  // Синхронизация темы и origin для WebSocket войса
  useEffect(() => {
    if (!state) return
    document.documentElement.setAttribute('data-theme', state.settings.theme)
    setVoiceSiteOrigin(state.settings.siteUrl)
  }, [state?.settings.theme, state?.settings.siteUrl])

  // Нативные уведомления ОС при входящих ЛС / групповых сообщениях, когда окно свёрнуто
  useEffect(() => {
    return onLive((event: string, data: any) => {
      if (event !== 'dm' && event !== 'group-message') return
      if (!document.hidden || typeof Notification === 'undefined' || Notification.permission !== 'granted') return
      const from = data?.from || data?.author || 'MaybeLand'
      if (session.user?.nickname && from.toLowerCase() === session.user.nickname.toLowerCase()) return
      const body = typeof data?.text === 'string' && data.text.trim() ? data.text.slice(0, 140) : 'Новое сообщение'
      const n = new Notification(from, { body, icon: '/icon.png' })
      n.onclick = () => {
        window.focus()
        navigate(event === 'dm' ? '/messages/' + encodeURIComponent(from) : '/messages')
      }
    })
  }, [navigate, session.user?.nickname])

  const saveSettings = useCallback((patch: Partial<LauncherSettings>) => {
    void window.maybeland.saveSettings(patch).then((next) => {
      setState((prev) => (prev ? { ...prev, settings: next } : prev))
    })
  }, [])

  const openMsLogin = useCallback(async () => {
    setMsError('')
    setMsPrompt(null)
    setMsModal(true)
    const res = await window.maybeland.msStartDeviceCode()
    if (res.ok && res.prompt) setMsPrompt(res.prompt)
    else setMsError(res.error || 'Не удалось начать вход через Microsoft')
  }, [])

  const closeMsLogin = useCallback(() => {
    void window.maybeland.msCancelDeviceCode()
    setMsModal(false)
    setMsPrompt(null)
    setMsError('')
  }, [])

  const handleLaunch = useCallback(async (packId: string) => {
    setErrorBanner(null)
    const res = await window.maybeland.gameLaunch(packId)
    if (!res.ok && res.error) setErrorBanner(res.error)
  }, [])

  const handleInstallPack = useCallback(async (packId: string) => {
    setErrorBanner(null)
    const res = await window.maybeland.packInstall(packId)
    if (!res.ok && res.error) setErrorBanner(res.error)
  }, [])

  const handleUpdateAndLaunch = useCallback(async (packId: string) => {
    setErrorBanner(null)
    const inst = await window.maybeland.packInstall(packId)
    if (!inst.ok) {
      if (inst.error) setErrorBanner(inst.error)
      return
    }
    const res = await window.maybeland.gameLaunch(packId)
    if (!res.ok && res.error) setErrorBanner(res.error)
  }, [])

  const handleCopyDiagnostics = useCallback(async (): Promise<boolean> => {
    try {
      const report = await window.maybeland.buildDiagnostics(logs)
      await navigator.clipboard.writeText(report)
      return true
    } catch {
      return false
    }
  }, [logs])

  const handleBrowserSso = useCallback(async (): Promise<boolean> => {
    setSsoBusy(true)
    setSsoError(null)
    try {
      const res = await window.maybeland.siteBrowserSso()
      if (res.ok) {
        if (res.state) setState(res.state)
        await session.refresh()
        return true
      }
      if (!res.cancelled && res.error) setSsoError(res.error)
      return false
    } catch (err) {
      setSsoError(err instanceof Error ? err.message : 'Не удалось войти через сайт')
      return false
    } finally {
      setSsoBusy(false)
    }
  }, [session])

  const handleCancelBrowserSso = useCallback(() => {
    void window.maybeland.siteCancelBrowserSso()
    setSsoBusy(false)
  }, [])

  const handleSiteLogout = useCallback(async () => {
    await window.maybeland.siteLogout()
    await session.refresh()
  }, [session])

  const handleRefreshAll = useCallback(async () => {
    setRefreshing(true)
    try {
      await Promise.all([window.maybeland.refreshSite(), session.refresh()])
    } finally {
      window.setTimeout(() => setRefreshing(false), 350)
    }
  }, [session])

  // Горячие клавиши: F5 — обновить данные сервера
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F5') {
        e.preventDefault()
        void handleRefreshAll()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [handleRefreshAll])

  if (!state) {
    const splashVersion = updateState?.currentVersion || '1.3.3'
    return (
      <div className="ml-splash" role="status" aria-live="polite">
        <header className="ml-splash-bar-top">
          <span className="ml-splash-ver mono">v{splashVersion}</span>
          <div className="ml-win-controls ml-no-drag">
            <button
              type="button"
              className="ml-win-btn"
              onClick={() => void window.maybeland?.windowMinimize?.()}
              aria-label="Свернуть"
              title="Свернуть"
            >
              <Minus size={14} />
            </button>
            <button
              type="button"
              className="ml-win-btn close"
              onClick={() => void window.maybeland?.windowClose?.()}
              aria-label="Закрыть"
              title="Закрыть"
            >
              <X size={14} />
            </button>
          </div>
        </header>
        <div className="ml-splash-glow" aria-hidden="true" />
        <div className="ml-splash-card">
          <div className="ml-splash-mark">
            <img src="/logo.svg" alt="MaybeLand" />
          </div>
          <div className="ml-splash-brand">
            Maybe<span>Land</span>
          </div>
          <div className="ml-splash-sub">Подготовка лаунчера…</div>
          <div className="ml-splash-bar" aria-hidden="true">
            <div className="ml-splash-bar-fill" />
          </div>
        </div>
      </div>
    )
  }

  const isWideRoute =
    location.pathname.startsWith('/messages') ||
    location.pathname.startsWith('/map') ||
    location.pathname === '/chat' ||
    location.pathname === '/console'

  return (
    <InitialData.Provider value={null}>
      <div className="ml-shell">
        <TitleBar
          theme={state.settings.theme}
          status={state.status}
          onToggleTheme={() =>
            saveSettings({ theme: state.settings.theme === 'dark' ? 'light' : 'dark' })
          }
          refreshing={refreshing}
          onRefresh={() => void handleRefreshAll()}
        />

        <div className="ml-body">
          <Sidebar
            state={state}
            ssoBusy={ssoBusy}
            onBrowserSso={() => void handleBrowserSso()}
            onSiteLogout={() => void handleSiteLogout()}
            updateState={updateState}
            onOpenUpdateModal={() => setUpdateModalOpen(true)}
          />

          <main className={'ml-main' + (isWideRoute ? ' flush' : '')}>
            {errorBanner &&
              !(location.pathname === '/play' && state.lastCrash && state.lastCrash.summary === errorBanner) && (
              <div className="ml-error-banner" role="alert">
                <span className="ml-error-banner-text">{errorBanner}</span>
                <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => {
                      void handleCopyDiagnostics().then((ok) => {
                        if (ok) {
                          setBannerDiagCopied(true)
                          window.setTimeout(() => setBannerDiagCopied(false), 1600)
                        }
                      })
                    }}
                  >
                    {bannerDiagCopied ? 'Скопировано' : 'Диагностика'}
                  </button>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => navigate('/console')}
                  >
                    Консоль
                  </button>
                  <button
                    type="button"
                    className="btn sm quiet"
                    onClick={() => setErrorBanner(null)}
                  >
                    Скрыть
                  </button>
                </div>
              </div>
            )}

            <div className={'ml-site-wrap' + (isWideRoute ? ' wide' : '')}>
              <RouteErrorBoundary resetKey={location.pathname}><Routes>
                {/* Нативные разделы лаунчера */}
                <Route
                  path="play"
                  element={
                    <PlayPage
                      state={state}
                      progress={progress}
                      runningStartedAt={runningStartedAt}
                      ssoBusy={ssoBusy}
                      onSelectPack={(selectedPackId) => saveSettings({ selectedPackId })}
                      onLaunch={(packId) => void handleLaunch(packId)}
                      onUpdateAndLaunch={(packId) => void handleUpdateAndLaunch(packId)}
                      onKill={() => void window.maybeland.gameKill()}
                      onOpenConsole={() => navigate('/console')}
                      onBrowserSso={() => void handleBrowserSso()}
                      onCancelBrowserSso={handleCancelBrowserSso}
                      onCopyDiagnostics={handleCopyDiagnostics}
                      onDismissCrash={() => {
                        setErrorBanner(null)
                        void window.maybeland.clearLastCrash()
                      }}
                    />
                  }
                />
                <Route
                  path="packs"
                  element={
                    <PacksPage
                      state={state}
                      progress={progress}
                      onSelectPack={(selectedPackId) => saveSettings({ selectedPackId })}
                      onInstallPack={(packId) => void handleInstallPack(packId)}
                      onDeletePack={(packId) => void window.maybeland.packDelete(packId)}
                    />
                  }
                />
                <Route
                  path="console"
                  element={
                    <ConsolePage
                      lines={logs}
                      running={state.runningPackId !== null}
                      onClear={() => setLogs([])}
                      onKill={() => void window.maybeland.gameKill()}
                      onCopyDiagnostics={handleCopyDiagnostics}
                    />
                  }
                />
                <Route
                  path="settings"
                  element={
                    <SettingsPage
                      state={state}
                      updateState={updateState}
                      onSaveSettings={saveSettings}
                      onOpenMsLogin={() => void openMsLogin()}
                      onMsLogout={() => void window.maybeland.msLogout()}
                      onOpenConsole={() => navigate('/console')}
                      onCopyDiagnostics={handleCopyDiagnostics}
                      onCheckUpdates={() => void window.maybeland.checkUpdates().then((u) => setUpdateState(u))}
                      onOpenUpdateModal={() => setUpdateModalOpen(true)}
                    />
                  }
                />

                {/* Полный 1:1 функционал пользовательских страниц сайта */}
                <Route index element={<Navigate to="/play" replace />} />
                <Route path="home" element={<SiteHomePage />} />

                {/* Проект */}
                <Route path="about" element={<AboutPage />} />
                <Route path="about/features" element={<FeaturesPage />} />
                <Route path="about/guide" element={<Navigate to="/about/features" replace />} />
                <Route path="inbox" element={<Gate level="approved"><Inbox /></Gate>} />
                <Route path="votes" element={<VotesPage />} />
                <Route path="votes/:id" element={<VotesPage />} />
                <Route path="news" element={<NewsPage />} />
                <Route path="news/:id" element={<NewsEntryPage />} />
                <Route path="about/rules" element={<DocPage slug="rules" />} />
                <Route path="about/faq" element={<DocPage slug="faq" />} />
                <Route path="about/mods" element={<ModsPage />} />
                <Route path="about/gallery" element={<AlbumPage />} />
                <Route path="core" element={<Deferred><CorePage /></Deferred>} />

                {/* Сообщество */}
                <Route path="forum" element={<ForumPage />} />
                <Route path="forum/:id" element={<ThreadPage />} />
                <Route path="chat" element={<ChatRoute />} />
                <Route path="clans" element={<ClansPage />} />
                <Route path="clans/new" element={<Gate level="approved"><ClanCreatePage /></Gate>} />
                <Route path="clans/:id" element={<ClanPage />} />
                <Route path="clans/:id/edit" element={<Gate level="approved"><ClanEditPage /></Gate>} />
                <Route path="places" element={<PlacesPage />} />
                <Route path="places/new" element={<Gate level="approved"><PlaceEditPage /></Gate>} />
                <Route path="places/:id" element={<PlacePage />} />
                <Route path="places/:id/edit" element={<Gate level="approved"><PlaceEditPage /></Gate>} />
                <Route path="players" element={<PlayersPage />} />
                <Route path="players/:nickname" element={<PlayerPage />} />
                <Route path="market" element={<MarketPage />} />
                <Route path="market/new" element={<Gate level="approved"><MarketEditPage /></Gate>} />
                <Route path="market/mine" element={<Gate level="approved"><MarketMinePage /></Gate>} />
                <Route path="market/:id" element={<MarketItemPage />} />
                <Route path="market/:id/edit" element={<Gate level="approved"><MarketEditPage /></Gate>} />

                {/* Вход, заявка, профиль, безопасность */}
                <Route
                  path="login"
                  element={
                    <LauncherLoginPage
                      ssoBusy={ssoBusy}
                      ssoError={ssoError}
                      onBrowserSso={handleBrowserSso}
                      onCancelBrowserSso={handleCancelBrowserSso}
                      onPasswordLogin={async (nickname, password) => {
                        const res = await window.maybeland.siteLogin(nickname, password)
                        if (res.ok) {
                          setState(res.state)
                          await session.refresh()
                          return { ok: true }
                        }
                        return res
                      }}
                      onVerify2fa={async (ticket, code) => {
                        const res = await window.maybeland.siteVerify2fa(ticket, code)
                        if (res.ok && res.state) {
                          setState(res.state)
                          await session.refresh()
                        }
                        return res
                      }}
                    />
                  }
                />
                <Route path="apply" element={<ApplyPage />} />
                <Route path="profile" element={<Gate level="approved"><ProfilePage /></Gate>} />
                <Route path="security" element={<Gate><SecurityPage /></Gate>} />

                {/* Карта мира */}
                <Route path="map" element={<MapPage />} />

                {/* Мастерская */}
                <Route path="maps" element={<Gate level="approved"><Deferred label="Собираю движок…"><MapsPage /></Deferred></Gate>} />
                <Route path="sounds" element={<Gate level="approved"><Deferred label="Загружаю звуки…"><SoundsPage /></Deferred></Gate>} />
                <Route path="models" element={<Gate level="approved"><Deferred label="Собираю движок…"><ModelsPage /></Deferred></Gate>} />
                <Route path="stands" element={<Gate level="approved"><Deferred label="Собираю движок…"><StandsPage /></Deferred></Gate>} />
                <Route path="regions" element={<Gate level="approved"><Deferred><RegionsPage /></Deferred></Gate>} />

                {/* Личные сообщения, группы, войс, тикеты */}
                <Route path="messages" element={<Gate level="approved"><MessagesPage /></Gate>} />
                <Route path="messages/friends" element={<Gate level="approved"><MessagesPage /></Gate>} />
                <Route path="messages/clan" element={<Gate level="approved"><MessagesPage /></Gate>} />
                <Route path="messages/search" element={<Gate level="approved"><MessagesPage /></Gate>} />
                <Route path="messages/report/:reportId" element={<Gate level="approved"><MessagesPage /></Gate>} />
                <Route path="messages/:nickname" element={<Gate level="approved"><MessagesPage /></Gate>} />
                <Route path="messages/c/:groupId" element={<Gate level="approved"><MessagesPage /></Gate>} />
                <Route path="messages/voice/:channelId" element={<Gate level="approved"><MessagesPage /></Gate>} />
                <Route path="tickets" element={<Gate level="approved"><TicketsPage /></Gate>} />
                <Route path="tickets/:id" element={<Gate level="approved"><TicketsPage /></Gate>} />

                {/* Старые алиасы */}
                <Route path="mods" element={<Navigate to="/about/mods" replace />} />
                <Route path="rules" element={<Navigate to="/about/rules" replace />} />
                <Route path="guide" element={<Navigate to="/about/features" replace />} />
                <Route path="features" element={<Navigate to="/about/features" replace />} />
                <Route path="faq" element={<Navigate to="/about/faq" replace />} />
                <Route path="gallery" element={<Navigate to="/about/gallery" replace />} />
                <Route path="discussions" element={<Navigate to="/forum" replace />} />
                <Route path="discussions/:id" element={<LegacyThread />} />

                <Route path="*" element={<NotFound />} />
              </Routes></RouteErrorBoundary>
            </div>
          </main>
        </div>

        {msModal && (
          <MsLoginModal
            prompt={msPrompt}
            error={msError}
            onClose={closeMsLogin}
          />
        )}

        {updateModalOpen &&
          updateState &&
          (updateState.status === 'available' ||
            updateState.status === 'downloading' ||
            updateState.status === 'downloaded' ||
            updateState.status === 'error') && (
            <UpdateModal
              updateState={updateState}
              onDownload={() => void window.maybeland.downloadUpdate().then((u) => setUpdateState(u))}
              onInstall={() => void window.maybeland.installUpdate()}
              onRetry={() => {
                const req = updateState.version
                  ? window.maybeland.downloadUpdate()
                  : window.maybeland.checkUpdates()
                void req.then((u) => setUpdateState(u))
              }}
              onClose={() => setUpdateModalOpen(false)}
            />
          )}
      </div>
    </InitialData.Provider>
  )
}
