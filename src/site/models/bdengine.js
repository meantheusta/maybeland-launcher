// BDEngine export: gzip, then a PRJ2 container holding scene.json.

export async function readImportFile(file) {
  const raw = new Uint8Array(await file.arrayBuffer())
  const bytes = raw[0] === 0x1f && raw[1] === 0x8b ? await gunzip(raw) : raw
  if (bytes[0] === 0x50 && bytes[1] === 0x52 && bytes[2] === 0x4a && bytes[3] === 0x32) return sceneJson(bytes)
  return new TextDecoder().decode(bytes)
}

async function gunzip(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

function sceneJson(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const count = view.getUint32(5, true)
  if (!count) throw new Error('В файле нет сцены.')
  const decoder = new TextDecoder()
  let offset = 9
  for (let i = 0; i < count; i++) {
    const nameLen = view.getUint16(offset, true)
    offset += 2
    const name = decoder.decode(bytes.subarray(offset, offset + nameLen))
    offset += nameLen
    const size = view.getUint32(offset, true)
    offset += 4
    if (offset + size > bytes.length) throw new Error('Файл .bdengine оборвался.')
    if (name === 'scene.json') return decoder.decode(bytes.subarray(offset, offset + size))
    offset += size
  }
  throw new Error('В файле нет scene.json.')
}
