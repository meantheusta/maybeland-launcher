// Safe import of a BDEngine JSON export or a /summon chain.
// The server never runs the text. Only block_display, item_display and text_display
// survive, and the only item component kept is a player-head profile.

const HARD_CAP = 256
const DISPLAYS = new Set(['block_display', 'item_display', 'text_display'])
const BILLBOARDS = new Set(['fixed', 'vertical', 'horizontal', 'center'])
const ITEM_MODES = new Set(['none', 'thirdperson_lefthand', 'thirdperson_righthand', 'firstperson_lefthand', 'firstperson_righthand', 'head', 'gui', 'ground', 'fixed'])
const COLORS = new Set(['black', 'dark_blue', 'dark_green', 'dark_aqua', 'dark_red', 'dark_purple', 'gold', 'gray', 'dark_gray', 'blue', 'green', 'aqua', 'red', 'light_purple', 'yellow', 'white'])

const blank = () => ({
  kind: 'block_display',
  block: '',
  properties: {},
  item: '',
  profileName: '',
  profileValue: '',
  profileSignature: '',
  itemDisplay: 'fixed',
  text: '',
  lineWidth: 200,
  background: 1073741824,
  textOpacity: -1,
  shadow: false,
  seeThrough: false,
  defaultBackground: true,
  alignment: 'center',
  translation: [0, 0, 0],
  leftRotation: [0, 0, 0, 1],
  scale: [1, 1, 1],
  rightRotation: [0, 0, 0, 1],
  billboard: 'fixed',
  brightnessBlock: null,
  brightnessSky: null,
})

export function importSource(input) {
  const source = String(input || '').replace(/^\uFEFF/, '').trim()
  if (!source) return fail('Пустой импорт.')
  const forbidden = forbiddenOutsideStrings(source)
  if (forbidden) return fail(forbidden)
  const parsed = source.startsWith('{') || source.startsWith('[') ? importJson(source) : importSummons(source)
  if (parsed.error) return parsed
  const parts = parsed.parts || []
  if (!parts.length) return fail('В импорте нет block_display, item_display или text_display.')
  if (parts.length > HARD_CAP) return fail(`Слишком много деталей (максимум ${HARD_CAP}).`)
  for (const part of parts) {
    const error = validatePart(part)
    if (error) return fail(error)
  }
  return { parts }
}

export function validatePart(part) {
  if (!part || !['block_display', 'item_display', 'text_display'].includes(part.kind)) return 'Неизвестный тип детали.'
  // Vanilla stores display translation and scale as plain floats with no range check.
  if (!vecFinite(part.translation) || !vecFinite(part.scale)) return 'Сдвиг или масштаб не число.'
  if (!quatOk(part.leftRotation) || !quatOk(part.rightRotation)) return 'Некорректный поворот.'
  if (!BILLBOARDS.has(part.billboard)) return 'Неизвестный режим billboard.'
  if (part.brightnessBlock != null && (part.brightnessBlock < 0 || part.brightnessBlock > 15)) return 'Яркость блока должна быть от 0 до 15.'
  if (part.brightnessSky != null && (part.brightnessSky < 0 || part.brightnessSky > 15)) return 'Яркость неба должна быть от 0 до 15.'
  if (part.kind === 'block_display') {
    if (!identifierOk(part.block)) return 'Некорректный id блока.'
    for (const [key, value] of Object.entries(part.properties || {})) {
      if (!tokenOk(key) || !tokenOk(value)) return 'Некорректное свойство блока.'
    }
  } else if (part.kind === 'item_display') {
    if (!identifierOk(part.item)) return 'Некорректный id предмета.'
    if (!ITEM_MODES.has(part.itemDisplay || 'fixed')) return 'Неизвестный режим item_display.'
    if ((part.profileName || part.profileValue) && !String(part.item).endsWith('player_head')) return 'Скин можно указать только у головы игрока.'
    if (part.profileName && !/^[A-Za-z0-9_]{1,16}$/.test(part.profileName)) return 'Имя скина головы должно быть ником.'
    if ((part.profileValue || '').length > 2048 || (part.profileSignature || '').length > 2048) return 'Данные скина головы слишком длинные.'
    if (part.profileValue && !base64Ok(part.profileValue)) return 'Текстура головы должна быть в base64.'
    if (part.profileSignature && !part.profileValue) return 'Подпись скина без текстуры не принимается.'
  } else {
    const textError = validateText(part.text || '')
    if (textError) return textError
    if (!['center', 'left', 'right'].includes(part.alignment || 'center')) return 'Выравнивание текста: center, left или right.'
  }
  return ''
}

