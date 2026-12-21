import * as THREE from 'three'

let packPromise
const textures = new Map()

async function ungzip(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).text()
}

export function loadBlockPack() {
  if (!packPromise) {
    packPromise = fetch('/mc/vanilla-blocks.json.gz')
      .then(async (response) => {
        if (!response.ok) throw new Error('Нет моделей блоков.')
        const bytes = new Uint8Array(await response.arrayBuffer())
        const text = bytes[0] === 0x1f && bytes[1] === 0x8b ? await ungzip(bytes) : new TextDecoder().decode(bytes)
        return JSON.parse(text)
      })
  }
  return packPromise
}

const CORNERS = {
  north: [[1, 1, 0], [0, 1, 0], [0, 0, 0], [1, 0, 0]],
  south: [[0, 1, 1], [1, 1, 1], [1, 0, 1], [0, 0, 1]],
  west: [[0, 1, 0], [0, 1, 1], [0, 0, 1], [0, 0, 0]],
  east: [[1, 1, 1], [1, 1, 0], [1, 0, 0], [1, 0, 1]],
  up: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
  down: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
}

export function bakeBlock(pack, blockId, properties) {
  const key = String(blockId || '').replace(/^minecraft:/, '')
  const state = pack.blockstates[key]
  if (!state) return cube(pack, key)
  const chosen = state.variants ? pickVariant(state.variants, properties) : null
  const applies = chosen ? [chosen] : multipart(state.multipart, properties)
  const groups = new Map()
  for (const apply of applies) {
    const modelName = apply?.model || `minecraft:block/${key}`
    const resolved = resolveModel(pack, modelName)
    addElements(groups, resolved, apply?.x || 0, apply?.y || 0)
  }
  if (!groups.size) return cube(pack, key)
  return [...groups.entries()].map(([texture, data]) => ({ texture, ...data }))
}

function cube(pack, key) {
  const model = resolveModel(pack, `block/${key}`)
  const texture = resolveTexture(model.textures, model.textures.particle || model.textures.all || '#all') || `block/${key}`
  const positions = []
  const normals = []
  const uvs = []
  pushBox(positions, normals, uvs, [0, 0, 0], [16, 16, 16], [0, 0, 16, 16])
  return [{ texture, positions, normals, uvs }]
}

function pickVariant(variants, properties) {
  let best = null
  let score = -1
  for (const [raw, value] of Object.entries(variants)) {
    const pairs = raw ? raw.split(',').map((pair) => pair.split('=')) : []
    const ok = pairs.every(([name, expected]) => String(properties?.[name] ?? '') === expected)
    if (ok && pairs.length >= score) {
      best = Array.isArray(value) ? value[0] : value
      score = pairs.length
    }
  }
  return best
}

function multipart(list, properties) {
  if (!Array.isArray(list)) return []
  const out = []
  for (const part of list) {
    if (part.when && !whenMatches(part.when, properties)) continue
    const apply = part.apply
    if (Array.isArray(apply)) out.push(apply[0])
    else if (apply) out.push(apply)
  }
  return out
}

function whenMatches(when, properties) {
  if (when.OR) return when.OR.some((item) => whenMatches(item, properties))
  if (when.AND) return when.AND.every((item) => whenMatches(item, properties))
  return Object.entries(when).every(([key, expected]) => {
    const value = String(properties?.[key] ?? '')
    return String(expected).split('|').includes(value)
  })
}

function resolveModel(pack, name, stack = []) {
  const key = String(name || '').replace(/^minecraft:/, '')
  if (!key || stack.includes(key)) return { textures: {}, elements: [] }
  const model = pack.models[key] || {}
  const parent = model.parent ? resolveModel(pack, model.parent, stack.concat(key)) : { textures: {}, elements: [] }
  return {
    textures: { ...parent.textures, ...(model.textures || {}) },
    elements: model.elements || parent.elements || [],
  }
}

function addElements(groups, model, rotX, rotY) {
  const elements = model.elements?.length ? model.elements : [fullCube(model)]
  for (const element of elements) {
    const from = element.from || [0, 0, 0]
    const to = element.to || [16, 16, 16]
    for (const [face, spec] of Object.entries(element.faces || {})) {
      const corners = CORNERS[face]
      if (!corners || !spec) continue
      const texture = resolveTexture(model.textures, spec.texture)
      if (!texture) continue
      const bucket = groups.get(texture) || { positions: [], normals: [], uvs: [] }
      const uv = spec.uv || [0, 0, 16, 16]
      const normal = { north: [0, 0, -1], south: [0, 0, 1], west: [-1, 0, 0], east: [1, 0, 0], up: [0, 1, 0], down: [0, -1, 0] }[face]
      const u0 = uv[0] / 16
      const u1 = uv[2] / 16
      const v0 = 1 - uv[1] / 16
      const v1 = 1 - uv[3] / 16
      const faceUv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]
      const verts = corners.map(([x, y, z]) => {
        let point = [from[0] + (to[0] - from[0]) * x, from[1] + (to[1] - from[1]) * y, from[2] + (to[2] - from[2]) * z]
        if (element.rotation) point = rotatePoint(point, element.rotation.origin || [8, 8, 8], element.rotation.axis, element.rotation.angle || 0)
        if (rotX) point = rotatePoint(point, [8, 8, 8], 'x', rotX)
        if (rotY) point = rotatePoint(point, [8, 8, 8], 'y', -rotY)
        return [point[0] / 16, point[1] / 16, point[2] / 16]
      })
      pushQuad(bucket, verts, faceUv, normal)
      groups.set(texture, bucket)
    }
  }
}

