import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { writeLauncherAuthBridge } from '../dist-electron/main/minecraft.js'

test('writeLauncherAuthBridge writes 0600 JSON when logged in and removes stale file on logout', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ml-auth-bridge-'))
  try {
    const written = writeLauncherAuthBridge(tmpDir, {
      token: 'tok_abc_123',
      nickname: 'meanwhile',
      apiBaseUrl: 'https://maybe-land.ru',
    })
    assert.ok(written && fs.existsSync(written))
    const raw = JSON.parse(fs.readFileSync(written, 'utf8'))
    assert.equal(raw.token, 'tok_abc_123')
    assert.equal(raw.nickname, 'meanwhile')
    assert.equal(raw.apiBaseUrl, 'https://maybe-land.ru')
    if (process.platform !== 'win32') {
      const mode = fs.statSync(written).mode & 0o777
      assert.equal(mode, 0o600)
    }

    const cleared = writeLauncherAuthBridge(tmpDir, null)
    assert.equal(cleared, null)
    assert.equal(fs.existsSync(written), false)
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})
