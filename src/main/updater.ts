import { app } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { UpdateState } from '../shared/types'

function formatReleaseNotes(raw: unknown): string | undefined {
  if (!raw) return undefined
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    return trimmed || undefined
  }
  if (Array.isArray(raw)) {
    const parts = raw
      .map((entry) => {
        if (!entry || typeof entry !== 'object') return ''
        const ver = 'version' in entry && entry.version ? String(entry.version) : ''
        const note = 'note' in entry && entry.note ? String(entry.note).trim() : ''
        if (!note) return ''
        return ver ? '<p><strong>v' + ver + '</strong></p>' + note : note
      })
      .filter(Boolean)
    return parts.length ? parts.join('') : undefined
  }
  return undefined
}

function hasBlockmapInfo(info: unknown): boolean {
  if (!info || typeof info !== 'object') return false
  const files = (info as { files?: unknown }).files
  if (!Array.isArray(files)) return false
  return files.some(
    (f) =>
      f &&
      typeof f === 'object' &&
      typeof (f as { blockMapSize?: unknown }).blockMapSize === 'number' &&
      ((f as { blockMapSize: number }).blockMapSize > 0)
  )
}

export function humanizeUpdaterError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '')
  const lower = raw.toLowerCase()
  if (
    lower.includes('enotfound') ||
    lower.includes('econnrefused') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('err_internet_disconnected') ||
    lower.includes('err_network') ||
    lower.includes('net::')
  ) {
    return 'Нет подключения к сети'
  }
  if (lower.includes('403') || lower.includes('429') || lower.includes('rate limit')) {
    return 'Лимит запросов GitHub, попробуйте позже'
  }
  if (
    lower.includes('404') ||
    lower.includes('cannot find latest') ||
    lower.includes('no published versions')
  ) {
    return 'Релиз не найден'
  }
  if (lower.includes('sha512') || lower.includes('checksum')) {
    return 'Ошибка проверки контрольной суммы обновления'
  }
  return 'Не удалось проверить обновления. Попробуйте позже.'
}

export class LauncherUpdater {
  private state: UpdateState
  private readonly emit: (state: UpdateState) => void
  private readonly supported: boolean
  private initialized = false
  private silentCheck = false
  private checking = false
  private installing = false
  private downloading: Promise<unknown> | null = null
  private initialTimer: ReturnType<typeof setTimeout> | null = null
  private periodicInterval: ReturnType<typeof setInterval> | null = null

  constructor(emit: (state: UpdateState) => void) {
    this.emit = emit
    const isPortable = Boolean(process.env.PORTABLE_EXECUTABLE_DIR)
    this.supported = app.isPackaged && !isPortable
    this.state = {
      status: this.supported ? 'idle' : 'unsupported',
      currentVersion: app.getVersion(),
      differential: false,
      message: this.supported
        ? undefined
        : isPortable
          ? 'Автообновление доступно в установленной версии (Setup.exe)'
          : 'Режим разработки',
    }
  }

  getState(): UpdateState {
    return this.state
  }

  private setState(patch: Partial<UpdateState>): void {
    this.state = { ...this.state, ...patch, currentVersion: app.getVersion() }
    this.emit(this.state)
  }

