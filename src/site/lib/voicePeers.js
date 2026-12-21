// Кто вошёл и вышел в канале, где сидит человек: для звуков входа и выхода.

const names = (members) => new Set((members || []).map((m) => String(m.nickname || '').toLowerCase()).filter(Boolean))

/**
 * prev — набор ников с прошлого раза (null — первый список, звуков нет), members — нынешние участники.
 * Себя не считаем. Возвращает { joined, left, next }.
 */
export function diffMembers(prev, members, me) {
  const next = names(members)
  const self = String(me || '').toLowerCase()
  next.delete(self)
  if (!prev) return { joined: [], left: [], next }
  const joined = [...next].filter((n) => !prev.has(n))
  const left = [...prev].filter((n) => !next.has(n))
  return { joined, left, next }
}

/** ид собеседника в голосе → ник, по участникам канала. */
export function peerMap(members) {
  const map = new Map()
  for (const m of members || []) if (m.id && m.nickname) map.set(String(m.id).toLowerCase(), String(m.nickname).toLowerCase())
  return map
}
