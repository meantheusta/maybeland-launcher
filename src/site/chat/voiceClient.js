let _siteOrigin = "https://maybe-land.ru"
export function setVoiceSiteOrigin(url) {
  try { _siteOrigin = new URL(url).origin } catch {}
}
// Голос из браузера: микрофон → Opus (WebCodecs) → WebSocket сайта → мост → Simple Voice Chat,
// и обратно: кадры игроков группы декодируются и играются каждый своей очередью.
// Один разговор на вкладку; состояние читают через useVoiceSession().
// Настройки (устройства, громкости, порог, Push-to-talk, громкость собеседников) — из voicePrefsStore.
import { useSyncExternalStore } from 'react'
import { createGate, gateStep } from '../lib/voiceGate'
import { keyMatches, userGain } from '../lib/voicePrefs'
import { FRAME, RATE, makeOutput, openMic, voiceSupported } from './voiceMic'
import { playVoiceSound } from './voiceSounds'
import { getVoicePrefs, watchVoicePrefs } from './voicePrefsStore'

export { voiceSupported }

const REASONS = {
  in_game: 'Вы уже в голосе через игру',
  denied: 'В этот канал нельзя',
  password: 'Неверный пароль',
  unknown: 'Канала больше нет',
  removed: 'Канал удалён',
  replaced: 'Голос открыт в другой вкладке',
  disabled: 'Голосовой чат выключен на сервере',
  bridge: 'Связь с сервером прервалась',
  mic: 'Нет доступа к микрофону',
  unsupported: 'Браузер не умеет голос',
}

