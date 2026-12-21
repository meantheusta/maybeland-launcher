import fs from 'node:fs'
import path from 'node:path'

// Uncompressed Big-Endian Minecraft NBT reader/writer for servers.dat.
// Preserves all standard NBT tags (0..12) so existing player server entries and
// extra fields (icon, hidden, preventsChatReports, acceptTextures, etc.) are never lost.

export const TAG = {
  End: 0,
  Byte: 1,
  Short: 2,
  Int: 3,
  Long: 4,
  Float: 5,
  Double: 6,
  ByteArray: 7,
  String: 8,
  List: 9,
  Compound: 10,
  IntArray: 11,
  LongArray: 12,
} as const

export type NbtTagType = (typeof TAG)[keyof typeof TAG]

export type NbtValue =
  | { type: typeof TAG.Byte; value: number }
  | { type: typeof TAG.Short; value: number }
  | { type: typeof TAG.Int; value: number }
  | { type: typeof TAG.Long; value: bigint }
  | { type: typeof TAG.Float; value: number }
  | { type: typeof TAG.Double; value: number }
  | { type: typeof TAG.ByteArray; value: Buffer }
  | { type: typeof TAG.String; value: string }
  | { type: typeof TAG.List; itemType: NbtTagType; value: NbtValue[] }
  | { type: typeof TAG.Compound; value: Record<string, NbtValue> }
  | { type: typeof TAG.IntArray; value: Int32Array }
  | { type: typeof TAG.LongArray; value: BigInt64Array }

export type NbtCompound = Record<string, NbtValue>

class NbtReader {
  private offset = 0
  constructor(private readonly buf: Buffer) {}

  private ensure(n: number): void {
    if (this.offset + n > this.buf.length) {
      throw new Error('Unexpected end of NBT buffer')
    }
  }

  readU8(): number {
    this.ensure(1)
    return this.buf.readUInt8(this.offset++)
  }

  readI8(): number {
    this.ensure(1)
    return this.buf.readInt8(this.offset++)
  }

  readU16(): number {
    this.ensure(2)
    const v = this.buf.readUInt16BE(this.offset)
    this.offset += 2
    return v
  }

  readI16(): number {
    this.ensure(2)
    const v = this.buf.readInt16BE(this.offset)
    this.offset += 2
    return v
  }

  readI32(): number {
    this.ensure(4)
    const v = this.buf.readInt32BE(this.offset)
    this.offset += 4
    return v
  }

  readI64(): bigint {
    this.ensure(8)
    const v = this.buf.readBigInt64BE(this.offset)
    this.offset += 8
    return v
  }

  readF32(): number {
    this.ensure(4)
    const v = this.buf.readFloatBE(this.offset)
    this.offset += 4
    return v
  }

  readF64(): number {
    this.ensure(8)
    const v = this.buf.readDoubleBE(this.offset)
    this.offset += 8
    return v
  }

  readString(): string {
    const len = this.readU16()
    this.ensure(len)
    const s = this.buf.toString('utf8', this.offset, this.offset + len)
    this.offset += len
    return s
  }

