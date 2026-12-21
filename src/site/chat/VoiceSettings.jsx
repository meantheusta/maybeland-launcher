import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Checkbox, Range } from '../ui/controls'
import { Icon } from '../ui/kit'
import { Select } from '../ui/Select'
import { THRESHOLD_MAX, THRESHOLD_MIN, isModifierCode, keyLabel } from '../lib/voicePrefs'
import { listDevices, outputSupported } from './voiceMic'
import { setPttCapture, startMicTest, stopMicTest, useMicMeter, useVoiceSession } from './voiceClient'
import { resetVoicePrefs, updateVoicePrefs, useVoicePrefs } from './voicePrefsStore'
import { playVoiceSound } from './voiceSounds'
import './voiceSettings.css'

/* Открытие окна: из полосы голоса, из колонки «Голос» и с экрана канала. Окно одно, живёт в Shell. */
let shown = false
const subs = new Set()
const setShown = (value) => {
  shown = value
  for (const fn of subs) fn()
}
export const openVoiceSettings = () => setShown(true)
export const closeVoiceSettings = () => setShown(false)

export function VoiceSettingsHost() {
  const open = useSyncExternalStore(
    (fn) => {
      subs.add(fn)
      return () => subs.delete(fn)
    },
    () => shown,
    () => false,
  )
  return open ? <VoiceSettings onClose={closeVoiceSettings} /> : null
}

const MODES = [
  ['vad', 'Активация голосом'],
  ['ptt', 'Push-to-talk'],
]

const pos = (db) => Math.max(0, Math.min(100, ((db + 80) / 80) * 100))

/** Уровень микрофона; в ручном режиме порог двигается прямо по шкале. */
function Meter({ prefs }) {
  const meter = useMicMeter()
  const vad = prefs.mode === 'vad'
  const manual = vad && !prefs.auto
  const threshold = vad ? (prefs.auto && meter.active ? meter.threshold : prefs.threshold) : null
  return (
    <div className={`vs-meter${manual ? ' is-manual' : ''}${meter.open ? ' is-open' : ''}`} data-active={meter.active}>
      <div className="vs-meter-fill" style={{ width: `${meter.active ? pos(meter.db) : 0}%` }} />
      {threshold !== null ? <i className="vs-meter-mark" style={{ left: `${pos(threshold)}%` }} /> : null}
      {manual ? (
        <input
          type="range"
          className="vs-meter-input"
          min={THRESHOLD_MIN}
          max={THRESHOLD_MAX}
          step={1}
          value={prefs.threshold}
          aria-label="Чувствительность ввода"
          aria-valuetext={`${prefs.threshold} дБ`}
          onChange={(event) => updateVoicePrefs({ threshold: Number(event.target.value) })}
        />
      ) : null}
    </div>
  )
}

/** Клавиша Push-to-talk: нажать «Назначить», затем клавишу или сочетание. */
function KeyField({ prefs }) {
  const [waiting, setWaiting] = useState(false)
  const stop = useRef(null)

  const cancel = useCallback(() => {
    stop.current?.()
    stop.current = null
    setPttCapture(false)
    setWaiting(false)
  }, [])
  useEffect(() => cancel, [cancel])

  const begin = () => {
    setPttCapture(true)
    setWaiting(true)
    let combo = false
    const down = (event) => {
      event.preventDefault()
      event.stopPropagation()
      if (event.repeat) return
      if (event.code === 'Escape') return cancel()
      if (isModifierCode(event.code)) return
      combo = true
      updateVoicePrefs({ ptt: { code: event.code, ctrl: event.ctrlKey, alt: event.altKey, shift: event.shiftKey } })
      cancel()
    }
    const up = (event) => {
      if (combo || !isModifierCode(event.code)) return
      event.preventDefault()
      event.stopPropagation()
      updateVoicePrefs({ ptt: { code: event.code, ctrl: false, alt: false, shift: false } })
      cancel()
    }
    window.addEventListener('keydown', down, true)
    window.addEventListener('keyup', up, true)
    stop.current = () => {
      window.removeEventListener('keydown', down, true)
      window.removeEventListener('keyup', up, true)
    }
  }

  return (
    <div className="field">
      <span className="label">Клавиша</span>
      <div className="vs-key">
        <button type="button" className={`vs-keybtn${waiting ? ' is-waiting' : ''}`} onClick={waiting ? cancel : begin} aria-label="Клавиша Push-to-talk">
          {waiting ? 'Нажмите клавишу…' : keyLabel(prefs.ptt)}
        </button>
        <button type="button" className="btn sm" onClick={waiting ? cancel : begin}>
          {waiting ? 'Отмена' : 'Назначить'}
        </button>
      </div>
    </div>
  )
}

function useDevices() {
  const [devices, setDevices] = useState({ inputs: [], outputs: [], labeled: false })
  useEffect(() => {
    let dead = false
    const load = async (ask) => {
      let found = await listDevices()
      // Подписи устройств браузер отдаёт только после разрешения микрофона.
      if (ask && !found.labeled) {
        try {
          const permission = await navigator.permissions?.query({ name: 'microphone' })
          if (permission?.state !== 'denied') {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
            for (const track of stream.getTracks()) track.stop()
            found = await listDevices()
          }
        } catch {
          /* остаются номера */
        }
      }
      if (!dead) setDevices(found)
    }
    load(true)
    const refresh = () => load(false)
    navigator.mediaDevices?.addEventListener?.('devicechange', refresh)
    return () => {
      dead = true
      navigator.mediaDevices?.removeEventListener?.('devicechange', refresh)
    }
  }, [])
  return devices
}