const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
const uuidOf = (bytes) => {
  const h = hex(bytes)
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

const STORE_KEY = 'ml-voice'
const readStored = () => {
  try {
    const v = JSON.parse(sessionStorage.getItem(STORE_KEY) || 'null')
    return v && typeof v.id === 'string' ? v : null
  } catch {
    return null
  }
}
const writeStored = (v) => {
  try {
    if (v) sessionStorage.setItem(STORE_KEY, JSON.stringify(v))
    else sessionStorage.removeItem(STORE_KEY)
  } catch {
    /* приватный режим */
  }
}
const kept = typeof window !== 'undefined' ? readStored() : null

let state = { status: 'idle', channel: null, error: '', held: '', muted: Boolean(kept?.muted), deaf: Boolean(kept?.deaf), talking: false, speaking: {} }
const listeners = new Set()
function set(patch) {
  state = { ...state, ...patch }
  for (const fn of listeners) fn()
}
const subscribe = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export const getVoiceState = () => state

export const useVoiceSession = () => useSyncExternalStore(subscribe, () => state, () => state)

let session = null
let testing = null // проверка микрофона без канала: { mic, ctx, out, output, gate, local }
let pttDown = false
let pttCapturing = false
let peers = new Map() // ид игрока в голосе → ник в нижнем регистре
let soundFor = ''

/** Счётчики кадров: отправлено, получено, сыграно. Для проверки в браузере. */
export const voiceStats = { sent: 0, received: 0, played: 0 }
if (typeof window !== 'undefined') {
  window.__mlVoiceStats = voiceStats
  window.__mlVoiceDebug = () => ({
    inGain: (session || testing)?.mic?.gain.gain.value,
    out: (session || testing)?.out?.gain.value,
    gains: session ? [...session.senders].map(([id, entry]) => [id, entry.gain.gain.value]) : [],
    peers: [...peers],
    ptt: pttDown,
  })
}

/** Причины, после которых не переподключаемся. */
const FINAL = new Set(['in_game', 'denied', 'password', 'unknown', 'removed', 'replaced', 'disabled', 'mic', 'unsupported'])
let retryTimer = 0

/* ---------------------------------------------------------------------------
   Уровень микрофона для окна настроек и проверка микрофона
   ------------------------------------------------------------------------ */

const IDLE_METER = { active: false, db: -100, open: false, threshold: -45, testing: false, error: '' }
let meter = IDLE_METER
const meterSubs = new Set()
let meterAt = 0

function setMeter(patch) {
  meter = { ...meter, ...patch }
  for (const fn of meterSubs) fn()
}

function feedMeter(g) {
  if (!meterSubs.size) return
  const now = performance.now()
  if (now - meterAt < 40) return
  meterAt = now
  setMeter({ active: true, db: g.db, open: g.open, threshold: g.threshold })
}

export const useMicMeter = () =>
  useSyncExternalStore(
    (fn) => {
      meterSubs.add(fn)
      return () => meterSubs.delete(fn)
    },
    () => meter,
    () => meter,
  )

/** Играет кадр с микрофона обратно в наушники: «услышать себя». */
function playLocal(x, pcm) {
  if (!x.ctx || !x.out || x.ctx.state === 'closed') return
  const buffer = x.ctx.createBuffer(1, pcm.length, RATE)
  buffer.copyToChannel(pcm, 0)
  const node = x.ctx.createBufferSource()
  node.buffer = buffer
  node.connect(x.out)
  const now = x.ctx.currentTime
  if (!x.local || x.local < now + 0.01 || x.local > now + 0.4) x.local = now + 0.06
  node.start(x.local)
  x.local += buffer.duration
}

/** Проверка микрофона: уровень и своё же эхо. В канале слушаем тот же микрофон, вне канала открываем свой. */
export async function startMicTest() {
  if (session && state.status === 'live') {
    setMeter({ testing: true, error: '' })
    return
  }
  stopMicTest()
  const prefs = getVoicePrefs()
  const t = { closed: false, gate: createGate(), local: 0 }
  testing = t
  setMeter({ testing: true, error: '' })
  try {
    t.mic = await openMic(prefs, (frame) => testFrame(t, frame))
  } catch (error) {
    if (testing === t) {
      testing = null
      setMeter({ testing: false, error: error?.mic ? REASONS.mic : REASONS.unsupported })
    }
    return
  }
  if (t.closed) {
    t.mic.close()
    return
  }
  t.ctx = t.mic.ctx
  t.out = t.ctx.createGain()
  t.out.gain.value = prefs.outVolume / 100
  t.output = makeOutput(t.ctx, t.out)
  t.output.setSink(prefs.output)
}

export function stopMicTest() {
  if (testing) {
    testing.closed = true
    testing.mic?.close()
    testing = null
    setMeter(IDLE_METER)
    return
  }
  setMeter({ testing: false, error: '' })
}

function testFrame(t, { pcm, rms }) {
  if (t.closed) return
  const g = gateStep(t.gate, getVoicePrefs(), rms, pttDown)
  feedMeter(g)
  if (g.open) playLocal(t, pcm)
}

/* ---------------------------------------------------------------------------
   Push-to-talk
   ------------------------------------------------------------------------ */

const typingIn = (target) => Boolean(target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)))

function onKey(event, down) {
  if (pttCapturing) return
  const prefs = getVoicePrefs()
  if (prefs.mode !== 'ptt') return
  if (!down) {
    if (event.code === prefs.ptt.code) pttDown = false
    return
  }
  if (!keyMatches(prefs.ptt, event)) return
  // В поле ввода клавиша печатает букву: берём только служебные клавиши и сочетания.
  if (typingIn(event.target) && event.key.length === 1 && !event.ctrlKey && !event.altKey) return
  pttDown = true
}

/** Окно настроек ловит клавишу для Push-to-talk: пока ловит, обычная работа клавиши выключена. */
export function setPttCapture(on) {
  pttCapturing = on
  if (on) pttDown = false
}

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (event) => onKey(event, true), true)
  window.addEventListener('keyup', (event) => onKey(event, false), true)
  window.addEventListener('blur', () => {
    pttDown = false
  })
}