  init(): void {
    if (!this.supported || this.initialized) return
    this.initialized = true

    autoUpdater.autoDownload = false
    autoUpdater.autoInstallOnAppQuit = true
    autoUpdater.allowPrerelease = false
    autoUpdater.disableDifferentialDownload = false

    autoUpdater.on('checking-for-update', () => {
      if (this.silentCheck) return
      this.setState({
        status: 'checking',
        message: 'Проверка обновлений…',
        percent: undefined,
        transferred: undefined,
        total: undefined,
        bytesPerSecond: undefined,
      })
    })

    autoUpdater.on('update-available', (info) => {
      this.setState({
        status: 'available',
        version: info.version,
        releaseNotes: formatReleaseNotes(info.releaseNotes),
        releaseDate: info.releaseDate,
        differential: hasBlockmapInfo(info),
        message: 'Доступна версия ' + info.version,
        percent: 0,
      })
    })

    autoUpdater.on('update-not-available', () => {
      if (this.silentCheck && this.state.status === 'idle') return
      this.setState({
        status: 'not-available',
        version: app.getVersion(),
        message: 'Установлена последняя версия',
        percent: undefined,
        transferred: undefined,
        total: undefined,
        bytesPerSecond: undefined,
      })
    })

    autoUpdater.on('download-progress', (p) => {
      const pct = Math.max(0, Math.min(100, Math.round(p.percent || 0)))
      this.setState({
        status: 'downloading',
        percent: pct,
        transferred: p.transferred,
        total: p.total,
        bytesPerSecond: p.bytesPerSecond,
        message: 'Загрузка обновления: ' + pct + '%',
      })
    })

    autoUpdater.on('update-downloaded', (info) => {
      this.setState({
        status: 'downloaded',
        version: info.version,
        releaseNotes: formatReleaseNotes(info.releaseNotes) ?? this.state.releaseNotes,
        releaseDate: info.releaseDate ?? this.state.releaseDate,
        differential: this.state.differential || hasBlockmapInfo(info),
        percent: 100,
        transferred: this.state.total ?? this.state.transferred,
        bytesPerSecond: undefined,
        message: 'Версия ' + info.version + ' готова к установке',
      })
    })

    autoUpdater.on('error', (err) => {
      if (this.silentCheck) return
      this.setState({
        status: 'error',
        message: humanizeUpdaterError(err),
        percent: undefined,
        bytesPerSecond: undefined,
      })
    })

    // Тихая проверка через 4 секунды после запуска и каждые 4 часа
    this.initialTimer = setTimeout(() => {
      this.initialTimer = null
      void this.checkForUpdates(true)
    }, 4000)

    this.periodicInterval = setInterval(() => {
      if (
        this.state.status === 'downloaded' ||
        this.state.status === 'downloading' ||
        this.state.status === 'checking' ||
        this.checking
      ) {
        return
      }
      void this.checkForUpdates(true)
    }, 4 * 60 * 60 * 1000)
  }

  dispose(): void {
    if (this.initialTimer) {
      clearTimeout(this.initialTimer)
      this.initialTimer = null
    }
    if (this.periodicInterval) {
      clearInterval(this.periodicInterval)
      this.periodicInterval = null
    }
  }

  async checkForUpdates(silent = false): Promise<UpdateState> {
    if (!this.supported) return this.state
    if (
      this.checking ||
      this.state.status === 'downloaded' ||
      this.state.status === 'downloading' ||
      this.state.status === 'checking'
    ) {
      return this.state
    }
    this.checking = true
    this.silentCheck = silent
    try {
      await autoUpdater.checkForUpdates()
    } catch (err) {
      if (!silent) {
        this.setState({ status: 'error', message: humanizeUpdaterError(err) })
      }
    } finally {
      this.checking = false
      this.silentCheck = false
    }
    return this.state
  }

  async downloadUpdate(): Promise<UpdateState> {
    if (!this.supported) return this.state
    if (this.state.status === 'downloaded') return this.state
    try {
      if (!this.downloading) {
        this.setState({
          status: 'downloading',
          percent: this.state.percent ?? 0,
          message: 'Подготовка загрузки…',
        })
        this.downloading = autoUpdater.downloadUpdate().finally(() => {
          this.downloading = null
        })
      }
      await this.downloading
    } catch (err) {
      this.setState({
        status: 'error',
        message: humanizeUpdaterError(err),
        percent: undefined,
        bytesPerSecond: undefined,
      })
    }
    return this.state
  }

  installNow(): void {
    if (!this.supported) return
    if (this.state.status !== 'downloaded') return
    if (this.installing) return
    this.installing = true
    autoUpdater.quitAndInstall(false, true)
  }
}
