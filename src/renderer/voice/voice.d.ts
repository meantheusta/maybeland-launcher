export interface VoiceChannel {
  id: string
  name: string
  scope: 'server' | 'room' | 'game' | string
  type?: string
  locked?: boolean
  joinable?: boolean
  owner?: string
  members: Array<{
    id?: string
    nickname: string
    muted?: boolean
    deaf?: boolean
    source?: 'web' | 'game' | string
  }>
}

export interface VoiceSessionState {
  status: 'idle' | 'connecting' | 'live' | 'error'
  channelId: string
  channelName: string
  muted: boolean
  deaf: boolean
  error: string
  speaking: Record<string, boolean>
  selfSpeaking: boolean
}

export interface VoicePrefs {
  input: string
  output: string
  inGain: number
  outGain: number
  mode: 'vad' | 'ptt'
  auto: boolean
  threshold: number
  pttKey: string
  pttRelease: number
  echo: boolean
  noise: boolean
  agc: boolean
  sounds: boolean
  users: Record<string, { gain?: number; muted?: boolean }>
  updated: number
}
