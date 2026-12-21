import type { ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { app, BrowserWindow, ipcMain, session, shell } from 'electron'
import type {
  ConsoleLine,
  LauncherSettings,
  LauncherState,
  ProgressEvent,
  ServerStatus,
} from '../shared/types'
import {
  createOfflineProfile,
  pollMicrosoftDeviceCode,
  refreshMicrosoftAccount,
  startMicrosoftDeviceCode,
} from './auth'
import { ensureJava, findBestJava, type DetectedJava } from './java'
import {
  deleteInstance,
  installSitePack,
  isBuiltinPack,
  listInstanceMods,
  packLoaderFor,
  toggleInstanceMod,
} from './instances'
import { launchMinecraftProcess } from './minecraft'
import { SiteApiClient } from './siteApi'
import { LauncherStore } from './store'

const WEBVIEW_PARTITION = 'persist:maybeland'
const SESSION_COOKIE_NAME = 'ml_session'
const ALLOWED_HOSTS = new Set(['maybe-land.ru', 'www.maybe-land.ru', 'map.maybe-land.ru'])
const ALLOWED_PERMISSIONS = new Set([
  'media',
  'audioCapture',
  'notifications',
  'fullscreen',
  'clipboard-sanitized-write',
  'pointerLock',
  'mediaKeySystem',
])

let mainWindow: BrowserWindow | null = null
let store: LauncherStore
let siteApi: SiteApiClient
let activeProc: ChildProcess | null = null
let runningPackId: string | null = null
let msAuthAbort: AbortController | null = null
let siteOnline = false
let detectedJava: DetectedJava | null = null
let syncingCookie = false
let cookieSyncTimer: NodeJS.Timeout | null = null

const EMPTY_STATUS: ServerStatus = {
  online: false,
  onlinePlayers: [],
  onlineCount: 0,
  serverAddress: 'maybe-land.ru',
  offlineFallback: true,
}

function isAllowedHostUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl)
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

async function syncCookieFromToken(token: string, notifyWebview = true): Promise<void> {
  const ses = session.fromPartition(WEBVIEW_PARTITION)
  const origin = getSiteOrigin()
  syncingCookie = true
  try {
    if (token) {
      await ses.cookies.set({
        url: origin,
        name: SESSION_COOKIE_NAME,
        value: token,
        path: '/',
        httpOnly: true,
        secure: origin.startsWith('https://'),
        sameSite: 'lax',
        expirationDate: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60,
      })
    } else {
      await ses.cookies.remove(origin, SESSION_COOKIE_NAME)
    }
    if (notifyWebview) {
      sendToRenderer('launcher:cookieSynced', { loggedIn: Boolean(token) })
    }
  } catch {
    // ignore cookie errors in offline/uninitialized state
  } finally {
    setTimeout(() => {
      syncingCookie = false
    }, 300)
  }
}

async function syncTokenFromCookie(): Promise<void> {
  if (syncingCookie) return
  const ses = session.fromPartition(WEBVIEW_PARTITION)
  const origin = getSiteOrigin()
  try {
    const cookies = await ses.cookies.get({ url: origin, name: SESSION_COOKIE_NAME })
    const cookieVal = cookies[0]?.value || ''
    const currentToken = store.getSecrets().siteToken || ''
    if (cookieVal === currentToken) return
    store.saveSecrets({ siteToken: cookieVal })
    if (!cookieVal) {
      store.saveCache({ siteUser: null })
      sendToRenderer('launcher:state', buildState())
    } else {
      await refreshSiteData()
    }
  } catch {
    // ignore
  }
}

