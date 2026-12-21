// Метка устройства и отпечаток браузера для заголовков API. Защищено от SSR и старых браузеров.
const KEY = 'ml_device'
let cached = null

function hash(str) {
  let h1 = 0xdeadbeef ^ str.length,
    h2 = 0x41c6ce57 ^ str.length
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')
}

const safe = (fn, fallback = '') => {
  try {
    const v = fn()
    return v == null ? fallback : v
  } catch {
    return fallback
  }
}

function storageId() {
  return safe(() => {
    let id = localStorage.getItem(KEY)
    if (!/^[a-z0-9-]{8,64}$/i.test(id || '')) {
      id = globalThis.crypto?.randomUUID?.() || hash(String(Math.random()) + Date.now()) + hash(String(Math.random()))
      localStorage.setItem(KEY, id)
    }
    return id
  })
}

function webgl() {
  return safe(() => {
    const gl = document.createElement('canvas').getContext('webgl')
    if (!gl) return ''
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    return [gl.getParameter(ext ? ext.UNMASKED_VENDOR_WEBGL : gl.VENDOR), gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)].join('/')
  })
}

function canvasHash() {
  return safe(() => {
    const c = document.createElement('canvas')
    c.width = 220
    c.height = 30
    const x = c.getContext('2d')
    if (!x) return ''
    x.textBaseline = 'top'
    x.font = '14px Arial'
    x.fillStyle = '#f60'
    x.fillRect(100, 1, 62, 20)
    x.fillStyle = '#069'
    x.fillText('MaybeLand ✓ Ёж 1.0', 2, 15)
    x.fillStyle = 'rgba(102,204,0,0.7)'
    x.fillText('MaybeLand ✓ Ёж 1.0', 4, 17)
    return hash(c.toDataURL())
  })
}

export function fingerprint() {
  const n = globalThis.navigator || {}
  const s = globalThis.screen || {}
  const parts = [
    n.userAgent,
    n.platform,
    [s.width, s.height, s.colorDepth, globalThis.devicePixelRatio].join('x'),
    safe(() => Intl.DateTimeFormat().resolvedOptions().timeZone),
    safe(() => (n.languages || [n.language]).join(',')),
    n.hardwareConcurrency,
    n.deviceMemory,
    webgl(),
    canvasHash(),
  ]
  return hash(parts.map((p) => String(p ?? '')).join('|'))
}

export function deviceHeaders() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return {}
  if (!cached) {
    const id = storageId()
    const fp = safe(fingerprint)
    cached = {}
    if (id) cached['X-ML-Device'] = id
    if (fp) cached['X-ML-FP'] = fp
  }
  return cached
}
