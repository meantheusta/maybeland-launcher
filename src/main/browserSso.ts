import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import type { SiteUser } from '../shared/types'

export interface BrowserSsoResult {
  ok: true
  token: string
  user: SiteUser
}

export interface BrowserSsoError {
  ok: false
  cancelled?: boolean
  error: string
}

export interface BrowserSsoOptions {
  siteUrl: string
  openExternal: (url: string) => Promise<void> | void
  exchangeCode: (code: string) => Promise<{ ok: true; token: string; user: SiteUser } | { ok: false; error: string }>
  timeoutMs?: number
}

const SUCCESS_HTML = `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <title>MaybeLand Launcher — Вход выполнен</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0b0d0c; color: #e9ecea; font: 15px/1.5 system-ui, -apple-system, sans-serif; }
    .card { padding: 28px 32px; background: #141816; border: 1px solid rgba(76,201,76,.35); border-radius: 12px; text-align: center; max-width: 380px; }
    h1 { margin: 0 0 8px; font-size: 18px; color: #5ce65c; }
    p { margin: 0; color: #9aa69e; font-size: 14px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Вход выполнен</h1>
    <p>Можно закрыть эту вкладку и вернуться в MaybeLand Launcher.</p>
  </div>
  <script>setTimeout(function () { try { window.close(); } catch (e) {} }, 900);</script>
</body>
</html>`

const ERROR_HTML = `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <title>MaybeLand Launcher — Ошибка входа</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0b0d0c; color: #e9ecea; font: 15px/1.5 system-ui, -apple-system, sans-serif; }
    .card { padding: 28px 32px; background: #141816; border: 1px solid rgba(255,77,77,.35); border-radius: 12px; text-align: center; max-width: 380px; }
    h1 { margin: 0 0 8px; font-size: 18px; color: #ff6b6b; }
    p { margin: 0; color: #9aa69e; font-size: 14px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Не удалось завершить вход</h1>
    <p>Вернитесь в лаунчер и попробуйте снова.</p>
  </div>
</body>
</html>`

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8')
  const bb = Buffer.from(b, 'utf8')
  if (ba.length !== bb.length) return false
  return crypto.timingSafeEqual(ba, bb)
}

export class BrowserSsoFlow {
  private activeCancel: (() => void) | null = null

  cancel(): void {
    if (this.activeCancel) {
      const fn = this.activeCancel
      this.activeCancel = null
      fn()
    }
  }

  async start(opts: BrowserSsoOptions): Promise<BrowserSsoResult | BrowserSsoError> {
    this.cancel()

    const siteUrl = opts.siteUrl.replace(/\/+$/, '')
    const state = crypto.randomBytes(16).toString('hex')
    const timeoutMs = opts.timeoutMs ?? 180_000

    return new Promise((resolve) => {
      let settled = false
      let timer: ReturnType<typeof setTimeout> | null = null

      const finish = (res: BrowserSsoResult | BrowserSsoError) => {
        if (settled) return
        settled = true
        if (timer) clearTimeout(timer)
        this.activeCancel = null
        try {
          server.close()
        } catch {}
        resolve(res)
      }

      const server = http.createServer((req, res) => {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1')
        if (reqUrl.pathname !== '/callback') {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
          res.end('Not found')
          return
        }

        const code = (reqUrl.searchParams.get('code') || '').trim()
        const gotState = (reqUrl.searchParams.get('state') || '').trim()
        if (!code || !gotState || !safeEqual(gotState, state)) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
          res.end(ERROR_HTML)
          finish({ ok: false, error: 'Некорректный ответ авторизации от сайта.' })
          return
        }

        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end(SUCCESS_HTML)

        void opts
          .exchangeCode(code)
          .then((ex) => {
            if (ex.ok) {
              finish({ ok: true, token: ex.token, user: ex.user })
            } else {
              finish({ ok: false, error: ex.error || 'Не удалось обменять код авторизации.' })
            }
          })
          .catch((err) => {
            finish({ ok: false, error: err instanceof Error ? err.message : 'Ошибка обмена кода.' })
          })
      })

      this.activeCancel = () => {
        finish({ ok: false, cancelled: true, error: 'Вход отменён.' })
      }

      server.on('error', (err) => {
        finish({ ok: false, error: 'Не удалось открыть локальный порт входа: ' + err.message })
      })

      server.listen(0, '127.0.0.1', () => {
        const addr = server.address()
        if (!addr || typeof addr === 'string') {
          finish({ ok: false, error: 'Не удалось определить локальный порт.' })
          return
        }
        const ssoUrl =
          siteUrl +
          '/auth/client-sso?client=launcher&port=' +
          addr.port +
          '&state=' +
          encodeURIComponent(state)

        timer = setTimeout(() => {
          finish({ ok: false, error: 'Время ожидания входа в браузере истекло.' })
        }, timeoutMs)

        Promise.resolve(opts.openExternal(ssoUrl)).catch((err) => {
          finish({
            ok: false,
            error: err instanceof Error ? err.message : 'Не удалось открыть браузер.',
          })
        })
      })
    })
  }
}

export interface LauncherModAuthPayload {
  token: string
  nickname: string
  siteUrl: string
}

/**
 * Записывает сессию лаунчера в <instanceDir>/config/maybeland-launcher-auth.json (0600),
 * чтобы клиентский мод автоматически подхватывал авторизацию при запуске игры.
 */
export function writeLauncherAuthFile(
  instanceDir: string,
  payload: LauncherModAuthPayload | null
): string {
  const configDir = path.join(instanceDir, 'config')
  const authFile = path.join(configDir, 'maybeland-launcher-auth.json')
  if (!payload || !payload.token) {
    try {
      if (fs.existsSync(authFile)) fs.unlinkSync(authFile)
    } catch {}
    return authFile
  }
  fs.mkdirSync(configDir, { recursive: true })
  const tmpFile = authFile + '.tmp-' + process.pid
  const content = JSON.stringify(
    {
      token: payload.token,
      nickname: payload.nickname,
      siteUrl: payload.siteUrl.replace(/\/+$/, ''),
      issuedAt: Date.now(),
    },
    null,
    2
  )
  fs.writeFileSync(tmpFile, content, { encoding: 'utf8', mode: 0o600 })
  try {
    fs.chmodSync(tmpFile, 0o600)
  } catch {}
  fs.renameSync(tmpFile, authFile)
  try {
    fs.chmodSync(authFile, 0o600)
  } catch {}
  return authFile
}