export function validateText(text) {
  if ([...String(text)].length > 256) return 'Текст детали слишком длинный.'
  const lower = String(text).toLowerCase()
  for (const needle of ['clickevent', 'click_event', 'hoverevent', 'hover_event', '"selector"', '"nbt"', '"interpret"', '"insertion"', '"score"']) {
    if (lower.includes(needle)) return 'В тексте нельзя использовать click, selector или NBT.'
  }
  if (forbiddenOutsideStrings(String(text))) return 'В тексте нельзя использовать селекторы или команды.'
  return ''
}

function fail(error) {
  return { error }
}

function forbiddenOutsideStrings(source) {
  let quoted = false
  let escape = false
  for (let i = 0; i < source.length; i += 1) {
    const c = source[i]
    if (quoted) {
      if (escape) escape = false
      else if (c === '\\') escape = true
      else if (c === '"') quoted = false
      continue
    }
    if (c === '"') {
      quoted = true
      continue
    }
    if (c === '@' && 'aepsrn'.includes(source[i + 1] || '')) return 'Селекторы (@a, @e и другие) в импорте запрещены.'
    if (/[A-Za-z]/.test(c)) {
      let end = i
      while (end < source.length && /[A-Za-z0-9_]/.test(source[end])) end += 1
      const word = source.slice(i, end).toLowerCase()
      if (['execute', 'function', 'setblock', 'tellraw', 'scoreboard'].includes(word)) {
        return 'Импорт содержит команду. Сервер выполняет только разбор display-сущностей.'
      }
      i = end - 1
    }
  }
  return ''
}

function importJson(source) {
  let value
  try {
    value = JSON.parse(source)
  } catch {
    return fail('JSON импорта не читается.')
  }
  const scene = value?.scene ?? value?.root ?? value
  if (looksLikeScene(scene)) {
    try {
      return sceneToParts(scene)
    } catch (error) {
      return fail(error.message)
    }
  }
  if (Array.isArray(value?.parts)) return mapParts(value.parts)
  if (Array.isArray(value) && value.some((item) => item?.kind)) return mapParts(value)
  const list = value?.elements || value?.objects || value?.blocks || (Array.isArray(value) ? value : null)
  if (!list) {
    if (typeof value?.nbt === 'string') return importSummons(`summon ${guessKind(value)} ~ ~ ~ ${value.nbt}`)
    return fail('В JSON нет списка деталей.')
  }
  const parts = []
  for (const item of list) {
    const parsed = elementToParts(item)
    if (parsed.error) return parsed
    parts.push(...parsed.parts)
  }
  return { parts }
}

function mapParts(list) {
  const parts = []
  for (const item of list) {
    const part = { ...blank(), ...item, properties: { ...(item.properties || {}) } }
    part.translation = triple(item.translation, [0, 0, 0])
    part.scale = triple(item.scale, [1, 1, 1])
    part.leftRotation = quad(item.leftRotation, [0, 0, 0, 1])
    part.rightRotation = quad(item.rightRotation, [0, 0, 0, 1])
    parts.push(part)
  }
  return { parts }
}

function elementToParts(item) {
  if (item?.kind) return mapParts([item])
  if (typeof item?.nbt === 'string') return importSummons(`summon ${guessKind(item)} ~ ~ ~ ${item.nbt}`)
  const part = blank()
  const kind = String(item?.type || item?.id || '').toLowerCase()
  if (kind.includes('text') || item?.text != null) {
    part.kind = 'text_display'
    try {
      part.text = textOf(item.text)
    } catch (error) {
      return fail(error.message)
    }
  } else if (kind.includes('item') || item?.item) {
    part.kind = 'item_display'
    part.item = idOf(item.item || item.block)
    if (item.profile) {
      try {
        readProfile(part, item.profile)
      } catch (error) {
        return fail(error.message)
      }
    }
    if (item.itemDisplay || item.item_display) part.itemDisplay = item.itemDisplay || item.item_display
  } else {
    part.kind = 'block_display'
    const split = splitBlockstate(idOf(item.block || item.blockState || item.name))
    part.block = split.name
    part.properties = split.properties
  }
  const transform = item.transform || item.transformation || item
  const translation = readVec3(transform.translation || transform.position)
  const scale = readVec3(transform.scale)
  const left = readQuat(transform.left_rotation || transform.leftRotation)
  const right = readQuat(transform.right_rotation || transform.rightRotation)
  if (translation) part.translation = translation
  if (scale) part.scale = scale
  if (left) part.leftRotation = left
  if (right) part.rightRotation = right
  if (item.billboard) part.billboard = item.billboard
  if (item.brightness) {
    part.brightnessBlock = numberOrNull(item.brightness.block)
    part.brightnessSky = numberOrNull(item.brightness.sky)
  }
  if (typeof part.text === 'object') return fail('Текст детали не читается.')
  return { parts: [part] }
}

