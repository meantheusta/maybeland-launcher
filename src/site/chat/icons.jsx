const PATHS = {
  reply: 'M6 2h2v2H7v1h5v1h1v5h-1v1H9v-2h2V7H7v1h1v2H6V9H5V8H4V7H3V6h1V5h1V4h1z',
  down: 'M7 2h2v7h2V8h2v2h-1v1h-1v1h-1v1H9v1H7v-1H6v-1H5v-1H4v-1H3V8h2v1h2z',
  hide: 'M3 3h2v2h2v2h2V5h2V3h2v2h-2v2H9v2h2v2h2v2h-2v-2H9v-2H7v2H5v2H3v-2h2V9h2V7H5V5H3z',
  show: 'M8 4l5 4-5 4-5-4zM7 7h2v2H7z',
  mute: 'M2 6h3l3-3v10L5 10H2zM10 5h2v1h1v4h-1v1h-2v-1h1V6h-1zM13 3h1v10h-1z',
  up: 'M7 14V7H5v1H3V6h1V5h1V4h1V3h1V2h2v1h1v1h1v1h1v1h1v2h-2V7H9v7z',
  back: 'M9 3h2v2h-1v1H9v1H8v2h1v1h1v1h1v2H9v-1H8v-1H7v-1H6V9H5V7h1V6h1V5h1V4h1z',
  dots: 'M3 7h2v2H3zM7 7h2v2H7zM11 7h2v2h-2z',
  hash: 'M5 2h2v3h2V2h2v3h2v2h-2v2h2v2h-2v3H9v-3H7v3H5v-3H3V9h2V7H3V5h2zM7 7v2h2V7z',
  mic: 'M6 1h4v8H6zM3 7h2v2h1v1h4V9h1V7h2v3h-1v1h-2v1H9v2h2v1H5v-1h2v-2H6v-1H4v-1H3z',
  block: 'M5 2h6v1h2v2h1v6h-1v2h-2v1H5v-1H3v-2H2V5h1V3h2zM5 4v1H4v6h1l6-6V4zM11 6l-5 5v1h5v-1h1V6z',
  unread: 'M6 5h4v1h1v4h-1v1H6v-1H5V6h1z',
  micOff: 'M6 1h4v8H6zM3 7h2v2h1v1h4V9h1V7h2v3h-1v1h-2v1H9v2h2v1H5v-1h2v-2H6v-1H4v-1H3zM1 1h2v1h1v1h1v1h1v1h1v1h1v1h1v1h1v1h1v1h1v1h1v1h1v1h1v2h-2v-1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-1H2V2H1z',
  phones: 'M5 2h6v1H5zM3 3h2v2H3zM11 3h2v2h-2zM2 5h2v4H2zM12 5h2v4h-2zM2 9h4v5H2zM10 9h4v5h-4z',
  phonesOff: 'M5 2h6v1H5zM3 3h2v2H3zM11 3h2v2h-2zM2 5h2v4H2zM12 5h2v4h-2zM2 9h4v5H2zM10 9h4v5h-4zM1 1h2v1h1v1h1v1h1v1h1v1h1v1h1v1h1v1h1v1h1v1h1v1h1v1h1v2h-2v-1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-1H2V2H1z',
  people: 'M5 2h3v1h1v3H8v1H5V6H4V3h1zM10 3h2v1h1v2h-1v1h-2zM2 13v-3l2-2h5l2 2v3zM12 9h1l2 2v2h-3z',
}

export function CIcon({ name, size = 17 }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="currentColor" shapeRendering="crispEdges" aria-hidden="true" style={{ flex: 'none' }}>
      <path d={PATHS[name] || PATHS.dots} />
    </svg>
  )
}