  readPayload(type: NbtTagType): NbtValue {
    switch (type) {
      case TAG.Byte:
        return { type: TAG.Byte, value: this.readI8() }
      case TAG.Short:
        return { type: TAG.Short, value: this.readI16() }
      case TAG.Int:
        return { type: TAG.Int, value: this.readI32() }
      case TAG.Long:
        return { type: TAG.Long, value: this.readI64() }
      case TAG.Float:
        return { type: TAG.Float, value: this.readF32() }
      case TAG.Double:
        return { type: TAG.Double, value: this.readF64() }
      case TAG.ByteArray: {
        const len = this.readI32()
        if (len < 0) throw new Error('Negative ByteArray length')
        this.ensure(len)
        const slice = Buffer.from(this.buf.subarray(this.offset, this.offset + len))
        this.offset += len
        return { type: TAG.ByteArray, value: slice }
      }
      case TAG.String:
        return { type: TAG.String, value: this.readString() }
      case TAG.List: {
        const itemType = this.readU8() as NbtTagType
        const len = this.readI32()
        if (len < 0) throw new Error('Negative List length')
        const items: NbtValue[] = []
        for (let i = 0; i < len; i++) {
          items.push(this.readPayload(itemType))
        }
        return { type: TAG.List, itemType, value: items }
      }
      case TAG.Compound: {
        const out: NbtCompound = {}
        while (true) {
          const childType = this.readU8() as NbtTagType
          if (childType === TAG.End) break
          const name = this.readString()
          out[name] = this.readPayload(childType)
        }
        return { type: TAG.Compound, value: out }
      }
      case TAG.IntArray: {
        const len = this.readI32()
        if (len < 0) throw new Error('Negative IntArray length')
        const arr = new Int32Array(len)
        for (let i = 0; i < len; i++) arr[i] = this.readI32()
        return { type: TAG.IntArray, value: arr }
      }
      case TAG.LongArray: {
        const len = this.readI32()
        if (len < 0) throw new Error('Negative LongArray length')
        const arr = new BigInt64Array(len)
        for (let i = 0; i < len; i++) arr[i] = this.readI64()
        return { type: TAG.LongArray, value: arr }
      }
      default:
        throw new Error('Unsupported NBT tag type: ' + String(type))
    }
  }
}

class NbtWriter {
  private chunks: Buffer[] = []

  writeU8(v: number): void {
    const b = Buffer.allocUnsafe(1)
    b.writeUInt8(v, 0)
    this.chunks.push(b)
  }

  writeI8(v: number): void {
    const b = Buffer.allocUnsafe(1)
    b.writeInt8(v, 0)
    this.chunks.push(b)
  }

  writeU16(v: number): void {
    const b = Buffer.allocUnsafe(2)
    b.writeUInt16BE(v, 0)
    this.chunks.push(b)
  }

  writeI16(v: number): void {
    const b = Buffer.allocUnsafe(2)
    b.writeInt16BE(v, 0)
    this.chunks.push(b)
  }

  writeI32(v: number): void {
    const b = Buffer.allocUnsafe(4)
    b.writeInt32BE(v, 0)
    this.chunks.push(b)
  }

  writeI64(v: bigint): void {
    const b = Buffer.allocUnsafe(8)
    b.writeBigInt64BE(v, 0)
    this.chunks.push(b)
  }

  writeF32(v: number): void {
    const b = Buffer.allocUnsafe(4)
    b.writeFloatBE(v, 0)
    this.chunks.push(b)
  }

  writeF64(v: number): void {
    const b = Buffer.allocUnsafe(8)
    b.writeDoubleBE(v, 0)
    this.chunks.push(b)
  }

  writeString(s: string): void {
    const data = Buffer.from(s, 'utf8')
    this.writeU16(data.length)
    this.chunks.push(data)
  }

  writePayload(val: NbtValue): void {
    switch (val.type) {
      case TAG.Byte:
        this.writeI8(val.value)
        break
      case TAG.Short:
        this.writeI16(val.value)
        break
      case TAG.Int:
        this.writeI32(val.value)
        break
      case TAG.Long:
        this.writeI64(val.value)
        break
      case TAG.Float:
        this.writeF32(val.value)
        break
      case TAG.Double:
        this.writeF64(val.value)
        break
      case TAG.ByteArray:
        this.writeI32(val.value.length)
        this.chunks.push(val.value)
        break
      case TAG.String:
        this.writeString(val.value)
        break
      case TAG.List:
        this.writeU8(val.value.length === 0 ? TAG.End : val.itemType)
        this.writeI32(val.value.length)
        for (const item of val.value) {
          this.writePayload(item)
        }
        break
      case TAG.Compound:
        for (const [k, v] of Object.entries(val.value)) {
          this.writeU8(v.type)
          this.writeString(k)
          this.writePayload(v)
        }
        this.writeU8(TAG.End)
        break
      case TAG.IntArray:
        this.writeI32(val.value.length)
        for (let i = 0; i < val.value.length; i++) this.writeI32(val.value[i])
        break
      case TAG.LongArray:
        this.writeI32(val.value.length)
        for (let i = 0; i < val.value.length; i++) this.writeI64(val.value[i])
        break
    }
  }

