// Messages between maybe-land.ru and the BlueMap iframe on map.maybe-land.ru.
export const MAP_SOURCE = 'maybeland'

export const MAP_IDS = ['overworld', 'nether', 'end']

/** BlueMap map id, or '' if the value is not a world we know. */
export function knownMap(id) {
  return MAP_IDS.includes(id) ? id : ''
}

export function mapOrigin(viewerUrl) {
  try {
    return new URL(viewerUrl, window.location.href).origin
  } catch {
    return ''
  }
}

export function postMap(frame, viewerUrl, message) {
  const origin = mapOrigin(viewerUrl)
  const target = frame?.contentWindow
  if (!origin || !target) return
  target.postMessage({ source: MAP_SOURCE, ...message }, origin)
}

/**
 * Build a `select` command for the iframe.
 * Pass `map` only when the user picked a world (dropdown, or editing an
 * existing claim). Replies to the iframe's own `ready` / `map` events must
 * omit it: otherwise the parent yanks the viewer back to the previous world.
 */
export function selectCommand({ mode = null, color, map, reset, convert, shape, y, maxArea, maxVertices } = {}) {
  const message = { type: 'select', mode }
  if (color) message.color = color
  if (reset) message.reset = true
  if (convert) message.convert = true
  if (Array.isArray(shape) && shape.length) {
    message.shape = shape
    if (Number.isFinite(y)) message.y = y
  }
  if (maxArea > 0) message.maxArea = maxArea
  if (maxVertices > 0) message.maxVertices = maxVertices
  const id = knownMap(map)
  if (id) message.map = id
  return message
}

/** Stored outline back to editor input: an axis-aligned 4-point outline becomes a 2-corner rect. */
export function editableShape(shape) {
  if (!Array.isArray(shape) || !shape.length) return { kind: 'rect', points: [] }
  const xs = [...new Set(shape.map((p) => p.x))]
  const zs = [...new Set(shape.map((p) => p.z))]
  if (shape.length === 4 && xs.length === 2 && zs.length === 2) {
    return {
      kind: 'rect',
      points: [
        { x: Math.min(...xs), z: Math.min(...zs) },
        { x: Math.max(...xs), z: Math.max(...zs) },
      ],
    }
  }
  return { kind: 'polygon', points: shape.map((p) => ({ x: p.x, z: p.z })) }
}

/** `#map:x:y:z:distance:0:0:0:1:flat` — BlueMap opens here without a tile render. */
export function regionHash(region) {
  const xs = region.shape.map((point) => point.x)
  const zs = region.shape.map((point) => point.z)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minZ = Math.min(...zs)
  const maxZ = Math.max(...zs)
  const span = Math.max(maxX - minX, maxZ - minZ, 32)
  const distance = Math.min(4000, Math.max(80, Math.round(span * 1.4)))
  const x = Math.round((minX + maxX) / 2)
  const z = Math.round((minZ + maxZ) / 2)
  return `#${region.dimension}:${x}:${region.y || 80}:${z}:${distance}:0:0:0:1:flat`
}
