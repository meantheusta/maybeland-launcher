import React, { useEffect, useState } from 'react'
import { Check, Copy, ExternalLink, X } from 'lucide-react'
import type { DeviceCodePrompt } from '../../shared/types'

interface SiteLoginModalProps {
  onClose: () => void
  onSuccess: () => void
}

export const SiteLoginModal: React.FC<SiteLoginModalProps> = ({ onClose, onSuccess }) => {
  const [nickname, setNickname] = useState('')
  const [password, setPassword] = useState('')
  const [ticket, setTicket] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submitCredentials = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    const res = await window.maybeland.siteLogin(nickname.trim(), password)
    setBusy(false)
    if (res.ok) {
      onSuccess()
      onClose()
    } else if (res.twoFactor && res.ticket) {
      setTicket(res.ticket)
    } else {
      setError(('error' in res && res.error) || 'Не удалось войти')
    }
  }

  const submit2fa = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    const res = await window.maybeland.siteVerify2fa(ticket, code.trim())
    setBusy(false)
    if (res.ok) {
      onSuccess()
      onClose()
    } else {
      setError(res.error || 'Неверный код 2FA')
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="row between">
          <h3 className="pixel">{ticket ? '2FA' : 'Вход в MaybeLand'}</h3>
          <button className="win-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {error && <div className="error-banner">{error}</div>}

        {!ticket ? (
          <form className="stack" onSubmit={submitCredentials}>
            <div className="stack">
              <label className="dim">Никнейм</label>
              <input
                className="input"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                autoFocus
                required
              />
            </div>
            <div className="stack">
              <label className="dim">Пароль</label>
              <input
                className="input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <button className="btn go wide" type="submit" disabled={busy}>
              {busy ? 'Вход...' : 'Войти'}
            </button>
          </form>
        ) : (
          <form className="stack" onSubmit={submit2fa}>
            <div className="stack">
              <label className="dim">Код 2FA или резервный код</label>
              <input
                className="input mono"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                autoFocus
                required
              />
            </div>
            <button className="btn go wide" type="submit" disabled={busy}>
              {busy ? 'Проверка...' : 'Подтвердить'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}

interface MsLoginModalProps {
  prompt: DeviceCodePrompt | null
  error: string
  onClose: () => void
}

export const MsLoginModal: React.FC<MsLoginModalProps> = ({ prompt, error, onClose }) => {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const copyCode = async () => {
    if (!prompt?.userCode) return
    await navigator.clipboard.writeText(prompt.userCode)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-box"
        role="dialog"
        aria-modal="true"
        aria-label="Вход через Microsoft"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row between">
          <h3 style={{ margin: 0, fontSize: '1.02rem' }}>Вход через Microsoft</h3>
          <button type="button" className="ml-icon-btn" onClick={onClose} aria-label="Закрыть">
            <X size={15} />
          </button>
        </div>

        {error && <div className="ml-error-banner" role="alert">{error}</div>}

        {prompt ? (
          <div className="stack" style={{ gap: 12 }}>
            <div className="code-display">{prompt.userCode}</div>
            <div className="row" style={{ gap: 8 }}>
              <button type="button" className="btn" style={{ flex: 1 }} onClick={() => void copyCode()}>
                {copied ? <Check size={14} /> : <Copy size={14} />}
                <span>{copied ? 'Скопировано' : 'Копировать код'}</span>
              </button>
              <button
                type="button"
                className="btn go"
                style={{ flex: 1 }}
                onClick={() => void window.maybeland.openExternal(prompt.verificationUri)}
              >
                <ExternalLink size={14} />
                <span>Открыть сайт</span>
              </button>
            </div>
            <div className="dim" style={{ fontSize: '0.8rem', textAlign: 'center' }}>
              Введите код на странице Microsoft — лаунчер определит вход автоматически.
            </div>
          </div>
        ) : !error ? (
          <div className="dim" style={{ fontSize: '0.85rem' }}>Запрос кода авторизации…</div>
        ) : null}
      </div>
    </div>
  )
}
