import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import AdmZip from 'adm-zip'
import { createExtractorFromData } from 'node-unrar-js'
import type { ArchiveType } from '../shared/types'

const MC_ROOT_DIRS = new Set([
  'mods',
  'shaderpacks',
  'resourcepacks',
  'config',
  'defaultconfigs',
  'saves',
  'datapacks',
  'kubejs',
  'schematics',
  'screenshots',
  'logs',
  'scripts',
  'overrides',
])

export async function sha256File(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256')
    const stream = fs.createReadStream(filePath)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('error', reject)
    stream.on('end', () => resolve(hash.digest('hex')))
  })
}

export function normalizeArchiveEntryPath(rawPath: string): string {
  return rawPath.replace(/\\/g, '/').replace(/^\/+/, '').replace(/^\.\//, '')
}

/**
 * If all archive files sit inside a single non-Minecraft top folder (e.g. "MyPack/mods/..."),
 * return that prefix so extraction lands directly in the instance root.
 */
export function detectSingleRootPrefix(entries: string[]): string {
  const normalized = entries
    .map(normalizeArchiveEntryPath)
    .filter((p) => p && !p.startsWith('__MACOSX/') && !p.endsWith('/.DS_Store'))
  if (!normalized.length) return ''

  const topSegments = new Set<string>()
  for (const p of normalized) {
    const parts = p.split('/').filter(Boolean)
    if (parts.length < 2) return ''
    topSegments.add(parts[0])
  }
  if (topSegments.size !== 1) return ''
  const [only] = [...topSegments]
  if (MC_ROOT_DIRS.has(only.toLowerCase())) return ''
  return only + '/'
}

export function safeJoinDest(destDir: string, relPath: string): string | null {
  const clean = normalizeArchiveEntryPath(relPath)
  if (!clean || clean.includes('\0')) return null
  const root = path.resolve(destDir)
  const target = path.resolve(root, clean)
  if (target !== root && !target.startsWith(root + path.sep)) return null
  return target
}

function loadUnrarWasm(): ArrayBuffer | undefined {
  const candidates = [
    path.join(path.dirname(require.resolve('node-unrar-js')), 'unrar.wasm'),
    path.join(path.dirname(require.resolve('node-unrar-js')), 'js', 'unrar.wasm'),
  ]
  for (const c of candidates) {
    const unpacked = c.replace('app.asar', 'app.asar.unpacked')
    for (const p of [unpacked, c]) {
      if (fs.existsSync(p)) {
        const buf = fs.readFileSync(p)
        return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
      }
    }
  }
  return undefined
}

export async function extractRar(
  archivePath: string,
  destDir: string,
  onProgress?: (msg: string, percent?: number) => void
): Promise<number> {
  const data = fs.readFileSync(archivePath)
  const wasmBinary = loadUnrarWasm()
  const extractor = await createExtractorFromData({
    data: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    wasmBinary,
  })
  const list = extractor.getFileList()
  const headers = [...list.fileHeaders].filter((h) => !h.flags.directory)
  const prefix = detectSingleRootPrefix(headers.map((h) => h.name))

  const extracted = extractor.extract()
  let count = 0
  const total = Math.max(1, headers.length)

  for (const file of extracted.files) {
    if (file.fileHeader.flags.directory || !file.extraction) continue
    let rel = normalizeArchiveEntryPath(file.fileHeader.name)
    if (prefix && rel.startsWith(prefix)) rel = rel.slice(prefix.length)
    const outPath = safeJoinDest(destDir, rel)
    if (!outPath) continue
    fs.mkdirSync(path.dirname(outPath), { recursive: true })
    fs.writeFileSync(outPath, Buffer.from(file.extraction))
    count++
    onProgress?.('Распаковка: ' + path.basename(outPath), Math.round((count / total) * 100))
  }
  return count
}

export async function extractZip(
  archivePath: string,
  destDir: string,
  onProgress?: (msg: string, percent?: number) => void
): Promise<number> {
  const zip = new AdmZip(archivePath)
  const entries = zip.getEntries().filter((e) => !e.isDirectory)
  const prefix = detectSingleRootPrefix(entries.map((e) => e.entryName))
  let count = 0
  const total = Math.max(1, entries.length)

  for (const entry of entries) {
    let rel = normalizeArchiveEntryPath(entry.entryName)
    if (rel.startsWith('__MACOSX/')) continue
    if (prefix && rel.startsWith(prefix)) rel = rel.slice(prefix.length)
    const outPath = safeJoinDest(destDir, rel)
    if (!outPath) continue
    fs.mkdirSync(path.dirname(outPath), { recursive: true })
    fs.writeFileSync(outPath, entry.getData())
    count++
    onProgress?.('Распаковка: ' + path.basename(outPath), Math.round((count / total) * 100))
  }
  return count
}

interface ModrinthIndex {
  files?: {
    path: string
    downloads?: string[]
    env?: { client?: string; server?: string }
    hashes?: { sha1?: string; sha512?: string }
  }[]
}

export async function extractMrpack(
  archivePath: string,
  destDir: string,
  onProgress?: (msg: string, percent?: number) => void
): Promise<number> {
  const zip = new AdmZip(archivePath)
  const indexEntry = zip.getEntry('modrinth.index.json')
  if (!indexEntry) throw new Error('В .mrpack отсутствует modrinth.index.json')

  const index = JSON.parse(indexEntry.getData().toString('utf8')) as ModrinthIndex
  const files = (index.files || []).filter((f) => f.env?.client !== 'unsupported' && f.downloads?.length)
  let count = 0
  const total = Math.max(1, files.length)

  for (const f of files) {
    const outPath = safeJoinDest(destDir, f.path)
    if (!outPath) continue
    fs.mkdirSync(path.dirname(outPath), { recursive: true })
    let ok = false
    for (const url of f.downloads || []) {
      try {
        const res = await fetch(url)
        if (!res.ok) continue
        const buf = Buffer.from(await res.arrayBuffer())
        fs.writeFileSync(outPath, buf)
        ok = true
        break
      } catch {
        // try next mirror
      }
    }
    if (!ok) throw new Error('Не удалось скачать файл модпака: ' + f.path)
    count++
    onProgress?.('Загрузка модов: ' + count + '/' + total, Math.round((count / total) * 85))
  }

  // Extract overrides/ and client-overrides/
  for (const entry of zip.getEntries()) {
    if (entry.isDirectory) continue
    const rel = normalizeArchiveEntryPath(entry.entryName)
    let stripped = ''
    if (rel.startsWith('overrides/')) stripped = rel.slice('overrides/'.length)
    else if (rel.startsWith('client-overrides/')) stripped = rel.slice('client-overrides/'.length)
    else continue
    const outPath = safeJoinDest(destDir, stripped)
    if (!outPath) continue
    fs.mkdirSync(path.dirname(outPath), { recursive: true })
    fs.writeFileSync(outPath, entry.getData())
    count++
  }

  onProgress?.('Сборка .mrpack распакована', 100)
  return count
}

export async function extractPackArchive(
  archivePath: string,
  archiveType: ArchiveType,
  destDir: string,
  onProgress?: (msg: string, percent?: number) => void
): Promise<number> {
  fs.mkdirSync(destDir, { recursive: true })
  if (archiveType === 'rar') return extractRar(archivePath, destDir, onProgress)
  if (archiveType === 'mrpack') return extractMrpack(archivePath, destDir, onProgress)
  return extractZip(archivePath, destDir, onProgress)
}