function guessKind(item) {
  const kind = String(item?.type || item?.id || 'block_display').toLowerCase()
  if (kind.includes('text')) return 'text_display'
  if (kind.includes('item')) return 'item_display'
  return 'block_display'
}

function textOf(value) {
  if (value == null) return ''
  if (typeof value === 'string') return value
  return sanitizeComponent(value)
}

function sanitizeComponent(value) {
  const pieces = []
  const walk = (node) => {
    if (typeof node === 'string') {
      pieces.push({ text: node })
      return
    }
    if (!node || typeof node !== 'object') throw new Error('Текст должен быть строкой или компонентом.')
    for (const key of Object.keys(node)) {
      if (!['text', 'extra', 'color', 'bold', 'italic', 'underlined', 'strikethrough', 'obfuscated'].includes(key)) {
        throw new Error(`Поле текста ${key} не разрешено.`)
      }
    }
    const kept = {}
    if (typeof node.text === 'string') kept.text = node.text
    if (typeof node.color === 'string') {
      if (!colorOk(node.color)) throw new Error('Некорректный цвет текста.')
      kept.color = node.color
    }
    for (const flag of ['bold', 'italic', 'underlined', 'strikethrough', 'obfuscated']) {
      if (typeof node[flag] === 'boolean') kept[flag] = node[flag]
    }
    pieces.push(kept)
    for (const child of node.extra || []) walk(child)
  }
  walk(value)
  if (pieces.length === 1) return JSON.stringify(pieces[0])
  const root = pieces.shift()
  root.extra = pieces
  return JSON.stringify(root)
}

function colorOk(color) {
  return COLORS.has(color) || /^#[0-9a-fA-F]{6}$/.test(color)
}

function idOf(value) {
  if (typeof value === 'string') return value.trim()
  if (value && typeof value === 'object') return String(value.Name || value.id || '').trim()
  return ''
}

function readProfile(part, profile) {
  if (typeof profile === 'string') {
    part.profileName = profile
    return
  }
  if (!profile || typeof profile !== 'object') throw new Error('Профиль головы не читается.')
  readProfileFields(part, profile)
}

function splitBlockstate(raw) {
  const open = raw.indexOf('[')
  if (open < 0) return { name: raw.trim(), properties: {} }
  const properties = {}
  for (const pair of raw.slice(open + 1).replace(/\]$/, '').split(',')) {
    const [key, value] = pair.split('=')
    if (key && value) properties[key.trim()] = value.trim()
  }
  return { name: raw.slice(0, open).trim(), properties }
}

