import React, { useState } from 'react'
import { Download, FolderOpen, RefreshCw, SlidersHorizontal, Trash2 } from 'lucide-react'
import type { LauncherState, ModItem, ProgressEvent } from '../../shared/types'

interface PacksPageProps {
  state: LauncherState
  progress: ProgressEvent | null
  onSelectPack: (packId: string) => void
  onInstallPack: (packId: string) => void
  onDeletePack: (packId: string) => void
}

function fmtMb(bytes?: number): string {
  if (!bytes || bytes <= 0) return ''
  return (bytes / (1024 * 1024)).toFixed(0) + ' МБ'
}

export const PacksPage: React.FC<PacksPageProps> = ({
  state,
  progress,
  onSelectPack,
  onInstallPack,
  onDeletePack,
}) => {
  const { settings, manifest, installed, runningPackId } = state
  const mcVersion = manifest?.mcVersion || '26.4'
  const [modsPackId, setModsPackId] = useState<string | null>(null)
  const [mods, setMods] = useState<ModItem[]>([])
  const [busyId, setBusyId] = useState<string | null>(null)

  const openMods = async (packId: string) => {
    if (modsPackId === packId) {
      setModsPackId(null)
      return
    }
    const list = await window.maybeland.packListMods(packId)
    setMods(list)
    setModsPackId(packId)
  }

  const toggleMod = async (packId: string, fileName: string) => {
    const updated = await window.maybeland.packToggleMod(packId, fileName)
    setMods(updated)
  }

  const sitePacks = manifest?.packs || []
  const builtinPacks = [
    { id: 'fabric-26.4', title: 'Fabric ' + mcVersion, desc: 'Чистый клиент с Fabric Loader.', loader: 'FABRIC' },
    { id: 'vanilla-26.4', title: 'Ванилла ' + mcVersion, desc: 'Стандартный клиент без модов.', loader: 'VANILLA' },
  ]

  const isBusy =
    progress !== null &&
    progress.stage !== 'idle' &&
    progress.stage !== 'error' &&
    progress.stage !== 'running'

  return (
    <div className="ml-page">
      <div className="ml-page-head">
        <h1 className="ml-page-title">Сборки</h1>
        <span className="ml-pill ml-mono">MC {mcVersion}</span>
      </div>

      <div className="ml-packs-grid">
        {sitePacks.map((pack) => {
          const inst = installed[pack.id]
          const file = pack.files?.[0]
          const selected = settings.selectedPackId === pack.id
          const needsUpdate = Boolean(inst && file?.sha256 && inst.sha256 !== file.sha256)
          const installing = busyId === pack.id || (isBusy && progress?.packId === pack.id)

          return (
            <article key={pack.id} className={'ml-pack-card' + (selected ? ' selected' : '')}>
              <div className="ml-pack-card-head">
                <h2 className="ml-pack-card-title">{pack.title}</h2>
                {selected && <span className="ml-pill live">Активна</span>}
              </div>

              {pack.description && <p className="ml-pack-card-desc">{pack.description}</p>}

              <div className="ml-pack-meta">
                <span>{(file?.loader || 'fabric').toUpperCase()}</span>
                {file?.size ? <span>· {fmtMb(file.size)}</span> : null}
                <span>· {inst ? (needsUpdate ? 'Есть обновление' : 'Установлена') : 'Не установлена'}</span>
              </div>

              <div className="ml-pack-actions">
                {!inst ? (
                  <button
                    type="button"
                    className="ml-btn primary sm"
                    disabled={installing}
                    onClick={() => {
                      setBusyId(pack.id)
                      onInstallPack(pack.id)
                      setTimeout(() => setBusyId(null), 1500)
                    }}
                  >
                    <Download size={13} />
                    <span>{installing ? 'Установка…' : 'Установить'}</span>
                  </button>
                ) : needsUpdate ? (
                  <button
                    type="button"
                    className="ml-btn primary sm"
                    disabled={installing}
                    onClick={() => onInstallPack(pack.id)}
                  >
                    <RefreshCw size={13} />
                    <span>Обновить</span>
                  </button>
                ) : selected ? null : (
                  <button type="button" className="ml-btn sm" onClick={() => onSelectPack(pack.id)}>
                    Выбрать
                  </button>
                )}

                {inst && (
                  <button type="button" className="ml-btn sm" onClick={() => void openMods(pack.id)}>
                    <SlidersHorizontal size={13} />
                    <span>Моды</span>
                  </button>
                )}

                <div style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
                  {inst && (
                    <button
                      type="button"
                      className="ml-icon-btn"
                      title="Открыть папку"
                      onClick={() => void window.maybeland.packOpenFolder(pack.id)}
                    >
                      <FolderOpen size={14} />
                    </button>
                  )}
                  {inst && runningPackId !== pack.id && (
                    <button
                      type="button"
                      className="ml-icon-btn danger"
                      title="Удалить сборку"
                      onClick={() => onDeletePack(pack.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>

              {modsPackId === pack.id && (
                <div className="ml-mods-drawer">
                  {mods.length === 0 ? (
                    <div style={{ fontSize: 12, color: 'var(--ml-faint)' }}>Папка модов пуста.</div>
                  ) : (
                    mods.map((m) => (
                      <label key={m.fileName} className="ml-mod-row" style={{ cursor: 'pointer' }}>
                        <span className="ml-mono" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {m.fileName.replace(/\.disabled$/, '')}
                        </span>
                        <input
                          type="checkbox"
                          checked={m.enabled}
                          onChange={() => void toggleMod(pack.id, m.fileName)}
                        />
                      </label>
                    ))
                  )}
                </div>
              )}
            </article>
          )
        })}

        {builtinPacks.map((pack) => {
          const selected = settings.selectedPackId === pack.id
          return (
            <article key={pack.id} className={'ml-pack-card' + (selected ? ' selected' : '')}>
              <div className="ml-pack-card-head">
                <h2 className="ml-pack-card-title">{pack.title}</h2>
                {selected && <span className="ml-pill live">Активна</span>}
              </div>
              <p className="ml-pack-card-desc">{pack.desc}</p>
              <div className="ml-pack-meta">
                <span>{pack.loader}</span>
                <span>· Встроенный профиль</span>
              </div>
              <div className="ml-pack-actions">
                {selected ? null : (
                  <button type="button" className="ml-btn sm" onClick={() => onSelectPack(pack.id)}>
                    Выбрать
                  </button>
                )}
                {pack.id === 'fabric-26.4' && (
                  <button type="button" className="ml-btn sm" onClick={() => void openMods(pack.id)}>
                    <SlidersHorizontal size={13} />
                    <span>Моды</span>
                  </button>
                )}
                <button
                  type="button"
                  className="ml-icon-btn"
                  style={{ marginLeft: 'auto' }}
                  title="Открыть папку"
                  onClick={() => void window.maybeland.packOpenFolder(pack.id)}
                >
                  <FolderOpen size={14} />
                </button>
              </div>
              {modsPackId === pack.id && (
                <div className="ml-mods-drawer">
                  {mods.length === 0 ? (
                    <div style={{ fontSize: 12, color: 'var(--ml-faint)' }}>Папка модов пуста.</div>
                  ) : (
                    mods.map((m) => (
                      <label key={m.fileName} className="ml-mod-row" style={{ cursor: 'pointer' }}>
                        <span className="ml-mono" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {m.fileName.replace(/\.disabled$/, '')}
                        </span>
                        <input
                          type="checkbox"
                          checked={m.enabled}
                          onChange={() => void toggleMod(pack.id, m.fileName)}
                        />
                      </label>
                    ))
                  )}
                </div>
              )}
            </article>
          )
        })}
      </div>
    </div>
  )
}
