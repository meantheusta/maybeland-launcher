import React, { useEffect, useState } from 'react'
import { Download, FolderOpen, Play, RefreshCw, Search, Sliders, Trash2, X } from 'lucide-react'
import type { LauncherState, ModItem, ProgressEvent } from '../../shared/types'

interface PacksPageProps {
  state: LauncherState
  progress: ProgressEvent | null
  onSelectPack: (packId: string) => void
  onInstall: (packId: string) => void
  onUpdateAndLaunch: (packId: string) => void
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
  onSelectPack,
  onInstall,
  onUpdateAndLaunch,
  onLaunch,
  onDelete,
}) => {
  const { manifest, installed, settings, runningPackId } = state
  const mcVersion = manifest?.mcVersion || '26.4'
  const [modsModalPack, setModsModalPack] = useState<{ id: string; title: string } | null>(null)
  const [mods, setMods] = useState<ModItem[]>([])
  const [modsLoading, setModsLoading] = useState(false)
  const [modQuery, setModQuery] = useState('')
  const [modFilter, setModFilter] = useState<'all' | 'on' | 'off'>('all')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  useEffect(() => {
    if (!modsModalPack && !confirmDeleteId) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (modsModalPack) setModsModalPack(null)
        else if (confirmDeleteId) setConfirmDeleteId(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [modsModalPack, confirmDeleteId])

  const openMods = async (id: string, title: string) => {
    setModsModalPack({ id, title })
    setModQuery('')
    setModFilter('all')
    setModsLoading(true)
    try {
      const list = await window.maybeland.packListMods(id)
      setMods(list)
    } finally {
      setModsLoading(false)
    }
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
  const filteredMods = mods.filter((m) => {
    if (modFilter === 'on' && !m.enabled) return false
    if (modFilter === 'off' && m.enabled) return false
    if (modQuery.trim() && !m.fileName.toLowerCase().includes(modQuery.trim().toLowerCase())) {
      return false
    }
    return true
  })

  const builtins = [
    {
      id: 'fabric-26.4',
      title: 'Fabric ' + mcVersion + ' (чистый)',
      loader: 'FABRIC',
      desc: 'Базовый клиент с Fabric Loader для собственных модов.',
      supportsMods: true,
    },
    {
      id: 'vanilla-26.4',
      title: 'Ванилла ' + mcVersion,
      loader: 'VANILLA',
      desc: 'Оригинальный клиент Minecraft без загрузчика модов.',
      supportsMods: false,
    },
  ]

  return (
    <div className="stack" style={{ gap: 22 }}>
      <div className="ml-page-head" style={{ marginBottom: 0 }}>
        <h1 className="ml-page-title">Сборки</h1>
        <span className="ml-chip accent">MC {mcVersion}</span>
      </div>

      {progress && progress.stage !== 'idle' && progress.stage !== 'running' && (
        <div className="ml-launch-hero" style={{ padding: '12px 16px', gap: 8 }} role="status" aria-live="polite">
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

      {(manifest?.packs || []).length > 0 ? (
        <div className="ml-packs-grid">
          {(manifest?.packs || []).map((pack) => {
            const inst = installed[pack.id]
            const mainFile = pack.files?.[0]
            const needsUpdate = Boolean(inst && mainFile?.sha256 && inst.sha256 !== mainFile.sha256)
            const selected = settings.selectedPackId === pack.id
            const isDeleting = confirmDeleteId === pack.id

            return (
              <div key={pack.id} className={'ml-pack-item' + (selected ? ' selected' : '')}>
                {pack.image && (
                  <div className="ml-pack-cover">
                    <img
                      src={pack.image}
                      alt={pack.title}
                      loading="lazy"
                      onError={(e) => {
                        const parent = e.currentTarget.parentElement
                        if (parent) parent.style.display = 'none'
                      }}
                    />
                  </div>
                )}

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
                  {mainFile?.size ? <span className="ml-chip">{formatSize(mainFile.size)}</span> : null}
                  {inst?.sha256 && <span className="ml-chip">#{inst.sha256.slice(0, 7)}</span>}
                  {selected && <span className="ml-chip live">Выбрана</span>}
                </div>

                <div className="ml-pack-actions">
                  {inst ? (
                    <>
                      <button
                        type="button"
                        className="btn go sm"
                        disabled={isBusy || runningPackId !== null}
                        onClick={() => (needsUpdate ? onUpdateAndLaunch(pack.id) : onLaunch(pack.id))}
                      >
                        {needsUpdate ? <Download size={13} /> : <Play size={13} fill="currentColor" />}
                        <span>{needsUpdate ? 'Обновить и играть' : 'Играть'}</span>
                      </button>
                      {!selected && (
                        <button
                          type="button"
                          className="btn sm"
                          disabled={runningPackId !== null}
                          onClick={() => onSelectPack(pack.id)}
                        >
                          <span>Выбрать</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn sm"
                        disabled={isBusy}
                        onClick={() => onInstall(pack.id)}
                        title={needsUpdate ? 'Установить обновление' : 'Проверить и переустановить файлы сборки'}
                      >
                        <RefreshCw size={13} />
                        <span>{needsUpdate ? 'Обновить' : 'Переустановить'}</span>
                      </button>
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => void openMods(pack.id, pack.title)}
                        title="Управление модами"
                      >
                        <Sliders size={13} />
                        <span>Моды</span>
                      </button>
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => void window.maybeland.packOpenFolder(pack.id)}
                        title="Открыть папку сборки"
                        aria-label="Открыть папку сборки"
                      >
                        <FolderOpen size={13} />
                      </button>
                      {isDeleting ? (
                        <div className="ml-confirm-inline">
                          <button
                            type="button"
                            className="btn danger sm"
                            disabled={runningPackId === pack.id}
                            onClick={() => {
                              setConfirmDeleteId(null)
                              onDelete(pack.id)
                            }}
                          >
                            Удалить?
                          </button>
                          <button
                            type="button"
                            className="btn sm"
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            Отмена
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn danger sm"
                          disabled={runningPackId === pack.id}
                          onClick={() => setConfirmDeleteId(pack.id)}
                          title="Удалить сборку"
                          aria-label="Удалить сборку"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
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
        </div>
      ) : (
        <div className="dim" style={{ fontSize: '0.86rem' }}>
          {state.siteOnline
            ? 'Готовых сборок пока нет — используйте базовые профили ниже.'
            : 'Нет связи с сайтом. Доступны установленные сборки и базовые профили.'}
        </div>
      )}

      <section className="stack" style={{ gap: 12 }}>
        <div className="ml-section-head">
          <h2 className="ml-section-title">Базовые профили</h2>
        </div>
        <div className="ml-packs-grid">
          {builtins.map((b) => {
            const selected = settings.selectedPackId === b.id
            return (
              <div key={b.id} className={'ml-pack-item' + (selected ? ' selected' : '')}>
                <div className="ml-pack-head">
                  <h3 className="ml-pack-title">{b.title}</h3>
                  <span className="badge">Встроенный</span>
                </div>
                <p className="ml-pack-desc">{b.desc}</p>
                <div className="ml-chip-row">
                  <span className="ml-chip accent">{b.loader}</span>
                  {selected && <span className="ml-chip live">Выбрана</span>}
                </div>
                <div className="ml-pack-actions">
                  <button
                    type="button"
                    className="btn go sm"
                    disabled={isBusy || runningPackId !== null}
                    onClick={() => onLaunch(b.id)}
                  >
                    <Play size={13} fill="currentColor" />
                    <span>Играть</span>
                  </button>
                  {!selected && (
                    <button
                      type="button"
                      className="btn sm"
                      disabled={runningPackId !== null}
                      onClick={() => onSelectPack(b.id)}
                    >
                      <span>Выбрать</span>
                    </button>
                  )}
                  {b.supportsMods && (
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => void openMods(b.id, b.title)}
                    >
                      <Sliders size={13} />
                      <span>Моды</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => void window.maybeland.packOpenFolder(b.id)}
                    title="Открыть папку профиля"
                    aria-label="Открыть папку профиля"
                  >
                    <FolderOpen size={13} />
                    <span>Папка</span>
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {modsModalPack && (
        <div className="modal-backdrop" onClick={() => setModsModalPack(null)}>
          <div
            className="modal-box wide"
            role="dialog"
            aria-modal="true"
            aria-label={'Моды — ' + modsModalPack.title}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="row between" style={{ gap: 10 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1rem' }}>Моды — {modsModalPack.title}</h3>
                <div className="mono dim" style={{ fontSize: '0.74rem', marginTop: 2 }}>
                  Включено {enabledCount} из {mods.length}
                </div>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => void window.maybeland.openModsFolder(modsModalPack.id)}
                  title="Открыть папку mods"
                >
                  <FolderOpen size={13} />
                  <span>Папка mods</span>
                </button>
                <button
                  type="button"
                  className="ml-icon-btn"
                  onClick={() => setModsModalPack(null)}
                  aria-label="Закрыть"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            <div className="ml-modal-filters">
              <div className="ml-search-input-wrap">
                <Search size={13} />
                <input
                  className="ml-search-input"
                  value={modQuery}
                  onChange={(e) => setModQuery(e.target.value)}
                  placeholder="Поиск модов…"
                  spellCheck={false}
                  autoFocus
                />
                {modQuery && (
                  <button
                    type="button"
                    className="ml-icon-btn"
                    onClick={() => setModQuery('')}
                    aria-label="Очистить поиск"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
              <div className="ml-seg">
                <button
                  type="button"
                  className={modFilter === 'all' ? 'active' : ''}
                  onClick={() => setModFilter('all')}
                >
                  Все
                </button>
                <button
                  type="button"
                  className={modFilter === 'on' ? 'active' : ''}
                  onClick={() => setModFilter('on')}
                >
                  Вкл
                </button>
                <button
                  type="button"
                  className={modFilter === 'off' ? 'active' : ''}
                  onClick={() => setModFilter('off')}
                >
                  Выкл
                </button>
              </div>
            </div>

            <div className="ml-mods-list">
              {modsLoading ? (
                <div className="dim" style={{ fontSize: '0.84rem' }}>
                  Загрузка списка модов…
                </div>
              ) : filteredMods.length === 0 ? (
                <div className="dim" style={{ fontSize: '0.84rem' }}>
                  {mods.length === 0
                    ? 'В папке mods пока нет файлов (.jar).'
                    : 'По фильтру ничего не найдено.'}
                </div>
              ) : (
                filteredMods.map((mod) => (
                  <label key={mod.fileName} className="ml-mod-row">
                    <span className="ml-mod-info">
                      <span className={'ml-mod-name' + (mod.enabled ? '' : ' off')}>
                        {mod.fileName.replace(/\.disabled$/, '')}
                      </span>
                      <span className="mono dim" style={{ fontSize: '0.7rem' }}>
                        {formatSize(mod.size)}
                      </span>
                    </span>
                    <span className="ml-switch">
                      <input
                        type="checkbox"
                        checked={mod.enabled}
                        onChange={() => void toggleMod(mod.fileName)}
                      />
                      <span className="ml-switch-track" />
                    </span>
                  </label>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