  toBuffer(): Buffer {
    return Buffer.concat(this.chunks)
  }
}

export function parseNbt(buf: Buffer): { name: string; value: NbtCompound } {
  const reader = new NbtReader(buf)
  const rootType = reader.readU8() as NbtTagType
  if (rootType !== TAG.Compound) {
    throw new Error('Root NBT tag must be Compound (10), got ' + rootType)
  }
  const name = reader.readString()
  const payload = reader.readPayload(TAG.Compound)
  if (payload.type !== TAG.Compound) throw new Error('Invalid root payload')
  return { name, value: payload.value }
}

export function writeNbt(rootName: string, root: NbtCompound): Buffer {
  const writer = new NbtWriter()
  writer.writeU8(TAG.Compound)
  writer.writeString(rootName)
  writer.writePayload({ type: TAG.Compound, value: root })
  return writer.toBuffer()
}

function normalizeServerIp(ip: string): string {
  return ip.trim().toLowerCase().replace(/:25565$/, '')
}

export interface ServerEntryInput {
  name: string
  ip: string
  acceptTextures?: number
}

export function readServersList(serversDatPath: string): NbtCompound[] {
  if (!fs.existsSync(serversDatPath)) return []
  try {
    const raw = fs.readFileSync(serversDatPath)
    if (raw.length < 3) return []
    const parsed = parseNbt(raw)
    const listTag = parsed.value.servers
    if (!listTag || listTag.type !== TAG.List) return []
    return listTag.value
      .filter((item): item is { type: typeof TAG.Compound; value: NbtCompound } => item.type === TAG.Compound)
      .map((item) => item.value)
  } catch {
    return []
  }
}

export function ensureServerTop(instanceDir: string, entry: ServerEntryInput): void {
  fs.mkdirSync(instanceDir, { recursive: true })
  const filePath = path.join(instanceDir, 'servers.dat')
  const targetNorm = normalizeServerIp(entry.ip)

  let root: NbtCompound = {}
  let existing: NbtCompound[] = []

  if (fs.existsSync(filePath)) {
    try {
      const raw = fs.readFileSync(filePath)
      if (raw.length >= 3) {
        const parsed = parseNbt(raw)
        root = { ...parsed.value }
        const listTag = parsed.value.servers
        if (listTag && listTag.type === TAG.List) {
          existing = listTag.value
            .filter((item): item is { type: typeof TAG.Compound; value: NbtCompound } => item.type === TAG.Compound)
            .map((item) => item.value)
        }
      }
    } catch {
      root = {}
      existing = []
    }
  }

  let preservedIcon: NbtValue | undefined
  const rest: NbtCompound[] = []

  for (const srv of existing) {
    const ipTag = srv.ip
    const ipStr = ipTag && ipTag.type === TAG.String ? ipTag.value : ''
    if (normalizeServerIp(ipStr) === targetNorm) {
      if (!preservedIcon && srv.icon && srv.icon.type === TAG.String) {
        preservedIcon = srv.icon
      }
      continue
    }
    rest.push(srv)
  }

  const topEntry: NbtCompound = {
    name: { type: TAG.String, value: entry.name },
    ip: { type: TAG.String, value: entry.ip },
    acceptTextures: { type: TAG.Byte, value: entry.acceptTextures ?? 1 },
  }
  if (preservedIcon) {
    topEntry.icon = preservedIcon
  }

  const finalList: NbtValue[] = [topEntry, ...rest].map((c) => ({
    type: TAG.Compound,
    value: c,
  }))

  root.servers = {
    type: TAG.List,
    itemType: TAG.Compound,
    value: finalList,
  }

  const buf = writeNbt('', root)
  const tmpPath = filePath + '.tmp-' + process.pid + '-' + Date.now()
  fs.writeFileSync(tmpPath, buf)
  fs.renameSync(tmpPath, filePath)
}
