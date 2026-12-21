// Minecraft map palette for 1.21 (base colors 1–61, four shades each).
// A map byte is `baseId * 4 + shade`. Shade multipliers match the client:
// 0 → 180, 1 → 220, 2 → 255, 3 → 135, then divided by 255.
// The editor, the saved bytes and the game all use this module's output,
// so the preview and the item frame show the same pixels.

export const MAP_SIZE = 128
export const MAP_AREA = MAP_SIZE * MAP_SIZE

/** Shade multipliers, index = the low two bits of a map byte. */
export const SHADES = [180, 220, 255, 135]

/** `[id, r, g, b]` of every base color that is not transparent. */
export const BASES = [
  [1, 127, 178, 56], // grass
  [2, 247, 233, 163], // sand
  [3, 199, 199, 199], // wool
  [4, 255, 0, 0], // fire
  [5, 160, 160, 255], // ice
  [6, 167, 167, 167], // metal
  [7, 0, 124, 0], // plant
  [8, 255, 255, 255], // snow
  [9, 164, 168, 184], // clay
  [10, 151, 109, 77], // dirt
  [11, 112, 112, 112], // stone
  [12, 64, 64, 255], // water
  [13, 143, 119, 72], // wood
  [14, 255, 252, 245], // quartz
  [15, 216, 127, 51], // color_orange
  [16, 178, 76, 216], // color_magenta
  [17, 102, 153, 216], // color_light_blue
  [18, 229, 229, 51], // color_yellow
  [19, 127, 204, 25], // color_light_green
  [20, 242, 127, 165], // color_pink
  [21, 76, 76, 76], // color_gray
  [22, 153, 153, 153], // color_light_gray
  [23, 76, 127, 153], // color_cyan
  [24, 127, 63, 178], // color_purple
  [25, 51, 76, 178], // color_blue
  [26, 102, 76, 51], // color_brown
  [27, 102, 127, 51], // color_green
  [28, 153, 51, 51], // color_red
  [29, 25, 25, 25], // color_black
  [30, 250, 238, 77], // gold
  [31, 92, 219, 213], // diamond
  [32, 74, 128, 255], // lapis
  [33, 0, 217, 58], // emerald
  [34, 129, 86, 49], // podzol
  [35, 112, 2, 0], // nether
  [36, 209, 177, 161], // terracotta_white
  [37, 159, 82, 36], // terracotta_orange
  [38, 149, 87, 108], // terracotta_magenta
  [39, 112, 108, 138], // terracotta_light_blue
  [40, 186, 133, 36], // terracotta_yellow
  [41, 103, 117, 53], // terracotta_light_green
  [42, 160, 77, 78], // terracotta_pink
  [43, 57, 41, 35], // terracotta_gray
  [44, 135, 107, 98], // terracotta_light_gray
  [45, 87, 92, 92], // terracotta_cyan
  [46, 122, 73, 88], // terracotta_purple
  [47, 76, 62, 92], // terracotta_blue
  [48, 76, 50, 35], // terracotta_brown
  [49, 76, 82, 42], // terracotta_green
  [50, 142, 60, 46], // terracotta_red
  [51, 37, 22, 16], // terracotta_black
  [52, 189, 48, 49], // crimson_nylium
  [53, 148, 63, 97], // crimson_stem
  [54, 92, 25, 29], // crimson_hyphae
  [55, 22, 126, 134], // warped_nylium
  [56, 58, 142, 140], // warped_stem
  [57, 86, 44, 62], // warped_hyphae
  [58, 20, 180, 133], // warped_wart_block
  [59, 100, 100, 100], // deepslate
  [60, 216, 175, 147], // raw_iron
  [61, 127, 167, 150], // glow_lichen
]

const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
]

let palette = null

function buildPalette() {
  if (palette) return palette
  const entries = []
  const byByte = new Array(256)
  for (const [id, r, g, b] of BASES) {
    for (let shade = 0; shade < 4; shade += 1) {
      const m = SHADES[shade]
      const entry = {
        byte: id * 4 + shade,
        r: Math.round((r * m) / 255),
        g: Math.round((g * m) / 255),
        b: Math.round((b * m) / 255),
      }
      entries.push(entry)
      byByte[entry.byte] = entry
    }
  }
  palette = { entries, byByte }
  return palette
}