function importSummons(source) {
  const parts = []
  const lower = source.toLowerCase()
  let from = 0
  while (from < lower.length) {
    const at = lower.indexOf('summon', from)
    if (at < 0) break
    const boundary = at === 0 || !/[A-Za-z0-9_]/.test(source[at - 1])
    from = at + 6
    if (!boundary) continue
    const rest = source.slice(from).trimStart()
    const word = rest.split(/[\s{[]/)[0] || ''
    const id = word.replace(/^minecraft:/, '')
    if (!DISPLAYS.has(id)) return fail(`Импорт может содержать только display-сущности, не ${word}.`)
    const after = rest.slice(word.length)
    const brace = skipPosition(after).indexOf('{')
    if (brace < 0) {
      parts.push(bare(id))
      continue
    }
    const body = takeCompound(skipPosition(after).slice(brace))
    if (body.error) return body
    const parsed = parseSnbt(body.compound)
    if (parsed.error) return parsed
    if (!parsed.value.id) parsed.value.id = id
    const collected = collect(parsed.value)
    if (collected.error) return collected
    parts.push(...collected.parts)
  }
  return { parts }
}

function bare(id) {
  const part = blank()
  part.kind = id
  if (id === 'block_display') part.block = 'minecraft:stone'
  if (id === 'item_display') part.item = 'minecraft:stone'
  return part
}

const ALLOWED = new Set(['id', 'Passengers', 'passengers', 'transformation', 'billboard', 'brightness', 'view_range', 'shadow_radius', 'shadow_strength', 'width', 'height', 'glow_color_override', 'interpolation_duration', 'start_interpolation', 'teleport_duration', 'block_state', 'item', 'item_display', 'text', 'line_width', 'background', 'text_opacity', 'shadow', 'see_through', 'default_background', 'alignment', 'Pos', 'Motion', 'Rotation', 'Air', 'Fire', 'FallDistance', 'OnGround', 'NoGravity', 'Silent', 'Invulnerable', 'PortalCooldown', 'Tags', 'UUID', 'CustomName', 'CustomNameVisible', 'Glowing', 'HasVisualFire'])

function collect(value) {
  if (!value || value.__type !== 'compound') return fail('Display-сущность должна быть составным тегом.')
  const id = String(value.id || '').replace(/^minecraft:/, '')
  if (id && !DISPLAYS.has(id)) return fail(`Сущность ${value.id} в импорте запрещена.`)
  const parts = []
  if (id || value.block_state || value.item || value.text != null) {
    const built = partFromFields(id || infer(value), value)
    if (built.error) return built
    parts.push(built.part)
  } else return fail('В теге нет display-сущности.')
  const passengers = value.Passengers || value.passengers || []
  for (const passenger of passengers) {
    const nested = collect(passenger)
    if (nested.error) return nested
    parts.push(...nested.parts)
  }
  return { parts }
}

function infer(value) {
  if (value.text != null) return 'text_display'
  if (value.item) return 'item_display'
  return 'block_display'
}

function partFromFields(kind, value) {
  for (const key of Object.keys(value)) {
    if (key === '__type') continue
    if (!ALLOWED.has(key)) return fail(`Поле ${key} в импорте не разрешено.`)
  }
  const part = blank()
  part.kind = kind
  const transform = value.transformation
  if (Array.isArray(transform)) {
    if (transform.length < 16 || transform.some((n) => typeof n !== 'number')) return fail('В матрице transformation должно быть 16 чисел.')
    applyMatrix(part, transform)
  } else if (transform && typeof transform === 'object') {
    if (transform.translation) part.translation = transform.translation.slice(0, 3)
    if (transform.scale) part.scale = transform.scale.slice(0, 3)
    if (transform.left_rotation) part.leftRotation = transform.left_rotation.slice(0, 4)
    if (transform.right_rotation) part.rightRotation = transform.right_rotation.slice(0, 4)
  }
  if (value.billboard) part.billboard = String(value.billboard)
  if (value.brightness) {
    part.brightnessBlock = numberOrNull(value.brightness.block)
    part.brightnessSky = numberOrNull(value.brightness.sky)
  }
  if (kind === 'block_display') {
    const state = value.block_state
    if (!state) part.block = 'minecraft:air'
    else if (state.__type !== 'compound') return fail('block_state должен быть составным тегом.')
    else {
      for (const key of Object.keys(state)) {
        if (!['__type', 'Name', 'Properties', 'id', 'properties'].includes(key)) return fail(`Поле block_state.${key} не разрешено.`)
      }
      part.block = String(state.Name || state.id || 'minecraft:air')
      const props = state.Properties || state.properties || {}
      for (const [key, prop] of Object.entries(props)) {
        if (key === '__type') continue
        part.properties[key] = String(prop)
      }
    }
  } else if (kind === 'item_display') {
    if (value.item_display) part.itemDisplay = String(value.item_display)
    const item = value.item
    if (typeof item === 'string') part.item = item
    else if (item && item.__type === 'compound') {
      for (const key of Object.keys(item)) {
        if (!['__type', 'id', 'count', 'components'].includes(key)) return fail(`Поле предмета ${key} не разрешено.`)
      }
      part.item = String(item.id || '')
      if (item.count != null && Number(item.count) !== 1) return fail('В модели предмет хранится по одной штуке.')
      for (const [key, component] of Object.entries(item.components || {})) {
        if (key === '__type') continue
        if (key.replace(/^minecraft:/, '') !== 'profile') return fail(`Компонент предмета ${key} не разрешён.`)
        try {
          readSnbtProfile(part, component)
        } catch (error) {
          return fail(error.message)
        }
      }
    } else return fail('У item_display нет предмета.')
  } else {
    part.text = typeof value.text === 'string' ? value.text : value.text == null ? '' : JSON.stringify(value.text)
    if (value.line_width != null) part.lineWidth = Number(value.line_width)
    if (value.background != null) part.background = Number(value.background)
    if (value.text_opacity != null) part.textOpacity = Number(value.text_opacity)
    part.shadow = Boolean(value.shadow)
    part.seeThrough = Boolean(value.see_through)
    if (value.alignment) part.alignment = String(value.alignment)
    const textError = validateText(part.text)
    if (textError) return fail(textError)
  }
  return { part }
}

function readSnbtProfile(part, value) {
  if (typeof value === 'string') {
    part.profileName = value
    return
  }
  for (const key of Object.keys(value || {})) {
    if (!['__type', 'name', 'id', 'properties'].includes(key)) throw new Error(`Поле профиля ${key} не разрешено.`)
  }
  readProfileFields(part, value)
}

// Vanilla minecraft:profile: name, id (UUID as [I;a,b,c,d] or a string) and properties,
// either a list of {name,value,signature} or a map {textures:["value"]}. The id only
// names the profile; the head is drawn from the textures property, so it is checked and dropped.
function readProfileFields(part, profile) {
  if (profile.id != null && !profileIdOk(profile.id)) throw new Error('UUID профиля головы не читается.')
  if (profile.name) part.profileName = String(profile.name)
  const properties = profile.properties
  if (properties == null) return
  if (Array.isArray(properties)) {
    for (const prop of properties) {
      if (!prop || typeof prop !== 'object') throw new Error('Свойство профиля головы не читается.')
      if (String(prop.name) !== 'textures') throw new Error('У головы разрешено только свойство textures.')
      part.profileValue = String(prop.value || '')
      part.profileSignature = String(prop.signature || '')
    }
    return
  }
  if (typeof properties !== 'object') throw new Error('Свойства профиля головы не читаются.')
  for (const [name, values] of Object.entries(properties)) {
    if (name === '__type') continue
    if (name !== 'textures') throw new Error('У головы разрешено только свойство textures.')
    const list = Array.isArray(values) ? values : [values]
    if (list.length) part.profileValue = String(list[0] ?? '')
  }
}

function profileIdOk(id) {
  if (typeof id === 'string') return /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i.test(id)
  return Array.isArray(id) && id.length === 4 && id.every((n) => Number.isInteger(Number(n)))
}

function parseSnbt(source) {
  const parser = { source, index: 0 }
  try {
    const value = parseValue(parser)
    skip(parser)
    if (parser.index < parser.source.length) return fail('После тега есть лишний текст.')
    return { value }
  } catch (error) {
    return fail(error.message || 'Тег не читается.')
  }
}

function parseValue(parser) {
  skip(parser)
  const c = peek(parser)
  if (c === '{') return parseCompound(parser)
  if (c === '[') return parseList(parser)
  if (c === '"') return parseString(parser)
  return parseScalar(parser)
}

function parseCompound(parser) {
  bump(parser, '{')
  const value = { __type: 'compound' }
  for (;;) {
    skip(parser)
    if (peek(parser) === '}') {
      parser.index += 1
      return value
    }
    const key = peek(parser) === '"' ? parseString(parser) : readUnquoted(parser)
    skip(parser)
    bump(parser, ':')
    value[key] = parseValue(parser)
    skip(parser)
    if (peek(parser) === ',') {
      parser.index += 1
      continue
    }
    if (peek(parser) === '}') {
      parser.index += 1
      return value
    }
    throw new Error('В составном теге ожидалась запятая или закрывающая скобка.')
  }
}

function parseList(parser) {
  bump(parser, '[')
  skip(parser)
  if ('BIL'.includes(peek(parser) || '') && parser.source.slice(parser.index + 1).trimStart().startsWith(';')) {
    parser.index += 1
    skip(parser)
    bump(parser, ';')
  }
  const list = []
  for (;;) {
    skip(parser)
    if (peek(parser) === ']') {
      parser.index += 1
      return list
    }
    list.push(parseValue(parser))
    skip(parser)
    if (peek(parser) === ',') {
      parser.index += 1
      continue
    }
    if (peek(parser) === ']') {
      parser.index += 1
      return list
    }
    throw new Error('В списке ожидалась запятая или закрывающая скобка.')
  }
}

function parseString(parser) {
  bump(parser, '"')
  let out = ''
  while (parser.index < parser.source.length) {
    const c = parser.source[parser.index]
    parser.index += 1
    if (c === '\\') {
      const next = parser.source[parser.index]
      parser.index += 1
      out += next === 'n' ? '\n' : next === 't' ? '\t' : next
      continue
    }
    if (c === '"') return out
    out += c
  }
  throw new Error('Строка не закрыта.')
}

function parseScalar(parser) {
  const raw = readUnquoted(parser)
  if (raw === 'true') return true
  if (raw === 'false') return false
  const trimmed = raw.replace(/[bsfdlBSFDL]$/, '')
  const number = Number(trimmed)
  if (trimmed && Number.isFinite(number) && /^-?\d/.test(trimmed)) return number
  return raw
}

function readUnquoted(parser) {
  const start = parser.index
  while (parser.index < parser.source.length && !/[\s,{}[\]:]/.test(parser.source[parser.index])) parser.index += 1
  return parser.source.slice(start, parser.index)
}

function skip(parser) {
  while (parser.index < parser.source.length && /\s/.test(parser.source[parser.index])) parser.index += 1
}

function peek(parser) {
  return parser.source[parser.index]
}

function bump(parser, expected) {
  skip(parser)
  if (parser.source[parser.index] !== expected) throw new Error(`Ожидался символ ${expected}.`)
  parser.index += 1
}

function skipPosition(source) {
  let rest = source.trimStart()
  for (let i = 0; i < 3; i += 1) {
    if (rest.startsWith('{')) break
    const token = rest.split(/\s/)[0]
    if (!token || !/^[~^0-9-]/.test(token)) break
    rest = rest.slice(token.length).trimStart()
  }
  return rest
}

function takeCompound(source) {
  if (!source.startsWith('{')) return fail('Ожидался составной тег.')
  let depth = 0
  let quoted = false
  let escape = false
  for (let i = 0; i < source.length; i += 1) {
    const c = source[i]
    if (quoted) {
      if (escape) escape = false
      else if (c === '\\') escape = true
      else if (c === '"') quoted = false
      continue
    }
    if (c === '"') quoted = true
    else if (c === '{' || c === '[') depth += 1
    else if (c === '}' || c === ']') {
      depth -= 1
      if (depth === 0) return { compound: source.slice(0, i + 1) }
    }
  }
  return fail('Составной тег не закрыт.')
}

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

// BDEngine exports a sprite text display as M * T(-0.125, -0.75, 0) * S(5):
// the sprite glyph is 8 font px, the text display draws it at 0.025 blocks per px.
const SPRITE_EXPORT_MATRIX = [5, 0, 0, -0.125, 0, 5, 0, -0.75, 0, 0, 5, 0, 0, 0, 0, 1]

function applySprite(part, node) {
  const sprite = node.spriteState || node.defaultSpriteState?.spriteState || {}
  const atlas = String(sprite.atlas || 'minecraft:blocks')
  const id = String(sprite.sprite || 'minecraft:missingno')
  const options = node.options || node.defaultSpriteState?.options || {}
  const text = { object: 'atlas', atlas, sprite: id }
  if (typeof options.color === 'string' && colorOk(options.color)) text.color = options.color
  part.text = JSON.stringify(text)
  const alpha = Number(options.alpha ?? 1)
  const opacity = Math.round(255 * (Number.isFinite(alpha) ? Math.min(1, Math.max(0, alpha)) : 1))
  part.textOpacity = opacity > 127 ? opacity - 256 : opacity
  part.background = 0
  part.defaultBackground = false
  part.shadow = false
  part.seeThrough = false
  part.lineWidth = 8
  part.alignment = 'center'
}

function looksLikeScene(value) {
  const nodes = Array.isArray(value) ? value : [value]
  return nodes.some((node) => node && (node.isCollection || node.isBlockDisplay || node.isItemDisplay || node.isTextDisplay || Array.isArray(node.children)))
}

function sceneToParts(value) {
  const parts = []
  const walk = (node, parent) => {
    if (Array.isArray(node)) {
      for (const child of node) walk(child, parent)
      return
    }
    if (!node || typeof node !== 'object') return
    const local = Array.isArray(node.transforms) && node.transforms.length >= 16 ? node.transforms.slice(0, 16).map(Number) : IDENTITY
    const world = mulMatrix(parent, local)
    if (node.isBlockDisplay || node.isItemDisplay || node.isTextDisplay) {
      const part = blank()
      if (node.isItemDisplay) {
        part.kind = 'item_display'
        const state = node.defaultItemState ?? node.item
        const id = idOf(state) || state?.name || node.name || ''
        part.item = id.includes(':') ? id : `minecraft:${id}`
        part.itemDisplay = node.itemDisplay || node.item_display || state?.variant?.display || state?.display || 'none'
        const profile = node.profile || state?.components?.['minecraft:profile']
        if (profile) readProfile(part, profile)
        if (!part.profileValue && !part.profileName && part.item.endsWith('player_head')) {
          const texture = node.tagHead?.Value || node.defaultTextureValue?.value
          if (typeof texture === 'string' && texture) part.profileValue = texture
        }
      } else if (node.isTextDisplay) {
        part.kind = 'text_display'
        const state = node.defaultTextState || node
        if (node.isSprite) applySprite(part, node)
        else part.text = textOf(state.text ?? node.text ?? node.name)
        part.lineWidth = state.lineWidth ?? part.lineWidth
        part.shadow = Boolean(state.shadow)
        part.seeThrough = Boolean(state.seeThrough)
      } else {
        const state = node.defaultBlockState || {}
        const split = splitBlockstate(String(state.name || node.name || 'minecraft:air'))
        part.block = split.name.includes(':') ? split.name : `minecraft:${split.name}`
        part.properties = { ...split.properties }
        for (const [key, prop] of Object.entries(state.variant || {})) part.properties[key] = String(prop)
      }
      applyMatrix(part, node.isSprite && node.isTextDisplay ? mulMatrix(world, SPRITE_EXPORT_MATRIX) : world)
      if (node.brightness) {
        part.brightnessBlock = numberOrNull(node.brightness.block)
        part.brightnessSky = numberOrNull(node.brightness.sky)
      }
      parts.push(part)
      if (parts.length > HARD_CAP) throw new Error(`Слишком много деталей (максимум ${HARD_CAP}).`)
    }
    for (const child of node.children || []) walk(child, world)
  }
  walk(value, IDENTITY)
  return { parts }
}

function mulMatrix(a, b) {
  const out = new Array(16).fill(0)
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      out[row * 4 + col] = a[row * 4] * b[col] + a[row * 4 + 1] * b[4 + col] + a[row * 4 + 2] * b[8 + col] + a[row * 4 + 3] * b[12 + col]
    }
  }
  return out
}

