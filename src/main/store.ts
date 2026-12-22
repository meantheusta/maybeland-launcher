import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type {
  InstalledPackMeta,
  LauncherManifest,
  LauncherSettings,
  MicrosoftAccount,
  NewsItem,
  ServerStatus,
  SiteUser,
} from '../shared/types'

export interface SecretData {
  siteToken?: string
  msAccount?: MicrosoftAccount | null
}

export interface CacheData {
  manifest?: LauncherManifest | null
  siteUser?: SiteUser | null
  status?: ServerStatus | null
  news?: NewsItem[]
}

const totalMemMb = Math.max(2048, Math.round(os.totalmem() / 1024 / 1024))
const defaultMaxMem = Math.min(8192, Math.max(2048, Math.round((totalMemMb * 0.45) / 512) * 512))

export const DEFAULT_SETTINGS: LauncherSettings = {
  theme: 'dark',
  authMode: 'offline',
  offlineNickname: '',
  selectedPackId: 'vanilla-26.4',
  minMemoryMb: Math.min(2048, defaultMaxMem),
  maxMemoryMb: defaultMaxMem,
  width: 1280,
  height: 720,
  fullscreen: false,
  jvmArgs: '',
  javaPath: '',
  siteUrl: 'https://maybe-land.ru',
}

interface SafeStorageLike {
  isEncryptionAvailable(): boolean
  encryptString(plainText: string): Buffer
  decryptString(encrypted: Buffer): string
}

function getSafeStorage(): SafeStorageLike | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const electron = require('electron')
    if (electron?.safeStorage?.isEncryptionAvailable?.()) {
      return electron.safeStorage as SafeStorageLike
    }
  } catch {
    // Not in Electron or keyring unavailable
  }
  return null
}

export class LauncherStore {
  readonly dataDir: string
  readonly minecraftDir: string
  readonly instancesDir: string
  readonly runtimeDir: string
  readonly downloadsDir: string

  private settingsFile: string
  private secretsFile: string
  private cacheFile: string
  private installedFile: string

  constructor(dataDir: string) {
    this.dataDir = path.resolve(dataDir)
    this.minecraftDir = path.join(this.dataDir, 'minecraft')
    this.instancesDir = path.join(this.dataDir, 'instances')
    this.runtimeDir = path.join(this.dataDir, 'runtime')
    this.downloadsDir = path.join(this.dataDir, 'downloads')

    for (const dir of [this.dataDir, this.minecraftDir, this.instancesDir, this.runtimeDir, this.downloadsDir]) {
      fs.mkdirSync(dir, { recursive: true })
    }

    this.settingsFile = path.join(this.dataDir, 'settings.json')
    this.secretsFile = path.join(this.dataDir, 'secrets.json')
    this.cacheFile = path.join(this.dataDir, 'cache.json')
    this.installedFile = path.join(this.dataDir, 'installed.json')
  }

  private readJson<T>(file: string, fallback: T): T {
    try {
      if (!fs.existsSync(file)) return fallback
      const raw = fs.readFileSync(file, 'utf8')
      return JSON.parse(raw) as T
    } catch {
      return fallback
    }
  }

  private writeJson(file: string, data: unknown): void {
    const tmp = file + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8')
    fs.renameSync(tmp, file)
  }

  getSettings(): LauncherSettings {
    const saved = this.readJson<Partial<LauncherSettings>>(this.settingsFile, {})
    return { ...DEFAULT_SETTINGS, ...saved }
  }

  saveSettings(patch: Partial<LauncherSettings>): LauncherSettings {
    const next = { ...this.getSettings(), ...patch }
    this.writeJson(this.settingsFile, next)
    return next
  }

  getSecrets(): SecretData {
    const raw = this.readJson<{ encrypted?: string; plain?: SecretData }>(this.secretsFile, {})
    if (raw.encrypted) {
      const ss = getSafeStorage()
      if (ss) {
        try {
          const decoded = ss.decryptString(Buffer.from(raw.encrypted, 'base64'))
          return JSON.parse(decoded) as SecretData
        } catch {
          return {}
        }
      }
      return {}
    }
    return raw.plain || {}
  }

  saveSecrets(patch: Partial<SecretData>): SecretData {
    const next: SecretData = { ...this.getSecrets(), ...patch }
    const ss = getSafeStorage()
    if (ss) {
      const enc = ss.encryptString(JSON.stringify(next)).toString('base64')
      this.writeJson(this.secretsFile, { encrypted: enc })
    } else {
      this.writeJson(this.secretsFile, { plain: next })
    }
    return next
  }

  getCache(): CacheData {
    return this.readJson<CacheData>(this.cacheFile, {})
  }

  saveCache(patch: Partial<CacheData>): CacheData {
    const next = { ...this.getCache(), ...patch }
    this.writeJson(this.cacheFile, next)
    return next
  }

  getInstalled(): Record<string, InstalledPackMeta> {
    return this.readJson<Record<string, InstalledPackMeta>>(this.installedFile, {})
  }

  setInstalledPack(pack: InstalledPackMeta): Record<string, InstalledPackMeta> {
    const all = this.getInstalled()
    all[pack.packId] = pack
    this.writeJson(this.installedFile, all)
    return all
  }

  removeInstalledPack(packId: string): Record<string, InstalledPackMeta> {
    const all = this.getInstalled()
    delete all[packId]
    this.writeJson(this.installedFile, all)
    return all
  }

  getInstanceDir(packId: string): string {
    if (typeof packId !== 'string') {
      throw new Error('Некорректный идентификатор сборки')
    }
    const trimmed = packId.trim()
    if (
      !trimmed ||
      trimmed === '.' ||
      trimmed === '..' ||
      trimmed.includes("/") ||
      trimmed.includes(String.fromCharCode(92)) ||
      trimmed.includes(String.fromCharCode(0)) ||
      trimmed.includes('..')
    ) {
      throw new Error('Недопустимый идентификатор сборки: ' + packId)
    }
    const safe = trimmed.replace(/[^a-zA-Z0-9._-]/g, '_')
    if (!safe || safe === '.' || safe === '..') {
      throw new Error('Недопустимый идентификатор сборки: ' + packId)
    }
    const base = path.resolve(this.instancesDir)
    const resolved = path.resolve(base, safe)
    if (resolved === base || !resolved.startsWith(base + path.sep)) {
      throw new Error('Выход за пределы каталога сборок: ' + packId)
    }
    return resolved
  }
}
