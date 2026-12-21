// Minimal GIF89a decoder: first frame, or every frame when animation is asked for.
// Interlacing, transparency and the common disposal modes are handled.
// A broken file throws; the editor then keeps a still image from the browser.

const HEADER = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61]

export function decodeGif(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  for (let i = 0; i < HEADER.length; i += 1) {
    if (data[i] !== HEADER[i] && !(i === 4 && data[i] === 0x37)) throw new Error('Это не GIF.')
  }
  let offset = 6
  const width = readU16(data, offset)
  const height = readU16(data, offset + 2)
  const packed = data[offset + 4]
  const background = data[offset + 5]
  offset += 7
  if (!width || !height || width > 4096 || height > 4096) throw new Error('Слишком большой GIF.')
  let global = null
  if (packed & 0x80) {
    const size = 1 << ((packed & 7) + 1)
    global = readPalette(data, offset, size)
    offset += size * 3
  }
  const frames = []
  const canvas = new Uint8ClampedArray(width * height * 4)
  let backup = null
  let delay = 10
  let transparent = -1
  let disposal = 0
  while (offset < data.length) {
    const marker = data[offset]
    offset += 1
    if (marker === 0x3b) break
    if (marker === 0x21) {
      const label = data[offset]
      offset += 1
      if (label === 0xf9) {
        offset += 1
        const block = data[offset]
        disposal = (block >> 2) & 7
        delay = readU16(data, offset + 1) || 10
        transparent = block & 1 ? data[offset + 3] : -1
        // packed, delay, transparent index, block terminator
        offset += 5
        continue
      }
      offset = skipSubBlocks(data, offset)
      continue
    }
    if (marker !== 0x2c) {
      offset = skipSubBlocks(data, offset)
      continue
    }
    const left = readU16(data, offset)
    const top = readU16(data, offset + 2)
    const fw = readU16(data, offset + 4)
    const fh = readU16(data, offset + 6)
    const imagePacked = data[offset + 8]
    offset += 9
    let palette = global
    if (imagePacked & 0x80) {
      const size = 1 << ((imagePacked & 7) + 1)
      palette = readPalette(data, offset, size)
      offset += size * 3
    }
    if (!palette) throw new Error('У GIF нет палитры.')
    const minCode = data[offset]
    offset += 1
    const lzw = readSubBlocks(data, offset)
    offset = lzw.next
    const indices = lzwDecode(minCode, lzw.bytes, fw * fh)
    if (disposal === 3) backup = canvas.slice()
    const previous = disposal === 3 ? backup : null
    blit(canvas, width, height, indices, palette, left, top, fw, fh, transparent, Boolean(imagePacked & 0x40))
    frames.push({ rgba: canvas.slice(), width, height, delay })
    if (disposal === 2) clearRect(canvas, width, left, top, fw, fh, palette, background, transparent)
    else if (disposal === 3 && previous) canvas.set(previous)
    if (frames.length >= 24) break
  }
  if (!frames.length) throw new Error('В GIF нет кадров.')
  return frames
}

function readU16(data, offset) {
  return data[offset] | (data[offset + 1] << 8)
}

function readPalette(data, offset, size) {
  const colors = []
  for (let i = 0; i < size; i += 1) {
    const at = offset + i * 3
    colors.push([data[at], data[at + 1], data[at + 2]])
  }
  return colors
}

function skipSubBlocks(data, offset) {
  while (offset < data.length) {
    const size = data[offset]
    offset += 1 + size
    if (size === 0) break
  }
  return offset
}

function readSubBlocks(data, offset) {
  const chunks = []
  while (offset < data.length) {
    const size = data[offset]
    offset += 1
    if (!size) break
    chunks.push(data.subarray(offset, offset + size))
    offset += size
  }
  const length = chunks.reduce((sum, chunk) => sum + chunk.length, 0)
  const bytes = new Uint8Array(length)
  let at = 0
  for (const chunk of chunks) {
    bytes.set(chunk, at)
    at += chunk.length
  }
  return { bytes, next: offset }
}

function lzwDecode(minCodeSize, bytes, count) {
  const clear = 1 << minCodeSize
  const eoi = clear + 1
  let codeSize = minCodeSize + 1
  let next = eoi + 1
  let dict = reset(clear)
  const out = new Uint8Array(count)
  let written = 0
  let prev = null
  let bit = 0
  const read = () => {
    let value = 0
    for (let i = 0; i < codeSize; i += 1) {
      const byte = bytes[bit >> 3]
      if (byte === undefined) return null
      value |= ((byte >> (bit & 7)) & 1) << i
      bit += 1
    }
    return value
  }
  while (written < count) {
    const code = read()
    if (code === null || code === eoi) break
    if (code === clear) {
      dict = reset(clear)
      codeSize = minCodeSize + 1
      next = eoi + 1
      prev = null
      continue
    }
    let entry
    if (code < next && dict[code]) entry = dict[code]
    else if (code === next && prev) entry = prev.concat([prev[0]])
    else break
    for (let i = 0; i < entry.length && written < count; i += 1) out[written++] = entry[i]
    if (prev) {
      dict[next] = prev.concat([entry[0]])
      next += 1
      if (next === 1 << codeSize && codeSize < 12) codeSize += 1
    }
    prev = entry
  }
  return out
}

function reset(clear) {
  const dict = []
  for (let i = 0; i < clear; i += 1) dict[i] = [i]
  return dict
}

function blit(canvas, width, height, indices, palette, left, top, fw, fh, transparent, interlaced) {
  const passes = interlaced
    ? [
        [0, 8],
        [4, 8],
        [2, 4],
        [1, 2],
      ]
    : [[0, 1]]
  let cursor = 0
  for (const [start, step] of passes) {
    for (let y = start; y < fh; y += step) {
      for (let x = 0; x < fw; x += 1) {
        const index = indices[cursor++]
        const px = left + x
        const py = top + y
        if (index === undefined || index === transparent || px >= width || py >= height) continue
        const color = palette[index]
        if (!color) continue
        const at = (py * width + px) * 4
        canvas[at] = color[0]
        canvas[at + 1] = color[1]
        canvas[at + 2] = color[2]
        canvas[at + 3] = 255
      }
    }
  }
}

function clearRect(canvas, width, left, top, fw, fh, palette, background, transparent) {
  const color = background === transparent ? null : palette[background]
  for (let y = 0; y < fh; y += 1) {
    for (let x = 0; x < fw; x += 1) {
      const at = ((top + y) * width + left + x) * 4
      if (!color) {
        canvas[at + 3] = 0
      } else {
        canvas[at] = color[0]
        canvas[at + 1] = color[1]
        canvas[at + 2] = color[2]
        canvas[at + 3] = 255
      }
    }
  }
}
