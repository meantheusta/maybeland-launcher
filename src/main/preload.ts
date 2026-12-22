import { contextBridge, ipcRenderer } from 'electron'
import type {
  ConsoleLine,
  DeviceCodePrompt,
  LauncherSettings,
  LauncherState,
  ModItem,
  ProgressEvent,
  UpdateState,
} from '../shared/types'

export interface MaybeLandBridge {
  onNavigate: (cb: (route: string) => void) => () => void
  getUpdateState: () => Promise<UpdateState>
  checkUpdates: () => Promise<UpdateState>
  downloadUpdate: () => Promise<UpdateState>
  installUpdate: () => Promise<void>
  onUpdateStatus: (cb: (st: UpdateState) => void) => () => void
  getState: () => Promise<LauncherState>
  refreshSite: () => Promise<LauncherState>
  saveSettings: (patch: Partial<LauncherSettings>) => Promise<LauncherSettings>
  siteLogin: (
    nickname: string,
    password: string
  ) => Promise<
    | { ok: true; state: LauncherState }
    | { ok: false; twoFactor?: boolean; ticket?: string; error?: string }
  >
  site2fa: (ticket: string, code: string) => Promise<{ ok: boolean; state?: LauncherState; error?: string }>
  siteVerify2fa: (ticket: string, code: string) => Promise<{ ok: boolean; state?: LauncherState; error?: string }>
  sitePasskeyLogin: () => Promise<{ ok: boolean; state?: LauncherState; cancelled?: boolean; error?: string }>
  sitePasskeyRegister: (keyName?: string) => Promise<{ ok: boolean; cancelled?: boolean; error?: string }>
  siteBrowserSso: () => Promise<{ ok: boolean; state?: LauncherState; cancelled?: boolean; error?: string }>
  siteCancelBrowserSso: () => Promise<void>
  siteLogout: () => Promise<LauncherState>
  msStartDeviceCode: () => Promise<{ ok: boolean; prompt?: DeviceCodePrompt; error?: string }>
  msCancelDeviceCode: () => Promise<void>
  msLogout: () => Promise<LauncherState>
  packInstall: (packId: string) => Promise<{ ok: boolean; state?: LauncherState; error?: string }>
  packDelete: (packId: string) => Promise<LauncherState>
  packOpenFolder: (packId: string) => Promise<void>
  packListMods: (packId: string) => Promise<ModItem[]>
  packToggleMod: (packId: string, fileName: string) => Promise<ModItem[]>
  gameLaunch: (packId: string) => Promise<{ ok: boolean; error?: string }>
  gameKill: () => Promise<void>
  detectJava: () => Promise<{ path: string; major: number; version: string } | null>
  pickJavaPath: () => Promise<string | null>
  openDataDir: () => Promise<void>
  openModsFolder: (packId: string) => Promise<void>
  buildDiagnostics: (logs: ConsoleLine[]) => Promise<string>
  clearLastCrash: () => Promise<LauncherState>
  openExternal: (url: string) => Promise<void>
  windowMinimize: () => Promise<void>
  windowMaximize: () => Promise<void>
  windowClose: () => Promise<void>
  onProgress: (cb: (ev: ProgressEvent) => void) => () => void
  onConsole: (cb: (line: ConsoleLine) => void) => () => void
  onStateChanged: (cb: (state: LauncherState) => void) => () => void
  onMsAuthDone: (cb: (res: { ok: boolean; error?: string }) => void) => () => void
}

