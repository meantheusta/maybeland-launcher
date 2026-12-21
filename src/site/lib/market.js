// Объявления: виды, категории, цены и проверка полей. Общий модуль сервера и интерфейса.

export const KINDS = [
  { id: 'sell', label: 'Продам', done: 'Продано', price: 'Цена', goods: 'Что продаю' },
  { id: 'buy', label: 'Куплю', done: 'Куплено', price: 'Плачу', goods: 'Что ищу' },
  { id: 'trade', label: 'Обмен', done: 'Обменялись', price: 'Хочу взамен', goods: 'Что отдаю' },
  { id: 'service', label: 'Услуги', done: 'Выполнено', price: 'Цена', goods: 'Что нужно для работы' },
]

export const CATEGORIES = [
  { id: 'resources', label: 'Ресурсы' },
  { id: 'blocks', label: 'Блоки' },
  { id: 'tools', label: 'Инструменты и оружие' },
  { id: 'armor', label: 'Броня' },
  { id: 'books', label: 'Книги и чары' },
  { id: 'potions', label: 'Зелья и еда' },
  { id: 'rare', label: 'Редкое' },
  { id: 'farms', label: 'Фермы и механизмы' },
  { id: 'mobs', label: 'Животные и жители' },
  { id: 'build', label: 'Стройка и терраформ' },
  { id: 'services', label: 'Работа и доставка' },
  { id: 'other', label: 'Другое' },
]

/** Чем обычно платят: быстрый выбор в форме и фильтр «Цена в». */
export const CURRENCIES = ['diamond', 'diamond_block', 'netherite_ingot', 'netherite_scrap', 'emerald', 'emerald_block', 'gold_ingot', 'iron_ingot', 'iron_block', 'experience_bottle']

export const PRICE_KINDS = [
  { id: 'items', label: 'В предметах' },
  { id: 'deal', label: 'Договорная' },
  { id: 'free', label: 'Даром' },
]

export const WORLDS = [
  { id: 'overworld', label: 'Верхний мир', map: 'overworld' },
  { id: 'nether', label: 'Незер', map: 'nether' },
  { id: 'end', label: 'Энд', map: 'end' },
]

export const REPORT_REASONS = [
  { id: 'scam', label: 'Обман' },
  { id: 'money', label: 'За реальные деньги' },
  { id: 'forbidden', label: 'Запрещено правилами' },
  { id: 'spam', label: 'Спам или дубль' },
  { id: 'wrong', label: 'Не та категория' },
  { id: 'offensive', label: 'Оскорбления' },
  { id: 'other', label: 'Другое' },
]

export const SORTS = [
  { id: 'new', label: 'Сначала новые' },
  { id: 'cheap', label: 'Сначала дешёвые' },
  { id: 'dear', label: 'Сначала дорогие' },
  { id: 'popular', label: 'Популярные' },
]

export const LIMITS = { title: 90, body: 4000, note: 120, photos: 8, goods: 16, amount: 1_000_000_000, reportNote: 500 }

/** Поднять объявление наверх можно раз в сутки. */
export const BUMP_MS = 24 * 3_600_000

export const kindOf = (id) => KINDS.find((kind) => kind.id === id) || KINDS[0]
export const categoryOf = (id) => CATEGORIES.find((item) => item.id === id) || CATEGORIES[CATEGORIES.length - 1]
export const worldOf = (id) => WORLDS.find((item) => item.id === id) || null
export const reasonOf = (id) => REPORT_REASONS.find((item) => item.id === id) || REPORT_REASONS[REPORT_REASONS.length - 1]

/** «2 ст. + 5» для больших чисел: так считают в игре. */
export function stacks(count) {
  const n = Math.trunc(Number(count) || 0)
  if (n < 64) return ''
  const full = Math.floor(n / 64)
  const rest = n % 64
  return rest ? full + ' ст. + ' + rest : full + ' ст.'
}

const human = (id) => String(id || '').replace(/^minecraft:/, '').replaceAll('_', ' ')

export function itemName(id, names) {
  const entry = names?.[id]
  if (typeof entry === 'string') return entry
  return entry?.ru || entry?.en || human(id)
}

/** Цена одной строкой: «32 × Алмаз», «Договорная», «Даром». */
export function priceText(listing, names) {
  if (!listing) return ''
  if (listing.priceKind === 'free') return 'Даром'
  if (listing.priceKind === 'deal' || !listing.priceAmount) return 'Договорная'
  return listing.priceAmount + ' × ' + itemName(listing.priceItem, names)
}

