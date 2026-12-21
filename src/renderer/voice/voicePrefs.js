// Настройки голоса клиента: нормализация без браузерных API (общая для сайта и сервера).

export const PTT_DEFAULT = { code: 'KeyV', ctrl: false, alt: false, shift: false }

export const VOICE_DEFAULTS = Object.freeze({
  input: '',
  output: '',
  inVolume: 100,
  outVolume: 100,
  mode: 'vad',
  auto: true,
  threshold: -45,
  ptt: PTT_DEFAULT,
  pttRelease: 200,
  noise: true,
  echo: true,
  agc: true,
  sounds: true,
  users: {},
  updated: 0,
})

export const THRESHOLD_MIN = -80
export const THRESHOLD_MAX = 0
export const VOLUME_MAX = 200
const MAX_USERS = 200

const num = (value, min, max, fallback) => {
  const n = Number(value)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback
}
const flag = (value, fallback) => (typeof value === 'boolean' ? value : fallback)
const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '')

function keyOf(raw) {
  const code = text(raw?.code, 32)
  if (!/^[A-Za-z0-9]+$/.test(code)) return { ...PTT_DEFAULT }
  return { code, ctrl: raw.ctrl === true, alt: raw.alt === true, shift: raw.shift === true }
}

/** Громкость и «заглушен» по каждому собеседнику: ник в нижнем регистре → { v, m }. Значения по умолчанию не хранятся. */
function usersOf(raw) {
  const out = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [name, entry] of Object.entries(raw).slice(0, MAX_USERS * 2)) {
    const key = String(name).toLowerCase().slice(0, 40)
    if (!key || Object.keys(out).length >= MAX_USERS) continue
    const v = num(entry?.v, 0, VOLUME_MAX, 100)
    const m = entry?.m === true
    if (v !== 100 || m) out[key] = { v, m }
  }
  return out
}

export function normalizeVoicePrefs(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}
  const d = VOICE_DEFAULTS
  return {
    input: text(r.input, 256),
    output: text(r.output, 256),
    inVolume: num(r.inVolume, 0, VOLUME_MAX, d.inVolume),
    outVolume: num(r.outVolume, 0, VOLUME_MAX, d.outVolume),
    mode: r.mode === 'ptt' ? 'ptt' : 'vad',
    auto: flag(r.auto, d.auto),
    threshold: num(r.threshold, THRESHOLD_MIN, THRESHOLD_MAX, d.threshold),
    ptt: keyOf(r.ptt),
    pttRelease: num(r.pttRelease, 0, 2000, d.pttRelease),
    noise: flag(r.noise, d.noise),
    echo: flag(r.echo, d.echo),
    agc: flag(r.agc, d.agc),
    sounds: flag(r.sounds, d.sounds),
    users: usersOf(r.users),
    updated: num(r.updated, 0, Number.MAX_SAFE_INTEGER, 0),
  }
}

/** Что уходит на аккаунт: без устройств, они у каждого браузера свои. */
export function accountPrefs(prefs) {
  const { input, output, ...rest } = normalizeVoicePrefs(prefs)
  void input
  void output
  return rest
}

/** Настройка собеседника по нику. */
export function userVoice(prefs, nickname) {
  const entry = prefs?.users?.[String(nickname || '').toLowerCase()]
  return { volume: entry ? entry.v : 100, muted: Boolean(entry?.m) }
}

/** Множитель громкости собеседника (0 — заглушен). */
export function userGain(prefs, nickname) {
  const { volume, muted } = userVoice(prefs, nickname)
  return muted ? 0 : volume / 100
}

/** Новые настройки с правкой по собеседнику. */
export function withUserVoice(prefs, nickname, patch) {
  const key = String(nickname || '').toLowerCase()
  if (!key) return prefs
  const now = userVoice(prefs, key)
  const next = { v: patch.volume ?? now.volume, m: patch.muted ?? now.muted }
  return normalizeVoicePrefs({ ...prefs, users: { ...prefs.users, [key]: next } })
}

const KEY_NAMES = {
  ControlLeft: 'Левый Ctrl',
  ControlRight: 'Правый Ctrl',
  ShiftLeft: 'Левый Shift',
  ShiftRight: 'Правый Shift',
  AltLeft: 'Левый Alt',
  AltRight: 'Правый Alt',
  Space: 'Пробел',
  CapsLock: 'Caps Lock',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  PageUp: 'Page Up',
  PageDown: 'Page Down',
  NumpadAdd: 'Num +',
  NumpadSubtract: 'Num -',
  NumpadMultiply: 'Num *',
  NumpadDivide: 'Num /',
  NumpadEnter: 'Num Enter',
  NumpadDecimal: 'Num .',
}

export const isModifierCode = (code) => /^(Control|Shift|Alt|Meta)(Left|Right)$/.test(code || '')

export function keyName(code) {
  if (KEY_NAMES[code]) return KEY_NAMES[code]
  if (/^Key[A-Z]$/.test(code)) return code.slice(3)
  if (/^Digit\d$/.test(code)) return code.slice(5)
  if (/^Numpad\d$/.test(code)) return 'Num ' + code.slice(6)
  return code || ''
}

/** Подпись сочетания: «Ctrl + V». */
export function keyLabel(ptt) {
  if (!ptt?.code) return ''
  const parts = []
  if (ptt.ctrl && !/^Control/.test(ptt.code)) parts.push('Ctrl')
  if (ptt.alt && !/^Alt/.test(ptt.code)) parts.push('Alt')
  if (ptt.shift && !/^Shift/.test(ptt.code)) parts.push('Shift')
  parts.push(keyName(ptt.code))
  return parts.join(' + ')
}

/** Нажатие подходит под сочетание: код тот же, модификаторы совпадают. */
export function keyMatches(ptt, event) {
  if (!ptt?.code || event.code !== ptt.code) return false
  if (isModifierCode(ptt.code)) return true
  return Boolean(event.ctrlKey) === ptt.ctrl && Boolean(event.altKey) === ptt.alt && Boolean(event.shiftKey) === ptt.shift
}
