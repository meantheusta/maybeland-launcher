import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import AdmZip from 'adm-zip'
import { getPotentialJavaLocations, parseJavaVersion } from '@xmcl/installer'

const execFileAsync = promisify(execFile)

export interface DetectedJava {
  path: string
  major: number
  version: string
}

export async function inspectJava(javaBin: string): Promise<DetectedJava | null> {
  if (!javaBin || !fs.existsSync(javaBin)) return null
  try {
    const { stdout, stderr } = await execFileAsync(javaBin, ['-version'], { timeout: 6000 })
    const output = (stderr || '') + '\n' + (stdout || '')
    const parsed = parseJavaVersion(output)
    if (parsed) {
      return { path: javaBin, major: parsed.majorVersion, version: parsed.version }
    }
    const m = output.match(/version "(\d+)(?:\.(\d+))?/)
    if (m) {
      const major = m[1] === '1' && m[2] ? Number(m[2]) : Number(m[1])
      return { path: javaBin, major, version: m[0] }
    }
  } catch {
    return null
  }
  return null
}

function findRuntimeJavaBin(runtimeDir: string, requiredMajor: number): string | null {
  const dir = path.join(runtimeDir, 'jre-' + requiredMajor)
  if (!fs.existsSync(dir)) return null
  const binName = process.platform === 'win32' ? 'javaw.exe' : 'java'
  const stack = [dir]
  while (stack.length) {
    const cur = stack.pop()!
    for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
      const full = path.join(cur, entry.name)
      if (entry.isDirectory()) {
        stack.push(full)
      } else if (entry.name === binName && path.basename(cur) === 'bin') {
        return full
      }
    }
  }
  return null
}

export async function findBestJava(
  runtimeDir: string,
  requiredMajor: number,
  customPath?: string
): Promise<DetectedJava | null> {
  const candidates: string[] = []
  if (customPath) candidates.push(customPath)

  const bundled = findRuntimeJavaBin(runtimeDir, requiredMajor)
  if (bundled) candidates.push(bundled)

  const javaHome = process.env.JAVA_HOME
  if (javaHome) {
    candidates.push(path.join(javaHome, 'bin', process.platform === 'win32' ? 'javaw.exe' : 'java'))
  }

  try {
    const potential = await getPotentialJavaLocations()
    for (const loc of potential) {
      if (loc && !candidates.includes(loc)) candidates.push(loc)
    }
  } catch {
    // ignore
  }

  for (const fallback of ['/usr/bin/java', '/usr/local/bin/java']) {
    if (!candidates.includes(fallback)) candidates.push(fallback)
  }

  let best: DetectedJava | null = null
  for (const candidate of candidates) {
    const info = await inspectJava(candidate)
    if (!info) continue
    if (info.major >= requiredMajor) return info
    if (!best || info.major > best.major) best = info
  }
  return best
}

function adoptiumPlatform(): { osName: string; arch: string; ext: 'zip' | 'tar.gz' } {
  const osName =
    process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux'
  const rawArch = os.arch()
  const arch = rawArch === 'arm64' ? 'aarch64' : rawArch === 'ia32' ? 'x32' : 'x64'
  return { osName, arch, ext: process.platform === 'win32' ? 'zip' : 'tar.gz' }
}

export async function ensureJava(
  runtimeDir: string,
  requiredMajor: number,
  customPath: string | undefined,
  onProgress?: (msg: string, percent?: number) => void
): Promise<DetectedJava> {
  const existing = await findBestJava(runtimeDir, requiredMajor, customPath)
  if (existing && existing.major >= requiredMajor) {
    return existing
  }

  const { osName, arch, ext } = adoptiumPlatform()
  const url =
    'https://api.adoptium.net/v3/binary/latest/' +
    requiredMajor +
    '/ga/' +
    osName +
    '/' +
    arch +
    '/jre/hotspot/normal/eclipse'

  onProgress?.('Скачивание Java ' + requiredMajor + ' (Temurin JRE)...', 0)
  const targetDir = path.join(runtimeDir, 'jre-' + requiredMajor)
  fs.mkdirSync(targetDir, { recursive: true })
  const archivePath = path.join(runtimeDir, 'temurin-' + requiredMajor + '.' + ext)

  const res = await fetch(url, { redirect: 'follow' })
  if (!res.ok || !res.body) {
    throw new Error('Не удалось скачать Java ' + requiredMajor + ' (HTTP ' + res.status + ')')
  }
  const total = Number(res.headers.get('content-length') || 0)
  const out = fs.createWriteStream(archivePath)
  const reader = res.body.getReader()
  let received = 0

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (value) {
        out.write(Buffer.from(value))
        received += value.byteLength
        if (total > 0) {
          onProgress?.('Скачивание Java ' + requiredMajor + '...', Math.round((received / total) * 80))
        }
      }
    }
  } finally {
    await new Promise<void>((resolve) => out.end(resolve))
  }

  onProgress?.('Распаковка Java ' + requiredMajor + '...', 85)
  if (ext === 'zip') {
    const zip = new AdmZip(archivePath)
    zip.extractAllTo(targetDir, true)
  } else {
    await execFileAsync('tar', ['-xzf', archivePath, '-C', targetDir], { timeout: 120_000 })
  }
  fs.rmSync(archivePath, { force: true })

  const bin = findRuntimeJavaBin(runtimeDir, requiredMajor)
  if (!bin) throw new Error('Java ' + requiredMajor + ' распакована, но бинарник не найден')
  if (process.platform !== 'win32') {
    try {
      fs.chmodSync(bin, 0o755)
    } catch {
      // ignore
    }
  }
  const info = await inspectJava(bin)
  onProgress?.('Java ' + requiredMajor + ' готова', 100)
  return info || { path: bin, major: requiredMajor, version: String(requiredMajor) }
}
