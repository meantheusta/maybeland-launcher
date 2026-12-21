/** Оформление блока снимков на странице клана. Одна запись JSON в clans.look. */

export const CLAN_SHOT_MAX = 6

export const DEFAULT_CLAN_LOOK = {
  hidden: [],
  shots: [],
}

const ids = (value, max) =>
  Array.isArray(value) ? [...new Set(value.filter((v) => typeof v === 'string' && /^[\w-]{1,64}$/.test(v)))].slice(0, max) : []

export function normalizeClanLook(raw) {
  let input = raw
  if (typeof raw === 'string') {
    try {
      input = JSON.parse(raw || '{}')
    } catch {
      input = {}
    }
  }
  if (!input || typeof input !== 'object') input = {}
  return {
    hidden: ids(input.hidden, 4).filter((id) => id === 'shots'),
    shots: ids(input.shots, CLAN_SHOT_MAX),
  }
}

/** Снимки для публичной страницы: скрытый блок даёт пустой список, иначе выбранные или первые из пула. */
export function visibleShots(look, pool) {
  const view = normalizeClanLook(look)
  if (view.hidden.includes('shots')) return []
  const list = Array.isArray(pool) ? pool : []
  const favourite = view.shots.map((id) => list.find((shot) => shot.id === id)).filter(Boolean)
  return (favourite.length ? favourite : list).slice(0, CLAN_SHOT_MAX)
}
