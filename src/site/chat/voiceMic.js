// Микрофон и вывод звука для голоса: поток с нужными обработками, регулятор громкости входа,
// кадры по 20 мс в 48 кГц, выбор устройства вывода.

export const RATE = 48000
export const FRAME = 960 // 20 мс, как у Simple Voice Chat

const CAPTURE_WORKLET = `
class MlCapture extends AudioWorkletProcessor {
  constructor() {
    super()
    this.step = sampleRate / ${RATE}
    this.pos = 0
    this.prev = 0
    this.out = new Float32Array(${FRAME})
    this.fill = 0
  }
  process(inputs) {
    const input = inputs[0] && inputs[0][0]
    if (!input) return true
    // Линейная передискретизация с частоты контекста на 48 кГц.
    let pos = this.pos
    while (pos < input.length) {
      const i = Math.floor(pos)
      const frac = pos - i
      const a = i === 0 ? this.prev : input[i - 1]
      const b = input[i]
      const v = a + (b - a) * frac
      this.out[this.fill++] = v > 1 ? 1 : v < -1 ? -1 : v
      if (this.fill === ${FRAME}) {
        let sum = 0
        for (let k = 0; k < ${FRAME}; k++) sum += this.out[k] * this.out[k]
        this.port.postMessage({ pcm: this.out, rms: Math.sqrt(sum / ${FRAME}) }, [this.out.buffer])
        this.out = new Float32Array(${FRAME})
        this.fill = 0
      }
      pos += this.step
    }
    this.pos = pos - input.length
    this.prev = input[input.length - 1]
    return true
  }
}
registerProcessor('ml-capture', MlCapture)
`

/** Есть ли в браузере всё нужное. */
export function voiceSupported() {
  return typeof window !== 'undefined' && 'AudioEncoder' in window && 'AudioDecoder' in window && Boolean(navigator.mediaDevices?.getUserMedia) && 'AudioWorkletNode' in window
}

/** Можно ли выбрать устройство вывода. */
export function outputSupported() {
  if (typeof window === 'undefined') return false
  return (window.AudioContext && 'setSinkId' in window.AudioContext.prototype) || (window.HTMLMediaElement && 'setSinkId' in window.HTMLMediaElement.prototype)
}

export const constraintsOf = (prefs) => ({
  audio: {
    deviceId: prefs.input ? { ideal: prefs.input } : undefined,
    echoCancellation: prefs.echo,
    noiseSuppression: prefs.noise,
    autoGainControl: prefs.agc,
    channelCount: 1,
  },
})

/**
 * Открывает микрофон. onFrame({ pcm, rms }) — каждые 20 мс, уже с учётом громкости входа.
 * Ошибка доступа к микрофону — с полем mic.
 */
export async function openMic(prefs, onFrame) {
  let stream
  try {
    stream = await navigator.mediaDevices.getUserMedia(constraintsOf(prefs))
  } catch (error) {
    throw Object.assign(new Error('mic'), { mic: true, cause: error })
  }
  const mic = { stream, closed: false }
  try {
    const ctx = new AudioContext({ latencyHint: 'interactive' })
    mic.ctx = ctx
    await ctx.resume().catch(() => {})
    // Без нажатия браузер может не пустить звук (вход после обновления): включаем по первому касанию.
    if (ctx.state !== 'running') {
      const wake = () => {
        ctx.resume().catch(() => {})
        window.removeEventListener('pointerdown', wake, true)
        window.removeEventListener('keydown', wake, true)
      }
      window.addEventListener('pointerdown', wake, true)
      window.addEventListener('keydown', wake, true)
    }
    const url = URL.createObjectURL(new Blob([CAPTURE_WORKLET], { type: 'application/javascript' }))
    await ctx.audioWorklet.addModule(url)
    URL.revokeObjectURL(url)
    mic.gain = ctx.createGain()
    mic.gain.gain.value = prefs.inVolume / 100
    mic.node = new AudioWorkletNode(ctx, 'ml-capture')
    const sink = ctx.createGain()
    sink.gain.value = 0
    mic.source = ctx.createMediaStreamSource(stream)
    mic.source.connect(mic.gain)
    mic.gain.connect(mic.node)
    mic.node.connect(sink)
    sink.connect(ctx.destination)
    mic.node.port.onmessage = ({ data }) => onFrame(data)
  } catch (error) {
    for (const track of stream.getTracks()) track.stop()
    mic.ctx?.close().catch(() => {})
    throw error
  }
  mic.setVolume = (value) => {
    mic.gain.gain.value = value
  }
  /** Другое устройство или другие обработки: новый поток вместо старого, соединение не рвётся. */
  mic.swap = async (next) => {
    const fresh = await navigator.mediaDevices.getUserMedia(constraintsOf(next))
    if (mic.closed) {
      for (const track of fresh.getTracks()) track.stop()
      return
    }
    const source = mic.ctx.createMediaStreamSource(fresh)
    source.connect(mic.gain)
    try {
      mic.source.disconnect()
    } catch {
      /* уже отключён */
    }
    for (const track of mic.stream.getTracks()) track.stop()
    mic.stream = fresh
    mic.source = source
  }
  mic.close = () => {
    if (mic.closed) return
    mic.closed = true
    for (const track of mic.stream.getTracks()) track.stop()
    mic.ctx.close().catch(() => {})
  }
  return mic
}

/**
 * Вывод в нужное устройство: где есть AudioContext.setSinkId — через него, иначе через <audio>.
 * Возвращает { setSink(deviceId) }.
 */
export function makeOutput(ctx, node) {
  if (typeof ctx.setSinkId === 'function') {
    node.connect(ctx.destination)
    return { setSink: (id) => ctx.setSinkId(id || '').catch(() => {}) }
  }
  if (window.HTMLMediaElement && 'setSinkId' in window.HTMLMediaElement.prototype) {
    const dest = ctx.createMediaStreamDestination()
    node.connect(dest)
    const audio = new Audio()
    audio.srcObject = dest.stream
    audio.play().catch(() => {})
    return { setSink: (id) => audio.setSinkId(id || '').catch(() => {}) }
  }
  node.connect(ctx.destination)
  return { setSink: () => Promise.resolve() }
}

/** Устройства: { inputs, outputs } с подписями. Без разрешения подписей нет — подставляем номера. */
export async function listDevices() {
  const all = (await navigator.mediaDevices?.enumerateDevices?.().catch(() => [])) || []
  const pick = (kind, name) =>
    all
      .filter((d) => d.kind === kind && d.deviceId !== 'default' && d.deviceId !== 'communications')
      .map((d, i) => ({ value: d.deviceId, label: d.label || name + ' ' + (i + 1) }))
  return { inputs: pick('audioinput', 'Микрофон'), outputs: pick('audiooutput', 'Устройство'), labeled: all.some((d) => d.kind === 'audioinput' && d.label) }
}
