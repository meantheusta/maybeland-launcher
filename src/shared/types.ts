export type ThemeMode = 'dark' | 'light'
export type AuthMode = 'online' | 'offline'
export type LoaderType = 'vanilla' | 'fabric' | 'neoforge'
export type ArchiveType = 'rar' | 'zip' | 'mrpack'

export interface PackFileEntry {
  id: string
  name: string
  url: string
  size: number
  sha256: string
  loader: string
  archiveType: ArchiveType
}

export interface SitePack {
  id: string
  title: string
  description: string
  image: string
  position: number
  createdAt: number | string
  files: PackFileEntry[]
}

export interface SiteMod {
  id: string
  ref: string
  category: string
  title: string
  description: string
  image: string
  icon: string
  url: string
  downloads: number
  builds?: Record<string, { version: string; file: string; url: string }>
}

export interface LauncherManifest {
  mcVersion: string
  serverAddress: string
  defaultLoader: string
  javaVersion: number
  packs: SitePack[]
  mods: SiteMod[]
}

export interface InstalledPackMeta {
  packId: string
  title: string
  mcVersion: string
  loader: LoaderType
  fileId?: string
  fileName?: string
  sha256?: string
  installedAt: number
}

export interface ModItem {
  fileName: string
  enabled: boolean
  size: number
}

export interface SiteUser {
  nickname: string
  role: string
  approved?: boolean
  clan?: { id?: string; name?: string; tag?: string; color?: string } | null
  tags?: { active?: string; list?: { id: string; display?: string; name?: string }[] } | null
  profile?: Record<string, unknown> | null
  stats?: {
    totalPlayTimeSeconds?: number
    blocksBroken?: number
    joinCount?: number
    online?: boolean
    lastSeenAt?: number
  } | null
  permissions?: string[]
}

export interface ServerPlayer {
  nickname: string
  ping?: number
  dimensionId?: string
  headImageUrl?: string
  customTag?: string
  totalPlayTimeSeconds?: number
}

export interface ServerStatus {
  online: boolean
  onlinePlayers: ServerPlayer[]
  onlineCount: number
  maxPlayers?: number
  tps?: number
  serverAddress: string
  offlineFallback?: boolean
}

export interface NewsItem {
  id: string
  title: string
  body: string
  author: string
  createdAt: number
  kind?: string
  views?: number
}

export interface MicrosoftAccount {
  uuid: string
  name: string
  accessToken: string
  refreshToken: string
  expiresAt: number
}

export interface DeviceCodePrompt {
  userCode: string
  verificationUri: string
  expiresIn: number
  interval: number
  message: string
}

export interface LauncherSettings {
  theme: ThemeMode
  authMode: AuthMode
  offlineNickname: string
  selectedPackId: string
  minMemoryMb: number
  maxMemoryMb: number
  width: number
  height: number
  fullscreen: boolean
  jvmArgs: string
  javaPath: string
  siteUrl: string
}

export type LaunchStage =
  | 'idle'
  | 'download-pack'
  | 'extract-pack'
  | 'install-java'
  | 'install-minecraft'
  | 'install-fabric'
  | 'launching'
  | 'running'
  | 'error'

export interface ProgressEvent {
  stage: LaunchStage
  packId?: string
  message: string
  percent?: number
  current?: number
  total?: number
}

export interface ConsoleLine {
  ts: number
  stream: 'stdout' | 'stderr' | 'system'
  text: string
}

export interface CrashInfo {
  packId: string
  exitCode: number | null
  timestamp: number
  summary: string
}

export interface LauncherState {
  settings: LauncherSettings
  siteUser: SiteUser | null
  siteOnline: boolean
  msAccount: Omit<MicrosoftAccount, 'accessToken' | 'refreshToken'> | null
  manifest: LauncherManifest | null
  installed: Record<string, InstalledPackMeta>
  status: ServerStatus
  news: NewsItem[]
  runningPackId: string | null
  dataDir: string
  systemMemoryMb: number
  detectedJava: { path: string; major: number; version: string } | null
  lastCrash?: CrashInfo | null
}

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error'
  | 'unsupported'

export interface UpdateState {
  status: UpdateStatus
  currentVersion: string
  version?: string
  percent?: number
  transferred?: number
  total?: number
  bytesPerSecond?: number
  releaseNotes?: string
  releaseDate?: string
  differential?: boolean
  message?: string
}
