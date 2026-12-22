import type { ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { app, BrowserWindow, dialog, ipcMain, net, protocol, session, shell } from 'electron'
import type {
  ConsoleLine,
  CrashInfo,
  LauncherSettings,
  LauncherState,
  ProgressEvent,
  ServerStatus,
} from '../shared/types'
import {
  createOfflineProfile,
  pollMicrosoftDeviceCode,
  refreshMicrosoftAccount,
  resolveInternalNavigationRoute,
  resolveOfflineNickname,
  startMicrosoftDeviceCode,
} from './auth'
import { buildDiagnosticReport, diagnoseCrash, humanizeLauncherError } from './diagnostics'
import { ensureJava, findBestJava, type DetectedJava } from './java'
import {
  deleteInstance,
  installSitePack,
  isBuiltinPack,
  listInstanceMods,
  packLoaderFor,
  toggleInstanceMod,
} from './instances'
import { launchMinecraftProcess, writeLauncherAuthBridge } from './minecraft'
import { openPasskeyLoginWindow, openPasskeyRegisterWindow } from './passkey'
import { SiteApiClient } from './siteApi'
import { BrowserSsoFlow } from './browserSso'
import { LauncherStore } from './store'
import { LauncherUpdater } from './updater'

const APP_SCHEME = 'app'
const APP_HOST = 'maybeland'
const SESSION_COOKIE_NAME = 'ml_session'
const ALLOWED_HOSTS = new Set(['maybe-land.ru', 'www.maybe-land.ru', 'map.maybe-land.ru'])
const ALLOWED_PERMISSIONS = new Set([
  'media',
  'audioCapture',
  'notifications',
  'fullscreen',
  'clipboard-sanitized-write',
  'pointerLock',
])

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
])

let mainWindow: BrowserWindow | null = null
let store: LauncherStore
let siteApi: SiteApiClient
let updater: LauncherUpdater
let activeProc: ChildProcess | null = null
let runningPackId: string | null = null
let isLaunching = false
const installingPacks = new Set<string>()
let userKilled = false
let lastCrash: CrashInfo | null = null
let recentLogTail: string[] = []
let msAuthAbort: AbortController | null = null
const browserSso = new BrowserSsoFlow()
let siteOnline = false
let detectedJava: DetectedJava | null = null

const EMPTY_STATUS: ServerStatus = {
  online: false,
  onlinePlayers: [],
  onlineCount: 0,
  serverAddress: 'maybe-land.ru',
  offlineFallback: true,
}

function isAllowedOrigin(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl)
    if (u.protocol === APP_SCHEME + ':' && u.hostname === APP_HOST) return true
    if (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) return true
    return (u.protocol === 'https:' || u.protocol === 'http:') && ALLOWED_HOSTS.has(u.hostname.toLowerCase())
  } catch {
    return false
  }
}

function sendToRenderer(channel: string, payload: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload)
  }
}

function getSiteOrigin(): string {
  const raw = store.getSettings().siteUrl || 'https://maybe-land.ru'
  try {
    const u = new URL(raw)
    if (ALLOWED_HOSTS.has(u.hostname.toLowerCase())) return u.origin
  } catch {
    // ignore
  }
  return 'https://maybe-land.ru'
}

