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
import { Sidebar, type NativeTab, type NavTab } from './components/Sidebar'
import { SiteWebView } from './components/SiteWebView'
import { TitleBar } from './components/TitleBar'
import { ConsolePage } from './pages/ConsolePage'
import { HomePage } from './pages/HomePage'
import { PacksPage } from './pages/PacksPage'
import { SettingsPage } from './pages/SettingsPage'

export const App: React.FC = () => {
  const [state, setState] = useState<LauncherState | null>(null)
  const [tab, setTab] = useState<NavTab>('home')
  const [sitePath, setSitePath] = useState<string>('/messages')
  const [navNonce, setNavNonce] = useState<number>(0)
  const [reloadNonce, setReloadNonce] = useState<number>(0)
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
    const offCookie = window.maybeland.onCookieSynced(() => {
      setReloadNonce((n) => n + 1)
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
      offCookie()
      offMs()
    }
  }, [])

  useEffect(() => {
    if (!state) return
    document.documentElement.setAttribute('data-theme', state.settings.theme)
  }, [state?.settings.theme])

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
    if (!res.ok && res.error) {
      setErrorBanner(res.error)
    }
  }, [])

  const handleInstall = useCallback(async (packId: string) => {
    setErrorBanner(null)
    const res = await window.maybeland.packInstall(packId)
    if (!res.ok && res.error) {
      setErrorBanner(res.error)
    }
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

  const handleNativeTab = useCallback((next: NativeTab) => {
    setTab(next)
  }, [])

  const handleSiteRoute = useCallback((nextPath: string) => {
    setSitePath(nextPath)
    setNavNonce((n) => n + 1)
    setTab('site')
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

  return (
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
          sitePath={sitePath}
          state={state}
          onNativeTab={handleNativeTab}
          onSiteRoute={handleSiteRoute}
          onAuthMode={(mode: AuthMode) => saveSettings({ authMode: mode })}
          onOfflineNick={(nick: string) => saveSettings({ offlineNickname: nick })}
          onOpenSiteLogin={() => setModal('site')}
          onSiteLogout={() => void window.maybeland.siteLogout()}
          onOpenMsLogin={() => void openMsLogin()}
          onMsLogout={() => void window.maybeland.msLogout()}
        />

        <main className="main-area">
          <div className={'content' + (tab === 'site' ? ' hidden' : '')}>
            {errorBanner && (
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

          <SiteWebView
            visible={tab === 'site'}
            siteBaseUrl={state.settings.siteUrl}
            targetPath={sitePath}
            navNonce={navNonce}
            siteOnline={state.siteOnline}
            reloadNonce={reloadNonce}
            onRetryOnline={() => void window.maybeland.refreshSite()}
            onPathChange={(p) => setSitePath(p)}
          />
        </main>
      </div>

      {modal === 'site' && (
        <SiteLoginModal onClose={() => setModal(null)} onSuccess={() => setModal(null)} />
      )}
      {modal === 'ms' && (
        <MsLoginModal prompt={msPrompt} error={msError} onClose={closeMsLogin} />
      )}
    </div>
  )
}
