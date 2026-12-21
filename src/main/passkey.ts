import fs from 'node:fs'
import { BrowserWindow, session } from 'electron'

const SESSION_COOKIE_NAME = 'ml_session'

export interface PasskeyLoginResult {
  ok: boolean
  token?: string
  cancelled?: boolean
  error?: string
}

export interface PasskeyRegisterResult {
  ok: boolean
  cancelled?: boolean
  error?: string
}

let activePasskeyWindow: BrowserWindow | null = null

function extractSessionToken(headers: Record<string, string[]> | undefined): string {
  if (!headers) return ''
  for (const [key, values] of Object.entries(headers)) {
    if (key.toLowerCase() !== 'set-cookie') continue
    for (const raw of values || []) {
      const m = raw.match(/(?:^|,\s*)ml_session=([^;]*)/i)
      if (!m) continue
      const cleared = /max-age=0/i.test(raw) || /expires=thu,\s*01\s*jan\s*1970/i.test(raw)
      if (cleared) continue
      const val = decodeURIComponent(m[1].trim())
      if (val) return val
    }
  }
  return ''
}

function isAllowedNavUrl(rawUrl: string, allowedHosts: Set<string>): boolean {
  try {
    const u = new URL(rawUrl)
    return (u.protocol === 'https:' || u.protocol === 'http:') && allowedHosts.has(u.hostname.toLowerCase())
  } catch {
    return false
  }
}

function pollAndExecute(
  win: BrowserWindow,
  script: string,
  maxAttempts = 30,
  intervalMs = 150
): void {
  let attempt = 0
  const tick = () => {
    if (win.isDestroyed()) return
    attempt += 1
    win.webContents
      .executeJavaScript(script, true)
      .then((done) => {
        if (!done && attempt < maxAttempts && !win.isDestroyed()) {
          setTimeout(tick, intervalMs)
        }
      })
      .catch(() => {
        if (attempt < maxAttempts && !win.isDestroyed()) {
          setTimeout(tick, intervalMs)
        }
      })
  }
  setTimeout(tick, 120)
}