function configureSessionAndProtocol(): void {
  const ses = session.defaultSession

  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const originUrl = details?.requestingUrl || webContents.getURL() || ''
    callback(ALLOWED_PERMISSIONS.has(permission) && isAllowedOrigin(originUrl))
  })

  ses.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => {
    return ALLOWED_PERMISSIONS.has(permission) && isAllowedOrigin(requestingOrigin || '')
  })

  // Inject session cookie + Origin for WebSocket voice and direct requests to maybe-land.ru
  ses.webRequest.onBeforeSendHeaders(
    {
      urls: [
        'https://maybe-land.ru/*',
        'wss://maybe-land.ru/*',
        'https://www.maybe-land.ru/*',
        'wss://www.maybe-land.ru/*',
      ],
    },
    (details, callback) => {
      const headers = { ...details.requestHeaders }
      const token = store?.getSecrets().siteToken || ''
      if (token) {
        const existingCookie = headers['Cookie'] || headers['cookie'] || ''
        const parts = existingCookie
          .split(';')
          .map((s) => s.trim())
          .filter((s) => s && !s.startsWith(SESSION_COOKIE_NAME + '='))
        parts.push(SESSION_COOKIE_NAME + '=' + token)
        headers['Cookie'] = parts.join('; ')
        if (!headers['Authorization'] && !headers['authorization']) {
          headers['Authorization'] = 'Bearer ' + token
        }
      }
      headers['Origin'] = getSiteOrigin()
      callback({ requestHeaders: headers })
    }
  )

  // Allow embedding https://map.maybe-land.ru inside the app://maybeland renderer iframe
  ses.webRequest.onHeadersReceived(
    {
      urls: ['https://map.maybe-land.ru/*'],
    },
    (details, callback) => {
      const responseHeaders: Record<string, string[]> = {}
      for (const [key, val] of Object.entries(details.responseHeaders || {})) {
        const lower = key.toLowerCase()
        if (lower === 'x-frame-options') continue
        if (lower === 'content-security-policy') {
          const cleaned = val
            .map((v) =>
              v
                .split(';')
                .map((d) => d.trim())
                .filter((d) => d && !/^frame-ancestors\b/i.test(d))
                .join('; ')
            )
            .filter(Boolean)
          if (cleaned.length) responseHeaders[key] = cleaned
          continue
        }
        responseHeaders[key] = val
      }
      callback({ responseHeaders })
    }
  )

  const distDir = path.resolve(__dirname, '../../dist')

  protocol.handle(APP_SCHEME, async (request) => {
    const reqUrl = new URL(request.url)
    const pathname = reqUrl.pathname || '/'

    // Proxy MaybeLand public client API, player heads, and uploads natively
    if (
      pathname.startsWith('/api/') ||
      pathname.startsWith('/heads/') ||
      pathname.startsWith('/uploads/') ||
      pathname.startsWith('/mc/') ||
      pathname.startsWith('/skins/') ||
      pathname.startsWith('/capes/')
    ) {
      const origin = getSiteOrigin()
      const targetUrl = new URL(pathname + reqUrl.search, origin).toString()
      const headers = new Headers()
      request.headers.forEach((value, key) => {
        const k = key.toLowerCase()
        if (k === 'host' || k === 'origin' || k === 'referer' || k === 'content-length' || k === 'connection') return
        headers.set(key, value)
      })
      headers.set('Origin', origin)
      const token = store?.getSecrets().siteToken || ''
      if (token) {
        headers.set('Cookie', SESSION_COOKIE_NAME + '=' + token)
        if (!headers.has('authorization')) {
          headers.set('Authorization', 'Bearer ' + token)
        }
      }

      const method = (request.method || 'GET').toUpperCase()
      let body: Uint8Array | undefined
      if (method !== 'GET' && method !== 'HEAD') {
        try {
          const ab = await request.arrayBuffer()
          if (ab.byteLength > 0) body = new Uint8Array(ab)
        } catch {
          body = undefined
        }
      }

      try {
        const res = await net.fetch(targetUrl, {
          method,
          headers,
          body: body as BodyInit | undefined,
        })
        if (pathname.startsWith('/api/')) {
          const setCookies: string[] = typeof (res.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie === 'function'
            ? (res.headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
            : (res.headers.get('set-cookie') ? [res.headers.get('set-cookie') as string] : [])
          for (const raw of setCookies) {
            const m = raw.match(/(?:^|,\s*)ml_session=([^;]*)/i)
            if (!m) continue
            const val = decodeURIComponent(m[1].trim())
            const cleared = !val || /max-age=0/i.test(raw) || /expires=thu,\s*01\s*jan\s*1970/i.test(raw)
            if (cleared) {
              if (store?.getSecrets().siteToken) {
                store.saveSecrets({ siteToken: '' })
                store.saveCache({ siteUser: null })
                sendToRenderer('launcher:state', buildState())
              }
            } else if (val !== store?.getSecrets().siteToken) {
              store.saveSecrets({ siteToken: val })
              void refreshSiteData()
            }
          }
        }
        return res
      } catch {
        return new Response(JSON.stringify({ error: 'Нет связи с сервером MaybeLand.' }), {
          status: 502,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        })
      }
    }

    // Serve built static renderer assets
    const decoded = decodeURIComponent(pathname === '/' ? '/index.html' : pathname)
    const cleanRel = decoded.replace(/^\/+/, '')
    let filePath = path.resolve(distDir, cleanRel)
    if (!filePath.startsWith(distDir + path.sep) && filePath !== distDir) {
      return new Response('Forbidden', { status: 403 })
    }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(distDir, 'index.html')
    }
    const ext = path.extname(filePath).toLowerCase()
    const contentType = MIME_TYPES[ext] || 'application/octet-stream'
    const data = fs.readFileSync(filePath)
    return new Response(data, {
      status: 200,
      headers: { 'Content-Type': contentType },
    })
  })
}

