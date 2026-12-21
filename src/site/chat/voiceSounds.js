// Звуки входа и выхода: короткие тона, без файлов. Громкость и устройство — как у голоса.
import { getVoicePrefs } from './voicePrefsStore'

const SOUNDS = {
  join: [[587, 0, 0.09], [784, 0.09, 0.13]],
  leave: [[784, 0, 0.09], [587, 0.09, 0.13]],
  selfJoin: [[523, 0, 0.08], [659, 0.08, 0.08], [784, 0.16, 0.16]],
  selfLeave: [[784, 0, 0.08], [659, 0.08, 0.08], [523, 0.16, 0.16]],
}

let ctx = null
let sink = ''

export function playVoiceSound(kind) {
  const prefs = getVoicePrefs()
  const notes = SOUNDS[kind]
  if (!prefs.sounds || !notes || prefs.outVolume === 0 || typeof AudioContext === 'undefined') return
  try {
    if (!ctx || ctx.state === 'closed') {
      ctx = new AudioContext()
      sink = ''
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    if (sink !== prefs.output && typeof ctx.setSinkId === 'function') {
      sink = prefs.output
      ctx.setSinkId(sink || '').catch(() => {})
    }
    const master = ctx.createGain()
    master.gain.value = 0.16 * Math.min(2, prefs.outVolume / 100)
    master.connect(ctx.destination)
    const t0 = ctx.currentTime + 0.01
    for (const [freq, at, length] of notes) {
      const osc = ctx.createOscillator()
      const env = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      env.gain.setValueAtTime(0, t0 + at)
      env.gain.linearRampToValueAtTime(1, t0 + at + 0.012)
      env.gain.exponentialRampToValueAtTime(0.001, t0 + at + length)
      osc.connect(env)
      env.connect(master)
      osc.start(t0 + at)
      osc.stop(t0 + at + length + 0.02)
    }
  } catch {
    /* звук не критичен */
  }
}