function applyMatrix(part, matrix) {
  const [translation, left, scale, right] = decomposeMatrix(matrix)
  part.translation = translation
  part.leftRotation = left
  part.scale = scale
  part.rightRotation = right
}

function decomposeMatrix(m) {
  const translation = [m[3], m[7], m[11]]
  const cols = [[m[0], m[4], m[8]], [m[1], m[5], m[9]], [m[2], m[6], m[10]]]
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const len = (v) => Math.hypot(v[0], v[1], v[2])
  const mul = (v, s) => [v[0] * s, v[1] * s, v[2] * s]
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
  const norm = (v) => {
    const l = len(v)
    return l < 1e-8 ? [1, 0, 0] : mul(v, 1 / l)
  }
  const scale = cols.map(len)
  if (dot(cross(cols[0], cols[1]), cols[2]) < 0) scale[0] = -scale[0]
  const basis = cols.map((col, index) => (Math.abs(scale[index]) < 1e-8 ? [index === 0 ? 1 : 0, index === 1 ? 1 : 0, index === 2 ? 1 : 0] : mul(col, 1 / scale[index])))
  if (scale.some((n) => Math.abs(n) < 1e-8)) {
    for (let i = 0; i < 3; i += 1) if (Math.abs(scale[i]) < 1e-8) scale[i] = 0
  }
  const x = norm(basis[0])
  let y = sub(basis[1], mul(x, dot(basis[1], x)))
  y = len(y) < 1e-6 ? norm(cross(x, Math.abs(x[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])) : norm(y)
  const z = cross(x, y)
  return [translation, quatFromBasis(x, y, z), scale, [0, 0, 0, 1]]
}

function quatFromBasis(x, y, z) {
  const m00 = x[0], m01 = y[0], m02 = z[0]
  const m10 = x[1], m11 = y[1], m12 = z[1]
  const m20 = x[2], m21 = y[2], m22 = z[2]
  const trace = m00 + m11 + m22
  let qx, qy, qz, qw
  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2
    qw = 0.25 * s
    qx = (m21 - m12) / s
    qy = (m02 - m20) / s
    qz = (m10 - m01) / s
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2
    qw = (m21 - m12) / s
    qx = 0.25 * s
    qy = (m01 + m10) / s
    qz = (m02 + m20) / s
  } else if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2
    qw = (m02 - m20) / s
    qx = (m01 + m10) / s
    qy = 0.25 * s
    qz = (m12 + m21) / s
  } else {
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2
    qw = (m10 - m01) / s
    qx = (m02 + m20) / s
    qy = (m12 + m21) / s
    qz = 0.25 * s
  }
  const l = Math.hypot(qx, qy, qz, qw) || 1
  return [qx / l, qy / l, qz / l, qw / l]
}

