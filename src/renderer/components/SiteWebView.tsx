import React, { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ExternalLink, RefreshCw, WifiOff } from 'lucide-react'

interface SiteWebViewProps {
  visible: boolean
  siteBaseUrl: string
  targetPath: string
  navNonce: number
  siteOnline: boolean
  reloadNonce: number
  onRetryOnline: () => void
  onPathChange?: (pathname: string) => void
}

interface ElectronWebViewElement extends HTMLElement {
  src: string
  getURL: () => string
  loadURL: (url: string) => Promise<void>
  reload: () => void
  goBack: () => void
  goForward: () => void
  canGoBack: () => boolean
  canGoForward: () => boolean
  executeJavaScript: (code: string) => Promise<unknown>
}

export const SiteWebView: React.FC<SiteWebViewProps> = ({
  visible,
  siteBaseUrl,
  targetPath,
  navNonce,
  siteOnline,
  reloadNonce,
  onRetryOnline,
  onPathChange,
}) => {
  const webviewRef = useRef<ElectronWebViewElement | null>(null)
  const [mounted, setMounted] = useState(false)
  const [ready, setReady] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [currentUrl, setCurrentUrl] = useState('')
  const [canBack, setCanBack] = useState(false)
  const [canForward, setCanForward] = useState(false)
  const base = siteBaseUrl.replace(/\/+$/, '')

  // Mount webview lazily on first visit to any site section, then NEVER unmount it
  // so active voice chat and page state stay alive when switching back to Play/Packs.
  useEffect(() => {
    if (visible && !mounted) {
      setMounted(true)
    }
  }, [visible, mounted])

  // Attach Electron webview lifecycle listeners
  useEffect(() => {
    if (!mounted) return
    const el = webviewRef.current
    if (!el) return

    const syncNavState = (url?: string) => {
      const nextUrl = url || el.getURL?.() || ''
      if (nextUrl) {
        setCurrentUrl(nextUrl)
        try {
          const parsed = new URL(nextUrl)
          if (onPathChange) onPathChange(parsed.pathname)
        } catch {
          // ignore
        }
      }
      try {
        setCanBack(el.canGoBack())
        setCanForward(el.canGoForward())
      } catch {
        // ignore before dom-ready
      }
    }

    const onDomReady = () => {
      setReady(true)
      setLoadFailed(false)
      syncNavState()
    }

    const onDidNavigate = (ev: Event & { url?: string }) => {
      setLoadFailed(false)
      syncNavState(ev.url)
    }

    const onDidFailLoad = (ev: Event & { errorCode?: number; isMainFrame?: boolean }) => {
      // -3 is ERR_ABORTED (normal during redirects/SPA transitions)
      if (ev.isMainFrame !== false && ev.errorCode !== -3) {
        setLoadFailed(true)
      }
    }

    el.addEventListener('dom-ready', onDomReady)
    el.addEventListener('did-navigate', onDidNavigate as EventListener)
    el.addEventListener('did-navigate-in-page', onDidNavigate as EventListener)
    el.addEventListener('did-fail-load', onDidFailLoad as EventListener)

    return () => {
      el.removeEventListener('dom-ready', onDomReady)
      el.removeEventListener('did-navigate', onDidNavigate as EventListener)
      el.removeEventListener('did-navigate-in-page', onDidNavigate as EventListener)
      el.removeEventListener('did-fail-load', onDidFailLoad as EventListener)
    }
  }, [mounted, onPathChange])

  // Navigate to requested route via SPA history pushState when already on maybe-land.ru
  // so an active voice call is never dropped!
  useEffect(() => {
    if (!mounted || !ready) return
    const el = webviewRef.current
    if (!el) return
    const cleanPath = targetPath.startsWith('/') ? targetPath : '/' + targetPath
    const fullUrl = base + cleanPath

    let current = ''
    try {
      current = el.getURL()
    } catch {
      return
    }

    try {
      const curUrl = new URL(current)
      const baseUrl = new URL(base)
      if (curUrl.origin === baseUrl.origin) {
        if (curUrl.pathname !== cleanPath) {
          void el.executeJavaScript(
            'window.history.pushState({}, "", ' +
              JSON.stringify(cleanPath) +
              '); window.dispatchEvent(new PopStateEvent("popstate"));'
          )
        }
        return
      }
    } catch {
      // fall back to full loadURL
    }

    void el.loadURL(fullUrl)
  }, [targetPath, navNonce, mounted, ready, base])

  // Reload webview when launcher login/logout synced the session cookie
  useEffect(() => {
    if (!mounted || !ready || reloadNonce === 0) return
    try {
      webviewRef.current?.reload()
    } catch {
      // ignore
    }
  }, [reloadNonce, mounted, ready])

  const showOffline = !siteOnline || loadFailed

  const handleRetry = () => {
    setLoadFailed(false)
    onRetryOnline()
    try {
      if (webviewRef.current) {
        const cleanPath = targetPath.startsWith('/') ? targetPath : '/' + targetPath
        void webviewRef.current.loadURL(base + cleanPath)
      }
    } catch {
      // ignore
    }
  }

  return (
    <div className={'webview-host' + (visible ? '' : ' hidden')}>
      <div className="webview-bar">
        <div className="webview-bar-left">
          <button
            className="btn sm"
            disabled={!canBack}
            onClick={() => webviewRef.current?.goBack()}
            title="Назад"
          >
            <ArrowLeft size={13} />
          </button>
          <button
            className="btn sm"
            disabled={!canForward}
            onClick={() => webviewRef.current?.goForward()}
            title="Вперёд"
          >
            <ArrowRight size={13} />
          </button>
          <button
            className="btn sm"
            onClick={() => {
              setLoadFailed(false)
              webviewRef.current?.reload()
            }}
            title="Обновить страницу"
          >
            <RefreshCw size={13} />
          </button>
          <span className="webview-url">{currentUrl || base + targetPath}</span>
        </div>

        <div className="webview-bar-right">
          <button
            className="btn sm"
            onClick={() => void window.maybeland.openExternal(currentUrl || base + targetPath)}
            title="Открыть в браузере"
          >
            <ExternalLink size={13} />
            <span>В браузере</span>
          </button>
        </div>
      </div>

      <div className="webview-frame-wrap">
        {mounted && (
          <webview
            ref={webviewRef}
            className="webview-el"
            src={base + (targetPath.startsWith('/') ? targetPath : '/' + targetPath)}
            partition="persist:maybeland"
            allowpopups={true}
          />
        )}

        {showOffline && (
          <div className="webview-offline">
            <div className="webview-offline-card">
              <WifiOff size={32} color="var(--dim)" />
              <h3>Нет подключения к сайту</h3>
              <p className="dim" style={{ margin: 0, fontSize: '0.86rem' }}>
                Вкладки «Играть», «Сборки» и «Настройки» продолжают работать автономно по локальному кэшу.
              </p>
              <button className="btn go sm" onClick={handleRetry}>
                <RefreshCw size={14} />
                <span>Повторить</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
