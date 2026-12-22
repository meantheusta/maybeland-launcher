import type { ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { MinecraftFolder, Version, launch } from '@xmcl/core'
import {
  createDefaultNodeInstallRuntime,
  createFabricInstallWorkflow,
  executeInstallManifest,
  executeInstallWorkflow,
  getLoaderArtifactListFor,
  getVersionList,
  resolveAssetMetadataInstallFiles,
  resolveAssetObjectInstallFiles,
  resolveLibraryInstallFiles,
  resolveMinecraftJarInstallFile,
  resolveMinecraftVersionJsonInstallFile,
} from '@xmcl/installer'
import type { ConsoleLine, LoaderType, ProgressEvent } from '../shared/types'
import { ensureServerTop } from './serversDat'

export interface LaunchGameParams {
  minecraftDir: string
  instanceDir: string
  mcVersion: string
  loader: LoaderType
  javaPath: string
  minMemoryMb: number
  maxMemoryMb: number
  width: number
  height: number
  fullscreen: boolean
  jvmArgs: string
  serverAddress: string
  packId: string
  profile: {
    id: string
    name: string
    accessToken: string
    userType: 'mojang' | 'legacy'
  }
  onProgress: (ev: ProgressEvent) => void
  onConsole: (line: ConsoleLine) => void
  onExit: (code: number | null) => void
}

function findInstalledFabricVersion(mcFolder: MinecraftFolder, mcVersion: string): string | null {
  const versionsDir = path.join(mcFolder.root, 'versions')
  if (!fs.existsSync(versionsDir)) return null
  const prefix = 'fabric-loader-'
  const suffix = '-' + mcVersion
  const matches = fs
    .readdirSync(versionsDir)
    .filter((name) => name.startsWith(prefix) && name.endsWith(suffix))
    .sort()
    .reverse()
  return matches[0] || null
}

export async function ensureMinecraftAndLoader(
  minecraftDir: string,
  mcVersion: string,
  loader: LoaderType,
  packId: string,
  onProgress: (ev: ProgressEvent) => void
): Promise<string> {
  const mcFolder = MinecraftFolder.from(minecraftDir)
  const runtime = createDefaultNodeInstallRuntime()

  // 1. Vanilla Minecraft version JSON + JAR + libraries + assets
  const versionJsonPath = mcFolder.getVersionJson(mcVersion)
  if (!fs.existsSync(versionJsonPath)) {
    onProgress({
      stage: 'install-minecraft',
      packId,
      message: 'Получение списка версий Minecraft...',
      percent: 5,
    })
    const list = await getVersionList()
    const target = list.versions.find((v) => v.id === mcVersion)
    if (!target) {
      throw new Error('Версия Minecraft ' + mcVersion + ' не найдена в манифесте Mojang')
    }
    const jsonFile = resolveMinecraftVersionJsonInstallFile(target, mcFolder)
    await executeInstallManifest({ schemaVersion: 1, tasks: [{ id: 'version-json', type: 'files', files: [jsonFile] }] }, runtime)
  }

  onProgress({
    stage: 'install-minecraft',
    packId,
    message: 'Проверка файлов Minecraft ' + mcVersion + '...',
    percent: 20,
  })
  const resolved = await Version.parse(mcFolder, mcVersion)

  const coreFiles = []
  const jarFile = resolveMinecraftJarInstallFile(resolved)
  if (jarFile && !fs.existsSync(jarFile.path)) coreFiles.push(jarFile)

  const libFiles = resolveLibraryInstallFiles(resolved.libraries, mcFolder).filter(
    (f) => !fs.existsSync(f.path)
  )
  coreFiles.push(...libFiles)

  const assetMetaFiles = resolveAssetMetadataInstallFiles(resolved, mcFolder).filter(
    (f) => !fs.existsSync(f.path)
  )
  coreFiles.push(...assetMetaFiles)

  if (coreFiles.length > 0) {
    onProgress({
      stage: 'install-minecraft',
      packId,
      message: 'Загрузка библиотек и клиента Minecraft ' + mcVersion + ' (' + coreFiles.length + ')...',
      percent: 45,
    })
    await executeInstallManifest({ schemaVersion: 1, tasks: [{ id: 'core-files', type: 'files', files: coreFiles }] }, runtime)
  }

  const assetObjects = (await resolveAssetObjectInstallFiles(resolved, mcFolder)).filter(
    (f) => !fs.existsSync(f.path)
  )
  if (assetObjects.length > 0) {
    onProgress({
      stage: 'install-minecraft',
      packId,
      message: 'Загрузка ассетов Minecraft (' + assetObjects.length + ')...',
      percent: 75,
    })
    await executeInstallManifest({ schemaVersion: 1, tasks: [{ id: 'asset-objects', type: 'files', files: assetObjects }] }, runtime)
  }

  onProgress({
    stage: 'install-minecraft',
    packId,
    message: 'Minecraft ' + mcVersion + ' готов',
    percent: 100,
  })

  if (loader !== 'fabric') {
    return mcVersion
  }

  // 2. Fabric Loader
  let fabricVersionId = findInstalledFabricVersion(mcFolder, mcVersion)
  try {
    onProgress({
      stage: 'install-fabric',
      packId,
      message: 'Проверка Fabric Loader для ' + mcVersion + '...',
      percent: 20,
    })
    const artifacts = await getLoaderArtifactListFor(mcVersion)
    const chosen = artifacts.find((a) => a.loader.stable) || artifacts[0]
    if (chosen) {
      const expectedId = 'fabric-loader-' + chosen.loader.version + '-' + mcVersion
      if (!fs.existsSync(mcFolder.getVersionJson(expectedId))) {
        onProgress({
          stage: 'install-fabric',
          packId,
          message: 'Установка Fabric ' + chosen.loader.version + '...',
          percent: 55,
        })
        const workflow = createFabricInstallWorkflow({
          minecraftVersion: mcVersion,
          version: chosen.loader.version,
          minecraft: mcFolder,
        })
        fabricVersionId = await executeInstallWorkflow(workflow, runtime)
      } else {
        fabricVersionId = expectedId
      }
    }
  } catch (err) {
    if (!fabricVersionId) {
      throw new Error(
        'Не удалось установить Fabric для ' +
          mcVersion +
          ': ' +
          (err instanceof Error ? err.message : String(err))
      )
    }
  }

  if (!fabricVersionId) {
    throw new Error('Fabric Loader для ' + mcVersion + ' не найден')
  }

  const fabricResolved = await Version.parse(mcFolder, fabricVersionId)
  const fabricLibs = resolveLibraryInstallFiles(fabricResolved.libraries, mcFolder).filter(
    (f) => !fs.existsSync(f.path)
  )
  if (fabricLibs.length > 0) {
    onProgress({
      stage: 'install-fabric',
      packId,
      message: 'Загрузка библиотек Fabric (' + fabricLibs.length + ')...',
      percent: 85,
    })
    await executeInstallManifest({ schemaVersion: 1, tasks: [{ id: 'fabric-libs', type: 'files', files: fabricLibs }] }, runtime)
  }

  onProgress({
    stage: 'install-fabric',
    packId,
    message: 'Fabric готов (' + fabricVersionId + ')',
    percent: 100,
  })
  return fabricVersionId
}

export async function launchMinecraftProcess(params: LaunchGameParams): Promise<ChildProcess> {
  fs.mkdirSync(params.instanceDir, { recursive: true })
  ensureServerTop(params.instanceDir, {
    name: 'MaybeLand',
    ip: params.serverAddress || 'maybe-land.ru',
    acceptTextures: 1,
  })
  const versionId = await ensureMinecraftAndLoader(
    params.minecraftDir,
    params.mcVersion,
    params.loader,
    params.packId,
    params.onProgress
  )

  params.onProgress({
    stage: 'launching',
    packId: params.packId,
    message: 'Запуск Minecraft (' + versionId + ')...',
    percent: 100,
  })

  const extraJVMArgs = params.jvmArgs
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean)

  params.onConsole({
    ts: Date.now(),
    stream: 'system',
    text:
      'Запуск ' +
      versionId +
      ' | Игрок: ' +
      params.profile.name +
      ' | ОЗУ: ' +
      params.minMemoryMb +
      '-' +
      params.maxMemoryMb +
      ' МБ',
  })

  const proc = await launch({
    gamePath: params.instanceDir,
    resourcePath: params.minecraftDir,
    javaPath: params.javaPath,
    version: versionId,
    minMemory: params.minMemoryMb,
    maxMemory: params.maxMemoryMb,
    resolution: params.fullscreen
      ? { fullscreen: true }
      : { width: params.width, height: params.height },
    extraJVMArgs: extraJVMArgs.length ? extraJVMArgs : undefined,
    launcherName: 'MaybeLand Launcher',
    launcherBrand: 'MaybeLand',
    gameProfile: {
      id: params.profile.id,
      name: params.profile.name,
    },
    accessToken: params.profile.accessToken,
    userType: params.profile.userType,
  })

  const emitChunk = (stream: 'stdout' | 'stderr', chunk: Buffer | string) => {
    const lines = String(chunk).split(/\r?\n/)
    for (const line of lines) {
      if (!line) continue
      params.onConsole({ ts: Date.now(), stream, text: line })
    }
  }

  proc.stdout?.on('data', (d) => emitChunk('stdout', d))
  proc.stderr?.on('data', (d) => emitChunk('stderr', d))
  proc.on('error', (err) => {
    params.onConsole({ ts: Date.now(), stream: 'stderr', text: 'Ошибка процесса: ' + err.message })
  })
  proc.on('exit', (code) => {
    params.onConsole({
      ts: Date.now(),
      stream: 'system',
      text: 'Процесс Minecraft завершён (код ' + String(code ?? 0) + ')',
    })
    params.onExit(code)
  })

  params.onProgress({
    stage: 'running',
    packId: params.packId,
    message: 'Игра запущена',
    percent: 100,
  })

  return proc
}

