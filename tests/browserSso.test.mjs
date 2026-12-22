import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import browserSsoMod from '../dist-electron/main/browserSso.js'

const { BrowserSsoFlow, writeLauncherAuthFile } = browserSsoMod

test('BrowserSsoFlow catches loopback callback, validates state, and exchanges code', async () => {
  const flow = new BrowserSsoFlow()
  let openedUrl = ''
  const result = await flow.start({
    siteUrl: 'https://maybe-land.ru',
    timeoutMs: 5000,
    openExternal: async (url) => {
      openedUrl = url
      const parsed = new URL(url)
      const port = parsed.searchParams.get('port')
      const state = parsed.searchParams.get('state')
      assert.equal(parsed.pathname, '/auth/client-sso')
      assert.equal(parsed.searchParams.get('client'), 'launcher')
      const cbRes = await fetch('http://127.0.0.1:' + port + '/callback?code=one-time-code-123&state=' + state)
      assert.equal(cbRes.status, 200)
    },
    exchangeCode: async (code) => {
      assert.equal(code, 'one-time-code-123')
      return { ok: true, token: 'sess-tok-999', user: { nickname: 'meanwhile', role: 'player', approved: true } }
    },
  })
  assert.ok(openedUrl.startsWith('https://maybe-land.ru/auth/client-sso?client=launcher'))
  assert.equal(result.ok, true)
  if (result.ok) {
    assert.equal(result.token, 'sess-tok-999')
    assert.equal(result.user.nickname, 'meanwhile')
  }
})

test('writeLauncherAuthFile writes 0600 auth file for mod and cleans up on null', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ml-auth-handoff-'))
  try {
    const file = writeLauncherAuthFile(tmp, {
      token: 'tok-abc-123',
      nickname: 'meanwhile',
      siteUrl: 'https://maybe-land.ru/',
    })
    assert.equal(file, path.join(tmp, 'config', 'maybeland-launcher-auth.json'))
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'))
    assert.equal(raw.token, 'tok-abc-123')
    assert.equal(raw.nickname, 'meanwhile')
    assert.equal(raw.siteUrl, 'https://maybe-land.ru')
    if (process.platform !== 'win32') assert.equal(fs.statSync(file).mode & 0o777, 0o600)

    writeLauncherAuthFile(tmp, null)
    assert.equal(fs.existsSync(file), false)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