function buildState(): LauncherState {
  const settings = store.getSettings()
  const cache = store.getCache()
  const secrets = store.getSecrets()
  const ms = secrets.msAccount
    ? {
        uuid: secrets.msAccount.uuid,
        name: secrets.msAccount.name,
        expiresAt: secrets.msAccount.expiresAt,
      }
    : null

  return {
    settings,
    siteUser: cache.siteUser || null,
    siteOnline,
    msAccount: ms,
    manifest: cache.manifest || null,
    installed: store.getInstalled(),
    status: cache.status || EMPTY_STATUS,
    news: cache.news || [],
    runningPackId,
    dataDir: store.dataDir,
    systemMemoryMb: Math.round(os.totalmem() / 1024 / 1024),
    detectedJava,
    lastCrash,
  }
}

async function refreshSiteData(): Promise<LauncherState> {
  const settings = store.getSettings()
  siteApi.setBaseUrl(settings.siteUrl)
  const secrets = store.getSecrets()

  const [sessionRes, manifest, status, news] = await Promise.all([
    siteApi.getSession(secrets.siteToken || ''),
    siteApi.getManifest(),
    siteApi.getStatus(),
    siteApi.getNews(),
  ])

  siteOnline = sessionRes.online || manifest !== null || status !== null

  const patch: Record<string, unknown> = {}
  if (sessionRes.online) {
    patch.siteUser = sessionRes.user
    if (sessionRes.user && !settings.offlineNickname) {
      store.saveSettings({ offlineNickname: sessionRes.user.nickname })
    }
    if (!sessionRes.user && secrets.siteToken) {
      store.saveSecrets({ siteToken: '' })
    }
  }
  if (manifest) patch.manifest = manifest
  if (status) patch.status = status
  if (news) patch.news = news

  if (Object.keys(patch).length > 0) {
    store.saveCache(patch)
  }

  const requiredJava = manifest?.javaVersion || store.getCache().manifest?.javaVersion || 25
  detectedJava = await findBestJava(store.runtimeDir, requiredJava, settings.javaPath)

  const state = buildState()
  sendToRenderer('launcher:state', state)
  return state
}

function createWindow(): void {
  const iconPath = path.resolve(__dirname, '../../assets/icon.png')
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 980,
    minHeight: 640,
    frame: false,
    backgroundColor: '#0b0c0b',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false,
      sandbox: false,
    },
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL)
  } else {
    void mainWindow.loadURL(APP_SCHEME + '://' + APP_HOST + '/index.html')
  }

  const handleLinkNavigation = (url: string): boolean => {
    const internal = resolveInternalNavigationRoute(url)
    if (internal) {
      sendToRenderer('launcher:navigate', internal)
      return true
    }
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return false
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    handleLinkNavigation(url)
    return { action: 'deny' }
  })

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith(APP_SCHEME + '://') || url.startsWith('http://localhost:')) return
    event.preventDefault()
    handleLinkNavigation(url)
  })
}

