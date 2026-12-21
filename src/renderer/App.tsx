import React, { useCallback, useEffect, useState } from 'react'
import type {
  AuthMode,
  ConsoleLine,
  DeviceCodePrompt,
  LauncherSettings,
  LauncherState,
  ProgressEvent,
} from '../shared/types'
import { MsLoginModal, SiteLoginModal } from './components/LoginModal'
import { Sidebar, type NavTab } from './components/Sidebar'
import { TitleBar } from './components/TitleBar'
import { setSiteOriginForVoice } from './lib/api'
import { LiveProvider } from './lib/live'
import { ClansPage } from './pages/ClansPage'
import { ConsolePage } from './pages/ConsolePage'
import { ForumPage } from './pages/ForumPage'
import { HomePage } from './pages/HomePage'
import { MapPage } from './pages/MapPage'
import { MarketPage } from './pages/MarketPage'
import { MessagesPage } from './pages/MessagesPage'
import { NewsPage } from './pages/NewsPage'
import { PacksPage } from './pages/PacksPage'
import { PlayersPage } from './pages/PlayersPage'
import { ProfilePage } from './pages/ProfilePage'
import { RulesPage } from './pages/RulesPage'
import { SettingsPage } from './pages/SettingsPage'
import { TicketsPage } from './pages/TicketsPage'
import { VotesPage } from './pages/VotesPage'
import { VoiceProvider } from './voice/VoiceContext'