function VoiceSettings({ onClose }) {
  const prefs = useVoicePrefs()
  const meter = useMicMeter()
  const session = useVoiceSession()
  const devices = useDevices()
  const hasOutput = outputSupported()
  const box = useRef(null)

  useEffect(() => {
    const key = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
      }
    }
    document.addEventListener('keydown', key)
    box.current?.focus()
    return () => {
      document.removeEventListener('keydown', key)
      stopMicTest()
    }
  }, [onClose])

  const withDefault = (list, current) => {
    const options = [{ value: '', label: 'По умолчанию' }, ...list]
    return current && !options.some((o) => o.value === current) ? [...options, { value: current, label: 'Устройство недоступно' }] : options
  }

  return (
    <div className="backdrop vs-backdrop" onClick={onClose}>
      <div ref={box} tabIndex={-1} className="dialog vs-dialog" role="dialog" aria-modal="true" aria-label="Голос и видео" onClick={(event) => event.stopPropagation()}>
        <header className="vs-head">
          <h3>Голос и видео</h3>
          <button type="button" className="btn sm quiet" onClick={onClose} aria-label="Закрыть">
            <Icon name="x" size={14} />
          </button>
        </header>
        <div className="vs-body">
          <section className="vs-sec" aria-label="Устройства">
            <h4>Устройства</h4>
            <div className="vs-grid">
              <div className="field">
                <span className="label">Микрофон</span>
                <Select className="select" aria-label="Микрофон" value={prefs.input} onChange={(event) => updateVoicePrefs({ input: event.target.value })}>
                  {withDefault(devices.inputs, prefs.input).map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </div>
              {hasOutput ? (
                <div className="field">
                  <span className="label">Устройство вывода</span>
                  <Select className="select" aria-label="Устройство вывода" value={prefs.output} onChange={(event) => updateVoicePrefs({ output: event.target.value })}>
                    {withDefault(devices.outputs, prefs.output).map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </Select>
                </div>
              ) : null}
            </div>
            <div className="vs-grid">
              <Range label="Громкость микрофона" min={0} max={200} step={1} value={prefs.inVolume} reset={100} unit="%" onChange={(inVolume) => updateVoicePrefs({ inVolume })} />
              <Range label="Громкость звука" min={0} max={200} step={1} value={prefs.outVolume} reset={100} unit="%" onChange={(outVolume) => updateVoicePrefs({ outVolume })} />
            </div>
          </section>

          <section className="vs-sec" aria-label="Режим ввода">
            <h4>Режим ввода</h4>
            <div className="vs-modes" role="radiogroup" aria-label="Режим ввода">
              {MODES.map(([id, label]) => (
                <label key={id} className={`vs-mode${prefs.mode === id ? ' is-on' : ''}`}>
                  <input type="radio" name="vs-mode" value={id} checked={prefs.mode === id} onChange={() => updateVoicePrefs({ mode: id })} />
                  <span className="vs-mode-box" aria-hidden="true" />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            {prefs.mode === 'vad' ? (
              <Checkbox checked={prefs.auto} onChange={(auto) => updateVoicePrefs({ auto })} label="Определять чувствительность автоматически" />
            ) : (
              <div className="vs-grid">
                <KeyField prefs={prefs} />
                <Range label="Задержка отпускания" min={0} max={2000} step={50} value={prefs.pttRelease} reset={200} unit=" мс" onChange={(pttRelease) => updateVoicePrefs({ pttRelease })} />
              </div>
            )}
            <div className="vs-test">
              <div className="vs-test-head">
                <span className="label">
                  {prefs.mode === 'vad' ? (prefs.auto ? 'Уровень микрофона' : `Чувствительность ввода: ${prefs.threshold} дБ`) : 'Уровень микрофона'}
                </span>
                <button type="button" className={`btn sm${meter.testing ? ' go' : ''}`} aria-pressed={meter.testing} onClick={() => (meter.testing ? stopMicTest() : startMicTest())}>
                  {meter.testing ? 'Остановить проверку' : 'Проверить микрофон'}
                </button>
              </div>
              <Meter prefs={prefs} />
              {meter.error ? <p className="vs-error">{meter.error}</p> : null}
              {session.status === 'live' && session.muted ? <p className="hint">Микрофон в канале выключен</p> : null}
            </div>
          </section>

          <section className="vs-sec" aria-label="Обработка звука">
            <h4>Обработка звука</h4>
            <Checkbox checked={prefs.noise} onChange={(noise) => updateVoicePrefs({ noise })} label="Шумоподавление" />
            <Checkbox checked={prefs.echo} onChange={(echo) => updateVoicePrefs({ echo })} label="Эхоподавление" />
            <Checkbox checked={prefs.agc} onChange={(agc) => updateVoicePrefs({ agc })} label="Автоматическая регулировка усиления" />
          </section>

          <section className="vs-sec" aria-label="Звуки">
            <h4>Звуки</h4>
            <div className="vs-sound">
              <Checkbox
                checked={prefs.sounds}
                onChange={(sounds) => {
                  updateVoicePrefs({ sounds })
                  if (sounds) setTimeout(() => playVoiceSound('join'), 0)
                }}
                label="Звуки входа и выхода"
              />
            </div>
          </section>
        </div>
        <footer className="vs-foot">
          <button type="button" className="btn quiet" onClick={resetVoicePrefs}>Сбросить настройки</button>
          <button type="button" className="btn go" onClick={onClose}>Готово</button>
        </footer>
      </div>
    </div>
  )
}
