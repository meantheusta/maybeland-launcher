import React, { useEffect, useState } from 'react'
import { api } from '../lib/api'

export const MapPage: React.FC = () => {
  const [mapUrl, setMapUrl] = useState('https://map.maybe-land.ru/')

  useEffect(() => {
    let active = true
    api
      .get<{ viewerUrl?: string }>('/map')
      .then((res) => {
        if (active && res?.viewerUrl && /^https:\/\//i.test(res.viewerUrl)) {
          setMapUrl(res.viewerUrl)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="map-page">
      <iframe
        src={mapUrl}
        title="Карта мира MaybeLand"
        className="map-frame"
        allow="fullscreen"
        allowFullScreen
      />
    </div>
  )
}
