import { useSyncExternalStore } from 'react'
import { api } from './api'
import { onLive } from './state'

// One source of truth for player pictures on every page:
// the photo uploaded on the site, else the Minecraft head, else the letter.

let photos = null
let loading = null
const listeners = new Set()
const missing = new Set()

const emit = () => {
  for (const fn of listeners) fn()
}

function load() {
  if (loading) return loading
  loading = api
    .get('/avatars')
    .then((data) => {
      photos = data?.photos || {}
      emit()
    })
    .catch(() => {
      loading = null
    })
  return loading
}

onLive((event, data) => {
  if (event !== 'avatar' || !data?.nickname) return
  photos = { ...(photos || {}), [data.nickname.toLowerCase()]: data.photo || '' }
  if (!data.photo) delete photos[data.nickname.toLowerCase()]
  emit()
})

function subscribe(fn) {
  listeners.add(fn)
  if (!photos) load()
  return () => listeners.delete(fn)
}

/** Site photos by lower-case nickname; `null` until the first answer. */
export function usePhotos() {
  return useSyncExternalStore(subscribe, () => photos, () => null)
}

/** Call after the own profile was saved, so the new picture is used before the live event arrives. */
export function setPhoto(nickname, photo) {
  photos = { ...(photos || {}) }
  if (photo) photos[nickname.toLowerCase()] = photo
  else delete photos[nickname.toLowerCase()]
  emit()
}

export const headUrl = (nickname) => `/heads/${encodeURIComponent(nickname)}.png`
export const headMissing = (nickname) => missing.has(String(nickname).toLowerCase())
export const markHeadMissing = (nickname) => missing.add(String(nickname).toLowerCase())
