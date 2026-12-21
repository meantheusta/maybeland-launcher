import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FolderOpen,
  Package,
  Play,
  RefreshCw,
  Square,
  Terminal,
  Users,
  X,
} from 'lucide-react'
import type { LauncherState, LaunchStage, ProgressEvent } from '../../shared/types'
import { SafeHtml } from '../components/SafeHtml'

interface PlayPageProps {
  state: LauncherState
  progress: ProgressEvent | null
  runningStartedAt: number | null
  onSelectPack: (packId: string) => void
  onLaunch: (packId: string) => void
  onUpdateAndLaunch: (packId: string) => void
  onKill: () => void
  onOpenPacks: () => void
  onOpenConsole: () => void
  onOpenSiteLogin: () => void
  onCopyDiagnostics: () => Promise<boolean>
  onDismissCrash: () => void
}

function formatHours(sec?: number): string {
  if (!sec || sec <= 0) return '0 ч'
  const hours = sec / 3600
  return hours >= 1 ? hours.toFixed(1) + ' ч' : Math.round(sec / 60) + ' мин'
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return ''
  const mb = bytes / (1024 * 1024)
  return mb >= 1 ? mb.toFixed(1) + ' МБ' : Math.round(bytes / 1024) + ' КБ'
}

function formatElapsed(sec: number): string {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? pad(h) + ':' + pad(m) + ':' + pad(s) : pad(m) + ':' + pad(s)
}

const PIPELINE_STEPS: { id: string; label: string; stages: LaunchStage[] }[] = [
  { id: 'pack', label: 'Сборка', stages: ['download-pack', 'extract-pack'] },
  { id: 'java', label: 'Java', stages: ['install-java'] },
  { id: 'mc', label: 'Клиент', stages: ['install-minecraft', 'install-fabric'] },
  { id: 'run', label: 'Запуск', stages: ['launching', 'running'] },
]

function stepIndexFor(stage: LaunchStage): number {
  return PIPELINE_STEPS.findIndex((s) => s.stages.includes(stage))
}

