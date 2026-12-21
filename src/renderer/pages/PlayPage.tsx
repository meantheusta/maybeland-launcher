import React from 'react'
import { Play, Square, Users } from 'lucide-react'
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
  const siteBase = settings.siteUrl.replace(/\/+$/, '')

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
    <div className="stack">
      <section className="panel">
        <div className="row between" style={{ gap: 14 }}>
          <div className="stack" style={{ flex: 1, minWidth: 260 }}>
            <div className="row">
              <span className="badge info">MC {mcVersion}</span>
              <span className="badge">{settings.authMode === 'online' ? 'Онлайн (Microsoft)' : 'Оффлайн'}</span>
              <span className="badge ok">Сервер: {status.serverAddress}</span>
            </div>
            <div className="row">
              <select
                className="select"
                style={{ maxWidth: 340 }}
                value={settings.selectedPackId}
                onChange={(e) => onSelectPack(e.target.value)}
                disabled={isRunning || isBusy}
              >
                {packOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button className="btn sm" onClick={onOpenPacks}>
                Все сборки
              </button>
            </div>
          </div>

          <div>
            {isRunning ? (
              <button className="btn danger lg" onClick={onKill}>
                <Square size={16} />
                <span>Остановить</span>
              </button>
            ) : (
              <button
                className="btn go lg"
                disabled={isBusy}
                onClick={() => onLaunch(settings.selectedPackId)}
              >
                <Play size={17} />
                <span>{isBusy ? 'Подготовка...' : 'Играть'}</span>
              </button>
            )}
          </div>
        </div>

        {progress && progress.stage !== 'idle' && (
          <div className="progress-wrap" style={{ marginTop: 12 }}>
            <div className="row between" style={{ fontSize: '0.82rem' }}>
              <span>{progress.message}</span>
              {typeof progress.percent === 'number' && <span className="mono">{progress.percent}%</span>}
            </div>
            <div className="progress-track">
              <div
                className={'progress-fill' + (progress.stage === 'error' ? ' error' : '')}
                style={{ width: (progress.percent ?? 100) + '%' }}
              />
            </div>
          </div>
        )}
      </section>

      <div className="grid-2">
        <section className="panel">
          <div className="panel-title">
            <span>Профиль</span>
            {siteUser?.role && <span className="badge">{siteUser.role}</span>}
          </div>

          {siteUser ? (
            <div className="stack">
              <div className="account-row">
                <img
                  className="head-avatar lg"
                  src={siteBase + '/heads/' + encodeURIComponent(siteUser.nickname) + '.png'}
                  alt={siteUser.nickname}
                />
                <div className="stack" style={{ gap: 4 }}>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700 }}>{siteUser.nickname}</div>
                  <div className="row">
                    {siteUser.clan?.name && <span className="badge warn">{siteUser.clan.name}</span>}
                    {siteUser.stats?.online && <span className="badge ok">На сервере</span>}
                  </div>
                </div>
              </div>

              <div className="grid-3">
                <div className="stat-box">
                  <div className="stat-val">{formatHours(siteUser.stats?.totalPlayTimeSeconds)}</div>
                  <div className="stat-lbl">В игре</div>
                </div>
                <div className="stat-box">
                  <div className="stat-val">
                    {(siteUser.stats?.blocksBroken ?? 0).toLocaleString('ru-RU')}
                  </div>
                  <div className="stat-lbl">Блоков</div>
                </div>
                <div className="stat-box">
                  <div className="stat-val">{siteUser.stats?.joinCount ?? 0}</div>
                  <div className="stat-lbl">Входов</div>
                </div>
              </div>
            </div>
          ) : (
            <div className="stack">
              <div className="dim">Аккаунт сайта не привязан.</div>
              <div>
                <button className="btn diamond sm" onClick={onOpenSiteLogin}>
                  Войти в MaybeLand
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-title">
            <span className="row">
              <Users size={15} />
              <span>Игроки онлайн</span>
            </span>
            <span className="mono dim">{status.onlineCount}</span>
          </div>

          {status.onlinePlayers.length > 0 ? (
            <div className="stack" style={{ maxHeight: 160, overflowY: 'auto' }}>
              {status.onlinePlayers.map((p) => (
                <div key={p.nickname} className="row between">
                  <div className="row">
                    <img
                      className="head-avatar"
                      style={{ width: 22, height: 22 }}
                      src={siteBase + '/heads/' + encodeURIComponent(p.nickname) + '.png'}
                      alt={p.nickname}
                    />
                    <span>{p.nickname}</span>
                  </div>
                  {typeof p.ping === 'number' && <span className="mono dim">{p.ping} мс</span>}
                </div>
              ))}
            </div>
          ) : (
            <div className="dim">Сейчас на сервере никого нет.</div>
          )}
        </section>
      </div>

      <section className="panel">
        <div className="panel-title">
          <span>Новости</span>
          <span className="mono dim">{news.length}</span>
        </div>
        {news.length > 0 ? (
          <div className="stack">
            {news.slice(0, 6).map((item) => (
              <article key={item.id} className="news-item">
                <div className="row between">
                  <div className="news-title">{item.title}</div>
                  <div className="news-meta">
                    {item.author} · {new Date(item.createdAt).toLocaleDateString('ru-RU')}
                  </div>
                </div>
                <SafeHtml html={item.body} className="pack-desc" />
              </article>
            ))}
          </div>
        ) : (
          <div className="dim">Новостей пока нет.</div>
        )}
      </section>
    </div>
  )
}