function configureWebviewSecurityAndSession(): void {
  const ses = session.fromPartition(WEBVIEW_PARTITION)

  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const originUrl = details?.requestingUrl || webContents.getURL() || ''
    const ok = ALLOWED_PERMISSIONS.has(permission) && isAllowedHostUrl(originUrl)
    callback(ok)
  })

  ses.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => {
    return ALLOWED_PERMISSIONS.has(permission) && isAllowedHostUrl(requestingOrigin || '')
  })

  ses.cookies.on('changed', (_event, cookie) => {
    if (syncingCookie) return
    if (cookie.name !== SESSION_COOKIE_NAME) return
    const domain = (cookie.domain || '').replace(/^\./, '').toLowerCase()
    if (!ALLOWED_HOSTS.has(domain)) return
    if (cookieSyncTimer) clearTimeout(cookieSyncTimer)
    cookieSyncTimer = setTimeout(() => {
      void syncTokenFromCookie()
    }, 250)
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
      void syncCookieFromToken('', false)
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
    height: 800,
    minWidth: 980,
    minHeight: 640,
    frame: false,
    backgroundColor: '#0b0c0b',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
      sandbox: false,
    },
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL)
  } else {
    void mainWindow.loadFile(path.resolve(__dirname, '../../dist/index.html'))
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })

  mainWindow.webContents.on('will-attach-webview', (event, webPreferences, params) => {
    delete webPreferences.preload
    webPreferences.nodeIntegration = false
    webPreferences.contextIsolation = true
    webPreferences.sandbox = true
    if (!isAllowedHostUrl(params.src || '')) {
      event.preventDefault()
    }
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
    await syncCookieFromToken(res.token, true)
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
    await syncCookieFromToken(res.token, true)
    const settings = store.getSettings()
    if (!settings.offlineNickname) {
      store.saveSettings({ offlineNickname: res.user.nickname })
    }
    const state = await refreshSiteData()
    return { ok: true, state }
  })

  ipcMain.handle('site:logout', async () => {
    const token = store.getSecrets().siteToken || ''
    await siteApi.logout(token)
    store.saveSecrets({ siteToken: '' })
    store.saveCache({ siteUser: null })
    await syncCookieFromToken('', true)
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
    const manifest = store.getCache().manifest
    const pack = manifest?.packs.find((p) => p.id === packId)
    if (!pack) return { ok: false, error: 'Сборка не найдена в манифесте' }
    const settings = store.getSettings()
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
      const msg = err instanceof Error ? err.message : String(err)
      sendToRenderer('launcher:progress', { stage: 'error', packId, message: msg })
      return { ok: false, error: msg }
    }
  })

  ipcMain.handle('pack:delete', (_e, packId: string) => {
    if (runningPackId === packId) throw new Error('Сначала закройте запущенную игру')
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
    return toggleInstanceMod(store.getInstanceDir(packId), fileName)
  })

  ipcMain.handle('java:detect', async () => {
    const settings = store.getSettings()
    const requiredJava = store.getCache().manifest?.javaVersion || 25
    detectedJava = await findBestJava(store.runtimeDir, requiredJava, settings.javaPath)
    sendToRenderer('launcher:state', buildState())
    return detectedJava
  })

  ipcMain.handle('game:launch', async (_e, packId: string) => {
    if (activeProc && !activeProc.killed) {
      return { ok: false, error: 'Игра уже запущена' }
    }
    const settings = store.getSettings()
    const cache = store.getCache()
    const manifest = cache.manifest
    const mcVersion = manifest?.mcVersion || '26.4'
    const requiredJava = manifest?.javaVersion || 25
    const serverAddress = manifest?.serverAddress || 'maybe-land.ru'
    const sitePack = manifest?.packs.find((p) => p.id === packId)
    const installed = store.getInstalled()[packId]

    const emitProgress = (ev: ProgressEvent) => sendToRenderer('launcher:progress', ev)
    const emitConsole = (line: ConsoleLine) => sendToRenderer('launcher:console', line)

    try {
      // Auto-install site pack if not installed yet
      if (!isBuiltinPack(packId) && !installed) {
        if (!sitePack) return { ok: false, error: 'Сборка недоступна в оффлайне — сначала установите её' }
        await installSitePack(store, settings.siteUrl, sitePack, mcVersion, emitProgress, serverAddress)
      }

      // Resolve auth profile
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
        const nick = settings.offlineNickname.trim() || cache.siteUser?.nickname || 'Player'
        const off = createOfflineProfile(nick)
        profile = { ...off, userType: 'legacy' }
      }

      // Ensure Java
      emitProgress({ stage: 'install-java', packId, message: 'Проверка Java ' + requiredJava + '...', percent: 10 })
      const java = await ensureJava(store.runtimeDir, requiredJava, settings.javaPath, (msg, percent) =>
        emitProgress({ stage: 'install-java', packId, message: msg, percent })
      )
      detectedJava = java

      // Request short-lived passwordless play grant if logged into MaybeLand account (non-blocking)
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
        onExit: () => {
          activeProc = null
          runningPackId = null
          emitProgress({ stage: 'idle', packId, message: 'Готово' })
          sendToRenderer('launcher:state', buildState())
        },
      })

      return { ok: true }
    } catch (err) {
      activeProc = null
      runningPackId = null
      const msg = err instanceof Error ? err.message : String(err)
      emitProgress({ stage: 'error', packId, message: msg })
      emitConsole({ ts: Date.now(), stream: 'stderr', text: 'Ошибка запуска: ' + msg })
      sendToRenderer('launcher:state', buildState())
      return { ok: false, error: msg }
    }
  })

  ipcMain.handle('game:kill', () => {
    if (activeProc && !activeProc.killed) {
      activeProc.kill('SIGTERM')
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
}

app.on('web-contents-created', (_event, contents) => {
  if (contents.getType() !== 'webview') return

  contents.setWindowOpenHandler(({ url }) => {
    if (isAllowedHostUrl(url)) {
      void contents.loadURL(url)
    } else if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  contents.on('will-navigate', (event, url) => {
    if (!isAllowedHostUrl(url)) {
      event.preventDefault()
      if (/^https?:\/\//i.test(url)) {
        void shell.openExternal(url)
      }
    }
  })
})

app.whenReady().then(async () => {
  const dataDir = process.env.MAYBELAND_DATA_DIR || path.join(app.getPath('userData'), 'MaybeLandData')
  store = new LauncherStore(dataDir)
  siteApi = new SiteApiClient(store.getSettings().siteUrl)

  configureWebviewSecurityAndSession()

  // Initial bidirectional session sync
  const savedToken = store.getSecrets().siteToken || ''
  if (savedToken) {
    await syncCookieFromToken(savedToken, false)
  } else {
    await syncTokenFromCookie()
  }

  registerIpc()
  createWindow()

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

app.on('window-all-closed', () => {
  siteApi?.stopLiveStream()
  if (process.platform !== 'darwin') app.quit()
})
