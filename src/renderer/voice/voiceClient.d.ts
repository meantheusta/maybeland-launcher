export interface RawVoiceState {
  status: 'idle' | 'connecting' | 'live' | 'error'
  channel: { id: string; name: string } | null
  error: string
  held: string
  muted: boolean
  deaf: boolean
  talking: boolean
  speaking: Record<string, boolean>
}

export function voiceSupported(): boolean
export function getVoiceState(): RawVoiceState
export function useVoiceSession(): RawVoiceState
export function joinVoice(channel: { id: string; name: string }): Promise<void>
export function leaveVoice(opts?: { keep?: boolean }): void
export function setMuted(muted: boolean): void
export function setDeaf(deaf: boolean): void
export function setVoicePeers(map: Map<string, string>): void
export function useMicMeter(): { active: boolean; db: number; open: boolean; threshold: number; testing: boolean; error: string }
export function startMicTest(): Promise<void>
export function stopMicTest(): void
