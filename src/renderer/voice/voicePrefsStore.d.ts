import type { VoicePrefs } from './voice.d'

export function useVoicePrefs(): VoicePrefs
export function getVoicePrefs(): VoicePrefs
export function updateVoicePrefs(patch: Partial<VoicePrefs>): void
export function updateUserVoice(nickname: string, patch: { gain?: number; muted?: boolean }): void
export function resetVoicePrefs(): void
export function pullVoicePrefs(): Promise<void>
export function stopVoiceSync(): void
