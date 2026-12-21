import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import AdmZip from 'adm-zip'
import archives from '../dist-electron/main/archives.js'
import auth from '../dist-electron/main/auth.js'
import instances from '../dist-electron/main/instances.js'
import storeMod from '../dist-electron/main/store.js'

const { detectSingleRootPrefix, extractRar, extractZip, safeJoinDest, sha256File } = archives
const { createOfflineProfile } = auth
const { listInstanceMods, toggleInstanceMod } = instances
const { LauncherStore } = storeMod

test('createOfflineProfile generates deterministic OfflinePlayer UUID', () => {
  const a = createOfflineProfile('TestPlayer')
  const b = createOfflineProfile('TestPlayer')
  const c = createOfflineProfile('OtherPlayer')
  assert.equal(a.name, 'TestPlayer')
  assert.equal(a.id, b.id)
  assert.notEqual(a.id, c.id)
  assert.match(a.id, /^[0-9a-f-]{32,36}$/i)
})

test('detectSingleRootPrefix strips wrapper folder but preserves Minecraft root dirs', () => {
  assert.equal(
    detectSingleRootPrefix(['mods/sodium.jar', 'shaderpacks/comp.zip']),
    ''
  )
  assert.equal(
    detectSingleRootPrefix(['mods/sodium.jar', 'mods/lithium.jar']),
    ''
  )
  assert.equal(
    detectSingleRootPrefix(['MaybeLandPack/mods/sodium.jar', 'MaybeLandPack/config/voice.toml']),
    'MaybeLandPack/'
  )
})

test('safeJoinDest blocks path traversal', () => {
  const base = '/tmp/ml-safe-test'
  assert.equal(safeJoinDest(base, '../etc/passwd'), null)
  assert.equal(safeJoinDest(base, 'mods/../../evil.jar'), null)
  assert.equal(safeJoinDest(base, 'mods/sodium.jar'), path.resolve(base, 'mods/sodium.jar'))
})

