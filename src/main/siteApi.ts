import type {
  LauncherManifest,
  NewsItem,
  ServerStatus,
  SiteUser,
} from '../shared/types'

export type SiteLoginResult =
  | { ok: true; user: SiteUser; token: string }
  | { ok: false; twoFactor: true; ticket: string }
  | { ok: false; twoFactor?: false; error: string }

export class SiteApiClient {
  private baseUrl: string
  private sseAbort: AbortController | null = null
  private sseTimer: ReturnType<typeof setTimeout> | null = null

  constructor(baseUrl = 'https://maybe-land.ru') {
    this.baseUrl = baseUrl.replace(/\/+$/, '')
  }

  setBaseUrl(url: string): void {
    this.baseUrl = url.replace(/\/+$/, '')
  }

  getBaseUrl(): string {
    return this.baseUrl
  }

  private async request<T>(
    pathname: string,
    opts: { method?: string; token?: string; body?: unknown; launcher?: boolean; timeoutMs?: number } = {}
  ): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 12_000)
    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        'User-Agent': 'MaybeLand-Launcher/1.0',
      }
      if (opts.launcher) headers['X-Launcher'] = '1'
      if (opts.token) headers.Authorization = 'Bearer ' + opts.token
      if (opts.body !== undefined) headers['Content-Type'] = 'application/json'

      const res = await fetch(this.baseUrl + pathname, {
        method: opts.method || 'GET',
        headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        signal: controller.signal,
      })
      const raw = await res.text()
      let data: T | null = null
      try {
        data = raw ? (JSON.parse(raw) as T) : null
      } catch {
        data = null
      }
      if (!res.ok) {
        const errObj = data as { error?: string; message?: string } | null
        return {
          ok: false,
          status: res.status,
          data,
          error: errObj?.error || errObj?.message || 'Ошибка сервера (' + res.status + ')',
        }
      }
      return { ok: true, status: res.status, data }
    } catch (err) {
      return {
        ok: false,
        status: 0,
        data: null,
        error: err instanceof Error ? err.message : 'Нет связи с сервером',
      }
    } finally {
      clearTimeout(timer)
    }
  }

  async login(nickname: string, password: string): Promise<SiteLoginResult> {
    const res = await this.request<{ user?: SiteUser; token?: string; twoFactor?: boolean; ticket?: string }>(
      '/api/session',
      { method: 'POST', launcher: true, body: { nickname, password, launcher: true } }
    )
    if (!res.ok || !res.data) {
      return { ok: false, error: res.error || 'Не удалось войти' }
    }
    if (res.data.twoFactor && res.data.ticket) {
      return { ok: false, twoFactor: true, ticket: res.data.ticket }
    }
    if (res.data.user && res.data.token) {
      return { ok: true, user: res.data.user, token: res.data.token }
    }
    return { ok: false, error: 'Сервер не вернул токен сессии' }
  }

  async exchangeClientSsoCode(
    code: string
  ): Promise<{ ok: true; user: SiteUser; token: string } | { ok: false; error: string }> {
    const res = await this.request<{ ok?: boolean; user?: SiteUser; token?: string; error?: string }>(
      '/api/auth/client-sso/exchange',
      { method: 'POST', launcher: true, body: { code, client: 'launcher' } }
    )
    if (!res.ok || !res.data?.user || !res.data?.token) {
      return { ok: false, error: res.error || 'Не удалось обменять код авторизации' }
    }
    return { ok: true, user: res.data.user, token: res.data.token }
  }

  async verify2fa(ticket: string, code: string): Promise<SiteLoginResult> {
    const res = await this.request<{ user?: SiteUser; token?: string }>(
      '/api/session/2fa',
      { method: 'POST', launcher: true, body: { ticket, code, launcher: true } }
    )
    if (!res.ok || !res.data?.user || !res.data?.token) {
      return { ok: false, error: res.error || 'Неверный код 2FA' }
    }
    return { ok: true, user: res.data.user, token: res.data.token }
  }

  async logout(token: string): Promise<void> {
    if (!token) return
    await this.request('/api/session', { method: 'DELETE', token })
  }

  async getSession(token: string): Promise<{ online: boolean; user: SiteUser | null }> {
    const res = await this.request<{ user: SiteUser | null }>('/api/session', { token })
    if (res.status === 0) return { online: false, user: null }
    if (!res.ok || !res.data) return { online: true, user: null }
    let user = res.data.user
    if (user && token) {
      const home = await this.request<{ stats?: SiteUser['stats']; clan?: SiteUser['clan'] }>('/api/me/home', { token })
      if (home.ok && home.data) {
        user = {
          ...user,
          stats: user.stats || home.data.stats || null,
          clan: user.clan || home.data.clan || null,
        }
      }
    }
    return { online: true, user }
  }

  async getManifest(): Promise<LauncherManifest | null> {
    const res = await this.request<LauncherManifest>('/api/launcher/manifest')
    return res.ok ? res.data : null
  }

  async getStatus(): Promise<ServerStatus | null> {
    const res = await this.request<{
      overview?: {
        online?: boolean
        onlinePlayers?: ServerStatus['onlinePlayers']
        maxPlayers?: number
        tps?: number
      }
      serverAddress?: string
    }>('/api/status')
    if (!res.ok || !res.data) return null
    const ov = res.data.overview
    const players = Array.isArray(ov?.onlinePlayers) ? ov.onlinePlayers : []
    return {
      online: ov?.online !== false,
      onlinePlayers: players,
      onlineCount: players.length,
      maxPlayers: ov?.maxPlayers,
      tps: ov?.tps,
      serverAddress: res.data.serverAddress || 'maybe-land.ru',
    }
  }

  async getNews(): Promise<NewsItem[] | null> {
    const res = await this.request<{ news?: NewsItem[] }>('/api/news')
    if (!res.ok || !res.data) return null
    return Array.isArray(res.data.news) ? res.data.news : []
  }

  startLiveStream(onEvent: (event: string, data: unknown) => void): void {
    this.stopLiveStream()
    let backoff = 2000

    const connect = async () => {
      const controller = new AbortController()
      this.sseAbort = controller
      try {
        const res = await fetch(this.baseUrl + '/api/live', {
          headers: { Accept: 'text/event-stream', 'User-Agent': 'MaybeLand-Launcher/1.0' },
          signal: controller.signal,
        })
        if (!res.ok || !res.body) throw new Error('SSE status ' + res.status)
        backoff = 2000
        const reader = res.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        let currentEvent = 'message'

        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split(/\r?\n/)
          buffer = lines.pop() || ''
          for (const line of lines) {
            if (line.startsWith('event:')) {
              currentEvent = line.slice(6).trim()
            } else if (line.startsWith('data:')) {
              const raw = line.slice(5).trim()
              try {
                onEvent(currentEvent, JSON.parse(raw))
              } catch {
                onEvent(currentEvent, raw)
              }
              currentEvent = 'message'
            }
          }
        }
      } catch {
        // Reconnect below unless explicitly stopped
      }

      if (this.sseAbort === controller) {
        this.sseTimer = setTimeout(() => {
          backoff = Math.min(30_000, backoff * 1.5)
          void connect()
        }, backoff)
      }
    }

    void connect()
  }

  stopLiveStream(): void {
    if (this.sseTimer) {
      clearTimeout(this.sseTimer)
      this.sseTimer = null
    }
    if (this.sseAbort) {
      this.sseAbort.abort()
      this.sseAbort = null
    }
  }

  async requestPlayGrant(token: string): Promise<boolean> {
    if (!token) return false
    try {
      const res = await fetch(this.baseUrl + '/api/launcher/play-grant', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + token,
          'X-Launcher': '1',
        },
        signal: AbortSignal.timeout(4000),
      })
      return res.ok
    } catch {
      return false
    }
  }
}