const bridge: MaybeLandBridge = {
  getState: () => ipcRenderer.invoke('state:get'),
  refreshSite: () => ipcRenderer.invoke('site:refresh'),
  saveSettings: (patch) => ipcRenderer.invoke('settings:save', patch),
  siteLogin: (nickname, password) => ipcRenderer.invoke('site:login', nickname, password),
  site2fa: (ticket, code) => ipcRenderer.invoke('site:2fa', ticket, code),
  siteVerify2fa: (ticket, code) => ipcRenderer.invoke('site:2fa', ticket, code),
  sitePasskeyLogin: () => ipcRenderer.invoke('site:passkeyLogin'),
  sitePasskeyRegister: (keyName) => ipcRenderer.invoke('site:passkeyRegister', keyName),
  siteBrowserSso: () => ipcRenderer.invoke('site:browserSso'),
  siteCancelBrowserSso: () => ipcRenderer.invoke('site:cancelBrowserSso'),
  siteLogout: () => ipcRenderer.invoke('site:logout'),
  msStartDeviceCode: () => ipcRenderer.invoke('ms:startDeviceCode'),
  msCancelDeviceCode: () => ipcRenderer.invoke('ms:cancelDeviceCode'),
  msLogout: () => ipcRenderer.invoke('ms:logout'),
  packInstall: (packId) => ipcRenderer.invoke('pack:install', packId),
  packDelete: (packId) => ipcRenderer.invoke('pack:delete', packId),
  packOpenFolder: (packId) => ipcRenderer.invoke('pack:openFolder', packId),
  packListMods: (packId) => ipcRenderer.invoke('pack:listMods', packId),
  packToggleMod: (packId, fileName) => ipcRenderer.invoke('pack:toggleMod', packId, fileName),
  gameLaunch: (packId) => ipcRenderer.invoke('game:launch', packId),
  gameKill: () => ipcRenderer.invoke('game:kill'),
  detectJava: () => ipcRenderer.invoke('java:detect'),
  pickJavaPath: () => ipcRenderer.invoke('java:pick'),
  openDataDir: () => ipcRenderer.invoke('shell:openDataDir'),
  openModsFolder: (packId) => ipcRenderer.invoke('pack:openModsFolder', packId),
  buildDiagnostics: (logs) => ipcRenderer.invoke('diagnostics:build', logs),
  clearLastCrash: () => ipcRenderer.invoke('game:clearCrash'),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  windowMinimize: () => ipcRenderer.invoke('window:minimize'),
  windowMaximize: () => ipcRenderer.invoke('window:maximize'),
  windowClose: () => ipcRenderer.invoke('window:close'),
  onNavigate: (cb: (route: string) => void) => {
    const h = (_e: Electron.IpcRendererEvent, route: string) => cb(route)
    ipcRenderer.on('launcher:navigate', h)
    return () => ipcRenderer.removeListener('launcher:navigate', h)
  },
  getUpdateState: () => ipcRenderer.invoke('updater:getState'),
  checkUpdates: () => ipcRenderer.invoke('updater:check'),
  downloadUpdate: () => ipcRenderer.invoke('updater:download'),
  installUpdate: () => ipcRenderer.invoke('updater:install'),
  onUpdateStatus: (cb: (st: UpdateState) => void) => {
    const h = (_e: Electron.IpcRendererEvent, st: UpdateState) => cb(st)
    ipcRenderer.on('updater:status', h)
    return () => ipcRenderer.removeListener('updater:status', h)
  },
  onProgress: (cb) => {
    const handler = (_e: Electron.IpcRendererEvent, ev: ProgressEvent) => cb(ev)
    ipcRenderer.on('launcher:progress', handler)
    return () => ipcRenderer.removeListener('launcher:progress', handler)
  },
  onConsole: (cb) => {
    const handler = (_e: Electron.IpcRendererEvent, line: ConsoleLine) => cb(line)
    ipcRenderer.on('launcher:console', handler)
    return () => ipcRenderer.removeListener('launcher:console', handler)
  },
  onStateChanged: (cb) => {
    const handler = (_e: Electron.IpcRendererEvent, state: LauncherState) => cb(state)
    ipcRenderer.on('launcher:state', handler)
    return () => ipcRenderer.removeListener('launcher:state', handler)
  },
  onMsAuthDone: (cb) => {
    const handler = (_e: Electron.IpcRendererEvent, res: { ok: boolean; error?: string }) => cb(res)
    ipcRenderer.on('ms:authDone', handler)
    return () => ipcRenderer.removeListener('ms:authDone', handler)
  },
}

contextBridge.exposeInMainWorld('maybeland', bridge)