export function openPasskeyLoginWindow(opts: {
  parent: BrowserWindow | null
  siteOrigin: string
  allowedHosts: Set<string>
  iconPath: string
}): Promise<PasskeyLoginResult> {
  if (activePasskeyWindow && !activePasskeyWindow.isDestroyed()) {
    activePasskeyWindow.focus()
    return Promise.resolve({ ok: false, error: 'Окно входа по ключу доступа уже открыто.' })
  }

  return new Promise<PasskeyLoginResult>((resolve) => {
    let settled = false
    const partition = `passkey-login-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const authSes = session.fromPartition(partition, { cache: false })

    const authWin = new BrowserWindow({
      parent: opts.parent && !opts.parent.isDestroyed() ? opts.parent : undefined,
      modal: false,
      width: 500,
      height: 680,
      minWidth: 420,
      minHeight: 520,
      title: 'Вход с ключом доступа — MaybeLand',
      backgroundColor: '#0b0c0b',
      autoHideMenuBar: true,
      icon: fs.existsSync(opts.iconPath) ? opts.iconPath : undefined,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        session: authSes,
      },
    })
    activePasskeyWindow = authWin

    const finish = (result: PasskeyLoginResult) => {
      if (settled) return
      settled = true
      if (!authWin.isDestroyed()) authWin.close()
      resolve(result)
    }

    authSes.webRequest.onHeadersReceived(
      {
        urls: [
          `${opts.siteOrigin}/api/passkeys/login`,
          `${opts.siteOrigin}/api/session`,
          `${opts.siteOrigin}/api/session/2fa`,
        ],
      },
      (details, callback) => {
        if (details.statusCode >= 200 && details.statusCode < 300) {
          const token = extractSessionToken(details.responseHeaders)
          if (token) {
            setImmediate(() => finish({ ok: true, token }))
          }
        }
        callback({ cancel: false })
      }
    )

    authSes.cookies.on('changed', (_event, cookie, _cause, removed) => {
      if (settled || removed) return
      if (cookie.name !== SESSION_COOKIE_NAME || !cookie.value) return
      const domain = (cookie.domain || '').replace(/^\./, '').toLowerCase()
      if (opts.allowedHosts.has(domain) || domain === 'maybe-land.ru') {
        finish({ ok: true, token: cookie.value })
      }
    })

    authWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    authWin.webContents.on('will-navigate', (event, url) => {
      if (!isAllowedNavUrl(url, opts.allowedHosts)) {
        event.preventDefault()
      }
    })

    authWin.webContents.on('did-fail-load', (_e, errorCode, _desc, _url, isMainFrame) => {
      if (isMainFrame && errorCode !== -3) {
        finish({ ok: false, error: 'Не удалось открыть страницу входа MaybeLand.' })
      }
    })

    let triggered = false
    authWin.webContents.on('did-finish-load', () => {
      if (triggered || settled) return
      const currentUrl = authWin.webContents.getURL()
      if (!currentUrl.startsWith(`${opts.siteOrigin}/login`)) return
      triggered = true
      const clickPasskeyScript = `(() => {
        const btns = Array.from(document.querySelectorAll('button'));
        const btn = btns.find((b) => !b.disabled && /ключом доступа/i.test(b.textContent || ''));
        if (!btn) return false;
        btn.click();
        return true;
      })()`
      pollAndExecute(authWin, clickPasskeyScript)
    })

    authWin.on('closed', () => {
      if (activePasskeyWindow === authWin) activePasskeyWindow = null
      if (!settled) {
        settled = true
        resolve({ ok: false, cancelled: true })
      }
    })

    void authWin.loadURL(`${opts.siteOrigin}/login`)
  })
}

export async function openPasskeyRegisterWindow(opts: {
  parent: BrowserWindow | null
  siteOrigin: string
  allowedHosts: Set<string>
  iconPath: string
  sessionToken: string
  keyName?: string
}): Promise<PasskeyRegisterResult> {
  if (!opts.sessionToken) {
    return { ok: false, error: 'Сначала войдите в аккаунт.' }
  }
  if (activePasskeyWindow && !activePasskeyWindow.isDestroyed()) {
    activePasskeyWindow.focus()
    return { ok: false, error: 'Окно ключа доступа уже открыто.' }
  }

  const partition = `passkey-reg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const authSes = session.fromPartition(partition, { cache: false })

  await authSes.cookies.set({
    url: opts.siteOrigin,
    name: SESSION_COOKIE_NAME,
    value: opts.sessionToken,
    path: '/',
    httpOnly: true,
    secure: opts.siteOrigin.startsWith('https:'),
    sameSite: 'lax',
  })

  return new Promise<PasskeyRegisterResult>((resolve) => {
    let settled = false

    const authWin = new BrowserWindow({
      parent: opts.parent && !opts.parent.isDestroyed() ? opts.parent : undefined,
      modal: false,
      width: 640,
      height: 720,
      minWidth: 460,
      minHeight: 540,
      title: 'Добавление ключа доступа — MaybeLand',
      backgroundColor: '#0b0c0b',
      autoHideMenuBar: true,
      icon: fs.existsSync(opts.iconPath) ? opts.iconPath : undefined,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        session: authSes,
      },
    })
    activePasskeyWindow = authWin

    const finish = (result: PasskeyRegisterResult) => {
      if (settled) return
      settled = true
      if (!authWin.isDestroyed()) authWin.close()
      resolve(result)
    }

    authSes.webRequest.onCompleted(
      {
        urls: [`${opts.siteOrigin}/api/security/passkeys`],
      },
      (details) => {
        if (details.method === 'POST' && details.statusCode >= 200 && details.statusCode < 300) {
          finish({ ok: true })
        }
      }
    )

    authWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    authWin.webContents.on('will-navigate', (event, url) => {
      if (!isAllowedNavUrl(url, opts.allowedHosts)) {
        event.preventDefault()
      }
    })

    authWin.webContents.on('did-fail-load', (_e, errorCode, _desc, _url, isMainFrame) => {
      if (isMainFrame && errorCode !== -3) {
        finish({ ok: false, error: 'Не удалось открыть страницу безопасности MaybeLand.' })
      }
    })

    let triggered = false
    const safeNameJson = JSON.stringify((opts.keyName || '').trim().slice(0, 40))
    authWin.webContents.on('did-finish-load', () => {
      if (triggered || settled) return
      const currentUrl = authWin.webContents.getURL()
      if (!currentUrl.startsWith(`${opts.siteOrigin}/security`)) return
      triggered = true
      const triggerAddScript = `(() => {
        const form = document.querySelector('form.sec-add');
        if (!form) return false;
        form.scrollIntoView({ behavior: 'instant', block: 'center' });
        const input = form.querySelector('input');
        const btn = form.querySelector('button[type="submit"]');
        if (!btn || btn.disabled) return false;
        const desiredName = ${safeNameJson};
        if (input && desiredName) {
          const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
          if (setter) setter.call(input, desiredName);
          else input.value = desiredName;
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
        setTimeout(() => { if (!btn.disabled) btn.click(); }, 50);
        return true;
      })()`
      pollAndExecute(authWin, triggerAddScript)
    })

    authWin.on('closed', () => {
      if (activePasskeyWindow === authWin) activePasskeyWindow = null
      if (!settled) {
        settled = true
        resolve({ ok: false, cancelled: true })
      }
    })

    void authWin.loadURL(`${opts.siteOrigin}/security`)
  })
}
