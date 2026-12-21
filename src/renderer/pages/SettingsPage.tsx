import React from 'react'
import { Lock, RefreshCw } from 'lucide-react'
import type { LauncherSettings, LauncherState, UpdateState } from '../../shared/types'
import { useSession } from '../../site/lib/state'

interface SettingsPageProps {
  state: LauncherState
  onSave: (patch: Partial<LauncherSettings>) => void
  onDetectJava: () => void
  updateState?: UpdateState | null
  onCheckUpdates?: () => void
  onInstallUpdate?: () => void
}

const RAM_PRESETS = [2048, 4096, 6144, 8192, 12288]
const RES_PRESETS = [
  { label: '1280×720', w: 1280, h: 720 },
  { label: '1600×900', w: 1600, h: 900 },
  { label: '1920×1080', w: 1920, h: 1080 },
  { label: '2560×1440', w: 2560, h: 1440 },
]

export const SettingsPage: React.FC<SettingsPageProps> = ({
  state,
  onSave,
  onDetectJava,
  updateState,
  onCheckUpdates,
  onInstallUpdate,
}) => {
  const session = useSession()
  const { settings, systemMemoryMb, detectedJava, dataDir, manifest } = state
  const siteUser = session.user || state.siteUser
  const lockedNick = siteUser?.nickname?.trim() || ''

  const maxAllowed = Math.max(2048, Math.min(32768, Math.floor((systemMemoryMb * 0.85) / 512) * 512))
  const requiredJava = manifest?.javaVersion || 25

  return (
    <div className="ml-settings-wrap">
      <div className="ml-page-head" style={{ marginBottom: 0 }}>
        <h1 className="ml-page-title">Настройки</h1>
      </div>

      <section className="ml-settings-group">
        <div className="ml-settings-group-head">
          <span>Профиль Minecraft</span>
          <span className="mono">{settings.authMode === 'online' ? 'Microsoft' : 'Оффлайн'}</span>
        </div>

        <div className="ml-settings-row">
          <div>
            <div className="ml-settings-label">Режим входа</div>
          </div>
          <div className="ml-seg">
            <button
              type="button"
              className={settings.authMode === 'offline' ? 'active' : ''}
              onClick={() => onSave({ authMode: 'offline' })}
            >
              Оффлайн
            </button>
            <button
              type="button"
              className={settings.authMode === 'online' ? 'active' : ''}
              onClick={() => onSave({ authMode: 'online' })}
            >
              Microsoft
            </button>
          </div>
        </div>

        {settings.authMode === 'offline' && (
          <div className="ml-settings-row">
            <div>
              <div className="ml-settings-label">Оффлайн-ник</div>
              {lockedNick && (
                <div className="ml-settings-hint">Привязан к аккаунту MaybeLand</div>
              )}
            </div>
            {lockedNick ? (
              <div className="ml-nick-locked" style={{ maxWidth: 220, flex: '0 1 220px' }}>
                <span>{lockedNick}</span>
                <Lock size={13} />
              </div>
            ) : (
              <input
                className="ml-nick-input"
                style={{ maxWidth: 220, flex: '0 1 220px' }}
                value={settings.offlineNickname}
                maxLength={16}
                spellCheck={false}
                placeholder="Никнейм"
                onChange={(e) => onSave({ offlineNickname: e.target.value })}
              />
            )}
          </div>
        )}
      </section>

      <section className="ml-settings-group">
        <div className="ml-settings-group-head">
          <span>Память (ОЗУ)</span>
          <span className="mono">
            {settings.maxMemoryMb} МБ / {systemMemoryMb} МБ
          </span>
        </div>

        <div className="ml-settings-row col">
          <input
            className="ml-range"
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
          <div className="row between" style={{ gap: 10 }}>
            <div className="ml-preset-row">
              {RAM_PRESETS.filter((v) => v <= maxAllowed).map((mb) => (
                <button
                  key={mb}
                  type="button"
                  className={'ml-preset-btn' + (settings.maxMemoryMb === mb ? ' active' : '')}
                  onClick={() => onSave({ maxMemoryMb: mb, minMemoryMb: Math.min(settings.minMemoryMb, mb) })}
                >
                  {mb / 1024} ГБ
                </button>
              ))}
            </div>
            <span className="mono dim" style={{ fontSize: '0.74rem' }}>
              -Xms {settings.minMemoryMb}M · -Xmx {settings.maxMemoryMb}M
            </span>
          </div>
        </div>
      </section>

      <section className="ml-settings-group">
        <div className="ml-settings-group-head">
          <span>Окно игры</span>
        </div>

        <div className="ml-settings-row col">
          <div className="row between" style={{ gap: 12 }}>
            <div className="row" style={{ gap: 8 }}>
              <input
                className="input mono"
                style={{ width: 96 }}
                type="number"
                min={640}
                max={7680}
                value={settings.width}
                aria-label="Ширина"
                onChange={(e) => onSave({ width: Number(e.target.value) || 1280 })}
              />
              <span className="dim">×</span>
              <input
                className="input mono"
                style={{ width: 96 }}
                type="number"
                min={480}
                max={4320}
                value={settings.height}
                aria-label="Высота"
                onChange={(e) => onSave({ height: Number(e.target.value) || 720 })}
              />
            </div>

            <div className="ml-preset-row">
              {RES_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className={
                    'ml-preset-btn' +
                    (settings.width === p.w && settings.height === p.h ? ' active' : '')
                  }
                  onClick={() => onSave({ width: p.w, height: p.h })}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="ml-settings-row">
          <div className="ml-settings-label">Полноэкранный режим</div>
          <label className="ml-switch">
            <input
              type="checkbox"
              checked={settings.fullscreen}
              onChange={(e) => onSave({ fullscreen: e.target.checked })}
            />
            <span className="ml-switch-track" />
          </label>
        </div>
      </section>

      <section className="ml-settings-group">
        <div className="ml-settings-group-head">
          <span>Java и JVM</span>
          <span className={'badge ' + (detectedJava && detectedJava.major >= requiredJava ? 'ok' : 'warn')}>
            {detectedJava
              ? 'Java ' + detectedJava.major + ' (' + detectedJava.version + ')'
              : 'Автозагрузка Java ' + requiredJava}
          </span>
        </div>

        <div className="ml-settings-row col">
          <div className="ml-settings-label">Путь к Java</div>
          <div className="row" style={{ gap: 8 }}>
            <input
              className="input mono"
              style={{ flex: 1 }}
              value={settings.javaPath}
              spellCheck={false}
              placeholder="Автоматически"
              onChange={(e) => onSave({ javaPath: e.target.value })}
            />
            <button type="button" className="btn sm" onClick={onDetectJava}>
              <RefreshCw size={13} />
              <span>Найти</span>
            </button>
          </div>
        </div>

        <div className="ml-settings-row col">
          <div className="ml-settings-label">Аргументы JVM</div>
          <input
            className="input mono"
            value={settings.jvmArgs}
            spellCheck={false}
            placeholder="-XX:+UseG1GC"
            onChange={(e) => onSave({ jvmArgs: e.target.value })}
          />
        </div>
      </section>

      <section className="ml-settings-group">
        <div className="ml-settings-group-head">
          <span>Приложение</span>
          {updateState?.currentVersion && <span className="mono">v{updateState.currentVersion}</span>}
        </div>

        {updateState && (
          <div className="ml-settings-row">
            <div>
              <div className="ml-settings-label">Обновления</div>
              <div className="ml-settings-hint">
                {updateState.status === 'checking' && 'Проверка…'}
                {updateState.status === 'available' && 'Доступна v' + updateState.version}
                {updateState.status === 'downloading' &&
                  'Загрузка v' + updateState.version + ' (' + (updateState.percent || 0) + '%)'}
                {updateState.status === 'downloaded' && 'Готова v' + updateState.version}
                {updateState.status === 'not-available' && 'Последняя версия'}
                {updateState.status === 'error' && (updateState.message || 'Ошибка проверки')}
                {updateState.status === 'unsupported' && 'Установочная сборка для автообновления'}
                {updateState.status === 'idle' && 'Готово к проверке'}
              </div>
            </div>
            <div className="row" style={{ gap: 6 }}>
              {updateState.status === 'downloaded' && onInstallUpdate ? (
                <button type="button" className="btn go sm" onClick={onInstallUpdate}>
                  Установить
                </button>
              ) : (
                onCheckUpdates && (
                  <button
                    type="button"
                    className="btn sm"
                    disabled={updateState.status === 'checking' || updateState.status === 'downloading'}
                    onClick={onCheckUpdates}
                  >
                    <RefreshCw size={13} />
                    <span>Проверить</span>
                  </button>
                )
              )}
            </div>
          </div>
        )}

        <div className="ml-settings-row col">
          <div className="ml-settings-label">Папка данных</div>
          <div className="mono dim" style={{ fontSize: '0.78rem', wordBreak: 'break-all' }}>
            {dataDir}
          </div>
        </div>
      </section>
    </div>
  )
}
