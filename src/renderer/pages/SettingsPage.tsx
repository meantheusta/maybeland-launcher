import React from 'react'
import { RefreshCw } from 'lucide-react'
import type { LauncherSettings, LauncherState, UpdateState } from '../../shared/types'

interface SettingsPageProps {
  state: LauncherState
  onSave: (patch: Partial<LauncherSettings>) => void
  onDetectJava: () => void
  updateState?: UpdateState | null
  onCheckUpdates?: () => void
  onInstallUpdate?: () => void
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ state, onSave, onDetectJava, updateState, onCheckUpdates, onInstallUpdate }) => {
  const { settings, systemMemoryMb, detectedJava, dataDir, manifest } = state
  const maxAllowed = Math.max(2048, Math.min(32768, Math.floor((systemMemoryMb * 0.85) / 512) * 512))
  const requiredJava = manifest?.javaVersion || 25

  return (
    <div className="stack">
      <h2 className="display">Настройки</h2>

      <section className="panel stack">
        <div className="panel-title">
          <span>Память (ОЗУ)</span>
          <span className="mono dim">
            {settings.maxMemoryMb} МБ / всего {systemMemoryMb} МБ
          </span>
        </div>

        <input
          className="range"
          type="range"
          min={1024}
          max={maxAllowed}
          step={512}
          value={settings.maxMemoryMb}
          onChange={(e) => {
            const maxMemoryMb = Number(e.target.value)
            const minMemoryMb = Math.min(settings.minMemoryMb, maxMemoryMb)
            onSave({ maxMemoryMb, minMemoryMb })
          }}
        />
        <div className="row between mono dim" style={{ fontSize: '0.78rem' }}>
          <span>Минимум (-Xms): {settings.minMemoryMb} МБ</span>
          <span>Максимум (-Xmx): {settings.maxMemoryMb} МБ</span>
        </div>
      </section>

      <section className="panel stack">
        <div className="panel-title">
          <span>Окно игры</span>
        </div>

        <div className="grid-2">
          <div className="stack">
            <label className="dim">Ширина</label>
            <input
              className="input mono"
              type="number"
              min={640}
              max={7680}
              value={settings.width}
              onChange={(e) => onSave({ width: Number(e.target.value) || 1280 })}
            />
          </div>
          <div className="stack">
            <label className="dim">Высота</label>
            <input
              className="input mono"
              type="number"
              min={480}
              max={4320}
              value={settings.height}
              onChange={(e) => onSave({ height: Number(e.target.value) || 720 })}
            />
          </div>
        </div>

        <label className="row" style={{ cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={settings.fullscreen}
            onChange={(e) => onSave({ fullscreen: e.target.checked })}
          />
          <span>Полноэкранный режим</span>
        </label>

        <div className="dim" style={{ fontSize: '0.82rem' }}>
          Сервер <span className="mono">{manifest?.serverAddress || 'maybe-land.ru'}</span> автоматически
          добавляется первой строкой в список серверов игры (<span className="mono">servers.dat</span>).
        </div>
      </section>

      <section className="panel stack">
        <div className="panel-title">
          <span>Java и JVM</span>
          <span className={'badge ' + (detectedJava && detectedJava.major >= requiredJava ? 'ok' : 'warn')}>
            {detectedJava
              ? 'Java ' + detectedJava.major + ' (' + detectedJava.version + ')'
              : 'Автозагрузка Java ' + requiredJava}
          </span>
        </div>

        <div className="stack">
          <label className="dim">
            Путь к java / javaw.exe (пусто — автопоиск и автоскачивание Temurin {requiredJava})
          </label>
          <div className="row">
            <input
              className="input mono"
              style={{ flex: 1 }}
              value={settings.javaPath}
              placeholder="Авто"
              onChange={(e) => onSave({ javaPath: e.target.value })}
            />
            <button className="btn sm" onClick={onDetectJava}>
              <RefreshCw size={13} />
              <span>Проверить</span>
            </button>
          </div>
        </div>

        <div className="stack">
          <label className="dim">Дополнительные аргументы JVM</label>
          <input
            className="input mono"
            value={settings.jvmArgs}
            placeholder="-XX:+UseG1GC"
            onChange={(e) => onSave({ jvmArgs: e.target.value })}
          />
        </div>

        <div className="dim mono" style={{ fontSize: '0.78rem' }}>
          Папка данных: {dataDir}
        </div>
      </section>

      <section className="panel stack">
        <div className="panel-title">
          <span>Обновления лаунчера</span>
          <span className="mono dim">v{updateState?.currentVersion || '1.2.0'}</span>
        </div>
        <div className="row between" style={{ gap: 10, flexWrap: 'wrap' }}>
          <span className="dim" style={{ fontSize: '0.86rem' }}>
            {updateState?.message || 'Автоматические обновления через maybe-land.ru'}
          </span>
          <div className="row" style={{ gap: 8 }}>
            {updateState?.status === 'downloaded' ? (
              <button className="btn go sm" onClick={onInstallUpdate}>
                Установить и перезапустить
              </button>
            ) : (
              <button
                className="btn sm"
                disabled={updateState?.status === 'checking' || updateState?.status === 'downloading' || updateState?.status === 'unsupported'}
                onClick={onCheckUpdates}
              >
                <RefreshCw size={13} />
                <span>{updateState?.status === 'checking' ? 'Проверка…' : 'Проверить обновления'}</span>
              </button>
            )}
          </div>
        </div>
        {updateState?.status === 'downloading' && typeof updateState.percent === 'number' && (
          <div className="progress-track">
            <div className="progress-fill" style={{ width: updateState.percent + '%' }} />
          </div>
        )}
      </section>
    </div>
  )
}