test('extractZip flattens single wrapper folder and sha256File computes digest', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ml-zip-test-'))
  try {
    const zipPath = path.join(tmp, 'pack.zip')
    const outDir = path.join(tmp, 'inst')
    const zip = new AdmZip()
    zip.addFile('WrapperPack/mods/sodium.jar', Buffer.from('jar-bytes'))
    zip.addFile('WrapperPack/config/test.json', Buffer.from('{"ok":true}'))
    zip.writeZip(zipPath)

    const count = await extractZip(zipPath, outDir)
    assert.equal(count, 2)
    assert.equal(fs.readFileSync(path.join(outDir, 'mods', 'sodium.jar'), 'utf8'), 'jar-bytes')
    assert.equal(fs.readFileSync(path.join(outDir, 'config', 'test.json'), 'utf8'), '{"ok":true}')

    const digest = await sha256File(zipPath)
    assert.match(digest, /^[0-9a-f]{64}$/)

    const mods1 = listInstanceMods(outDir)
    assert.equal(mods1.length, 1)
    assert.equal(mods1[0].enabled, true)

    const mods2 = toggleInstanceMod(outDir, 'sodium.jar')
    assert.equal(mods2[0].fileName, 'sodium.jar.disabled')
    assert.equal(mods2[0].enabled, false)

    const mods3 = toggleInstanceMod(outDir, 'sodium.jar.disabled')
    assert.equal(mods3[0].fileName, 'sodium.jar')
    assert.equal(mods3[0].enabled, true)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('extractRar extracts real MaybeLand default.rar via WASM when present', async () => {
  const sampleRar = process.env.SAMPLE_RAR || ''
  if (!fs.existsSync(sampleRar)) return
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ml-rar-test-'))
  try {
    const count = await extractRar(sampleRar, tmp)
    assert.ok(count >= 5)
    const mods = listInstanceMods(tmp)
    assert.ok(mods.some((m) => m.fileName.includes('sodium')))
    assert.ok(mods.some((m) => m.fileName.includes('fabric-api')))
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('LauncherStore persists settings, cache, and installed packs', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ml-store-test-'))
  try {
    const store = new LauncherStore(tmp)
    store.saveSettings({ theme: 'light', offlineNickname: 'Tester' })
    assert.equal(store.getSettings().theme, 'light')
    assert.equal(store.getSettings().offlineNickname, 'Tester')

    store.setInstalledPack({
      packId: 'p1',
      title: 'Стандартная',
      mcVersion: '26.4',
      loader: 'fabric',
      sha256: 'abc123',
      installedAt: Date.now(),
    })
    assert.equal(store.getInstalled().p1.sha256, 'abc123')
    store.removeInstalledPack('p1')
    assert.equal(store.getInstalled().p1, undefined)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

import { ensureServerTop, parseNbt, readServersList, TAG, writeNbt } from '../dist-electron/main/serversDat.js'

test('servers.dat: creates from scratch with MaybeLand at index 0', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ml-srv-new-'))
  try {
    ensureServerTop(dir, { name: 'MaybeLand', ip: 'maybe-land.ru', acceptTextures: 1 })
    const datPath = path.join(dir, 'servers.dat')
    assert.ok(fs.existsSync(datPath))
    const servers = readServersList(datPath)
    assert.equal(servers.length, 1)
    assert.equal(servers[0].name.value, 'MaybeLand')
    assert.equal(servers[0].ip.value, 'maybe-land.ru')
    assert.equal(servers[0].acceptTextures.value, 1)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('servers.dat: prepends MaybeLand above existing servers without losing fields', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ml-srv-add-'))
  try {
    const datPath = path.join(dir, 'servers.dat')
    const initial = writeNbt('', {
      servers: {
        type: TAG.List,
        itemType: TAG.Compound,
        value: [
          {
            type: TAG.Compound,
            value: {
              name: { type: TAG.String, value: 'Hypixel' },
              ip: { type: TAG.String, value: 'mc.hypixel.net' },
              icon: { type: TAG.String, value: 'base64icon==' },
              acceptTextures: { type: TAG.Byte, value: 0 },
              hidden: { type: TAG.Byte, value: 0 },
            },
          },
          {
            type: TAG.Compound,
            value: {
              name: { type: TAG.String, value: 'Local' },
              ip: { type: TAG.String, value: '127.0.0.1:25565' },
            },
          },
        ],
      },
    })
    fs.writeFileSync(datPath, initial)

    ensureServerTop(dir, { name: 'MaybeLand', ip: 'maybe-land.ru', acceptTextures: 1 })
    const servers = readServersList(datPath)
    assert.equal(servers.length, 3)
    assert.equal(servers[0].name.value, 'MaybeLand')
    assert.equal(servers[0].ip.value, 'maybe-land.ru')
    assert.equal(servers[1].name.value, 'Hypixel')
    assert.equal(servers[1].icon.value, 'base64icon==')
    assert.equal(servers[1].acceptTextures.value, 0)
    assert.equal(servers[2].name.value, 'Local')
    assert.equal(servers[2].ip.value, '127.0.0.1:25565')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('servers.dat: promotes existing maybe-land.ru to index 0 without duplicates', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ml-srv-promote-'))
  try {
    const datPath = path.join(dir, 'servers.dat')
    const initial = writeNbt('', {
      servers: {
        type: TAG.List,
        itemType: TAG.Compound,
        value: [
          {
            type: TAG.Compound,
            value: {
              name: { type: TAG.String, value: 'First Server' },
              ip: { type: TAG.String, value: 'play.example.com' },
            },
          },
          {
            type: TAG.Compound,
            value: {
              name: { type: TAG.String, value: 'Old MaybeLand' },
              ip: { type: TAG.String, value: 'MAYBE-LAND.RU:25565' },
              icon: { type: TAG.String, value: 'savedIconData' },
            },
          },
          {
            type: TAG.Compound,
            value: {
              name: { type: TAG.String, value: 'Third Server' },
              ip: { type: TAG.String, value: 'third.example.org' },
            },
          },
        ],
      },
    })
    fs.writeFileSync(datPath, initial)

    ensureServerTop(dir, { name: 'MaybeLand', ip: 'maybe-land.ru', acceptTextures: 1 })
    const parsed = parseNbt(fs.readFileSync(datPath))
    assert.equal(parsed.name, '')
    const servers = readServersList(datPath)
    assert.equal(servers.length, 3)
    assert.equal(servers[0].name.value, 'MaybeLand')
    assert.equal(servers[0].ip.value, 'maybe-land.ru')
    assert.equal(servers[0].icon.value, 'savedIconData')
    assert.equal(servers[1].name.value, 'First Server')
    assert.equal(servers[2].name.value, 'Third Server')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

import { resolveInternalNavigationRoute, resolveOfflineNickname } from '../dist-electron/main/auth.js'

test('resolveOfflineNickname: locks to siteUser nickname when logged in', () => {
  assert.equal(resolveOfflineNickname('OtherPlayer', 'RealUser'), 'RealUser')
  assert.equal(resolveOfflineNickname('', 'RealUser'), 'RealUser')
  assert.equal(resolveOfflineNickname('CustomNick', null), 'CustomNick')
  assert.equal(resolveOfflineNickname('CustomNick', ''), 'CustomNick')
  assert.equal(resolveOfflineNickname('   ', null), 'Player')
})

test('resolveInternalNavigationRoute: routes map.maybe-land.ru to /map?target=...', () => {
  const url = 'https://map.maybe-land.ru/#world:120:80:-45:80:0:0:0:0:perspective'
  assert.equal(
    resolveInternalNavigationRoute(url),
    '/map?target=' + encodeURIComponent(url)
  )
  assert.equal(
    resolveInternalNavigationRoute('https://maybe-land.ru/places/42?tab=info#top'),
    '/places/42?tab=info#top'
  )
  assert.equal(resolveInternalNavigationRoute('https://maybe-land.ru/uploads/test.zip'), null)
  assert.equal(resolveInternalNavigationRoute('https://example.com/foo'), null)
})

test('diagnostics: redactSensitive strips Bearer tokens, accessToken, and session cookies', async () => {
  const { redactSensitive } = await import('../dist-electron/main/diagnostics.js')
  const raw = 'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.secret --accessToken abc123 ml_session=topsecret; path=/'
  const out = redactSensitive(raw)
  assert.ok(!out.includes('eyJhbGciOiJIUzI1NiJ9.secret'))
  assert.ok(!out.includes('abc123'))
  assert.ok(!out.includes('topsecret'))
  assert.ok(out.includes('[REDACTED]'))
})

test('diagnostics: humanizeLauncherError translates network, disk, busy, and auth errors to Russian', async () => {
  const { humanizeLauncherError } = await import('../dist-electron/main/diagnostics.js')
  assert.match(humanizeLauncherError(new Error('getaddrinfo ENOTFOUND maybe-land.ru')), /Нет соединения/i)
  assert.match(humanizeLauncherError(new Error('ENOSPC: no space left on device')), /места на диске/i)
  assert.match(humanizeLauncherError(new Error('EBUSY: resource busy or locked')), /занят другим процессом/i)
  assert.match(humanizeLauncherError(new Error('HTTP 401 Unauthorized')), /Сессия авторизации истекла/i)
})

test('diagnostics: diagnoseCrash detects OOM, Java version, and mod conflicts', async () => {
  const { diagnoseCrash } = await import('../dist-electron/main/diagnostics.js')
  assert.match(diagnoseCrash(1, ['java.lang.OutOfMemoryError: Java heap space']), /оперативной памяти/i)
  assert.match(diagnoseCrash(1, ['UnsupportedClassVersionError: compiled by a more recent version']), /Java/i)
  assert.match(diagnoseCrash(1, ['net.fabricmc.loader.impl.discovery.ModResolutionException']), /Конфликт модов/i)
})