function base64Ok(value) {
  return typeof value === 'string' && value.length > 0 && /^[A-Za-z0-9+/=_-]+$/.test(value)
}

function identifierOk(id) {
  return typeof id === 'string' && id.length > 0 && id.length <= 128 && /^[a-z0-9_./:-]+$/.test(id) && (id.match(/:/g) || []).length <= 1
}

function tokenOk(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 48 && /^[a-z0-9_-]+$/.test(value)
}

function vecFinite(value) {
  return Array.isArray(value) && value.length === 3 && value.every((n) => Number.isFinite(n))
}

function quatOk(value) {
  return Array.isArray(value) && value.length === 4 && value.every((n) => Number.isFinite(n) && Math.abs(n) <= 2)
}

function triple(value, fallback) {
  return Array.isArray(value) && value.length >= 3 ? value.slice(0, 3).map(Number) : fallback
}

function quad(value, fallback) {
  return Array.isArray(value) && value.length >= 4 ? value.slice(0, 4).map(Number) : fallback
}

function readVec3(value) {
  if (Array.isArray(value) && value.length >= 3) return value.slice(0, 3).map(Number)
  if (value && typeof value === 'object' && 'x' in value) return [Number(value.x), Number(value.y), Number(value.z)]
  return null
}

function readQuat(value) {
  if (Array.isArray(value) && value.length >= 4) return value.slice(0, 4).map(Number)
  if (value && typeof value === 'object' && 'w' in value) return [Number(value.x), Number(value.y), Number(value.z), Number(value.w)]
  return null
}