export interface LauncherAuthBridgePayload {
  token: string
  nickname: string
  apiBaseUrl: string
  siteUrl?: string
}

export function writeLauncherAuthBridge(
  instanceDir: string,
  payload: LauncherAuthBridgePayload | null
): string | null {
  const configDir = path.join(instanceDir, 'config')
  const authFile = path.join(configDir, 'maybeland-launcher-auth.json')
  if (!payload || !payload.token) {
    try {
      if (fs.existsSync(authFile)) fs.unlinkSync(authFile)
    } catch {}
    return null
  }
  fs.mkdirSync(configDir, { recursive: true })
  const baseUrl = (payload.apiBaseUrl || payload.siteUrl || 'https://maybe-land.ru').replace(/\/+$/, '')
  const tmpFile = authFile + '.tmp-' + process.pid
  const content = JSON.stringify(
    {
      token: payload.token,
      nickname: payload.nickname,
      apiBaseUrl: baseUrl,
      siteUrl: baseUrl,
      issuedAt: Date.now(),
    },
    null,
    2
  )
  fs.writeFileSync(tmpFile, content, { encoding: 'utf8', mode: 0o600 })
  try { fs.chmodSync(tmpFile, 0o600) } catch {}
  fs.renameSync(tmpFile, authFile)
  try { fs.chmodSync(authFile, 0o600) } catch {}
  return authFile
}
