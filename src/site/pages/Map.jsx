import { useMemo, useRef } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { ExternalLink, Maximize2 } from 'lucide-react'
import { useApi, useLive, useSession, useTitle } from '../lib/state'
import { ErrorNote, Loading } from '../ui/kit'
import { ClaimPanel } from '../regions/ClaimPanel'

function sanitizeMapTarget(raw, fallbackUrl) {
  if (!raw || typeof raw !== 'string') return ''
  try {
    const u = new URL(raw)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return ''
    let allowedHost = 'map.maybe-land.ru'
    try {
      allowedHost = new URL(fallbackUrl).hostname
    } catch {}
    if (u.hostname !== 'map.maybe-land.ru' && u.hostname !== allowedHost) return ''
    return u.toString()
  } catch {
    return ''
  }
}

export function MapPage() {
  useTitle('Карта')
  const frame = useRef(null)
  const frameWrap = useRef(null)
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const { data, error } = useApi('/map')
  const { online } = useLive()
  const { isApproved } = useSession()

  const targetParam = searchParams.get('target') || ''
  const iframeSrc = useMemo(() => {
    if (!data?.viewerUrl) return ''
    return sanitizeMapTarget(targetParam, data.viewerUrl) || data.viewerUrl
  }, [targetParam, data?.viewerUrl])

  if (error) return <ErrorNote error={error} />
  if (!data) return <Loading />

  const live = online === true
  const hasTarget = Boolean(targetParam && iframeSrc !== data.viewerUrl)
  const dotClass = 'dot ' + (live ? 'on' : online === false ? 'off' : 'wait')

  const openFullscreen = () => {
    const el = frameWrap.current
    if (!el) return
    if (document.fullscreenElement) {
      void document.exitFullscreen()
    } else if (el.requestFullscreen) {
      void el.requestFullscreen()
    }
  }

  const openInBrowser = () => {
    if (window.maybeland?.openExternal) {
      void window.maybeland.openExternal(iframeSrc)
    } else {
      window.open(iframeSrc, '_blank', 'noopener,noreferrer')
    }
  }

  return (
    <div className="ml-map-page">
      <header className="ml-map-toolbar">
        <div className="ml-map-toolbar-left">
          <h1 className="ml-map-title">Карта мира</h1>
          <span className="ml-map-live">
            <span className={dotClass} />
            <span className="mono">{live ? 'в эфире' : online === false ? 'офлайн' : 'подключаемся'}</span>
          </span>
          {hasTarget && (
            <span className="badge info mono" title={iframeSrc}>
              Точка на карте
            </span>
          )}
        </div>
        {live && (
          <div className="ml-map-toolbar-actions">
            <button type="button" className="btn sm" onClick={openFullscreen}>
              <Maximize2 size={13} />
              <span>На весь экран</span>
            </button>
            <button type="button" className="btn sm" onClick={openInBrowser} title="Открыть в системном браузере">
              <ExternalLink size={13} />
              <span>В браузере</span>
            </button>
          </div>
        )}
      </header>

      {live ? (
        <div className="ml-map-stage" ref={frameWrap}>
          <iframe
            key={iframeSrc + '|' + location.key}
            ref={frame}
            title="Карта мира MaybeLand"
            src={iframeSrc}
            allowFullScreen
          />
        </div>
      ) : (
        <div className="panel" style={{ margin: 20 }}>
          <div className="state-word">
            <b>Офлайн</b>
            <span>Карта появится, когда сервер поднимется</span>
          </div>
        </div>
      )}

      {live && isApproved ? (
        <div className="ml-map-claims">
          <ClaimPanel viewerUrl={data.viewerUrl} frameRef={frame} />
        </div>
      ) : null}
    </div>
  )
}
