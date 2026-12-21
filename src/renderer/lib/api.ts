export class ApiError extends Error {
  status: number
  data: unknown
  constructor(message: string, status: number, data?: unknown) {
    super(message)
    this.status = status
    this.data = data
  }
}

let voiceBaseHost = 'maybe-land.ru'

export function setSiteOriginForVoice(siteUrl: string): void {
  try {
    const u = new URL(siteUrl || 'https://maybe-land.ru')
    voiceBaseHost = u.host
  } catch {
    voiceBaseHost = 'maybe-land.ru'
  }
}

export function getVoiceWsOrigin(): string {
  return 'wss://' + voiceBaseHost
}

async function request<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {}
  const init: RequestInit = { method, headers, credentials: 'same-origin' }
  if (body instanceof FormData) {
    init.body = body
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    init.body = JSON.stringify(body)
  }

  let response: Response
  try {
    response = await fetch('/api' + path, init)
  } catch {
    throw new ApiError('Нет связи с сервером MaybeLand. Проверьте интернет.', 0)
  }

  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const msg = (data && typeof data === 'object' && 'error' in data && String((data as any).error)) || ('Ошибка ' + response.status)
    throw new ApiError(msg, response.status, data)
  }
  return data as T
}

export const enc = encodeURIComponent

export const api = {
  get: <T = any>(path: string) => request<T>('GET', path),
  post: <T = any>(path: string, body: unknown = {}) => request<T>('POST', path, body),
  patch: <T = any>(path: string, body: unknown = {}) => request<T>('PATCH', path, body),
  put: <T = any>(path: string, body: unknown = {}) => request<T>('PUT', path, body),
  del: <T = any>(path: string, body?: unknown) => request<T>('DELETE', path, body),
  upload: async <T = any>(files: File[] | FileList) => {
    const form = new FormData()
    for (const file of Array.from(files)) form.append('files', file)
    return request<T>('POST', '/uploads', form)
  },
  enc,
}

export function headUrl(nickname: string): string {
  return '/heads/' + enc(nickname || 'Steve') + '.png'
}

export function mediaUrl(url?: string | null): string {
  if (!url) return ''
  if (/^https?:\/\//i.test(url)) return url
  if (url.startsWith('/')) return url
  return '/' + url
}

export function formatDate(ts?: number | string | null): string {
  if (!ts) return '—'
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function formatDateTime(ts?: number | string | null): string {
  if (!ts) return '—'
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('ru-RU', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatTime(ts?: number | string | null): string {
  if (!ts) return ''
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
}

export function formatPlayTime(seconds?: number | null): string {
  const s = Math.max(0, Math.floor(Number(seconds || 0)))
  const hours = Math.floor(s / 3600)
  const mins = Math.floor((s % 3600) / 60)
  if (hours >= 1) return hours + ' ч ' + mins + ' м'
  return mins + ' мин'
}