export const App: React.FC = () => {
  const [state, setState] = useState<LauncherState | null>(null)
  const [tab, setTab] = useState<NavTab>('home')
  const [targetDmNick, setTargetDmNick] = useState<string | null>(null)
  const [targetPlayerNick, setTargetPlayerNick] = useState<string | null>(null)
  const [targetClanId, setTargetClanId] = useState<string | null>(null)
  const [progress, setProgress] = useState<ProgressEvent | null>(null)
  const [logs, setLogs] = useState<ConsoleLine[]>([])
  const [errorBanner, setErrorBanner] = useState<string | null>(null)
  const [modal, setModal] = useState<'site' | 'ms' | null>(null)
  const [msPrompt, setMsPrompt] = useState<DeviceCodePrompt | null>(null)
  const [msError, setMsError] = useState<string>('')

  useEffect(() => {
    void window.maybeland.getState().then((s) => setState(s))
    const offState = window.maybeland.onStateChanged((s) => setState(s))
    const offProg = window.maybeland.onProgress((ev) => {
      setProgress(ev.stage === 'idle' ? null : ev)
      if (ev.stage === 'error') setErrorBanner(ev.message)
    })
    const offCon = window.maybeland.onConsole((line) => {
      setLogs((prev) => (prev.length > 1500 ? [...prev.slice(-1200), line] : [...prev, line]))
    })
    const offMs = window.maybeland.onMsAuthDone((res) => {
      if (res.ok) {
        setModal(null)
        setMsPrompt(null)
        setMsError('')
      } else {
        setMsError(res.error || 'Ошибка входа в Microsoft')
      }
    })
    return () => {
      offState()
      offProg()
      offCon()
      offMs()
    }
  }, [])

  useEffect(() => {
    if (!state) return
    document.documentElement.setAttribute('data-theme', state.settings.theme)
    setSiteOriginForVoice(state.settings.siteUrl)
  }, [state?.settings.theme, state?.settings.siteUrl])

  const saveSettings = useCallback((patch: Partial<LauncherSettings>) => {
    void window.maybeland.saveSettings(patch).then((next) => {
      setState((prev) => (prev ? { ...prev, settings: next } : prev))
    })
  }, [])

  const openMsLogin = useCallback(async () => {
    setMsError('')
    setMsPrompt(null)
    setModal('ms')
    const res = await window.maybeland.msStartDeviceCode()
    if (res.ok && res.prompt) {
      setMsPrompt(res.prompt)
    } else {
      setMsError(res.error || 'Не удалось начать вход через Microsoft')
    }
  }, [])

  const closeMsLogin = useCallback(() => {
    void window.maybeland.msCancelDeviceCode()
    setModal(null)
    setMsPrompt(null)
    setMsError('')
  }, [])

  const handleLaunch = useCallback(async (packId: string) => {
    setErrorBanner(null)
    const res = await window.maybeland.gameLaunch(packId)
    if (!res.ok && res.error) setErrorBanner(res.error)
  }, [])

  const handleInstall = useCallback(async (packId: string) => {
    setErrorBanner(null)
    const res = await window.maybeland.packInstall(packId)
    if (!res.ok && res.error) setErrorBanner(res.error)
  }, [])

  const handleDelete = useCallback(async (packId: string) => {
    try {
      await window.maybeland.packDelete(packId)
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err))
    }
  }, [])

  const handleSelectPack = useCallback(
    (packId: string) => {
      saveSettings({ selectedPackId: packId })
    },
    [saveSettings]
  )

  const openDm = useCallback((nickname: string) => {
    setTargetDmNick(nickname)
    setTab('messages')
  }, [])

  const openPlayer = useCallback((nickname: string) => {
    setTargetPlayerNick(nickname)
    setTab('players')
  }, [])

  const openClan = useCallback((clanId: string) => {
    setTargetClanId(clanId)
    setTab('clans')
  }, [])

  if (!state) {
    return (
      <div className="app-shell">
        <div className="titlebar">
          <div className="brand-mark">
            <img src="./logo.svg" alt="MaybeLand" />
            <span className="brand-title">
              Maybe<span className="brand-accent">Land</span>
            </span>
          </div>
        </div>
        <div style={{ display: 'grid', placeItems: 'center', color: 'var(--dim)' }}>Загрузка...</div>
      </div>
    )
  }

  const loggedIn = Boolean(state.siteUser)
  const approved = Boolean(state.siteUser?.approved)
  const userKey = state.siteUser?.nickname || 'guest'
  const isFullBleed = tab === 'messages' || tab === 'map'

  return (
    <LiveProvider userKey={userKey} enabled={state.siteOnline}>
      <VoiceProvider loggedIn={loggedIn} approved={approved}>
        <div className="app-shell">
          <TitleBar
            theme={state.settings.theme}
            status={state.status}
            siteOnline={state.siteOnline}
            onToggleTheme={() =>
              saveSettings({ theme: state.settings.theme === 'dark' ? 'light' : 'dark' })
            }
            onRefresh={() => void window.maybeland.refreshSite()}
          />

          <div className="workspace">
            <Sidebar
              tab={tab}
              state={state}
              onTab={(next) => {
                if (next !== 'players') setTargetPlayerNick(null)
                if (next !== 'clans') setTargetClanId(null)
                setTab(next)
              }}
              onAuthMode={(mode: AuthMode) => saveSettings({ authMode: mode })}
              onOfflineNick={(nick: string) => saveSettings({ offlineNickname: nick })}
              onOpenSiteLogin={() => setModal('site')}
              onSiteLogout={() => void window.maybeland.siteLogout()}
              onOpenMsLogin={() => void openMsLogin()}
              onMsLogout={() => void window.maybeland.msLogout()}
            />

            <main className="main-area">
              <div className={isFullBleed ? 'content full-bleed' : 'content'}>
                {errorBanner && !isFullBleed && (
                  <div
                    className="panel row between"
                    style={{ marginBottom: '14px', borderColor: 'var(--redstone)' }}
                  >
                    <span style={{ color: 'var(--redstone)', fontSize: '0.88rem' }}>{errorBanner}</span>
                    <button className="btn sm" onClick={() => setErrorBanner(null)}>
                      Скрыть
                    </button>
                  </div>
                )}

                {tab === 'home' && (
                  <HomePage
                    state={state}
                    progress={progress}
                    onLaunch={handleLaunch}
                    onKill={() => void window.maybeland.gameKill()}
                    onOpenPacks={() => setTab('packs')}
                    onOpenSiteLogin={() => setModal('site')}
                    onSelectPack={handleSelectPack}
                  />
                )}

                {tab === 'packs' && (
                  <PacksPage
                    state={state}
                    progress={progress}
                    onInstall={handleInstall}
                    onLaunch={handleLaunch}
                    onDelete={handleDelete}
                  />
                )}

                {tab === 'messages' && (
                  <MessagesPage
                    siteUser={state.siteUser}
                    initialDmNick={targetDmNick}
                    onConsumedInitialDm={() => setTargetDmNick(null)}
                    onOpenLogin={() => setModal('site')}
                    onOpenPlayer={openPlayer}
                  />
                )}

                {tab === 'map' && <MapPage />}

                {tab === 'votes' && (
                  <VotesPage
                    loggedIn={loggedIn}
                    onOpenLogin={() => setModal('site')}
                    onOpenPlayer={openPlayer}
                  />
                )}

                {tab === 'clans' && (
                  <ClansPage
                    initialClanId={targetClanId}
                    loggedIn={loggedIn}
                    onOpenLogin={() => setModal('site')}
                    onOpenPlayer={openPlayer}
                  />
                )}

                {tab === 'forum' && (
                  <ForumPage
                    loggedIn={loggedIn}
                    onOpenLogin={() => setModal('site')}
                    onOpenPlayer={openPlayer}
                  />
                )}

                {tab === 'market' && (
                  <MarketPage
                    loggedIn={loggedIn}
                    myNickname={state.siteUser?.nickname}
                    onOpenLogin={() => setModal('site')}
                    onOpenDm={openDm}
                    onOpenPlayer={openPlayer}
                  />
                )}

                {tab === 'news' && <NewsPage onOpenPlayer={openPlayer} />}

                {tab === 'players' && (
                  <PlayersPage
                    initialPlayer={targetPlayerNick}
                    myNickname={state.siteUser?.nickname}
                    loggedIn={loggedIn}
                    onOpenDm={openDm}
                    onOpenClan={openClan}
                    onOpenLogin={() => setModal('site')}
                  />
                )}

                {tab === 'tickets' && (
                  <TicketsPage loggedIn={loggedIn} onOpenLogin={() => setModal('site')} />
                )}

                {tab === 'rules' && <RulesPage />}

                {tab === 'profile' && (
                  <ProfilePage
                    siteUser={state.siteUser}
                    onLogout={() => void window.maybeland.siteLogout()}
                  />
                )}

                {tab === 'console' && (
                  <ConsolePage
                    lines={logs}
                    running={Boolean(state.runningPackId)}
                    onClear={() => setLogs([])}
                    onKill={() => void window.maybeland.gameKill()}
                  />
                )}

                {tab === 'settings' && (
                  <SettingsPage
                    state={state}
                    onSave={saveSettings}
                    onDetectJava={() => void window.maybeland.detectJava()}
                  />
                )}
              </div>
            </main>
          </div>

          {modal === 'site' && (
            <SiteLoginModal onClose={() => setModal(null)} onSuccess={() => setModal(null)} />
          )}
          {modal === 'ms' && (
            <MsLoginModal prompt={msPrompt} error={msError} onClose={closeMsLogin} />
          )}
        </div>
      </VoiceProvider>
    </LiveProvider>
  )
}