const ITEM_ID = /^[a-z0-9_]{2,64}$/

function cleanText(value, max) {
  return typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim().slice(0, max) : ''
}

function cleanItem(value, known) {
  const id = String(value || '').trim().toLowerCase().replace(/^minecraft:/, '')
  if (!ITEM_ID.test(id)) return ''
  if (known && !known(id)) return ''
  return id
}

function cleanCount(value) {
  const n = Number(value)
  if (!Number.isInteger(n) || n < 1 || n > LIMITS.amount) return 0
  return n
}

function cleanCoord(value) {
  if (value === '' || value === null || value === undefined) return null
  const n = Number(value)
  if (!Number.isInteger(n) || Math.abs(n) > 30_000_000) return undefined
  return n
}

const PHOTO = /^\/uploads\/[\w.-]+\.(?:png|jpe?g|gif|webp)$/i

/**
 * Проверяет поля объявления. Возвращает { value } или { error }.
 * known(id) — есть ли такой предмет в игре; без него принимается любой id из латиницы.
 */
export function cleanListing(body, { known } = {}) {
  const input = body || {}
  const kind = KINDS.some((item) => item.id === input.kind) ? input.kind : ''
  if (!kind) return { error: 'Выберите вид объявления.' }
  const category = CATEGORIES.some((item) => item.id === input.category) ? input.category : ''
  if (!category) return { error: 'Выберите категорию.' }
  const title = cleanText(input.title, LIMITS.title).replace(/\s+/g, ' ')
  if (title.length < 3) return { error: 'Заголовок — хотя бы 3 символа.' }
  const text = cleanText(input.body, LIMITS.body)

  const priceKind = PRICE_KINDS.some((item) => item.id === input.priceKind) ? input.priceKind : 'items'
  let priceAmount = null
  let priceItem = ''
  if (priceKind === 'items') {
    priceAmount = cleanCount(input.priceAmount)
    if (!priceAmount) return { error: 'Цена — целое число от 1.' }
    priceItem = cleanItem(input.priceItem, known)
    if (!priceItem) return { error: 'Выберите, в чём цена.' }
  }
  const priceNote = cleanText(input.priceNote, LIMITS.note).replace(/\s+/g, ' ')

  const goods = []
  const seen = new Set()
  for (const row of Array.isArray(input.goods) ? input.goods : []) {
    const id = cleanItem(row?.id, known)
    const count = cleanCount(row?.count)
    if (!id || !count || seen.has(id)) continue
    seen.add(id)
    goods.push({ id, count })
    if (goods.length >= LIMITS.goods) break
  }

  const photos = [...new Set((Array.isArray(input.photos) ? input.photos : []).filter((url) => typeof url === 'string' && PHOTO.test(url)))].slice(0, LIMITS.photos)

  const world = WORLDS.some((item) => item.id === input.world) ? input.world : ''
  const x = cleanCoord(input.x)
  const y = cleanCoord(input.y)
  const z = cleanCoord(input.z)
  if (x === undefined || y === undefined || z === undefined) return { error: 'Координаты — целые числа.' }
  if ((x === null) !== (z === null)) return { error: 'Укажите и X, и Z или очистите оба.' }

  if (!text && !goods.length && !photos.length) return { error: 'Добавьте описание, предметы или фото.' }

  return {
    value: { kind, category, title, body: text, priceKind, priceAmount, priceItem, priceNote, goods, photos, world: x === null ? '' : world || 'overworld', x, y: x === null ? null : y, z },
  }
}

/** Ссылка на точку в карте сайта. */
export function placeLink(mapPublicUrl, listing) {
  if (!listing || listing.x === null || listing.x === undefined || listing.z === null || listing.z === undefined) return ''
  const base = String(mapPublicUrl || 'https://map.maybe-land.ru').replace(/\/+$/, '')
  const world = worldOf(listing.world)?.map || 'overworld'
  const y = listing.y === null || listing.y === undefined ? 80 : listing.y
  return base + '/#' + world + ':' + listing.x + ':' + y + ':' + listing.z + ':80:0:0:0:0:perspective'
}

/** Текст первого сообщения автору: по нему видно, о чём речь. */
export function contactDraft(listing, origin = 'https://maybe-land.ru') {
  return 'Привет! По объявлению «' + listing.title + '»: ' + origin.replace(/\/+$/, '') + '/market/' + listing.id + '\n'
}
