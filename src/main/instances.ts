import fs from 'node:fs'
import path from 'node:path'
import type {
  InstalledPackMeta,
  LoaderType,
  ModItem,
  ProgressEvent,
  SitePack,
} from '../shared/types'
import { extractPackArchive, sha256File } from './archives'
import { ensureServerTop } from './serversDat'
import type { LauncherStore } from './store'

export const BUILTIN_VANILLA_ID = 'vanilla-26.4'
export const BUILTIN_FABRIC_ID = 'fabric-26.4'

export function isBuiltinPack(packId: string): boolean {
  return packId === BUILTIN_VANILLA_ID || packId === BUILTIN_FABRIC_ID
}

export function packLoaderFor(packId: string, sitePack?: SitePack): LoaderType {
  if (packId === BUILTIN_VANILLA_ID) return 'vanilla'
  if (packId === BUILTIN_FABRIC_ID) return 'fabric'
  const raw = (sitePack?.files?.[0]?.loader || 'fabric').toLowerCase()
  if (raw === 'neoforge') return 'neoforge'
  if (raw === 'vanilla') return 'vanilla'
  return 'fabric'
}

export function resolveAbsoluteUrl(siteUrl: string, rawUrl: string): string {
  if (/^https?:\/\//i.test(rawUrl)) return rawUrl
  return siteUrl.replace(/\/+$/, '') + (rawUrl.startsWith('/') ? rawUrl : '/' + rawUrl)
}

export async function installSitePack(
  store: LauncherStore,
  siteUrl: string,
  pack: SitePack,
  mcVersion: string,
  onProgress: (ev: ProgressEvent) => void,
  serverAddress = 'maybe-land.ru'
): Promise<InstalledPackMeta> {
  const file = pack.files?.[0]
  if (!file) throw new Error('У сборки нет файла для загрузки')

  const downloadUrl = resolveAbsoluteUrl(siteUrl, file.url)
  const archiveFile = path.join(store.downloadsDir, pack.id + '-' + file.name.replace(/[^a-zA-Z0-9._-]/g, '_'))

  onProgress({
    stage: 'download-pack',
    packId: pack.id,
    message: 'Скачивание ' + file.name + '...',
    percent: 0,
  })

  const res = await fetch(downloadUrl)
  if (!res.ok || !res.body) {
    throw new Error('Не удалось скачать сборку (HTTP ' + res.status + ')')
  }
  const total = Number(res.headers.get('content-length') || file.size || 0)
  const out = fs.createWriteStream(archiveFile)
  const reader = res.body.getReader()
  let received = 0

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (value) {
        out.write(Buffer.from(value))
        received += value.byteLength
        const percent = total > 0 ? Math.min(99, Math.round((received / total) * 100)) : undefined
        onProgress({
          stage: 'download-pack',
          packId: pack.id,
          message: 'Скачивание ' + file.name + '...',
          percent,
          current: received,
          total,
        })
      }
    }
  } finally {
    await new Promise<void>((resolve) => out.end(resolve))
  }

  if (file.sha256) {
    onProgress({
      stage: 'download-pack',
      packId: pack.id,
      message: 'Проверка SHA-256...',
      percent: 100,
    })
    const actual = await sha256File(archiveFile)
    if (actual.toLowerCase() !== file.sha256.toLowerCase()) {
      fs.rmSync(archiveFile, { force: true })
      throw new Error('Контрольная сумма SHA-256 не совпала — повторите загрузку')
    }
  }

  const instanceDir = store.getInstanceDir(pack.id)
  fs.mkdirSync(instanceDir, { recursive: true })

  // Refresh mods/ so outdated jars from a previous version of the pack do not conflict,
  // while keeping user saves/, options.txt, screenshots/, schematics/.
  const modsDir = path.join(instanceDir, 'mods')
  if (fs.existsSync(modsDir)) {
    fs.rmSync(modsDir, { recursive: true, force: true })
  }

  onProgress({
    stage: 'extract-pack',
    packId: pack.id,
    message: 'Распаковка ' + file.name + '...',
    percent: 0,
  })

  await extractPackArchive(archiveFile, file.archiveType || 'zip', instanceDir, (msg, percent) => {
    onProgress({
      stage: 'extract-pack',
      packId: pack.id,
      message: msg,
      percent,
    })
  })

  fs.rmSync(archiveFile, { force: true })
  ensureServerTop(instanceDir, { name: 'MaybeLand', ip: serverAddress, acceptTextures: 1 })

  const meta: InstalledPackMeta = {
    packId: pack.id,
    title: pack.title,
    mcVersion,
    loader: packLoaderFor(pack.id, pack),
    fileId: file.id,
    fileName: file.name,
    sha256: file.sha256 || '',
    installedAt: Date.now(),
  }
  store.setInstalledPack(meta)
  return meta
}

export function listInstanceMods(instanceDir: string): ModItem[] {
  const modsDir = path.join(instanceDir, 'mods')
  if (!fs.existsSync(modsDir)) return []
  const out: ModItem[] = []
  for (const entry of fs.readdirSync(modsDir, { withFileTypes: true })) {
    if (!entry.isFile()) continue
    const lower = entry.name.toLowerCase()
    if (!lower.endsWith('.jar') && !lower.endsWith('.jar.disabled')) continue
    const stat = fs.statSync(path.join(modsDir, entry.name))
    out.push({
      fileName: entry.name,
      enabled: lower.endsWith('.jar'),
      size: stat.size,
    })
  }
  return out.sort((a, b) => a.fileName.localeCompare(b.fileName, 'ru'))
}

export function toggleInstanceMod(instanceDir: string, fileName: string): ModItem[] {
  if (fileName.includes('/') || fileName.includes('\\') || fileName.includes('..')) {
    throw new Error('Недопустимое имя файла мода')
  }
  const modsDir = path.join(instanceDir, 'mods')
  const full = path.join(modsDir, fileName)
  if (!fs.existsSync(full)) throw new Error('Файл мода не найден')

  if (fileName.endsWith('.jar.disabled')) {
    const enabledName = fileName.slice(0, -'.disabled'.length)
    fs.renameSync(full, path.join(modsDir, enabledName))
  } else if (fileName.endsWith('.jar')) {
    fs.renameSync(full, path.join(modsDir, fileName + '.disabled'))
  }
  return listInstanceMods(instanceDir)
}

export function deleteInstance(store: LauncherStore, packId: string): Record<string, InstalledPackMeta> {
  const dir = store.getInstanceDir(packId)
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
  return store.removeInstalledPack(packId)
}