function registerIpc(): void {
  ipcMain.handle('state:get', async () => {
    if (!detectedJava) {
      const settings = store.getSettings()
      const requiredJava = store.getCache().manifest?.javaVersion || 25
      detectedJava = await findBestJava(store.runtimeDir, requiredJava, settings.javaPath)
    }
    return buildState()
  })

  ipcMain.handle('site:refresh', () => refreshSiteData())

  ipcMain.handle('settings:save', async (_e, patch: Partial<LauncherSettings>) => {
    const next = store.saveSettings(patch)
    if (patch.siteUrl) siteApi.setBaseUrl(next.siteUrl)
    if (patch.javaPath !== undefined) {
      const requiredJava = store.getCache().manifest?.javaVersion || 25
      detectedJava = await findBestJava(store.runtimeDir, requiredJava, next.javaPath)
    }
    sendToRenderer('launcher:state', buildState())
    return next
  })

  ipcMain.handle('site:login', async (_e, nickname: string, password: string) => {
    const res = await siteApi.login(nickname, password)
    if (!res.ok) return res
    store.saveSecrets({ siteToken: res.token })
    const settings = store.getSettings()
    if (!settings.offlineNickname) {
      store.saveSettings({ offlineNickname: res.user.nickname })
    }
    const state = await refreshSiteData()
    return { ok: true, state }
  })

  ipcMain.handle('site:2fa', async (_e, ticket: string, code: string) => {
    const res = await siteApi.verify2fa(ticket, code)
    if (!res.ok) return { ok: false, error: ('error' in res && res.error) || 'Неверный код' }
    store.saveSecrets({ siteToken: res.token })
    const settings = store.getSettings()
    if (!settings.offlineNickname) {
      store.saveSettings({ offlineNickname: res.user.nickname })
    }
    const state = await refreshSiteData()
    return { ok: true, state }
  })

  ipcMain.handle('site:passkeyLogin', async () => {
    const iconPath = path.resolve(__dirname, '../../assets/icon.png')
    const res = await openPasskeyLoginWindow({
      parent: mainWindow,
      siteOrigin: getSiteOrigin(),
      allowedHosts: ALLOWED_HOSTS,
      iconPath,
    })
    if (!res.ok || !res.token) {
      return { ok: false, cancelled: res.cancelled, error: res.error }
    }
    store.saveSecrets({ siteToken: res.token })
    const state = await refreshSiteData()
    return { ok: true, state }
  })

  ipcMain.handle('site:passkeyRegister', async (_e, keyName?: string) => {
    const iconPath = path.resolve(__dirname, '../../assets/icon.png')
    const token = store.getSecrets().siteToken || ''
    return openPasskeyRegisterWindow({
      parent: mainWindow,
      siteOrigin: getSiteOrigin(),
      allowedHosts: ALLOWED_HOSTS,
      iconPath,
      sessionToken: token,
      keyName: typeof keyName === 'string' ? keyName : '',
    })
  })

  ipcMain.handle('site:browserSso', async () => {
    const res = await browserSso.start({
      siteUrl: getSiteOrigin(),
      openExternal: (url) => shell.openExternal(url),
      exchangeCode: (code) => siteApi.exchangeClientSsoCode(code),
    })
    if (!res.ok) {
      return { ok: false, cancelled: res.cancelled, error: res.error }
    }
    store.saveSecrets({ siteToken: res.token })
    store.saveCache({ siteUser: res.user })
    if (res.user?.nickname) {
      store.saveSettings({ offlineNickname: res.user.nickname })
    }
    await refreshSiteData()
    const state = buildState()
    sendToRenderer('launcher:state', state)
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
    return { ok: true, state }
  })

  ipcMain.handle('site:cancelBrowserSso', () => {
    browserSso.cancel()
  })

  ipcMain.handle('site:logout', async () => {
    const token = store.getSecrets().siteToken || ''
    await siteApi.logout(token)
    store.saveSecrets({ siteToken: '' })
    store.saveCache({ siteUser: null })
    const state = buildState()
    sendToRenderer('launcher:state', state)
    return state
  })

  ipcMain.handle('ms:startDeviceCode', async () => {
    if (msAuthAbort) msAuthAbort.abort()
    msAuthAbort = new AbortController()
    const signal = msAuthAbort.signal
    try {
      const { prompt, deviceCode } = await startMicrosoftDeviceCode()
      void pollMicrosoftDeviceCode(deviceCode, prompt.interval, prompt.expiresIn, signal)
        .then((account) => {
          store.saveSecrets({ msAccount: account })
          store.saveSettings({ authMode: 'online' })
          sendToRenderer('launcher:state', buildState())
          sendToRenderer('ms:authDone', { ok: true })
        })
        .catch((err) => {
          if (!signal.aborted) {
            sendToRenderer('ms:authDone', {
              ok: false,
              error: err instanceof Error ? err.message : String(err),
            })
          }
        })
      return { ok: true, prompt }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('ms:cancelDeviceCode', () => {
    if (msAuthAbort) {
      msAuthAbort.abort()
      msAuthAbort = null
    }
  })

  ipcMain.handle('ms:logout', () => {
    store.saveSecrets({ msAccount: null })
    store.saveSettings({ authMode: 'offline' })
    const state = buildState()
    sendToRenderer('launcher:state', state)
    return state
  })

  ipcMain.handle('pack:install', async (_e, packId: string) => {
    if (runningPackId === packId) {
      return { ok: false, error: 'Сначала закройте запущенную игру' }
    }
    if (installingPacks.has(packId)) {
      return { ok: false, error: 'Сборка уже устанавливается' }
    }
    const manifest = store.getCache().manifest
    const pack = manifest?.packs.find((p) => p.id === packId)
    if (!pack) return { ok: false, error: 'Сборка не найдена в манифесте' }
    const settings = store.getSettings()
    installingPacks.add(packId)
    try {
      await installSitePack(
        store,
        settings.siteUrl,
        pack,
        manifest?.mcVersion || '26.4',
        (ev) => sendToRenderer('launcher:progress', ev),
        manifest?.serverAddress || 'maybe-land.ru'
      )
      sendToRenderer('launcher:progress', { stage: 'idle', packId, message: 'Готово', percent: 100 })
      const state = buildState()
      sendToRenderer('launcher:state', state)
      return { ok: true, state }
    } catch (err) {
      const msg = humanizeLauncherError(err)
      sendToRenderer('launcher:progress', { stage: 'error', packId, message: msg })
      return { ok: false, error: msg }
    } finally {
      installingPacks.delete(packId)
    }
  })

  ipcMain.handle('pack:delete', (_e, packId: string) => {
    if (runningPackId === packId) throw new Error('Сначала закройте запущенную игру')
    if (installingPacks.has(packId)) throw new Error('Нельзя удалить сборку во время установки')
    deleteInstance(store, packId)
    const state = buildState()
    sendToRenderer('launcher:state', state)
    return state
  })

  ipcMain.handle('pack:openFolder', async (_e, packId: string) => {
    const dir = store.getInstanceDir(packId)
    fs.mkdirSync(dir, { recursive: true })
    await shell.openPath(dir)
  })

  ipcMain.handle('pack:listMods', (_e, packId: string) => {
    return listInstanceMods(store.getInstanceDir(packId))
  })

  ipcMain.handle('pack:toggleMod', (_e, packId: string, fileName: string) => {
    if (runningPackId === packId) throw new Error('Нельзя менять моды запущенной сборки')
    if (installingPacks.has(packId)) throw new Error('Нельзя менять моды во время установки сборки')
    return toggleInstanceMod(store.getInstanceDir(packId), fileName)
  })

  ipcMain.handle('java:detect', async () => {
    const settings = store.getSettings()
    const requiredJava = store.getCache().manifest?.javaVersion || 25
    detectedJava = await findBestJava(store.runtimeDir, requiredJava, settings.javaPath)
    sendToRenderer('launcher:state', buildState())
    return detectedJava
  })

  ipcMain.handle('java:pick', async () => {
    if (!mainWindow) return null
    const filters = process.platform === 'win32'
      ? [{ name: 'Java Executable', extensions: ['exe'] }]
      : [{ name: 'All Files', extensions: ['*'] }]
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Выберите исполняемый файл Java (javaw.exe / java)',
      properties: ['openFile'],
      filters,
    })
    if (res.canceled || !res.filePaths[0]) return null
    return res.filePaths[0]
  })

  ipcMain.handle('shell:openDataDir', async () => {
    fs.mkdirSync(store.dataDir, { recursive: true })
    await shell.openPath(store.dataDir)
  })

  ipcMain.handle('pack:openModsFolder', async (_e, packId: string) => {
    const dir = path.join(store.getInstanceDir(packId), 'mods')
    fs.mkdirSync(dir, { recursive: true })
    await shell.openPath(dir)
  })

  ipcMain.handle('diagnostics:build', (_e, logs: ConsoleLine[]) => {
    return buildDiagnosticReport({
      appVersion: app.getVersion(),
      state: buildState(),
      logs: Array.isArray(logs) ? logs : [],
    })
  })

  ipcMain.handle('game:clearCrash', () => {
    lastCrash = null
    const state = buildState()
    sendToRenderer('launcher:state', state)
    return state
  })

  ipcMain.handle('game:launch', async (_e, packId: string) => {
    if (isLaunching) {
      return { ok: false, error: 'Запуск уже выполняется — дождитесь завершения подготовки' }
    }
    if (activeProc && !activeProc.killed) {
      return { ok: false, error: 'Игра уже запущена' }
    }
    isLaunching = true
    userKilled = false
    lastCrash = null
    recentLogTail = []
    const settings = store.getSettings()
    const cache = store.getCache()
    const manifest = cache.manifest
    const mcVersion = manifest?.mcVersion || '26.4'
    const requiredJava = manifest?.javaVersion || 25
    const serverAddress = manifest?.serverAddress || 'maybe-land.ru'
    const sitePack = manifest?.packs.find((p) => p.id === packId)
    const installed = store.getInstalled()[packId]

    const emitProgress = (ev: ProgressEvent) => sendToRenderer('launcher:progress', ev)
    const emitConsole = (line: ConsoleLine) => {
      if (line.text) {
        recentLogTail.push(line.text)
        if (recentLogTail.length > 50) recentLogTail = recentLogTail.slice(-50)
      }
      sendToRenderer('launcher:console', line)
    }

    try {
      if (!isBuiltinPack(packId) && !installed) {
        if (!sitePack) return { ok: false, error: 'Сборка недоступна в оффлайне — сначала установите её' }
        await installSitePack(store, settings.siteUrl, sitePack, mcVersion, emitProgress, serverAddress)
      }

      let profile: { id: string; name: string; accessToken: string; userType: 'mojang' | 'legacy' }
      const secrets = store.getSecrets()
      if (settings.authMode === 'online') {
        if (!secrets.msAccount) {
          return { ok: false, error: 'Войдите в аккаунт Microsoft или переключитесь на оффлайн-режим' }
        }
        const refreshed = await refreshMicrosoftAccount(secrets.msAccount)
        store.saveSecrets({ msAccount: refreshed })
        profile = {
          id: refreshed.uuid,
          name: refreshed.name,
          accessToken: refreshed.accessToken,
          userType: 'mojang',
        }
      } else {
        const nick = resolveOfflineNickname(settings.offlineNickname, cache.siteUser?.nickname)
        const off = createOfflineProfile(nick)
        profile = { ...off, userType: 'legacy' }
      }

      emitProgress({ stage: 'install-java', packId, message: 'Проверка Java ' + requiredJava + '...', percent: 10 })
      const java = await ensureJava(store.runtimeDir, requiredJava, settings.javaPath, (msg, percent) =>
        emitProgress({ stage: 'install-java', packId, message: msg, percent })
      )
      detectedJava = java

      if (secrets.siteToken) {
        const granted = await siteApi.requestPlayGrant(secrets.siteToken)
        if (granted) {
          emitConsole({
            ts: Date.now(),
            stream: 'system',
            text: 'Выдан одноразовый допуск для быстрого входа на maybe-land.ru (2 мин).',
          })
        }
      }

      const loader = installed?.loader || packLoaderFor(packId, sitePack)
      const instanceDir = store.getInstanceDir(packId)
      writeLauncherAuthBridge(
        instanceDir,
        secrets.siteToken && cache.siteUser?.nickname
          ? { token: secrets.siteToken, nickname: cache.siteUser.nickname, apiBaseUrl: settings.siteUrl }
          : null
      )
      runningPackId = packId
      store.saveSettings({ selectedPackId: packId })
      sendToRenderer('launcher:state', buildState())

      activeProc = await launchMinecraftProcess({
        minecraftDir: store.minecraftDir,
        instanceDir,
        mcVersion: installed?.mcVersion || mcVersion,
        loader,
        javaPath: java.path,
        minMemoryMb: settings.minMemoryMb,
        maxMemoryMb: settings.maxMemoryMb,
        width: settings.width,
        height: settings.height,
        fullscreen: settings.fullscreen,
        jvmArgs: settings.jvmArgs,
        serverAddress,
        packId,
        profile,
        onProgress: emitProgress,
        onConsole: emitConsole,
        onExit: (code) => {
          activeProc = null
          runningPackId = null
          const wasUserKilled = userKilled
          userKilled = false
          if (!wasUserKilled && code !== null && code !== 0) {
            const summary = diagnoseCrash(code, recentLogTail)
            lastCrash = {
              packId,
              exitCode: code,
              timestamp: Date.now(),
              summary,
            }
            emitProgress({ stage: 'error', packId, message: summary })
          } else {
            emitProgress({ stage: 'idle', packId, message: 'Готово' })
          }
          sendToRenderer('launcher:state', buildState())
        },
      })

      return { ok: true }
    } catch (err) {
      activeProc = null
      runningPackId = null
      const msg = humanizeLauncherError(err)
      emitProgress({ stage: 'error', packId, message: msg })
      emitConsole({ ts: Date.now(), stream: 'stderr', text: 'Ошибка запуска: ' + msg })
      sendToRenderer('launcher:state', buildState())
      return { ok: false, error: msg }
    } finally {
      isLaunching = false
    }
  })

  ipcMain.handle('game:kill', () => {
    if (activeProc && !activeProc.killed) {
      userKilled = true
      const proc = activeProc
      proc.kill('SIGTERM')
      setTimeout(() => {
        if (proc && !proc.killed && activeProc === proc) {
          try {
            proc.kill('SIGKILL')
          } catch {}
        }
      }, 4000)
    }
  })

  ipcMain.handle('shell:openExternal', (_e, url: string) => {
    if (/^https?:\/\//i.test(url)) return shell.openExternal(url)
    return undefined
  })

  ipcMain.handle('window:minimize', () => mainWindow?.minimize())
  ipcMain.handle('window:maximize', () => {
    if (!mainWindow) return
    if (mainWindow.isMaximized()) mainWindow.unmaximize()
    else mainWindow.maximize()
  })
  ipcMain.handle('window:close', () => mainWindow?.close())
  ipcMain.handle('updater:getState', () => updater?.getState() || { status: 'unsupported', currentVersion: app.getVersion() })
  ipcMain.handle('updater:check', () => updater ? updater.checkForUpdates(false) : { status: 'unsupported', currentVersion: app.getVersion() })
  ipcMain.handle('updater:download', () => updater ? updater.downloadUpdate() : { status: 'unsupported', currentVersion: app.getVersion() })
  ipcMain.handle('updater:install', () => { updater?.installNow() })
}

app.whenReady().then(async () => {
  const dataDir = process.env.MAYBELAND_DATA_DIR || path.join(app.getPath('userData'), 'MaybeLandData')
  store = new LauncherStore(dataDir)
  siteApi = new SiteApiClient(store.getSettings().siteUrl)

  configureSessionAndProtocol()
  registerIpc()
  updater = new LauncherUpdater((st) => sendToRenderer('updater:status', st))
  createWindow()
  updater.init()

  void refreshSiteData()

  siteApi.startLiveStream((event) => {
    if (event === 'status' || event === 'players' || event === 'overview') {
      void siteApi.getStatus().then((status) => {
        if (status) {
          siteOnline = true
          store.saveCache({ status })
          sendToRenderer('launcher:state', buildState())
        }
      })
    } else if (event === 'news') {
      void siteApi.getNews().then((news) => {
        if (news) {
          store.saveCache({ news })
          sendToRenderer('launcher:state', buildState())
        }
      })
    }
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('before-quit', () => {
  browserSso.cancel()
  updater?.dispose()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    updater?.dispose()
    siteApi?.stopLiveStream()
    app.quit()
  }
})