function numberOrNull(value) {
  return Number.isFinite(Number(value)) ? Number(value) : null
}

export const LIMIT_DEFAULTS = {
  maxParts: 64,
  maxSavedModels: 16,
  maxPlacedInstances: 32,
  hatMaxParts: 12,
  viewRange: 0.5,
  hatOffsetY: 0.55,
}

export function clampLimits(input) {
  const num = (value, fallback, max) => {
    const n = Number(value)
    if (!Number.isInteger(n) || n < 0) return fallback
    return Math.min(n, max)
  }
  const view = Number(input?.viewRange)
  const offset = Number(input?.hatOffsetY)
  return {
    maxParts: num(input?.maxParts, LIMIT_DEFAULTS.maxParts, 256),
    maxSavedModels: num(input?.maxSavedModels, LIMIT_DEFAULTS.maxSavedModels, 200),
    maxPlacedInstances: num(input?.maxPlacedInstances, LIMIT_DEFAULTS.maxPlacedInstances, 500),
    hatMaxParts: num(input?.hatMaxParts, LIMIT_DEFAULTS.hatMaxParts, 32),
    viewRange: Number.isFinite(view) ? Math.min(4, Math.max(0.05, view)) : LIMIT_DEFAULTS.viewRange,
    hatOffsetY: Number.isFinite(offset) ? Math.min(3, Math.max(-2, offset)) : LIMIT_DEFAULTS.hatOffsetY,
  }
}

/** `0` on a numeric override forbids that action. Model hats stay off until granted. */
export function effectiveLimits(global, player) {
  const limits = {
    models: true,
    hat: true,
    modelHat: false,
    maxParts: global.maxParts,
    maxSavedModels: global.maxSavedModels,
    maxPlacedInstances: global.maxPlacedInstances,
    hatMaxParts: global.hatMaxParts,
  }
  if (!player) return limits
  if (typeof player.canModels === 'boolean') limits.models = player.canModels
  if (typeof player.canHat === 'boolean') limits.hat = player.canHat
  if (typeof player.canModelHat === 'boolean') limits.modelHat = player.canModelHat
  for (const [from, to] of [
    ['maxParts', 'maxParts'],
    ['maxSavedModels', 'maxSavedModels'],
    ['maxPlacedInstances', 'maxPlacedInstances'],
    ['hatMaxParts', 'hatMaxParts'],
  ]) {
    if (player[from] != null && player[from] !== '') limits[to] = Number(player[from])
  }
  if (!limits.models) {
    limits.maxParts = 0
    limits.maxSavedModels = 0
    limits.maxPlacedInstances = 0
  }
  return limits
}
