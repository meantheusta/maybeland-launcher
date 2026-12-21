import React, { useState } from 'react'
import { Download, FolderOpen, Play, RefreshCw, Sliders, Trash2, X } from 'lucide-react'
import type { LauncherState, ModItem, ProgressEvent, SitePack } from '../../shared/types'
import { SafeHtml } from '../components/SafeHtml'

interface PacksPageProps {
  state: LauncherState
  progress: ProgressEvent | null
  onInstall: (packId: string) => Promise<void>
  onDelete: (packId: string) => Promise<void>
  onLaunch: (packId: string) => void
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return ''
  const mb = bytes / (1024 * 1024)
  return mb >= 1 ? mb.toFixed(1) + ' МБ' : Math.round(bytes / 1024) + ' КБ'
}

export const PacksPage: React.FC<PacksPageProps> = ({
  state,
  progress,
  onInstall,
  onDelete,
  onLaunch,
}) => {
  const [modsModalPack, setModsModalPack] = useState<{ id: string; title: string } | null>(null)
  const [modsList, setModsList] = useState<ModItem[]>([])
  const [busyPackId, setBusyPackId] = useState<string | null>(null)

  const mcVersion = state.manifest?.mcVersion || '26.4'
  const siteBase = state.settings.siteUrl.replace(/\/+$/, '')
  const sitePacks: SitePack[] = state.manifest?.packs || []

  const openMods = async (id: string, title: string) => {
    const items = await window.maybeland.packListMods(id)
    setModsList(items)
    setModsModalPack({ id, title })
  }

  const toggleMod = async (fileName: string) => {
    if (!modsModalPack) return
    const next = await window.maybeland.packToggleMod(modsModalPack.id, fileName)
    setModsList(next)
  }

  const runInstall = async (packId: string) => {
    setBusyPackId(packId)
    try {
      await onInstall(packId)
    } finally {
      setBusyPackId(null)
    }
  }

  const renderPackStatus = (pack: SitePack) => {
    const inst = state.installed[pack.id]
    const file = pack.files?.[0]
    if (!inst) return { kind: 'none' as const, label: 'Не установлена', cls: '' }
    if (file?.sha256 && inst.sha256 && file.sha256.toLowerCase() !== inst.sha256.toLowerCase()) {
      return { kind: 'update' as const, label: 'Есть обновление', cls: 'warn' }
    }
    return { kind: 'installed' as const, label: 'Установлена', cls: 'ok' }
  }

  return (
    <div className="stack">
      <div className="row between">
        <h2 className="pixel">Сборки MaybeLand</h2>
        <span className="badge info">Minecraft {mcVersion}</span>
      </div>

      {progress && progress.stage !== 'idle' && (
        <div className="panel">
          <div className="progress-wrap">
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
        </div>
      )}

      <div className="grid-2">
        {sitePacks.map((pack) => {
          const st = renderPackStatus(pack)
          const file = pack.files?.[0]
          const loaderLabel = (file?.loader || 'fabric').toUpperCase() + ' ' + mcVersion
          const coverUrl = pack.image
            ? /^https?:\/\//i.test(pack.image)
              ? pack.image
              : siteBase + pack.image
            : ''
          const isBusy = busyPackId === pack.id

          return (
            <div
              key={pack.id}
              className={'pack-card' + (state.settings.selectedPackId === pack.id ? ' selected' : '')}
            >
              {coverUrl && <img className="pack-cover" src={coverUrl} alt={pack.title} />}

              <div className="row between">
                <h3 style={{ fontSize: '1.05rem' }}>{pack.title}</h3>
                <span className={'badge ' + st.cls}>{st.label}</span>
              </div>

              <div className="row">
                <span className="badge info">{loaderLabel}</span>
                {file?.size ? <span className="badge">{formatBytes(file.size)}</span> : null}
                {file?.archiveType ? <span className="badge">.{file.archiveType}</span> : null}
              </div>

              {pack.description && <SafeHtml html={pack.description} className="pack-desc" />}

              <div className="row" style={{ marginTop: 'auto', paddingTop: 6 }}>
                {st.kind === 'none' && (
                  <button className="btn go sm" disabled={isBusy} onClick={() => void runInstall(pack.id)}>
                    <Download size={14} />
                    <span>{isBusy ? 'Установка...' : 'Установить'}</span>
                  </button>
                )}

                {st.kind === 'update' && (
                  <button className="btn go sm" disabled={isBusy} onClick={() => void runInstall(pack.id)}>
                    <RefreshCw size={14} />
                    <span>{isBusy ? 'Обновление...' : 'Обновить'}</span>
                  </button>
                )}

                {st.kind === 'installed' && (
                  <>
                    <button className="btn go sm" onClick={() => onLaunch(pack.id)}>
                      <Play size={14} />
                      <span>Играть</span>
                    </button>
                    <button className="btn sm" onClick={() => void openMods(pack.id, pack.title)}>
                      <Sliders size={14} />
                      <span>Моды</span>
                    </button>
                    <button className="btn sm" onClick={() => void window.maybeland.packOpenFolder(pack.id)}>
                      <FolderOpen size={14} />
                      <span>Папка</span>
                    </button>
                    <button
                      className="btn sm"
                      disabled={isBusy}
                      onClick={() => void runInstall(pack.id)}
                      title="Переустановить"
                    >
                      <RefreshCw size={14} />
                    </button>
                    <button
                      className="btn danger sm"
                      onClick={() => void onDelete(pack.id)}
                      title="Удалить сборку"
                    >
                      <Trash2 size={14} />
                    </button>
                  </>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <div className="panel-title" style={{ marginTop: 6 }}>
        <span>Встроенные профили</span>
      </div>

      <div className="grid-2">
        <div className={'pack-card' + (state.settings.selectedPackId === 'vanilla-26.4' ? ' selected' : '')}>
          <div className="row between">
            <h3>Ванилла {mcVersion}</h3>
            <span className="badge ok">Встроен</span>
          </div>
          <div className="row">
            <span className="badge">Чистая игра без модов</span>
          </div>
          <div className="row" style={{ marginTop: 'auto', paddingTop: 6 }}>
            <button className="btn go sm" onClick={() => onLaunch('vanilla-26.4')}>
              <Play size={14} />
              <span>Играть</span>
            </button>
            <button className="btn sm" onClick={() => void window.maybeland.packOpenFolder('vanilla-26.4')}>
              <FolderOpen size={14} />
              <span>Папка</span>
            </button>
          </div>
        </div>

        <div className={'pack-card' + (state.settings.selectedPackId === 'fabric-26.4' ? ' selected' : '')}>
          <div className="row between">
            <h3>Fabric {mcVersion} (чистый)</h3>
            <span className="badge ok">Встроен</span>
          </div>
          <div className="row">
            <span className="badge info">FABRIC {mcVersion}</span>
          </div>
          <div className="row" style={{ marginTop: 'auto', paddingTop: 6 }}>
            <button className="btn go sm" onClick={() => onLaunch('fabric-26.4')}>
              <Play size={14} />
              <span>Играть</span>
            </button>
            <button className="btn sm" onClick={() => void openMods('fabric-26.4', 'Fabric ' + mcVersion)}>
              <Sliders size={14} />
              <span>Моды</span>
            </button>
            <button className="btn sm" onClick={() => void window.maybeland.packOpenFolder('fabric-26.4')}>
              <FolderOpen size={14} />
              <span>Папка</span>
            </button>
          </div>
        </div>
      </div>

      {modsModalPack && (
        <div className="modal-backdrop" onClick={() => setModsModalPack(null)}>
          <div className="modal-box wide" onClick={(e) => e.stopPropagation()}>
            <div className="row between">
              <h3 className="pixel">Моды: {modsModalPack.title}</h3>
              <button className="win-btn" onClick={() => setModsModalPack(null)}>
                <X size={16} />
              </button>
            </div>

            {modsList.length === 0 ? (
              <div className="dim">В папке mods пока пусто.</div>
            ) : (
              <div className="stack">
                {modsList.map((m) => (
                  <div key={m.fileName} className={'mod-row' + (m.enabled ? '' : ' disabled')}>
                    <div style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      <div className="mono" style={{ fontSize: '0.82rem' }}>
                        {m.fileName.replace(/\.disabled$/, '')}
                      </div>
                      <div className="dim" style={{ fontSize: '0.74rem' }}>
                        {formatBytes(m.size)}
                      </div>
                    </div>
                    <button
                      className={'btn sm ' + (m.enabled ? 'diamond' : '')}
                      onClick={() => void toggleMod(m.fileName)}
                    >
                      {m.enabled ? 'Вкл' : 'Выкл'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
