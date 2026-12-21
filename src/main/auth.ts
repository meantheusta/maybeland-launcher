import { MicrosoftAuthenticator, MojangClient, getOfflineUUID } from '@xmcl/user'
import type { DeviceCodePrompt, MicrosoftAccount } from '../shared/types'

// Standard public Minecraft / Xbox Live OAuth client ID used by open-source launchers for Device Code flow
const MS_CLIENT_ID = process.env.MAYBELAND_MS_CLIENT_ID || 'c36a9fb6-4f2a-41ff-90bd-ae7cc92031eb'
const MS_SCOPE = 'XboxLive.signin offline_access'
const MS_DEVICE_URL = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode'
const MS_TOKEN_URL = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/token'

export function resolveOfflineNickname(
  offlineNickname: string,
  siteUserNickname?: string | null
): string {
  const locked = typeof siteUserNickname === 'string' ? siteUserNickname.trim() : ''
  if (locked) return locked.slice(0, 16)
  const custom = typeof offlineNickname === 'string' ? offlineNickname.trim() : ''
  return (custom || 'Player').slice(0, 16)
}

export function resolveInternalNavigationRoute(url: string): string | null {
  try {
    const u = new URL(url)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    if (u.hostname === 'map.maybe-land.ru') {
      return '/map?target=' + encodeURIComponent(u.toString())
    }
    if (
      (u.hostname === 'maybe-land.ru' || u.hostname === 'www.maybe-land.ru') &&
      !u.pathname.startsWith('/uploads/') &&
      !u.pathname.startsWith('/api/')
    ) {
      return u.pathname + u.search + u.hash
    }
  } catch {}
  return null
}

export function createOfflineProfile(nickname: string): { id: string; name: string; accessToken: string } {
  const clean = nickname.trim().slice(0, 16) || 'Player'
  const uuid = getOfflineUUID(clean)
  return {
    id: uuid,
    name: clean,
    accessToken: '0',
  }
}

interface DeviceCodeResponse {
  device_code: string
  user_code: string
  verification_uri: string
  expires_in: number
  interval?: number
  message?: string
}

interface TokenResponse {
  access_token?: string
  refresh_token?: string
  expires_in?: number
  error?: string
  error_description?: string
}

export async function startMicrosoftDeviceCode(): Promise<{
  prompt: DeviceCodePrompt
  deviceCode: string
}> {
  const body = new URLSearchParams({
    client_id: MS_CLIENT_ID,
    scope: MS_SCOPE,
  })
  const res = await fetch(MS_DEVICE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  })
  if (!res.ok) {
    throw new Error('Не удалось запросить код входа Microsoft (' + res.status + ')')
  }
  const data = (await res.json()) as DeviceCodeResponse
  return {
    deviceCode: data.device_code,
    prompt: {
      userCode: data.user_code,
      verificationUri: data.verification_uri,
      expiresIn: data.expires_in,
      interval: data.interval || 5,
      message: data.message || 'Откройте страницу и введите код.',
    },
  }
}

async function exchangeOAuthForMinecraft(
  oauthAccessToken: string,
  refreshToken: string
): Promise<MicrosoftAccount> {
  const msAuth = new MicrosoftAuthenticator()
  const { minecraftXstsResponse } = await msAuth.acquireXBoxToken(oauthAccessToken)
  const uhs = minecraftXstsResponse.DisplayClaims.xui[0]?.uhs
  if (!uhs) throw new Error('Не удалось получить Xbox UHS')
  const mcAuth = await msAuth.loginMinecraftWithXBox(uhs, minecraftXstsResponse.Token)
  const mojang = new MojangClient()
  const profile = await mojang.getProfile(mcAuth.access_token)
  return {
    uuid: profile.id,
    name: profile.name,
    accessToken: mcAuth.access_token,
    refreshToken,
    expiresAt: Date.now() + (mcAuth.expires_in || 86400) * 1000 - 60_000,
  }
}

export async function pollMicrosoftDeviceCode(
  deviceCode: string,
  intervalSec: number,
  expiresInSec: number,
  signal?: AbortSignal
): Promise<MicrosoftAccount> {
  const deadline = Date.now() + expiresInSec * 1000
  let waitMs = Math.max(2000, intervalSec * 1000)

  while (Date.now() < deadline) {
    if (signal?.aborted) throw new Error('Авторизация отменена')
    await new Promise((r) => setTimeout(r, waitMs))
    if (signal?.aborted) throw new Error('Авторизация отменена')

    const body = new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      client_id: MS_CLIENT_ID,
      device_code: deviceCode,
    })
    const res = await fetch(MS_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal,
    })
    const data = (await res.json()) as TokenResponse
    if (data.access_token) {
      return exchangeOAuthForMinecraft(data.access_token, data.refresh_token || '')
    }
    if (data.error === 'authorization_pending') continue
    if (data.error === 'slow_down') {
      waitMs += 5000
      continue
    }
    throw new Error(data.error_description || data.error || 'Ошибка авторизации Microsoft')
  }
  throw new Error('Время действия кода истекло')
}

export async function refreshMicrosoftAccount(account: MicrosoftAccount): Promise<MicrosoftAccount> {
  if (!account.refreshToken) return account
  if (account.expiresAt > Date.now() + 120_000) return account
  const body = new URLSearchParams({
    client_id: MS_CLIENT_ID,
    grant_type: 'refresh_token',
    refresh_token: account.refreshToken,
    scope: MS_SCOPE,
  })
  const res = await fetch(MS_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  })
  const data = (await res.json()) as TokenResponse
  if (!res.ok || !data.access_token) {
    throw new Error('Сессия Microsoft истекла — войдите заново')
  }
  return exchangeOAuthForMinecraft(data.access_token, data.refresh_token || account.refreshToken)
}