/** RGB the client draws for a map byte. Unknown and transparent bytes are black. */
export function byteToRgb(byte) {
  const entry = buildPalette().byByte[byte & 255]
  return entry ? [entry.r, entry.g, entry.b] : [0, 0, 0]
}

export function nearestByte(r, g, b) {
  const rr = clamp8(r)
  const gg = clamp8(g)
  const bb = clamp8(b)
  let best = 4
  let bestDist = Infinity
  for (const entry of buildPalette().entries) {
    const dr = rr - entry.r
    const dg = gg - entry.g
    const db = bb - entry.b
    const dist = dr * dr + dg * dg + db * db
    if (dist < bestDist) {
      bestDist = dist
      best = entry.byte
      if (dist === 0) break
    }
  }
  return best
}

function clamp8(value) {
  if (value <= 0) return 0
  if (value >= 255) return 255
  return value
}

function adjustChannel(value, brightness, contrast) {
  const contrasted = (value - 128) * contrast + 128
  return clamp8(contrasted + brightness)
}

function adjustPixel(r, g, b, options) {
  const brightness = Number(options.brightness) || 0
  const contrast = (Number(options.contrast) || 100) / 100
  const saturation = (Number(options.saturation) || 100) / 100
  let rr = adjustChannel(r, brightness, contrast)
  let gg = adjustChannel(g, brightness, contrast)
  let bb = adjustChannel(b, brightness, contrast)
  if (saturation !== 1) {
    const gray = 0.299 * rr + 0.587 * gg + 0.114 * bb
    rr = clamp8(gray + (rr - gray) * saturation)
    gg = clamp8(gray + (gg - gray) * saturation)
    bb = clamp8(gray + (bb - gray) * saturation)
  }
  return [rr, gg, bb]
}

function sample(rgba, width, height, x, y) {
  if (x < 0 || y < 0 || x >= width || y >= height) return null
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const x1 = Math.min(x0 + 1, width - 1)
  const y1 = Math.min(y0 + 1, height - 1)
  const tx = x - x0
  const ty = y - y0
  const at = (px, py) => {
    const i = (py * width + px) * 4
    return [rgba[i], rgba[i + 1], rgba[i + 2], rgba[i + 3]]
  }
  const a = at(x0, y0)
  const b = at(x1, y0)
  const c = at(x0, y1)
  const d = at(x1, y1)
  const mix = (i) => a[i] * (1 - tx) * (1 - ty) + b[i] * tx * (1 - ty) + c[i] * (1 - tx) * ty + d[i] * tx * ty
  const alpha = mix(3)
  if (alpha < 16) return null
  return [mix(0), mix(1), mix(2)]
}

function sampler(source, destW, destH, options) {
  const fit = options.fit === 'contain' || options.fit === 'stretch' ? options.fit : 'cover'
  if (fit === 'stretch') {
    return (x, y) => sample(source.rgba, source.width, source.height, ((x + 0.5) / destW) * source.width, ((y + 0.5) / destH) * source.height)
  }
  const scale = fit === 'contain'
    ? Math.min(destW / source.width, destH / source.height)
    : Math.max(destW / source.width, destH / source.height)
  const shownW = destW / scale
  const shownH = destH / scale
  const ox = Math.min(1, Math.max(0, Number(options.offsetX ?? 0.5))) * Math.max(0, source.width - shownW)
  const oy = Math.min(1, Math.max(0, Number(options.offsetY ?? 0.5))) * Math.max(0, source.height - shownH)
  return (x, y) => sample(source.rgba, source.width, source.height, ox + x / scale, oy + y / scale)
}

function quantize(buffer, width, height, mode) {
  const table = buildPalette()
  if (mode === 'ordered') {
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 3
        const kick = (BAYER[y & 3][x & 3] / 16 - 0.5) * 48
        const byte = nearestByte(buffer[i] + kick, buffer[i + 1] + kick, buffer[i + 2] + kick)
        const entry = table.byByte[byte]
        buffer[i] = entry.r
        buffer[i + 1] = entry.g
        buffer[i + 2] = entry.b
      }
    }
    return
  }
  if (mode !== 'floyd') return
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 3
      const byte = nearestByte(buffer[i], buffer[i + 1], buffer[i + 2])
      const entry = table.byByte[byte]
      const err = [buffer[i] - entry.r, buffer[i + 1] - entry.g, buffer[i + 2] - entry.b]
      buffer[i] = entry.r
      buffer[i + 1] = entry.g
      buffer[i + 2] = entry.b
      const spread = (xx, yy, factor) => {
        if (xx < 0 || yy < 0 || xx >= width || yy >= height) return
        const j = (yy * width + xx) * 3
        buffer[j] += err[0] * factor
        buffer[j + 1] += err[1] * factor
        buffer[j + 2] += err[2] * factor
      }
      spread(x + 1, y, 7 / 16)
      spread(x - 1, y + 1, 3 / 16)
      spread(x, y + 1, 5 / 16)
      spread(x + 1, y + 1, 1 / 16)
    }
  }
}

