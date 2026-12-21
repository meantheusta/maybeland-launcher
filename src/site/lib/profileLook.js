/** Оформление публичного профиля: одна запись JSON в profiles.look. Общая для сервера и сайта. */

export const PATTERNS = [
  ['blocks', 'Блоки'],
  ['grid', 'Сетка'],
  ['stripes', 'Полосы'],
  ['dots', 'Точки'],
  ['plain', 'Градиент'],
]

export const LAYOUTS = [
  ['split', 'Две колонки'],
  ['wide', 'Лента'],
  ['center', 'По центру'],
]

export const VARIANTS = [
  ['glow', 'Свечение'],
  ['solid', 'Заливка'],
  ['quiet', 'Тихий'],
]

export const BLOCKS = [
  ['stats', 'Статистика'],
  ['achievements', 'Достижения'],
  ['shots', 'Любимые снимки'],
  ['builds', 'Постройки'],
  ['clan', 'Клан'],
]

export const DEFAULT_LOOK = {
  banner: 'blocks',
  bannerUrl: '',
  layout: 'split',
  variant: 'glow',
  blocks: BLOCKS.map(([id]) => id),
  hidden: [],
  shots: [],
  badges: [],
  bioMarkdown: true,
}

const pick = (value, list, fallback) => (list.some(([id]) => id === value) ? value : fallback)
const ids = (value, max) =>
  Array.isArray(value) ? [...new Set(value.filter((v) => typeof v === 'string' && /^[\w-]{1,64}$/.test(v)))].slice(0, max) : []

export function normalizeLook(raw) {
  let input = raw
  if (typeof raw === 'string') {
    try {
      input = JSON.parse(raw || '{}')
    } catch {
      input = {}
    }
  }
  if (!input || typeof input !== 'object') input = {}
  const known = BLOCKS.map(([id]) => id)
  const order = ids(input.blocks, 10).filter((id) => known.includes(id))
  const url = typeof input.bannerUrl === 'string' ? input.bannerUrl.trim().slice(0, 2000) : ''
  const bannerUrl = !/["'()\\\s<>]/.test(url) && (/^https:\/\//i.test(url) || /^\/uploads\/[\w.-]+$/.test(url)) ? url : ''
  return {
    banner: input.banner === 'image' && bannerUrl ? 'image' : pick(input.banner, PATTERNS, DEFAULT_LOOK.banner),
    bannerUrl,
    layout: pick(input.layout, LAYOUTS, DEFAULT_LOOK.layout),
    variant: pick(input.variant, VARIANTS, DEFAULT_LOOK.variant),
    blocks: [...order, ...known.filter((id) => !order.includes(id))],
    hidden: ids(input.hidden, 10).filter((id) => known.includes(id)),
    shots: ids(input.shots, 6),
    badges: ids(input.badges, 20),
    bioMarkdown: input.bioMarkdown !== false,
  }
}

/** Цвет текста поверх акцента: белый или почти чёрный, по яркости. */
export function inkOn(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || '')
  if (!m) return '#ffffff'
  const n = parseInt(m[1], 16)
  const lin = (c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  const l = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255)
  return l > 0.36 ? '#0b0c0b' : '#ffffff'
}