function fullCube(model) {
  return {
    from: [0, 0, 0],
    to: [16, 16, 16],
    faces: Object.fromEntries(['north', 'south', 'west', 'east', 'up', 'down'].map((face) => [face, { texture: model.textures.all || model.textures.particle || '#all', uv: [0, 0, 16, 16] }])),
  }
}

function pushBox(positions, normals, uvs, from, to, uv) {
  const bucket = { positions, normals, uvs }
  for (const [face, corners] of Object.entries(CORNERS)) {
    const verts = corners.map(([x, y, z]) => [from[0] + (to[0] - from[0]) * x, from[1] + (to[1] - from[1]) * y, from[2] + (to[2] - from[2]) * z].map((n) => n / 16))
    const u0 = uv[0] / 16
    const u1 = uv[2] / 16
    const v0 = 1 - uv[1] / 16
    const v1 = 1 - uv[3] / 16
    const normal = { north: [0, 0, -1], south: [0, 0, 1], west: [-1, 0, 0], east: [1, 0, 0], up: [0, 1, 0], down: [0, -1, 0] }[face]
    pushQuad(bucket, verts, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], normal)
  }
}

function pushQuad(bucket, verts, faceUv, normal) {
  const order = [0, 1, 2, 0, 2, 3]
  for (const index of order) {
    bucket.positions.push(...verts[index])
    bucket.normals.push(...normal)
    bucket.uvs.push(...faceUv[index])
  }
}

function rotatePoint(point, origin, axis, degrees) {
  const a = (degrees * Math.PI) / 180
  const c = Math.cos(a)
  const s = Math.sin(a)
  let x = point[0] - origin[0]
  let y = point[1] - origin[1]
  let z = point[2] - origin[2]
  if (axis === 'x') {
    const y2 = y * c - z * s
    const z2 = y * s + z * c
    y = y2
    z = z2
  } else if (axis === 'y') {
    const x2 = x * c + z * s
    const z2 = -x * s + z * c
    x = x2
    z = z2
  } else {
    const x2 = x * c - y * s
    const y2 = x * s + y * c
    x = x2
    y = y2
  }
  return [x + origin[0], y + origin[1], z + origin[2]]
}

function resolveTexture(textures, name) {
  let current = name
  for (let i = 0; current?.startsWith('#') && i < 8; i += 1) current = textures[current.slice(1)]
  if (!current || current.startsWith('#')) return null
  return current.replace(/^minecraft:/, '')
}

export function blockTexture(pack, name) {
  const key = String(name || '').replace(/^minecraft:/, '')
  if (textures.has(key)) return textures.get(key)
  const bytes = pack.textures[key]
  const texture = bytes ? imageTexture(bytes) : missingTexture()
  textures.set(key, texture)
  return texture
}

function imageTexture(bytes) {
  const image = new Image()
  const texture = new THREE.Texture(image)
  image.onload = () => {
    texture.needsUpdate = true
  }
  image.src = `data:image/png;base64,${bytes}`
  texture.magFilter = THREE.NearestFilter
  texture.minFilter = THREE.NearestFilter
  texture.colorSpace = THREE.SRGBColorSpace
  texture.flipY = false
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  return texture
}

let missing

function missingTexture() {
  if (missing) return missing
  const data = new Uint8Array(16 * 16 * 4)
  for (let i = 0; i < 16 * 16; i += 1) {
    const on = ((i % 16) ^ (i >> 4)) & 1
    data[i * 4] = on ? 196 : 40
    data[i * 4 + 1] = 0
    data[i * 4 + 2] = on ? 196 : 40
    data[i * 4 + 3] = 255
  }
  missing = new THREE.DataTexture(data, 16, 16)
  missing.magFilter = THREE.NearestFilter
  missing.minFilter = THREE.NearestFilter
  missing.colorSpace = THREE.SRGBColorSpace
  missing.flipY = false
  missing.needsUpdate = true
  return missing
}

export function displayMatrix(part) {
  const translation = new THREE.Matrix4().makeTranslation(...(part.translation || [0, 0, 0]))
  const left = new THREE.Quaternion(...(part.leftRotation || [0, 0, 0, 1]))
  const right = new THREE.Quaternion(...(part.rightRotation || [0, 0, 0, 1]))
  const scale = new THREE.Matrix4().makeScale(...(part.scale || [1, 1, 1]).map((n) => (Number.isFinite(n) ? n : 1)))
  return translation.multiply(new THREE.Matrix4().makeRotationFromQuaternion(left)).multiply(scale).multiply(new THREE.Matrix4().makeRotationFromQuaternion(right))
}
