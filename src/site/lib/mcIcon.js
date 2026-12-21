// Иконки блоков из того же пакета текстур, что и редактор моделей (`/mc/vanilla-blocks.json.gz`).
import { useEffect, useState } from 'react'

async function loadPack(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Нет текстур.')
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return JSON.parse(new TextDecoder().decode(bytes))
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return JSON.parse(await new Response(stream).text())
}

const urls = new Map()
let pack = null
let items = null
let loading = null

const FACES = ['all', 'side', 'front', 'top', 'texture', 'cross', 'particle', 'end', 'wool', 'pattern', 'plant']

function textureOf(model, depth = 0) {
  if (!model || depth > 8) return null
  const textures = model.textures || {}
  const resolve = (value, hops = 0) => {
    if (!value || hops > 8) return null
    if (value.startsWith('#')) return resolve(textures[value.slice(1)], hops + 1)
    return value.replace(/^minecraft:/, '')
  }
  for (const face of FACES) {
    const found = resolve(textures[face])
    if (found && pack.textures[found]) return found
  }
  for (const value of Object.values(textures)) {
    const found = resolve(value)
    if (found && pack.textures[found]) return found
  }
  const parent = model.parent && pack.models[model.parent.replace(/^minecraft:/, '')]
  return parent ? textureOf({ ...parent, textures: { ...parent.textures, ...textures } }, depth + 1) : null
}

/** Ключ текстуры для блока, `null` для предметов без блока. */
export function textureKey(id) {
  if (!pack) return null
  const key = String(id || '').replace(/^minecraft:/, '')
  for (const name of [`block/${key}`, `item/${key}`, `block/${key}_side`, `block/${key}_front`, `block/${key}_top`]) {
    if (pack.textures[name]) return name
  }
  const state = pack.blockstates[key]
  const variant = state?.variants ? Object.values(state.variants)[0] : state?.multipart?.[0]?.apply
  const modelName = (Array.isArray(variant) ? variant[0] : variant)?.model || `block/${key}`
  const model = pack.models[modelName.replace(/^minecraft:/, '')] || pack.models[`block/${key}`]
  const found = textureOf(model)
  if (found) return found
  const base = key.replace(/_(stairs|slab|wall|fence_gate|fence|button|pressure_plate|door|trapdoor|sign|hanging_sign|wall_sign)$/, '')
  if (base !== key) {
    for (const name of [`block/${base}`, `block/${base}_planks`, `block/${base}s`]) if (pack.textures[name]) return name
  }
  return null
}

/** Ключ текстуры предмета из `/mc/vanilla-items.json.gz`. */
function itemKey(id) {
  if (!items) return null
  const key = String(id || '').replace(/^minecraft:/, '')
  const name = items.items[key] || `item/${key}`
  return items.textures[name] ? name : null
}

export function iconUrl(id) {
  if (urls.has(id)) return urls.get(id)
  // Сундуки, таблички, кровати и прочие блоки-сущности в пакете блоков — только частицы.
  const entity = /(chest|shulker_box|sign|_bed|banner|_head|skull|conduit|decorated_pot|bell)$/.test(String(id || ''))
  const key = entity && itemKey(id) ? null : textureKey(id)
  const item = key ? null : itemKey(id)
  const url = key ? `data:image/png;base64,${pack.textures[key]}` : item ? `data:image/png;base64,${items.textures[item]}` : null
  urls.set(id, url)
  return url
}

/** `true`, когда пакет загружен и `iconUrl` отвечает. */
export function useBlockIcons() {
  const [ready, setReady] = useState(Boolean(pack))
  useEffect(() => {
    if (pack) return undefined
    let alive = true
    loading =
      loading ||
      Promise.all([loadPack('/mc/vanilla-blocks.json.gz'), loadPack('/mc/vanilla-items.json.gz').catch(() => null)]).then(([blocks, extra]) => {
        pack = blocks
        items = extra
      })
    loading.then(() => alive && setReady(true)).catch(() => {})
    return () => {
      alive = false
    }
  }, [])
  return ready
}
