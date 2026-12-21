import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { userVoice } from '../lib/voicePrefs'
import { CIcon } from './icons'
import { updateUserVoice, useVoicePrefs } from './voicePrefsStore'

const WIDTH = 236

/** Громкость собеседника и «заглушить у себя». Действует только в этом браузере. */
export function MemberTools({ nickname, self = false, className = '' }) {
  const prefs = useVoicePrefs()
  const [at, setAt] = useState(null)
  const button = useRef(null)
  const pop = useRef(null)
  const open = Boolean(at)

  useLayoutEffect(() => {
    if (!open || !pop.current || !button.current) return
    const rect = button.current.getBoundingClientRect()
    const height = pop.current.offsetHeight
    const left = Math.min(Math.max(8, rect.right - WIDTH), window.innerWidth - WIDTH - 8)
    const below = rect.bottom + 4 + height <= window.innerHeight - 8
    const top = below ? rect.bottom + 4 : Math.max(8, rect.top - height - 4)
    pop.current.style.left = `${left}px`
    pop.current.style.top = `${top}px`
    pop.current.style.visibility = 'visible'
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    const close = () => setAt(null)
    const outside = (event) => {
      if (!pop.current?.contains(event.target) && !button.current?.contains(event.target)) close()
    }
    const key = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        close()
        button.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', key, true)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close, true)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', key, true)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close, true)
    }
  }, [open])

  if (self || !nickname) return null
  const { volume, muted } = userVoice(prefs, nickname)
  const custom = muted || volume !== 100
  return (
    <>
      <button
        ref={button}
        type="button"
        className={`vcm-btn${custom ? ' is-custom' : ''}${muted ? ' is-muted' : ''}${className ? ' ' + className : ''}`}
        aria-label={`Громкость: ${nickname}`}
        title={muted ? 'Заглушен у вас' : volume !== 100 ? `Громкость ${volume}%` : 'Громкость'}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          setAt((v) => (v ? null : true))
        }}
      >
        <CIcon name={muted ? 'phonesOff' : custom ? 'mute' : 'dots'} size={14} />
      </button>
      {open
        ? createPortal(
            <div ref={pop} className="vcm-pop" role="dialog" aria-label={`Громкость: ${nickname}`} style={{ left: 0, top: 0, width: WIDTH, visibility: 'hidden' }}>
              <b className="vcm-name">{nickname}</b>
              <div className="vcm-row">
                <input
                  className="range vcm-range"
                  type="range"
                  min={0}
                  max={200}
                  step={5}
                  value={volume}
                  aria-label="Громкость пользователя"
                  aria-valuetext={`${volume}%`}
                  onChange={(event) => updateUserVoice(nickname, { volume: Number(event.target.value) })}
                  onDoubleClick={() => updateUserVoice(nickname, { volume: 100 })}
                />
                <output className="vcm-val">{volume}%</output>
              </div>
              <div className="vcm-actions">
                <button type="button" className={`btn sm${muted ? ' go' : ''}`} aria-pressed={muted} onClick={() => updateUserVoice(nickname, { muted: !muted })}>
                  {muted ? 'Вернуть звук' : 'Заглушить у себя'}
                </button>
                <button type="button" className="btn sm quiet" disabled={!custom} onClick={() => updateUserVoice(nickname, { volume: 100, muted: false })}>
                  Сбросить
                </button>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  )
}

/** Правая кнопка мыши по строке участника открывает то же меню. */
export function openMemberMenu(event) {
  const button = event.currentTarget.querySelector('.vcm-btn')
  if (!button) return
  event.preventDefault()
  button.click()
}
