import { useRef } from 'react'
import { useApi, useLive, useTitle } from '../lib/state'
import { ErrorNote, Loading } from '../ui/kit'
import { ClaimPanel } from '../regions/ClaimPanel'

export function MapPage() {
  useTitle('Карта')
  const frame = useRef(null)
  const { data, error } = useApi('/map')
  const { online } = useLive()

  if (error) return <ErrorNote error={error} />
  if (!data) return <Loading />

  const live = online === true

  return (
    <div className="stack">
      <header className="pagehead">
        <h1>Карта</h1>
        <span className="row" style={{ gap: 8 }}>
          <span className={`dot ${live ? 'on' : online === false ? 'off' : 'wait'}`} />
          <span className="mono">{live ? 'в эфире' : online === false ? 'офлайн' : 'подключаемся'}</span>
          {live ? (
            <a className="btn sm" href={data.viewerUrl} target="_blank" rel="noreferrer">
              На весь экран
            </a>
          ) : null}
        </span>
      </header>

      {live ? (
        <div className="map-frame">
          <iframe ref={frame} title="Карта мира MaybeLand" src={data.viewerUrl} loading="lazy" allowFullScreen />
        </div>
      ) : (
        <div className="panel">
          <div className="state-word">
            <b>Офлайн</b>
            <span>Карта появится, когда сервер поднимется</span>
          </div>
        </div>
      )}

      {live ? <ClaimPanel viewerUrl={data.viewerUrl} frameRef={frame} /> : null}
    </div>
  )
}
