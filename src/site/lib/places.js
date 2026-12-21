/** Places: kinds, worlds and field rules shared by the site server and the pages. */

export const PLACE_KINDS = [
  ['build', 'Постройка'],
  ['town', 'Город'],
  ['base', 'База'],
  ['farm', 'Ферма'],
  ['portal', 'Портал'],
  ['shop', 'Магазин'],
  ['road', 'Дорога'],
  ['nature', 'Природа'],
  ['other', 'Другое'],
]

export const PLACE_WORLDS = [
  ['overworld', 'Обычный мир'],
  ['nether', 'Незер'],
  ['end', 'Энд'],
]

export const PLACE_REPORT_REASONS = [
  ['wrong', 'Неверные координаты или описание'],
  ['stolen', 'Чужая постройка или чужие фото'],
  ['offensive', 'Оскорбления'],
  ['spam', 'Спам или реклама'],
  ['other', 'Другое'],
]

export const PLACE_SORTS = [
  ['new', 'Новые'],
  ['popular', 'Популярные'],
  ['discussed', 'Обсуждаемые'],
  ['updated', 'Обновлённые'],
]

export const PLACE_LIMITS = { title: 80, description: 8000, images: 12, tags: 8, tag: 24, coauthors: 10, comment: 2000, note: 1000 }

const KIND_SET = new Set(PLACE_KINDS.map(([id]) => id))
const WORLD_SET = new Set(PLACE_WORLDS.map(([id]) => id))

export const kindLabel = (id) => (PLACE_KINDS.find(([key]) => key === id) || PLACE_KINDS.at(-1))[1]
export const worldLabel = (id) => (PLACE_WORLDS.find(([key]) => key === id) || PLACE_WORLDS[0])[1]
export const reasonLabel = (id) => (PLACE_REPORT_REASONS.find(([key]) => key === id) || PLACE_REPORT_REASONS.at(-1))[1]

export const placeKind = (value) => (KIND_SET.has(value) ? value : '')
export const placeWorld = (value) => (WORLD_SET.has(value) ? value : '')

const HORIZONTAL = 30_000_000

/** Integer block coordinate or null. Accepts "-120", "  64 ", 12.7 (rounds). */
export function coord(value, { min = -HORIZONTAL, max = HORIZONTAL } = {}) {
  if (value === null || value === undefined || value === '') return null
  const number = typeof value === 'number' ? value : Number(String(value).trim().replace(',', '.'))
  if (!Number.isFinite(number)) return null
  const rounded = Math.round(number)
  if (rounded < min || rounded > max) return null
  return rounded
}

export const coordY = (value) => coord(value, { min: -64, max: 320 })

/** "120 64 -300", "120, 64, -300", "x:120 y:64 z:-300" or "/tp 120 64 -300" → { x, y, z }. Two numbers are X and Z. */
export function parseCoords(text) {
  const numbers = String(text || '').match(/-?\d+(?:[.,]\d+)?/g) || []
  if (numbers.length === 2) return { x: coord(numbers[0]), y: null, z: coord(numbers[1]) }
  if (numbers.length >= 3) return { x: coord(numbers[0]), y: coordY(numbers[1]), z: coord(numbers[2]) }
  return null
}

export function coordsText(place) {
  if (!place || place.x === null || place.x === undefined) return ''
  return place.y === null || place.y === undefined ? place.x + ' ' + place.z : place.x + ' ' + place.y + ' ' + place.z
}

/** Lowercase, trimmed, no "#", unique, at most PLACE_LIMITS.tags. */
export function cleanTags(value) {
  const list = Array.isArray(value) ? value : String(value || '').split(/[,#\n]/)
  const out = []
  for (const item of list) {
    const tag = String(item || '').replace(/^#+/, '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, PLACE_LIMITS.tag)
    if (!tag || out.includes(tag)) continue
    out.push(tag)
    if (out.length >= PLACE_LIMITS.tags) break
  }
  return out
}

const IMAGE = /^\/uploads\/[\w-]+\.(?:png|jpe?g|gif|webp)$/i

/** Only pictures uploaded to this site, unique, at most PLACE_LIMITS.images. */
export function cleanImages(value) {
  const list = Array.isArray(value) ? value : []
  const out = []
  for (const item of list) {
    const src = String(item || '').trim()
    if (!IMAGE.test(src) || out.includes(src)) continue
    out.push(src)
    if (out.length >= PLACE_LIMITS.images) break
  }
  return out
}

/** BlueMap address part after "#": the camera looks down at the place. */
export function placeHash(place, distance = 160) {
  const world = placeWorld(place?.world) || 'overworld'
  const y = place?.y === null || place?.y === undefined ? 80 : place.y
  return world + ':' + place.x + ':' + y + ':' + place.z + ':' + distance + ':0:0:0:1:flat'
}

/** A square around the point, so the mark is visible on the map from afar. */
export function placeMark(place, half = 3) {
  const { x, z } = place
  return [
    { x: x - half, z: z - half },
    { x: x + half + 1, z: z - half },
    { x: x + half + 1, z: z + half + 1 },
    { x: x - half, z: z + half + 1 },
  ]
}