/* ---------------------------------------------------------------------------
   Применение настроек на лету
   ------------------------------------------------------------------------ */

const outGain = () => (state.deaf ? 0 : getVoicePrefs().outVolume / 100)

function gainFor(sender) {
  const nick = peers.get(sender)
  return nick ? userGain(getVoicePrefs(), nick) : 1
}

function refreshGains() {
  if (!session) return
  for (const [sender, entry] of session.senders) if (entry.gain) entry.gain.gain.value = gainFor(sender)
}

/** Участники канала, где мы сидим: по ним громкость собеседника находит нужный поток. */
export function setVoicePeers(map) {
  peers = map
  refreshGains()
}

watchVoicePrefs((prev, next) => {
  for (const x of [session, testing]) {
    if (!x || x.closed || !x.mic) continue
    if (prev.inVolume !== next.inVolume) x.mic.setVolume(next.inVolume / 100)
    if (prev.input !== next.input || prev.noise !== next.noise || prev.echo !== next.echo || prev.agc !== next.agc) x.mic.swap(next).catch(() => {})
  }
  for (const x of [session, testing]) {
    if (!x || x.closed || !x.out) continue
    if (x === session) x.out.gain.value = outGain()
    else x.out.gain.value = next.outVolume / 100
    if (prev.output !== next.output) x.output?.setSink(next.output)
  }
  if (prev.users !== next.users) refreshGains()
  if (prev.mode !== next.mode) pttDown = false
})

/* ---------------------------------------------------------------------------
   Сессия
   ------------------------------------------------------------------------ */

/** После обновления страницы возвращает в канал, где человек был. */
export function resumeVoice() {
  const stored = readStored()
  if (stored && state.status === 'idle') joinVoice({ id: stored.id, name: stored.name || '' })
}

/** Входит в канал (выходя из прежнего). `channel` — { id, name }. */
export async function joinVoice(channel) {
  leaveVoice({ keep: true })
  stopMicTest()
  writeStored({ id: channel.id, name: channel.name, muted: state.muted, deaf: state.deaf })
  if (!voiceSupported()) {
    set({ status: 'error', channel, error: REASONS.unsupported })
    return
  }
  const s = { closed: false, senders: new Map(), ts: 0, sending: false, gate: createGate(), local: 0 }
  session = s
  set({ status: 'connecting', channel, error: '', talking: false, speaking: {} })
  const prefs = getVoicePrefs()
  try {
    s.mic = await openMic(prefs, (frame) => capture(s, frame))
  } catch (error) {
    if (session === s) fail(s, error?.mic ? 'mic' : 'unsupported')
    return
  }
  if (s.closed) return s.mic.close()
  try {
    s.ctx = s.mic.ctx
    s.out = s.ctx.createGain()
    s.out.gain.value = outGain()
    s.output = makeOutput(s.ctx, s.out)
    if (prefs.output) s.output.setSink(prefs.output)
    s.encoder = await makeEncoder(s)
  } catch {
    if (session === s) fail(s, 'unsupported')
    return
  }
  if (s.closed) return teardown(s)

  const originUrl = new URL(_siteOrigin)
  const proto = originUrl.protocol === "https:" ? "wss:" : "ws:"
  const ws = new WebSocket(proto + "//" + originUrl.host + "/api/voice/connect" + `?channel=${encodeURIComponent(channel.id)}&muted=${state.muted ? 1 : 0}&deaf=${state.deaf ? 1 : 0}`)
  ws.binaryType = 'arraybuffer'
  s.ws = ws
  ws.onmessage = (event) => {
    if (typeof event.data === 'string') {
      let msg = null
      try {
        msg = JSON.parse(event.data)
      } catch {
        return
      }
      if (msg.type === 'ready') {
        s.id = msg.id
        set({ status: 'live', error: '' })
        if (soundFor !== channel.id) {
          soundFor = channel.id
          playVoiceSound('selfJoin')
        }
      } else if (msg.type === 'held') {
        // Мут голоса или забранное право говорить: сервер не пропускает звук, микрофон держим выключенным.
        set({ held: String(msg.text || ''), muted: true })
        sendState()
      } else if (msg.type === 'closed' && !s.reason) {
        s.reason = msg.reason
      }
      return
    }
    receive(s, new Uint8Array(event.data))
  }
  ws.onclose = () => {
    if (session !== s) return
    fail(s, s.reason || 'bridge')
  }
}

