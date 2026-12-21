import React, { useState } from 'react'
import { Check, Copy, FolderOpen, Lock, RefreshCw, RotateCcw } from 'lucide-react'
import type { LauncherSettings, LauncherState, UpdateState } from '../../shared/types'

interface SettingsPageProps {
  state: LauncherState
  onSave: (patch: Partial<LauncherSettings>) => void
  onDetectJava: () => void
  onOpenMsLogin: () => void
  onMsLogout: () => void
  onCopyDiagnostics: () => Promise<boolean>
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
const JVM_PRESETS = [
  { label: 'Стандарт', args: '' },
  { label: 'G1GC', args: '-XX:+UseG1GC -XX:+UnlockExperimentalVMOptions -XX:G1NewSizePercent=20 -XX:G1ReservePercent=20' },
  { label: 'ZGC', args: '-XX:+UseZGC -XX:+ZGenerational' },
]

export const SettingsPage: React.FC<SettingsPageProps> = ({
  state,
  onSave,
  onDetectJava,
  onOpenMsLogin,
  onMsLogout,
  onCopyDiagnostics,
  updateState,
  onCheckUpdates,
  onInstallUpdate,
}) => {
  const { settings, systemMemoryMb, detectedJava, dataDir, msAccount, siteUser, manifest } = state
  const maxAllowed = Math.max(2048, Math.min(32768, Math.floor((systemMemoryMb * 0.85) / 512) * 512))
  const safeThreshold = Math.round(systemMemoryMb * 0.78)
  const requiredJava = manifest?.javaVersion || 25
  const lockedNick = siteUser?.nickname?.trim() || ''
  const [diagCopied, setDiagCopied] = useState(false)
  const [detectingJava, setDetectingJava] = useState(false)

  const handleDetectJava = () => {
    setDetectingJava(true)
    onDetectJava()
    window.setTimeout(() => setDetectingJava(false), 600)
  }

  const handleRamChange = (nextMax: number) => {
    const clampedMax = Math.max(1024, Math.min(maxAllowed, nextMax))
    const nextMin = Math.min(settings.minMemoryMb, clampedMax)
    onSave({ maxMemoryMb: clampedMax, minMemoryMb: nextMin })
  }

  const pickJava = async () => {
    const picked = await window.maybeland.pickJavaPath()
    if (picked) {
      onSave({ javaPath: picked })
      window.setTimeout(() => onDetectJava(), 150)
    }
  }

  const handleCopyDiag = async () => {
    const ok = await onCopyDiagnostics()
    if (ok) {
      setDiagCopied(true)
      window.setTimeout(() => setDiagCopied(false), 1800)
    }
  }

  const ramPct = Math.min(100, Math.round((settings.maxMemoryMb / Math.max(systemMemoryMb, 1024)) * 100))
  const javaOk = Boolean(detectedJava && detectedJava.major >= requiredJava)

  return (
    <div className="ml-settings-wrap">
      <div className="ml-page-head" style={{ marginBottom: 4 }}>
        <h1 className="ml-page-title">Настройки</h1>
      </div>

      <section className="ml-settings-group">
        <div className="ml-settings-group-head">
          <h2>Аккаунт и вход</h2>
        </div>

        <div className="ml-settings-row">
          <div>
            <div className="ml-settings-label">Режим запуска</div>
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

        {settings.authMode === 'offline' ? (
          <div className="ml-settings-row">
            <div>
              <div className="ml-settings-label">Игровой ник</div>
              {lockedNick ? (
                <div className="ml-settings-hint">Привязан к аккаунту MaybeLand</div>
              ) : (
                <div className="ml-settings-hint">Латиница, цифры и _ (3–16 символов)</div>
              )}
            </div>
            {lockedNick ? (
              <div className="ml-nick-locked" style={{ width: 220 }} title="Привязан к аккаунту MaybeLand">
                <span className="ml-nick-locked-text">{lockedNick}</span>
                <Lock size={12} />
              </div>
            ) : (
              <div className="stack" style={{ gap: 4, alignItems: 'flex-end' }}>
                <input
                  className={
                    'input mono' +
                    (settings.offlineNickname && !/^[A-Za-z0-9_]{3,16}$/.test(settings.offlineNickname)
                      ? ' invalid'
                      : '')
                  }
                  style={{ width: 220 }}
                  value={settings.offlineNickname}
                  onChange={(e) => onSave({ offlineNickname: e.target.value })}
                  maxLength={16}
                  spellCheck={false}
                  placeholder="Player…"
                  aria-label="Игровой ник"
                  aria-invalid={Boolean(
                    settings.offlineNickname && !/^[A-Za-z0-9_]{3,16}$/.test(settings.offlineNickname)
                  )}
                />
                {settings.offlineNickname && !/^[A-Za-z0-9_]{3,16}$/.test(settings.offlineNickname) && (
                  <span className="ml-field-error" role="alert">
                    Только A–Z, 0–9 и _ (от 3 символов)
                  </span>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="ml-settings-row">
            <div>
              <div className="ml-settings-label">Профиль Microsoft</div>
              <div className="ml-settings-hint">
                {msAccount ? msAccount.name + ' (' + msAccount.uuid.slice(0, 8) + '…)' : 'Не подключён'}
              </div>
            </div>
            {msAccount ? (
              <button type="button" className="btn danger sm" onClick={onMsLogout}>
                Отвязать
              </button>
            ) : (
              <button type="button" className="btn go sm" onClick={onOpenMsLogin}>
                Войти через Microsoft
              </button>
            )}
          </div>
        )}
      </section>

      <section className="ml-settings-group">
        <div className="ml-settings-group-head">
          <h2>Память</h2>
          <span className="mono dim" style={{ fontSize: '0.78rem' }}>
            {settings.maxMemoryMb} / {systemMemoryMb} МБ ({ramPct}%)
          </span>
        </div>

        <div className="ml-settings-row col">
          <div className="ml-ram-bar" aria-hidden="true">
            <div
              className={'ml-ram-bar-fill' + (settings.maxMemoryMb > safeThreshold ? ' warn' : '')}
              style={{ width: ramPct + '%' }}
            />
          </div>
          <input
            type="range"
            className="ml-range"
            min={1024}
            max={maxAllowed}
            step={512}
            value={Math.min(settings.maxMemoryMb, maxAllowed)}
            onChange={(e) => handleRamChange(Number(e.target.value))}
            aria-label="Выделенная оперативная память"
          />
          <div className="ml-preset-row">
            {RAM_PRESETS.filter((p) => p <= maxAllowed).map((preset) => (
              <button
                key={preset}
                type="button"
                className={'ml-preset-btn' + (settings.maxMemoryMb === preset ? ' active' : '')}
                onClick={() => handleRamChange(preset)}
              >
                {preset / 1024} ГБ
              </button>
            ))}
          </div>
          {settings.maxMemoryMb > safeThreshold && (
            <div className="ml-settings-warn">
              Выделено более 78% всей памяти — системе может не хватить ОЗУ при сворачивании игры.
            </div>
          )}
        </div>
      </section>

      <section className="ml-settings-group">
        <div className="ml-settings-group-head">
          <h2>Java и запуск</h2>
          {detectedJava ? (
            <span className={'badge ' + (javaOk ? 'ok' : 'warn')}>
              Java {detectedJava.major} {javaOk ? '· готова' : '· нужна ' + requiredJava + '+'}
            </span>
          ) : (
            <span className="badge">Автоустановка Java {requiredJava}</span>
          )}
        </div>

        <div className="ml-settings-row col">
          <div className="row between" style={{ width: '100%' }}>
            <div className="ml-settings-label">Путь к Java</div>
            <div className="row" style={{ gap: 6 }}>
              <button type="button" className="btn sm" onClick={() => void pickJava()}>
                <FolderOpen size={13} />
                <span>Выбрать…</span>
              </button>
              <button
                type="button"
                className="btn sm"
                disabled={detectingJava}
                onClick={handleDetectJava}
              >
                <RefreshCw size={13} className={detectingJava ? 'ml-spin' : ''} />
                <span>{detectingJava ? 'Поиск…' : 'Найти'}</span>
              </button>
              {settings.javaPath && (
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => onSave({ javaPath: '' })}
                  title="Сбросить на автоматический поиск"
                >
                  <RotateCcw size={13} />
                </button>
              )}
            </div>
          </div>
          <input
            className="input mono"
            style={{ width: '100%' }}
            placeholder="Автоматически (Adoptium Temurin)…"
            value={settings.javaPath}
            onChange={(e) => onSave({ javaPath: e.target.value })}
            spellCheck={false}
          />
          {detectedJava && (
            <div className="ml-settings-hint mono" style={{ wordBreak: 'break-all' }}>
              {detectedJava.version} · {detectedJava.path}
            </div>
          )}
        </div>

        <div className="ml-settings-row col">
          <div className="row between" style={{ width: '100%' }}>
            <div className="ml-settings-label">JVM-аргументы</div>
            <div className="ml-preset-row">
              {JVM_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className={'ml-preset-btn' + (settings.jvmArgs.trim() === p.args ? ' active' : '')}
                  onClick={() => onSave({ jvmArgs: p.args })}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <input
            className="input mono"
            style={{ width: '100%' }}
            placeholder="-XX:+UseG1GC…"
            value={settings.jvmArgs}
            onChange={(e) => onSave({ jvmArgs: e.target.value })}
            spellCheck={false}
          />
        </div>
      </section>

      <section className="ml-settings-group">
        <div className="ml-settings-group-head">
          <h2>Окно и интерфейс</h2>
        </div>

        <div className="ml-settings-row">
          <div className="ml-settings-label">Полный экран</div>
          <label className="ml-switch">
            <input
              type="checkbox"
              checked={settings.fullscreen}
              onChange={(e) => onSave({ fullscreen: e.target.checked })}
            />
            <span className="ml-switch-track" />
          </label>
        </div>

        <div className={'ml-settings-row col' + (settings.fullscreen ? ' ml-dim-row' : '')}>
          <div className="row between" style={{ width: '100%', gap: 12, flexWrap: 'wrap' }}>
            <div className="ml-settings-label">Разрешение</div>
            <div className="row" style={{ gap: 8 }}>
              <input
                className="input mono"
                type="number"
                min={640}
                max={7680}
                style={{ width: 96 }}
                disabled={settings.fullscreen}
                value={settings.width}
                onChange={(e) => onSave({ width: Math.max(640, Number(e.target.value) || 1280) })}
                aria-label="Ширина окна"
              />
              <span className="dim">×</span>
              <input
                className="input mono"
                type="number"
                min={480}
                max={4320}
                style={{ width: 96 }}
                disabled={settings.fullscreen}
                value={settings.height}
                onChange={(e) => onSave({ height: Math.max(480, Number(e.target.value) || 720) })}
                aria-label="Высота окна"
              />
            </div>
          </div>
          <div className="ml-preset-row">
            {RES_PRESETS.map((r) => (
              <button
                key={r.label}
                type="button"
                disabled={settings.fullscreen}
                className={
                  'ml-preset-btn' +
                  (settings.width === r.w && settings.height === r.h ? ' active' : '')
                }
                onClick={() => onSave({ width: r.w, height: r.h })}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <div className="ml-settings-row">
          <div className="ml-settings-label">Тема</div>
          <div className="ml-seg">
            <button
              type="button"
              className={settings.theme === 'dark' ? 'active' : ''}
              onClick={() => onSave({ theme: 'dark' })}
            >
              Тёмная
            </button>
            <button
              type="button"
              className={settings.theme === 'light' ? 'active' : ''}
              onClick={() => onSave({ theme: 'light' })}
            >
              Светлая
            </button>
          </div>
        </div>
      </section>

      <section className="ml-settings-group">
        <div className="ml-settings-group-head">
          <h2>Лаунчер и диагностика</h2>
          {updateState && (
            <span className="mono dim" style={{ fontSize: '0.78rem' }}>
              v{updateState.currentVersion}
            </span>
          )}
        </div>

        {updateState && (
          <div className="ml-settings-row">
            <div>
              <div className="ml-settings-label">Обновления</div>
              <div className="ml-settings-hint">
                {updateState.status === 'checking' && 'Проверка…'}
                {updateState.status === 'available' && 'Найдена v' + updateState.version}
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
                    disabled={
                      updateState.status === 'checking' || updateState.status === 'downloading'
                    }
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

        <div className="ml-settings-row">
          <div>
            <div className="ml-settings-label">Отчёт для поддержки</div>
            <div className="ml-settings-hint">Версия Java, ОЗУ, сборка и логи без токенов</div>
          </div>
          <button type="button" className="btn sm" onClick={() => void handleCopyDiag()}>
            {diagCopied ? <Check size={13} /> : <Copy size={13} />}
            <span>{diagCopied ? 'Скопировано' : 'Копировать отчёт'}</span>
          </button>
        </div>

        <div className="ml-settings-row col">
          <div className="row between" style={{ width: '100%' }}>
            <div className="ml-settings-label">Папка данных</div>
            <button
              type="button"
              className="btn sm"
              onClick={() => void window.maybeland.openDataDir()}
            >
              <FolderOpen size={13} />
              <span>Открыть папку</span>
            </button>
          </div>
          <div className="mono dim" style={{ fontSize: '0.76rem', wordBreak: 'break-all' }}>
            {dataDir}
          </div>
        </div>
      </section>
    </div>
  )
}
