import { app } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { UpdateState } from '../shared/types'

export class LauncherUpdater {
  private state: UpdateState
  private readonly emit: (state: UpdateState) => void
  private readonly supported: boolean
  private initialized = false

  constructor(emit: (state: UpdateState) => void) {
    this.emit = emit
    const isPortable = Boolean(process.env.PORTABLE_EXECUTABLE_DIR)
    this.supported = app.isPackaged && !isPortable
    this.state = {
      status: this.supported ? 'idle' : 'unsupported',
      currentVersion: app.getVersion(),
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

    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = true
    autoUpdater.allowPrerelease = false

    autoUpdater.on('checking-for-update', () => {
      this.setState({ status: 'checking', message: 'Проверка обновлений…', percent: undefined })
    })

    autoUpdater.on('update-available', (info) => {
      this.setState({
        status: 'available',
        version: info.version,
        message: 'Найдена версия ' + info.version + ', скачивание…',
        percent: 0,
      })
    })

    autoUpdater.on('update-not-available', () => {
      this.setState({
        status: 'not-available',
        version: app.getVersion(),
        message: 'Установлена последняя версия',
        percent: undefined,
      })
    })

    autoUpdater.on('download-progress', (p) => {
      this.setState({
        status: 'downloading',
        percent: Math.max(0, Math.min(100, Math.round(p.percent || 0))),
        message: 'Загрузка обновления: ' + Math.round(p.percent || 0) + '%',
      })
    })

    autoUpdater.on('update-downloaded', (info) => {
      this.setState({
        status: 'downloaded',
        version: info.version,
        percent: 100,
        message: 'Версия ' + info.version + ' готова к установке',
      })
    })

    autoUpdater.on('error', (err) => {
      const msg = err instanceof Error ? err.message : String(err || 'Ошибка проверки обновлений')
      this.setState({ status: 'error', message: msg, percent: undefined })
    })

    // Тихая проверка через 5 секунд после запуска и каждые 4 часа
    setTimeout(() => {
      void this.checkForUpdates(true)
    }, 5000)

    setInterval(() => {
      void this.checkForUpdates(true)
    }, 4 * 60 * 60 * 1000)
  }

  async checkForUpdates(silent = false): Promise<UpdateState> {
    if (!this.supported) return this.state
    try {
      await autoUpdater.checkForUpdates()
    } catch (err) {
      if (!silent) {
        const msg = err instanceof Error ? err.message : String(err)
        this.setState({ status: 'error', message: msg })
      }
    }
    return this.state
  }

  installNow(): void {
    if (!this.supported) return
    autoUpdater.quitAndInstall(false, true)
  }
}
