// Настройки голоса этого браузера: localStorage сразу, на аккаунт — отложенно (кроме устройств).
import { useSyncExternalStore } from 'react'
import { api } from '../lib/api'
import { accountPrefs, normalizeVoicePrefs, withUserVoice } from '../lib/voicePrefs'

const KEY = 'ml-voice-prefs'

function load() {
  try {
    return normalizeVoicePrefs(JSON.parse(localStorage.getItem(KEY) || 'null'))
  } catch {
    return normalizeVoicePrefs(null)
  }
}

let prefs = typeof localStorage === 'undefined' ? normalizeVoicePrefs(null) : load()
const subs = new Set()
const watchers = new Set()
let timer = 0
let signedIn = false

function push() {
  api.put('/voice/prefs', { prefs: accountPrefs(prefs) }).catch(() => {})
}

function commit(next, { sync = true } = {}) {
  const prev = prefs
  prefs = next
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs))
  } catch {
    /* приватный режим */
  }
  for (const watch of watchers) watch(prev, next)
  for (const fn of subs) fn()
  if (sync && signedIn) {
    clearTimeout(timer)
    timer = setTimeout(push, 800)
  }
}

export const getVoicePrefs = () => prefs

export const useVoicePrefs = () =>
  useSyncExternalStore(
    (fn) => {
      subs.add(fn)
      return () => subs.delete(fn)
    },
    () => prefs,
    () => prefs,
  )

/** Подписка на правки: fn(было, стало). Возвращает отписку. */
export function watchVoicePrefs(fn) {
  watchers.add(fn)
  return () => watchers.delete(fn)
}

export const updateVoicePrefs = (patch) => commit(normalizeVoicePrefs({ ...prefs, ...patch, updated: Date.now() }))

/** Громкость и «заглушен» одного собеседника. */
export const updateUserVoice = (nickname, patch) => {
  const next = withUserVoice(prefs, nickname, patch)
  if (next !== prefs) commit({ ...next, updated: Date.now() })
}

/** Всё по умолчанию, кроме устройств и настроек собеседников. */
export const resetVoicePrefs = () => commit(normalizeVoicePrefs({ input: prefs.input, output: prefs.output, users: prefs.users, updated: Date.now() }))

/** Вход на сайт: берём более свежие настройки — с аккаунта или из браузера. */
export async function pullVoicePrefs() {
  signedIn = true
  try {
    const { prefs: remote } = await api.get('/voice/prefs')
    if (remote && remote.updated > prefs.updated) commit(normalizeVoicePrefs({ ...remote, input: prefs.input, output: prefs.output }), { sync: false })
    else if (prefs.updated > (remote?.updated || 0)) push()
  } catch {
    /* без аккаунта остаются настройки браузера */
  }
}

export function stopVoiceSync() {
  signedIn = false
  clearTimeout(timer)
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === KEY) commit(load(), { sync: false })
  })
}