/** Выход из канала. keep — сразу входим в другой, место в sessionStorage перезапишется. */
export function leaveVoice({ keep = false } = {}) {
  clearTimeout(retryTimer)
  const s = session
  session = null
  if (s) {
    try {
      if (s.ws?.readyState === 1) s.ws.send(JSON.stringify({ type: 'leave' }))
    } catch {
      /* уже закрыт */
    }
    teardown(s)
  }
  if (!keep) {
    if (soundFor && state.status === 'live') playVoiceSound('selfLeave')
    soundFor = ''
    writeStored(null)
  } else soundFor = ''
  set({ status: 'idle', channel: null, error: '', held: '', talking: false, speaking: {} })
  if (!testing) setMeter(IDLE_METER)
}

function sendState() {
  const stored = readStored()
  if (stored) writeStored({ ...stored, muted: state.muted, deaf: state.deaf })
  try {
    if (session?.ws?.readyState === 1) session.ws.send(JSON.stringify({ type: 'state', muted: state.muted, deaf: state.deaf }))
  } catch {
    /* связь оборвалась */
  }
}

/** Микрофон. Включённый микрофон включает и звук, как в Discord. */
export function setMuted(muted) {
  if (!muted && state.held) return
  if (!muted && state.deaf) {
    set({ muted: false, deaf: false, undeafMuted: false })
    if (session?.out) session.out.gain.value = outGain()
  } else set({ muted })
  sendState()
}

/** Наушники: выключают звук и микрофон; обратно — микрофон как был до этого. */
export function setDeaf(deaf) {
  if (deaf) set({ deaf: true, undeafMuted: state.muted, muted: true })
  else set({ deaf: false, muted: Boolean(state.undeafMuted) })
  if (session?.out) session.out.gain.value = outGain()
  sendState()
}

function fail(s, reason) {
  teardown(s)
  session = null
  const channel = state.channel
  // Связь оборвалась (сайт перезапустился, сеть): пробуем снова, пока человек не вышел сам.
  if (!FINAL.has(reason) && channel && readStored()?.id === channel.id) {
    set({ status: 'connecting', error: '', talking: false, speaking: {} })
    clearTimeout(retryTimer)
    retryTimer = setTimeout(() => {
      if (state.status === 'connecting' && state.channel?.id === channel.id && !session) joinVoice(channel)
    }, 3000)
    return
  }
  soundFor = ''
  writeStored(null)
  set({ status: 'error', error: REASONS[reason] || REASONS.bridge, talking: false, speaking: {} })
}

function teardown(s) {
  if (s.closed) return
  s.closed = true
  try {
    s.ws?.close()
  } catch {
    /* уже закрыт */
  }
  for (const sender of s.senders.values()) {
    try {
      sender.decoder.close()
    } catch {
      /* уже закрыт */
    }
  }
  try {
    if (s.encoder?.state !== 'closed') s.encoder?.close()
  } catch {
    /* уже закрыт */
  }
  s.mic?.close()
}

