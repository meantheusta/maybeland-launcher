import React, { useEffect } from 'react'
import { AlertTriangle, ArrowRight, CheckCircle2, Download, RefreshCw, Sparkles, X } from 'lucide-react'
import type { UpdateState } from '../../shared/types'
import { SafeHtml } from './SafeHtml'

interface UpdateModalProps {
  updateState: UpdateState
  onDownload: () => void
  onInstall: () => void
  onRetry: () => void
  onClose: () => void
}

function fmtSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 МБ'
  const mb = bytes / (1024 * 1024)
  return mb >= 1 ? mb.toFixed(1) + ' МБ' : Math.round(bytes / 1024) + ' КБ'
}

function fmtSpeed(bps?: number): string {
  if (!bps || bps <= 0) return ''
  const mb = bps / (1024 * 1024)
  return mb >= 1 ? mb.toFixed(1) + ' МБ/с' : Math.round(bps / 1024) + ' КБ/с'
}

function fmtEta(transferred?: number, total?: number, bps?: number): string {
  if (!total || !bps || bps <= 0) return ''
  const left = Math.max(0, total - (transferred || 0))
  const sec = Math.ceil(left / bps)
  if (sec < 60) return '~' + sec + ' сек'
  return '~' + Math.ceil(sec / 60) + ' мин'
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  updateState,
  onDownload,
  onInstall,
  onRetry,
  onClose,
}) => {
  const { status, currentVersion, version, percent, transferred, total, bytesPerSecond, releaseNotes, differential, message } = updateState

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const isDownloading = status === 'downloading'
  const isDownloaded = status === 'downloaded'
  const isError = status === 'error'
  const pct = Math.min(100, Math.max(0, Math.round(percent || 0)))

  const title = isDownloaded
    ? 'Обновление готово к установке'
    : isDownloading
    ? 'Загрузка обновления'
    : isError
    ? 'Ошибка обновления'
    : 'Доступно обновление'

  return (
    <div className="ml-modal-backdrop" onClick={onClose}>
      <div className="ml-modal" role="dialog" aria-modal="true" aria-labelledby="ml-upd-title" onClick={(e) => e.stopPropagation()}>
        <div className="ml-modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 9,
                display: 'grid',
                placeItems: 'center',
                background: isError ? 'var(--ml-danger-soft)' : 'var(--ml-accent-soft)',
                color: isError ? '#ff8a80' : 'var(--ml-accent)',
                flexShrink: 0,
              }}
            >
              {isError ? (
                <AlertTriangle size={18} />
              ) : isDownloaded ? (
                <CheckCircle2 size={18} />
              ) : isDownloading ? (
                <Download size={18} />
              ) : (
                <Sparkles size={18} />
              )}
            </div>
            <div>
              <h2 id="ml-upd-title" style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                {title}
              </h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, fontSize: 12.5 }}>
                <span className="ml-mono" style={{ color: 'var(--ml-muted)' }}>v{currentVersion}</span>
                {version && (
                  <>
                    <ArrowRight size={12} style={{ color: 'var(--ml-faint)' }} />
                    <span className="ml-mono" style={{ color: 'var(--ml-accent)', fontWeight: 600 }}>v{version}</span>
                  </>
                )}
                {differential && (
                  <span className="ml-pill" style={{ height: 20, fontSize: 11, padding: '0 7px' }}>
                    blockmap
                  </span>
                )}
              </div>
            </div>
          </div>

          <button type="button" className="ml-icon-btn" onClick={onClose} aria-label="Закрыть">
            <X size={15} />
          </button>
        </div>

        <div className="ml-modal-body">
          {isError && (
            <div className="ml-error-box">
              {message || 'Не удалось проверить или загрузить обновление.'}
            </div>
          )}

          {releaseNotes && (
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ml-muted)', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Что нового
              </div>
              <div className="ml-notes-box">
                <SafeHtml html={releaseNotes} />
              </div>
            </div>
          )}

          {isDownloading && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="ml-prog-track">
                <div className="ml-prog-fill" style={{ width: Math.max(3, pct) + '%' }} />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }} className="ml-mono">
                <span style={{ color: 'var(--ml-muted)' }}>
                  {fmtSize(transferred)} / {fmtSize(total)} · {pct}%
                </span>
                <span style={{ color: 'var(--ml-accent)' }}>
                  {[fmtSpeed(bytesPerSecond), fmtEta(transferred, total, bytesPerSecond)].filter(Boolean).join(' · ')}
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="ml-modal-foot">
          {isDownloading && (
            <button type="button" className="ml-btn" onClick={onClose}>
              Свернуть в фон
            </button>
          )}
          {isDownloaded && (
            <>
              <button type="button" className="ml-btn ghost" onClick={onClose}>
                Позже
              </button>
              <button type="button" className="ml-btn primary" onClick={onInstall}>
                <RefreshCw size={14} />
                <span>Перезапустить и обновить</span>
              </button>
            </>
          )}
          {status === 'available' && (
            <>
              <button type="button" className="ml-btn ghost" onClick={onClose}>
                Позже
              </button>
              <button type="button" className="ml-btn primary" onClick={onDownload}>
                <Download size={14} />
                <span>Скачать обновление</span>
              </button>
            </>
          )}
          {isError && (
            <>
              <button type="button" className="ml-btn ghost" onClick={onClose}>
                Закрыть
              </button>
              <button type="button" className="ml-btn primary" onClick={onRetry}>
                <RefreshCw size={14} />
                <span>Повторить</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