export const PlayPage: React.FC<PlayPageProps> = ({
  state,
  progress,
  runningStartedAt,
  onSelectPack,
  onLaunch,
  onUpdateAndLaunch,
  onKill,
  onOpenPacks,
  onOpenConsole,
  onOpenSiteLogin,
  onCopyDiagnostics,
  onDismissCrash,
}) => {
  const { settings, manifest, installed, siteUser, status, news, runningPackId, lastCrash } = state
  const mcVersion = manifest?.mcVersion || '26.4'
  const [diagCopied, setDiagCopied] = useState(false)
  const [elapsedSec, setElapsedSec] = useState(0)

  const isRunning = runningPackId !== null

  useEffect(() => {
    if (!isRunning || !runningStartedAt) {
      setElapsedSec(0)
      return
    }
    const update = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - runningStartedAt) / 1000)))
    update()
    const timer = window.setInterval(update, 1000)
    return () => window.clearInterval(timer)
  }, [isRunning, runningStartedAt])

  const packOptions = [
    { id: 'vanilla-26.4', label: 'Ванилла ' + mcVersion, builtin: true },
    { id: 'fabric-26.4', label: 'Fabric ' + mcVersion + ' (чистый)', builtin: true },
    ...(manifest?.packs || []).map((p) => ({ id: p.id, label: p.title, builtin: false })),
  ]
  if (settings.selectedPackId && !packOptions.some((o) => o.id === settings.selectedPackId)) {
    const instFallback = installed[settings.selectedPackId]
    packOptions.push({
      id: settings.selectedPackId,
      label: instFallback?.title || settings.selectedPackId,
      builtin: false,
    })
  }

  const selectedSitePack = manifest?.packs.find((p) => p.id === settings.selectedPackId)
  const selectedInstalled = installed[settings.selectedPackId]
  const isBuiltin =
    settings.selectedPackId === 'vanilla-26.4' || settings.selectedPackId === 'fabric-26.4'
  const mainFile = selectedSitePack?.files?.[0]
  const needsUpdate = Boolean(
    !isBuiltin && selectedInstalled && mainFile?.sha256 && selectedInstalled.sha256 !== mainFile.sha256
  )
  const needsInstall = !isBuiltin && !selectedInstalled && Boolean(selectedSitePack)
  const offlineBlocked = !state.siteOnline && needsInstall

  const isBusy =
    progress !== null &&
    progress.stage !== 'idle' &&
    progress.stage !== 'error' &&
    progress.stage !== 'running'

  const activeStep = progress ? stepIndexFor(progress.stage) : -1

  const handleCopyDiag = async () => {
    const ok = await onCopyDiagnostics()
    if (ok) {
      setDiagCopied(true)
      window.setTimeout(() => setDiagCopied(false), 1800)
    }
  }

  const handlePrimaryClick = () => {
    if (needsUpdate) {
      onUpdateAndLaunch(settings.selectedPackId)
    } else {
      onLaunch(settings.selectedPackId)
    }
  }

  const ctaLabel = isBusy
    ? 'Подготовка…'
    : needsUpdate
    ? 'Обновить и играть'
    : needsInstall
    ? 'Установить и играть'
    : 'Играть'

  return (
    <div className="ml-play-page">
      <section className={'ml-launch-hero' + (isRunning ? ' running' : '')}>
        <div className="ml-launch-top">
          <div className="ml-launch-meta">
            <div className="ml-chip-row">
              <span className="ml-chip accent">MC {mcVersion}</span>
              <span className="ml-chip">
                {settings.authMode === 'online' ? 'Microsoft' : 'Оффлайн'}
              </span>
              <span className={'ml-chip' + (status.online ? ' live' : '')}>
                {status.serverAddress || 'maybe-land.ru'}
                {status.online
                  ? ' · ' + status.onlineCount + (status.maxPlayers ? '/' + status.maxPlayers : '')
                  : ' · недоступен'}
              </span>
              {typeof status.tps === 'number' && status.online && (
                <span className="ml-chip">{status.tps.toFixed(1)} TPS</span>
              )}
              {needsUpdate && <span className="badge warn">Доступно обновление</span>}
              {isRunning && (
                <span className="ml-chip live">В игре · {formatElapsed(elapsedSec)}</span>
              )}
            </div>

            <div className="ml-pack-bar">
              {selectedSitePack?.image && (
                <img
                  className="ml-pack-thumb"
                  src={selectedSitePack.image}
                  alt={selectedSitePack.title}
                  width={38}
                  height={38}
                  onError={(e) => {
                    e.currentTarget.style.display = 'none'
                  }}
                />
              )}
              <select
                className="ml-pack-select"
                value={settings.selectedPackId}
                onChange={(e) => onSelectPack(e.target.value)}
                disabled={isRunning || isBusy}
                aria-label="Выбор сборки"
              >
                {packOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn sm"
                onClick={onOpenPacks}
                title="Управление сборками и модами"
              >
                <Package size={14} />
                <span>Сборки</span>
              </button>
              <button
                type="button"
                className="btn sm"
                onClick={() => void window.maybeland.packOpenFolder(settings.selectedPackId)}
                title="Открыть папку выбранной сборки"
              >
                <FolderOpen size={14} />
                <span>Папка</span>
              </button>
              <button
                type="button"
                className="btn sm"
                onClick={onOpenConsole}
                title="Открыть консоль и логи"
              >
                <Terminal size={14} />
                <span>Логи</span>
              </button>
            </div>
          </div>

          <div className="ml-launch-cta-wrap">
            {isRunning ? (
              <button type="button" className="ml-launch-cta stop" onClick={onKill}>
                <Square size={15} fill="currentColor" />
                <span>Остановить</span>
              </button>
            ) : (
              <button
                type="button"
                className="ml-launch-cta"
                disabled={isBusy || offlineBlocked}
                title={offlineBlocked ? 'Нужен интернет для первой установки сборки' : undefined}
                onClick={handlePrimaryClick}
              >
                {isBusy ? (
                  <RefreshCw size={16} className="ml-spin" />
                ) : needsUpdate || needsInstall ? (
                  <Download size={16} />
                ) : (
                  <Play size={16} fill="currentColor" />
                )}
                <span>{offlineBlocked ? 'Нужна сеть' : ctaLabel}</span>
              </button>
            )}
          </div>
        </div>

        {progress && progress.stage !== 'idle' && progress.stage !== 'running' && (
          <div className="ml-progress-block" role="status" aria-live="polite">
            {progress.stage !== 'error' && activeStep >= 0 && (
              <div className="ml-pipeline" aria-label="Этапы запуска">
                {PIPELINE_STEPS.map((step, i) => (
                  <span
                    key={step.id}
                    className={
                      'ml-pipeline-step' +
                      (i < activeStep ? ' done' : i === activeStep ? ' active' : '')
                    }
                  >
                    <span className="ml-pipeline-num">{i + 1}</span>
                    <span>{step.label}</span>
                  </span>
                ))}
              </div>
            )}
            <div className="row between" style={{ fontSize: '0.8rem', gap: 10 }}>
              <span>{progress.message}</span>
              <span className="mono dim" style={{ flexShrink: 0 }}>
                {progress.current && progress.total
                  ? formatBytes(progress.current) + ' / ' + formatBytes(progress.total) + ' · '
                  : ''}
                {typeof progress.percent === 'number' ? progress.percent + '%' : ''}
              </span>
            </div>
            <div className="ml-progress-track">
              <div
                className={
                  'ml-progress-fill' +
                  (progress.stage === 'error'
                    ? ' error'
                    : typeof progress.percent !== 'number'
                    ? ' indeterminate'
                    : '')
                }
                style={{ width: (progress.percent ?? 100) + '%' }}
              />
            </div>
          </div>
        )}

        {lastCrash && !isRunning && !isBusy && (
          <div className="ml-crash-box" role="alert">
            <div className="ml-crash-head">
              <span className="row" style={{ gap: 8 }}>
                <AlertTriangle size={15} />
                <strong>Игра завершилась с ошибкой</strong>
                {lastCrash.exitCode !== null && (
                  <span className="mono dim" style={{ fontSize: '0.75rem' }}>
                    код {lastCrash.exitCode}
                  </span>
                )}
              </span>
              <button
                type="button"
                className="ml-icon-btn"
                onClick={onDismissCrash}
                title="Скрыть"
                aria-label="Скрыть сообщение об ошибке"
              >
                <X size={13} />
              </button>
            </div>
            <div className="ml-crash-summary">{lastCrash.summary}</div>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="btn sm" onClick={() => void handleCopyDiag()}>
                {diagCopied ? <Check size={13} /> : <Copy size={13} />}
                <span>{diagCopied ? 'Диагностика скопирована' : 'Скопировать диагностику'}</span>
              </button>
              <button type="button" className="btn sm" onClick={onOpenConsole}>
                <Terminal size={13} />
                <span>Открыть консоль</span>
              </button>
              <button
                type="button"
                className="btn go sm"
                onClick={() => onLaunch(settings.selectedPackId)}
              >
                <RefreshCw size={13} />
                <span>Повторить запуск</span>
              </button>
            </div>
          </div>
        )}
      </section>

      <div className="ml-play-grid">
        <section>
          <div className="ml-section-head">
            <h2 className="ml-section-title">Новости</h2>
            <Link to="/news" className="btn sm">
              Все новости
            </Link>
          </div>

          {news.length > 0 ? (
            <div className="ml-news-feed">
              {news.slice(0, 6).map((item) => (
                <article key={item.id} className="ml-news-entry">
                  <div className="ml-news-entry-head">
                    <h3 className="ml-news-entry-title">{item.title}</h3>
                    <span className="ml-news-entry-date">
                      {new Date(
                        item.createdAt > 1e12 ? item.createdAt : item.createdAt * 1000
                      ).toLocaleDateString('ru-RU')}
                    </span>
                  </div>
                  <div className="ml-news-entry-body">
                    <SafeHtml html={item.body} />
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="dim" style={{ fontSize: '0.86rem' }}>
              {state.siteOnline ? 'Новостей пока нет.' : 'Нет связи с сайтом — новости недоступны.'}
            </div>
          )}
        </section>

        <aside className="ml-rail">
          <section className="ml-rail-box">
            <div className="row between">
              <span className="ml-section-title">Профиль</span>
              {siteUser?.role && <span className="badge">{siteUser.role}</span>}
            </div>

            {siteUser ? (
              <>
                <Link to="/profile" className="ml-account-row ml-account-link">
                  <img
                    className="ml-head-avatar"
                    width={38}
                    height={38}
                    style={{ width: 38, height: 38 }}
                    src={'/heads/' + encodeURIComponent(siteUser.nickname) + '.png'}
                    alt={siteUser.nickname}
                  />
                  <div className="ml-account-meta">
                    <div className="ml-account-name" style={{ fontSize: '0.96rem' }}>
                      {siteUser.nickname}
                    </div>
                    <div className="ml-account-sub">
                      {siteUser.clan?.name || (siteUser.stats?.online ? 'На сервере' : 'MaybeLand')}
                    </div>
                  </div>
                </Link>

                <div className="ml-stats-strip">
                  <div className="ml-stat-cell">
                    <div className="ml-stat-val">
                      {formatHours(siteUser.stats?.totalPlayTimeSeconds)}
                    </div>
                    <div className="ml-stat-lbl">В игре</div>
                  </div>
                  <div className="ml-stat-cell">
                    <div className="ml-stat-val">
                      {(siteUser.stats?.blocksBroken ?? 0).toLocaleString('ru-RU')}
                    </div>
                    <div className="ml-stat-lbl">Блоков</div>
                  </div>
                  <div className="ml-stat-cell">
                    <div className="ml-stat-val">{siteUser.stats?.joinCount ?? 0}</div>
                    <div className="ml-stat-lbl">Входов</div>
                  </div>
                </div>
              </>
            ) : (
              <div className="stack" style={{ gap: 10 }}>
                <div className="dim" style={{ fontSize: '0.84rem' }}>
                  Аккаунт не привязан.
                </div>
                <button type="button" className="btn go sm" onClick={onOpenSiteLogin}>
                  Войти в MaybeLand
                </button>
              </div>
            )}
          </section>

          <section className="ml-rail-box">
            <div className="row between">
              <span
                className="ml-section-title"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Users size={14} />
                <span>Онлайн</span>
              </span>
              <span className="mono dim" style={{ fontSize: '0.8rem' }}>
                {status.onlineCount}
                {status.maxPlayers ? '/' + status.maxPlayers : ''}
              </span>
            </div>

            {status.onlinePlayers.length > 0 ? (
              <div className="ml-online-list">
                {status.onlinePlayers.map((p) => (
                  <Link
                    key={p.nickname}
                    to={'/players/' + encodeURIComponent(p.nickname)}
                    className="ml-online-player"
                  >
                    <span className="row" style={{ gap: 8 }}>
                      <img
                        src={'/heads/' + encodeURIComponent(p.nickname) + '.png'}
                        alt={p.nickname}
                        width={20}
                        height={20}
                        loading="lazy"
                      />
                      <span>{p.nickname}</span>
                    </span>
                    {p.dimensionId && (
                      <span className="mono dim" style={{ fontSize: '0.7rem' }}>
                        {p.dimensionId.replace('minecraft:', '')}
                      </span>
                    )}
                  </Link>
                ))}
              </div>
            ) : (
              <div className="dim" style={{ fontSize: '0.84rem' }}>
                {status.online ? 'Сейчас никого нет.' : 'Сервер недоступен.'}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  )
}