/**
 * Render one image into map bytes.
 * Layout: maps in row-major order, each map 128×128 row-major.
 * `fit` is `cover` (crop), `contain` (fit) or `stretch`.
 * `dither` is `none`, `floyd` or `ordered`.
 */
export function renderMaps(source, options) {
  const mapsW = options.mapsW | 0
  const mapsH = options.mapsH | 0
  if (mapsW < 1 || mapsH < 1) throw new Error('Размер карты должен быть хотя бы 1×1.')
  const destW = mapsW * MAP_SIZE
  const destH = mapsH * MAP_SIZE
  const read = sampler(source, destW, destH, options)
  const buffer = new Float32Array(destW * destH * 3)
  for (let y = 0; y < destH; y += 1) {
    for (let x = 0; x < destW; x += 1) {
      const pixel = read(x, y)
      const [r, g, b] = pixel ? adjustPixel(pixel[0], pixel[1], pixel[2], options) : [0, 0, 0]
      const i = (y * destW + x) * 3
      buffer[i] = r
      buffer[i + 1] = g
      buffer[i + 2] = b
    }
  }
  const dither = options.dither === 'floyd' || options.dither === 'ordered' ? options.dither : 'none'
  quantize(buffer, destW, destH, dither)
  const out = new Uint8Array(mapsW * mapsH * MAP_AREA)
  for (let my = 0; my < mapsH; my += 1) {
    for (let mx = 0; mx < mapsW; mx += 1) {
      const base = (my * mapsW + mx) * MAP_AREA
      for (let y = 0; y < MAP_SIZE; y += 1) {
        for (let x = 0; x < MAP_SIZE; x += 1) {
          const sx = mx * MAP_SIZE + x
          const sy = my * MAP_SIZE + y
          const i = (sy * destW + sx) * 3
          out[base + y * MAP_SIZE + x] = nearestByte(buffer[i], buffer[i + 1], buffer[i + 2])
        }
      }
    }
  }
  return out
}

/** RGBA preview of map bytes, same colors the game client draws. */
export function mapsToRgba(bytes, mapsW, mapsH) {
  const width = mapsW * MAP_SIZE
  const height = mapsH * MAP_SIZE
  const rgba = new Uint8ClampedArray(width * height * 4)
  for (let my = 0; my < mapsH; my += 1) {
    for (let mx = 0; mx < mapsW; mx += 1) {
      const base = (my * mapsW + mx) * MAP_AREA
      for (let y = 0; y < MAP_SIZE; y += 1) {
        for (let x = 0; x < MAP_SIZE; x += 1) {
          const [r, g, b] = byteToRgb(bytes[base + y * MAP_SIZE + x] || 0)
          const i = ((my * MAP_SIZE + y) * width + mx * MAP_SIZE + x) * 4
          rgba[i] = r
          rgba[i + 1] = g
          rgba[i + 2] = b
          rgba[i + 3] = 255
        }
      }
    }
  }
  return rgba
}

/** 16×16 per map, still map bytes, for lists. */
export function thumbnail(bytes, mapsW, mapsH) {
  const cell = 16
  const out = new Uint8Array(mapsW * cell * mapsH * cell)
  for (let my = 0; my < mapsH; my += 1) {
    for (let mx = 0; mx < mapsW; mx += 1) {
      const base = (my * mapsW + mx) * MAP_AREA
      for (let y = 0; y < cell; y += 1) {
        for (let x = 0; x < cell; x += 1) {
          out[(my * cell + y) * mapsW * cell + mx * cell + x] = bytes[base + y * 8 * MAP_SIZE + x * 8] || 0
        }
      }
    }
  }
  return out
}
