// Player and item search for the inventory tab. Matching ignores case, separators
// and the difference between ё and е, and a query typed in the Russian layout is
// also tried as Latin.

const RU = 'йцукенгшщзхъфывапролджэячсмитьбю'
const EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,."

export function fold(value) {
  return String(value || '')
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/[_\-.\s]/g, '')
}

export function layout(value) {
  return [...String(value || '')].map((char) => {
    const index = RU.indexOf(char.toLowerCase())
    if (index === -1) return char
    const next = EN[index]
    return char === char.toLowerCase() ? next : next.toUpperCase()
  }).join('')
}

export function rank(query, ...fields) {
  const wanted = [fold(query), fold(layout(query))].filter(Boolean)
  if (!wanted.length) return 0
  let best = 0
  for (const field of fields) {
    const text = fold(field)
    if (!text) continue
    for (const needle of wanted) {
      best = Math.max(best, score(text, needle))
    }
  }
  return best
}

function score(text, needle) {
  if (text === needle) return 5
  if (text.startsWith(needle)) return 4
  const words = String(needle)
  if (text.includes(needle)) return 3
  let at = 0
  for (const char of text) {
    if (char === needle[at]) at += 1
    if (at === needle.length) return 1
  }
  return words ? 0 : 0
}

export function searchPlayers(players, query) {
  const list = players || []
  const online = list.filter((player) => player.online).sort((a, b) => a.nickname.localeCompare(b.nickname))
  const offline = list
    .filter((player) => !player.online)
    .sort((a, b) => (b.lastSeenAt || 0) - (a.lastSeenAt || 0))
  if (!String(query || '').trim()) return { online, offline }
  const pick = (rows) => rows
    .map((player) => ({ player, rank: rank(query, player.nickname) }))
    .filter((row) => row.rank > 0)
    .sort((a, b) => b.rank - a.rank || a.player.nickname.localeCompare(b.player.nickname))
    .map((row) => row.player)
  return { online: pick(online), offline: pick(offline) }
}

export function searchItems(items, query) {
  const tokens = String(query || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (!tokens.length) return items || []
  return (items || [])
    .map((item) => ({
      item,
      rank: Math.min(...tokens.map((token) => rank(token, item.id, item.name, item.nameEn))),
    }))
    .filter((row) => row.rank > 0)
    .sort((a, b) => b.rank - a.rank || String(a.item.name || a.item.id).localeCompare(String(b.item.name || b.item.id)))
    .map((row) => row.item)
}
