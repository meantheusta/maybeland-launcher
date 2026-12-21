import React, { useState } from 'react'
import { Download, FolderOpen, Play, RefreshCw, Sliders, Trash2, X } from 'lucide-react'
import type { LauncherState, ModItem, ProgressEvent } from '../../shared/types'

interface PacksPageProps {
  state: LauncherState
  progress: ProgressEvent | null
  onInstall: (packId: string) => void
  onLaunch: (packId: string) => void
  onDelete: (packId: string) => void
}

function formatSize(bytes?: number): string {
  if (!bytes) return ''
  const mb = bytes / (1024 * 1024)
  return mb >= 1 ? mb.toFixed(1) + ' МБ' : Math.round(bytes / 1024) + ' КБ'
}

export const PacksPage: React.FC<PacksPageProps> = ({
  state,
  progress,
  onInstall,
  onLaunch,
  onDelete,
}) => {
  const { manifest, installed, settings, runningPackId } = state
  const mcVersion = manifest?.mcVersion || '26.4'
  const [modsModalPack, setModsModalPack] = useState<{ id: string; title: string } | null>(null)
  const [mods, setMods] = useState<ModItem[]>([])

  const openMods = async (id: string, title: string) => {
    setModsModalPack({ id, title })
    const list = await window.maybeland.packListMods(id)
    setMods(list)
  }

  const toggleMod = async (fileName: string) => {
    if (!modsModalPack) return
    const next = await window.maybeland.packToggleMod(modsModalPack.id, fileName)
    setMods(next)
  }

  const isBusy =
    progress !== null &&
    progress.stage !== 'idle' &&
    progress.stage !== 'error' &&
    progress.stage !== 'running'

  const enabledCount = mods.filter((m) => m.enabled).length

  return (
    <div className="stack" style={{ gap: 18 }}>
      <div className="ml-page-head" style={{ marginBottom: 0 }}>
        <h1 className="ml-page-title">Сборки</h1>
        <span className="ml-chip accent">MC {mcVersion}</span>
      </div>

      {progress && progress.stage !== 'idle' && (
        <div className="ml-launch-hero" style={{ padding: '12px 16px', gap: 8 }}>
          <div className="row between" style={{ fontSize: '0.82rem' }}>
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

      <div className="ml-packs-grid">
        {(manifest?.packs || []).map((pack) => {
          const inst = installed[pack.id]
          const mainFile = pack.files?.[0]
          const needsUpdate = Boolean(inst && mainFile?.sha256 && inst.sha256 !== mainFile.sha256)
          const selected = settings.selectedPackId === pack.id

          return (
            <div key={pack.id} className={'ml-pack-item' + (selected ? ' selected' : '')}>
              <div className="ml-pack-head">
                <h3 className="ml-pack-title">{pack.title}</h3>
                {needsUpdate ? (
                  <span className="badge warn">Обновление</span>
                ) : inst ? (
                  <span className="badge ok">Установлена</span>
                ) : (
                  <span className="badge">Не установлена</span>
                )}
              </div>

              {pack.description && <p className="ml-pack-desc">{pack.description}</p>}

              <div className="ml-chip-row">
                <span className="ml-chip accent">{(mainFile?.loader || 'fabric').toUpperCase()}</span>
                {mainFile?.size ? <span className="ml-chip">{formatSize(mainFile?.size)}</span> : null}
                {selected && <span className="ml-chip live">Выбрана</span>}
              </div>

              <div className="ml-pack-actions">
                {inst ? (
                  <>
                    <button
                      type="button"
                      className="btn go sm"
                      disabled={isBusy || runningPackId !== null}
                      onClick={() => onLaunch(pack.id)}
                    >
                      <Play size={13} fill="currentColor" />
                      <span>Играть</span>
                    </button>
                    {needsUpdate && (
                      <button
                        type="button"
                        className="btn sm"
                        disabled={isBusy}
                        onClick={() => onInstall(pack.id)}
                      >
                        <RefreshCw size={13} />
                        <span>Обновить</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => void openMods(pack.id, pack.title)}
                    >
                      <Sliders size={13} />
                      <span>Моды</span>
                    </button>
                    <button
                      type="button"
                      className="btn sm"
                      title="Открыть папку"
                      onClick={() => void window.maybeland.packOpenFolder(pack.id)}
                    >
                      <FolderOpen size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn danger sm"
                      style={{ marginLeft: 'auto' }}
                      disabled={runningPackId === pack.id}
                      title="Удалить сборку"
                      onClick={() => onDelete(pack.id)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn go sm"
                    disabled={isBusy}
                    onClick={() => onInstall(pack.id)}
                  >
                    <Download size={13} />
                    <span>Установить</span>
                  </button>
                )}
              </div>
            </div>
          )
        })}

        <div className={'ml-pack-item' + (settings.selectedPackId === 'vanilla-26.4' ? ' selected' : '')}>
          <div className="ml-pack-head">
            <h3 className="ml-pack-title">Ванилла {mcVersion}</h3>
            <span className="badge ok">Встроен</span>
          </div>
          <div className="ml-chip-row">
            <span className="ml-chip">VANILLA {mcVersion}</span>
            {settings.selectedPackId === 'vanilla-26.4' && <span className="ml-chip live">Выбрана</span>}
          </div>
          <div className="ml-pack-actions">
            <button
              type="button"
              className="btn go sm"
              disabled={isBusy || runningPackId !== null}
              onClick={() => onLaunch('vanilla-26.4')}
            >
              <Play size={13} fill="currentColor" />
              <span>Играть</span>
            </button>
            <button
              type="button"
              className="btn sm"
              onClick={() => void window.maybeland.packOpenFolder('vanilla-26.4')}
            >
              <FolderOpen size={13} />
              <span>Папка</span>
            </button>
          </div>
        </div>

        <div className={'ml-pack-item' + (settings.selectedPackId === 'fabric-26.4' ? ' selected' : '')}>
          <div className="ml-pack-head">
            <h3 className="ml-pack-title">Fabric {mcVersion}</h3>
            <span className="badge ok">Встроен</span>
          </div>
          <div className="ml-chip-row">
            <span className="ml-chip accent">FABRIC {mcVersion}</span>
            {settings.selectedPackId === 'fabric-26.4' && <span className="ml-chip live">Выбрана</span>}
          </div>
          <div className="ml-pack-actions">
            <button
              type="button"
              className="btn go sm"
              disabled={isBusy || runningPackId !== null}
              onClick={() => onLaunch('fabric-26.4')}
            >
              <Play size={13} fill="currentColor" />
              <span>Играть</span>
            </button>
            <button
              type="button"
              className="btn sm"
              onClick={() => void openMods('fabric-26.4', 'Fabric ' + mcVersion)}
            >
              <Sliders size={13} />
              <span>Моды</span>
            </button>
            <button
              type="button"
              className="btn sm"
              onClick={() => void window.maybeland.packOpenFolder('fabric-26.4')}
            >
              <FolderOpen size={13} />
              <span>Папка</span>
            </button>
          </div>
        </div>
      </div>

      {modsModalPack && (
        <div className="modal-backdrop" onClick={() => setModsModalPack(null)}>
          <div className="modal-box wide" onClick={(e) => e.stopPropagation()}>
            <div className="row between">
              <div>
                <h3 style={{ margin: 0, fontFamily: 'var(--display)', fontSize: '1rem' }}>
                  Моды · {modsModalPack.title}
                </h3>
                <div className="mono dim" style={{ fontSize: '0.74rem', marginTop: 2 }}>
                  Включено {enabledCount} из {mods.length}
                </div>
              </div>
              <button type="button" className="ml-icon-btn" onClick={() => setModsModalPack(null)}>
                <X size={15} />
              </button>
            </div>

            {mods.length === 0 ? (
              <div className="dim" style={{ fontSize: '0.86rem' }}>
                В папке mods пусто.
              </div>
            ) : (
              <div className="stack" style={{ gap: 6, maxHeight: '52vh', overflowY: 'auto' }}>
                {mods.map((m) => (
                  <div key={m.fileName} className={'ml-mod-row' + (m.enabled ? '' : ' off')}>
                    <span className="ml-mod-name" title={m.fileName}>
                      {m.fileName}
                    </span>
                    <label className="ml-switch">
                      <input
                        type="checkbox"
                        checked={m.enabled}
                        onChange={() => void toggleMod(m.fileName)}
                      />
                      <span className="ml-switch-track" />
                    </label>
                  </div>
                ))}
              </div>
            )}

            <div className="row between" style={{ paddingTop: 4 }}>
              <button
                type="button"
                className="btn sm"
                onClick={() => void window.maybeland.packOpenFolder(modsModalPack.id)}
              >
                <FolderOpen size={13} />
                <span>Открыть папку</span>
              </button>
              <button type="button" className="btn sm" onClick={() => setModsModalPack(null)}>
                Закрыть
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