async function makeEncoder(s) {
  const base = { codec: 'opus', sampleRate: RATE, numberOfChannels: 1, bitrate: 32000 }
  const rich = { ...base, opus: { frameDuration: 20000, useinbandfec: true, complexity: 7 } }
  let config = base
  try {
    if ((await AudioEncoder.isConfigSupported(rich)).supported) config = rich
  } catch {
    /* остаёмся на базовой настройке */
  }
  const encoder = new AudioEncoder({
    output: (chunk) => {
      if (s.closed || s.ws?.readyState !== 1 || s.ws.bufferedAmount > 32 * 1024) return
      const bytes = new Uint8Array(chunk.byteLength)
      chunk.copyTo(bytes)
      s.ws.send(bytes)
      voiceStats.sent += 1
    },
    error: () => {},
  })
  encoder.configure(config)
  return encoder
}

function capture(s, { pcm, rms }) {
  if (s.closed) return
  const g = gateStep(s.gate, getVoicePrefs(), rms, pttDown)
  feedMeter(g)
  if (meter.testing && g.open) playLocal(s, pcm)
  if (state.status !== 'live') return
  const talking = !state.muted && g.open
  if (talking !== state.talking) set({ talking })
  if (!talking) {
    if (s.sending) {
      s.sending = false
      s.encoder.flush().catch(() => {})
    }
    return
  }
  s.sending = true
  const data = new AudioData({ format: 'f32', sampleRate: RATE, numberOfFrames: FRAME, numberOfChannels: 1, timestamp: s.ts, data: pcm })
  s.ts += 20000
  try {
    s.encoder.encode(data)
  } finally {
    data.close()
  }
}

function receive(s, bytes) {
  if (bytes.length <= 24 || s.closed) return
  voiceStats.received += 1
  const sender = uuidOf(bytes.subarray(0, 16))
  const view = new DataView(bytes.buffer, bytes.byteOffset + 16, 8)
  const sequence = Number(view.getBigInt64(0))
  let entry = s.senders.get(sender)
  if (!entry) {
    entry = { next: 0, last: 0 }
    try {
      entry.gain = s.ctx.createGain()
      entry.gain.gain.value = gainFor(sender)
      entry.gain.connect(s.out)
      entry.decoder = new AudioDecoder({ output: (audio) => play(s, sender, entry, audio), error: () => s.senders.delete(sender) })
      entry.decoder.configure({ codec: 'opus', sampleRate: RATE, numberOfChannels: 1 })
    } catch {
      return
    }
    s.senders.set(sender, entry)
  }
  if (entry.decoder.state !== 'configured') return
  try {
    entry.decoder.decode(new EncodedAudioChunk({ type: 'key', timestamp: sequence * 20000, data: bytes.subarray(24) }))
  } catch {
    /* битый кадр */
  }
}

function samples(audio) {
  const n = audio.numberOfFrames
  if (audio.format === 'f32' || audio.format === 'f32-planar') {
    const out = new Float32Array(n)
    audio.copyTo(out, { planeIndex: 0 })
    return out
  }
  const raw = new Int16Array(n)
  audio.copyTo(raw, { planeIndex: 0 })
  return Float32Array.from(raw, (v) => v / 32768)
}

function play(s, sender, entry, audio) {
  try {
    if (s.closed) return
    const pcm = samples(audio)
    const buffer = s.ctx.createBuffer(1, pcm.length, audio.sampleRate)
    buffer.copyToChannel(pcm, 0)
    const node = s.ctx.createBufferSource()
    node.buffer = buffer
    node.connect(entry.gain)
    const now = s.ctx.currentTime
    // Небольшой запас против неровной сети; если очередь уехала далеко — догоняем.
    if (entry.next < now + 0.02 || entry.next > now + 0.4) entry.next = now + 0.08
    node.start(entry.next)
    voiceStats.played += 1
    entry.next += buffer.duration
    entry.last = performance.now()
    if (!state.speaking[sender]) set({ speaking: { ...state.speaking, [sender]: true } })
    clearTimeout(entry.quiet)
    entry.quiet = setTimeout(() => {
      if (!state.speaking[sender]) return
      const next = { ...state.speaking }
      delete next[sender]
      set({ speaking: next })
    }, 350)
  } finally {
    audio.close()
  }
}
