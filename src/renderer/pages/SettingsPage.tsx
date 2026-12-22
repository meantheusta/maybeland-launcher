import React, { useState } from 'react'
import { Check, Copy, FolderOpen, RefreshCw, Search, Terminal } from 'lucide-react'
import type { LauncherSettings, LauncherState, UpdateState } from '../../shared/types'

interface SettingsPageProps {
  state: LauncherState
  updateState: UpdateState | null
  onSaveSettings: (patch: Partial<LauncherSettings>) => void
  onOpenMsLogin: () => void
  onMsLogout: () => void
  onOpenConsole: () => void
  onCopyDiagnostics: () => Promise<boolean>
  onCheckUpdates: () => void
  onOpenUpdateModal: () => void
}

const RAM_PRESETS = [2048, 4096, 6144, 8192, 12288]
const JVM_PRESETS: { label: string; args: string }[] = [
  { label: 'Стандарт', args: '' },
  { label: 'G1GC', args: '-XX:+UseG1GC -XX:MaxGCPauseMillis=50' },
  { label: 'ZGC', args: '-XX:+UseZGC -XX:+ZGenerational' },
]

export const SettingsPage: React.FC<SettingsPageProps> = ({
  state,
  updateState,
  onSaveSettings,
  onOpenMsLogin,
  onMsLogout,
  onOpenConsole,
  onCopyDiagnostics,
  onCheckUpdates,
  onOpenUpdateModal,
}) => {
  const { settings, systemMemoryMb, detectedJava, siteUser, msAccount } = state
  const maxAllowedRam = Math.min(16384, Math.max(4096, Math.floor(systemMemoryMb * 0.75 / 512) * 512))
  const ramPct = Math.round((settings.maxMemoryMb / Math.max(1024, systemMemoryMb)) * 100)
  const [diagCopied, setDiagCopied] = useState(false)
  const [detecting, setDetecting] = useState(false)

  const detectJava = async () => {
    setDetecting(true)
    const found = await window.maybeland.detectJava()
    setDetecting(false)
    if (found?.path) onSaveSettings({ javaPath: found.path })
  }

  const pickJava = async () => {
    const picked = await window.maybeland.pickJavaPath()
    if (picked) onSaveSettings({ javaPath: picked })
  }

  return (
    <div className="ml-page">
      <div className="ml-page-head">
        <h1 className="ml-page-title">Настройки</h1>
        <span className="ml-mono" style={{ fontSize: 12.5, color: 'var(--ml-faint)' }}>
          v{updateState?.currentVersion || '1.3.3'}
        </span>
      </div>

      <div className="ml-settings-stack">
        {/* RAM */}
        <section className="ml-setting-section">
          <div className="ml-setting-label">
            <h3>Оперативная память</h3>
            <p>Выделяется под игровой процесс Minecraft.</p>
          </div>
          <div className="ml-setting-body">
            <div className="ml-ram-head">
              <span className="ml-ram-val">{(settings.maxMemoryMb / 1024).toFixed(settings.maxMemoryMb % 1024 === 0 ? 0 : 1)} ГБ</span>
              <span className="ml-mono" style={{ fontSize: 12, color: 'var(--ml-muted)' }}>
                {settings.maxMemoryMb} / {systemMemoryMb} МБ ({ramPct}%)
              </span>
            </div>
            <input
              type="range"
              className="ml-slider"
              min={1536}
              max={maxAllowedRam}
              step={512}
              value={Math.min(maxAllowedRam, settings.maxMemoryMb)}
              onChange={(e) => onSaveSettings({ maxMemoryMb: Number(e.target.value) })}
            />
            <div className="ml-preset-row">
              {RAM_PRESETS.filter((v) => v <= maxAllowedRam).map((mb) => (
                <button
                  key={mb}
                  type="button"
                  className={'ml-btn sm' + (settings.maxMemoryMb === mb ? ' selected' : '')}
                  onClick={() => onSaveSettings({ maxMemoryMb: mb })}
                >
                  {mb / 1024} ГБ
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Java & Diagnostics */}
        <section className="ml-setting-section">
          <div className="ml-setting-label">
            <h3>Java и файлы</h3>
            <p>Путь к среде запуска, папка сборок и консоль логов.</p>
          </div>
          <div className="ml-setting-body">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className={'ml-pill' + (detectedJava ? ' live' : '')}>
                <span className={'ml-dot' + (detectedJava ? ' on' : '')} />
                <span className="ml-mono">
                  {detectedJava ? 'Java ' + detectedJava.major + ' · Готова' : 'Автоустановка Java 21'}
                </span>
              </span>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="ml-input ml-mono"
                style={{ flex: 1, fontSize: 12.5 }}
                value={settings.javaPath}
                placeholder="Автовыбор встроенной Java 21"
                onChange={(e) => onSaveSettings({ javaPath: e.target.value })}
              />
              <button type="button" className="ml-btn" onClick={() => void pickJava()}>
                Выбрать
              </button>
              <button type="button" className="ml-btn" disabled={detecting} onClick={() => void detectJava()}>
                <Search size={14} />
                <span>Найти</span>
              </button>
            </div>
            <div className="ml-preset-row">
              <button type="button" className="ml-btn sm" onClick={() => void window.maybeland.openDataDir()}>
                <FolderOpen size={13} />
                <span>Папка данных</span>
              </button>
              <button type="button" className="ml-btn sm" onClick={onOpenConsole}>
                <Terminal size={13} />
                <span>Консоль игры</span>
              </button>
              <button
                type="button"
                className="ml-btn sm"
                onClick={() => {
                  void onCopyDiagnostics().then((ok) => {
                    if (ok) {
                      setDiagCopied(true)
                      setTimeout(() => setDiagCopied(false), 1800)
                    }
                  })
                }}
              >
                {diagCopied ? <Check size={13} /> : <Copy size={13} />}
                <span>{diagCopied ? 'Скопировано' : 'Диагностика'}</span>
              </button>
            </div>
          </div>
        </section>

        {/* Minecraft Account Mode */}
        <section className="ml-setting-section">
          <div className="ml-setting-label">
            <h3>Аккаунт Minecraft</h3>
            <p>Оффлайн-ник привязывается к аккаунту MaybeLand.</p>
          </div>
          <div className="ml-setting-body">
            <div className="ml-seg" style={{ alignSelf: 'flex-start' }}>
              <button
                type="button"
                className={'ml-seg-btn' + (settings.authMode === 'offline' ? ' active' : '')}
                onClick={() => onSaveSettings({ authMode: 'offline' })}
              >
                Оффлайн
              </button>
              <button
                type="button"
                className={'ml-seg-btn' + (settings.authMode === 'online' ? ' active' : '')}
                onClick={() => onSaveSettings({ authMode: 'online' })}
              >
                Microsoft
              </button>
            </div>

            {settings.authMode === 'offline' ? (
              siteUser ? (
                <div style={{ fontSize: 13, color: 'var(--ml-muted)' }}>
                  Игровой ник: <strong style={{ color: 'var(--ml-text)' }}>{siteUser.nickname}</strong> (из аккаунта MaybeLand)
                </div>
              ) : (
                <input
                  className="ml-input"
                  style={{ maxWidth: 260 }}
                  maxLength={16}
                  value={settings.offlineNickname}
                  placeholder="Игровой никнейм"
                  onChange={(e) => onSaveSettings({ offlineNickname: e.target.value })}
                />
              )
            ) : msAccount ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 13.5, fontWeight: 600 }}>{msAccount.name}</span>
                <button type="button" className="ml-btn sm danger" onClick={onMsLogout}>
                  Выйти из Microsoft
                </button>
              </div>
            ) : (
              <button type="button" className="ml-btn" style={{ alignSelf: 'flex-start' }} onClick={onOpenMsLogin}>
                Войти через Microsoft
              </button>
            )}
          </div>
        </section>

        {/* Window & JVM */}
        <section className="ml-setting-section">
          <div className="ml-setting-label">
            <h3>Окно и JVM</h3>
            <p>Разрешение экрана и сборщик мусора.</p>
          </div>
          <div className="ml-setting-body">
            <div className="ml-preset-row">
              <button
                type="button"
                className={'ml-btn sm' + (!settings.fullscreen && settings.width === 1280 ? ' selected' : '')}
                onClick={() => onSaveSettings({ fullscreen: false, width: 1280, height: 720 })}
              >
                1280×720
              </button>
              <button
                type="button"
                className={'ml-btn sm' + (!settings.fullscreen && settings.width === 1920 ? ' selected' : '')}
                onClick={() => onSaveSettings({ fullscreen: false, width: 1920, height: 1080 })}
              >
                1920×1080
              </button>
              <button
                type="button"
                className={'ml-btn sm' + (settings.fullscreen ? ' selected' : '')}
                onClick={() => onSaveSettings({ fullscreen: !settings.fullscreen })}
              >
                Полный экран
              </button>
            </div>
            <div className="ml-preset-row">
              {JVM_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className={'ml-btn sm' + (settings.jvmArgs.trim() === p.args ? ' selected' : '')}
                  onClick={() => onSaveSettings({ jvmArgs: p.args })}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Launcher Updates */}
        <section className="ml-setting-section">
          <div className="ml-setting-label">
            <h3>Обновление лаунчера</h3>
            <p>Текущая версия v{updateState?.currentVersion || '1.3.3'}.</p>
          </div>
          <div className="ml-setting-body">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                className="ml-btn"
                disabled={updateState?.status === 'checking'}
                onClick={onCheckUpdates}
              >
                <RefreshCw size={14} className={updateState?.status === 'checking' ? 'ml-spin' : ''} />
                <span>{updateState?.status === 'checking' ? 'Проверка…' : 'Проверить обновления'}</span>
              </button>
              {(updateState?.status === 'available' ||
                updateState?.status === 'downloading' ||
                updateState?.status === 'downloaded') && (
                <button type="button" className="ml-btn primary" onClick={onOpenUpdateModal}>
                  Открыть окно обновления
                </button>
              )}
              {updateState?.status === 'not-available' && (
                <span style={{ fontSize: 13, color: 'var(--ml-muted)' }}>Установлена последняя версия.</span>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
