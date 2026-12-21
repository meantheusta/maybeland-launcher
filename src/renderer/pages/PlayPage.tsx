import React from 'react'
import { Link } from 'react-router-dom'
import { FolderOpen, Package, Play, Square, Users } from 'lucide-react'
import type { LauncherState, ProgressEvent } from '../../shared/types'
import { SafeHtml } from '../components/SafeHtml'

interface PlayPageProps {
  state: LauncherState
  progress: ProgressEvent | null
  onSelectPack: (packId: string) => void
  onLaunch: (packId: string) => void
  onKill: () => void
  onOpenPacks: () => void
  onOpenSiteLogin: () => void
}

function formatHours(sec?: number): string {
  if (!sec || sec <= 0) return '0 ч'
  const hours = sec / 3600
  return hours >= 1 ? hours.toFixed(1) + ' ч' : Math.round(sec / 60) + ' мин'
}

export const PlayPage: React.FC<PlayPageProps> = ({
  state,
  progress,
  onSelectPack,
  onLaunch,
  onKill,
  onOpenPacks,
  onOpenSiteLogin,
}) => {
  const { settings, manifest, siteUser, status, news, runningPackId } = state
  const mcVersion = manifest?.mcVersion || '26.4'

  const packOptions = [
    { id: 'vanilla-26.4', label: 'Ванилла ' + mcVersion },
    { id: 'fabric-26.4', label: 'Fabric ' + mcVersion + ' (чистый)' },
    ...(manifest?.packs || []).map((p) => ({ id: p.id, label: p.title })),
  ]

  const isBusy =
    progress !== null &&
    progress.stage !== 'idle' &&
    progress.stage !== 'error' &&
    progress.stage !== 'running'

  const isRunning = runningPackId !== null

  return (
    <div className="ml-play-page">
      <section className="ml-launch-hero">
        <div className="ml-launch-top">
          <div className="ml-launch-meta">
            <div className="ml-chip-row">
              <span className="ml-chip accent">MC {mcVersion}</span>
              <span className="ml-chip">
                {settings.authMode === 'online' ? 'Microsoft' : 'Оффлайн'}
              </span>
              <span className={'ml-chip' + (status.online ? ' live' : '')}>
                {status.serverAddress || 'maybe-land.ru'}
                {status.online ? ' · ' + status.onlineCount + (status.maxPlayers ? '/' + status.maxPlayers : '') : ''}
              </span>
            </div>

            <div className="ml-pack-bar">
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
                title="Управление сборками"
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
            </div>
          </div>

          <div>
            {isRunning ? (
              <button type="button" className="ml-launch-cta stop" onClick={onKill}>
                <Square size={15} fill="currentColor" />
                <span>Остановить</span>
              </button>
            ) : (
              <button
                type="button"
                className="ml-launch-cta"
                disabled={isBusy}
                onClick={() => onLaunch(settings.selectedPackId)}
              >
                <Play size={16} fill="currentColor" />
                <span>{isBusy ? 'Подготовка…' : 'Играть'}</span>
              </button>
            )}
          </div>
        </div>

        {progress && progress.stage !== 'idle' && (
          <div className="ml-progress-block">
            <div className="row between" style={{ fontSize: '0.8rem' }}>
              <span>{progress.message}</span>
              {typeof progress.percent === 'number' && <span className="mono">{progress.percent}%</span>}
            </div>
            <div className="ml-progress-track">
              <div
                className={'ml-progress-fill' + (progress.stage === 'error' ? ' error' : '')}
                style={{ width: (progress.percent ?? 100) + '%' }}
              />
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
                    <span className="ml-news-entry-date">{new Date(item.createdAt > 1e12 ? item.createdAt : item.createdAt * 1000).toLocaleDateString('ru-RU')}</span>
                  </div>
                  <div className="ml-news-entry-body">
                    <SafeHtml html={item.body} />
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="dim" style={{ fontSize: '0.86rem' }}>
              Новостей пока нет.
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
                <div className="ml-account-row">
                  <img
                    className="ml-head-avatar"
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
                </div>

                <div className="ml-stats-strip">
                  <div className="ml-stat-cell">
                    <div className="ml-stat-val">{formatHours(siteUser.stats?.totalPlayTimeSeconds)}</div>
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
              <span className="ml-section-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Users size={14} />
                <span>Онлайн</span>
              </span>
              <span className="mono dim" style={{ fontSize: '0.8rem' }}>
                {status.onlineCount}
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
                      />
                      <span>{p.nickname}</span>
                    </span>
                    {p.dimensionId && <span className="mono dim" style={{ fontSize: '0.7rem' }}>{p.dimensionId.replace('minecraft:', '')}</span>}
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
