import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'
import { useLive } from '../lib/live'
import {
  joinVoice,
  leaveVoice,
  setDeaf,
  setMuted,
  setVoicePeers,
  useVoiceSession,
  voiceSupported,
} from './voiceClient.js'
import { pullVoicePrefs, stopVoiceSync } from './voicePrefsStore.js'
import type { VoiceChannel, VoiceSessionState } from './voice.d'

interface VoiceContextValue {
  supported: boolean
  channels: VoiceChannel[]
  session: VoiceSessionState
  loading: boolean
  refreshChannels: () => Promise<void>
  join: (channel: { id: string; name: string }) => Promise<void>
  leave: () => void
  toggleMute: () => void
  toggleDeaf: () => void
}

const EMPTY_SESSION: VoiceSessionState = {
  status: 'idle',
  channelId: '',
  channelName: '',
  muted: false,
  deaf: false,
  error: '',
  speaking: {},
  selfSpeaking: false,
}

const VoiceContext = createContext<VoiceContextValue>({
  supported: false,
  channels: [],
  session: EMPTY_SESSION,
  loading: false,
  refreshChannels: async () => {},
  join: async () => {},
  leave: () => {},
  toggleMute: () => {},
  toggleDeaf: () => {},
})

export const VoiceProvider: React.FC<{
  loggedIn: boolean
  approved: boolean
  children: React.ReactNode
}> = ({ loggedIn, approved, children }) => {
  const [channels, setChannels] = useState<VoiceChannel[]>([])
  const [loading, setLoading] = useState(false)
  const raw = useVoiceSession()
  const { subscribe } = useLive()

  const applyChannels = useCallback((list: VoiceChannel[]) => {
    setChannels(list)
    const map = new Map<string, string>()
    for (const ch of list) {
      for (const m of ch.members || []) {
        if (m.id && m.nickname) map.set(m.id, m.nickname.toLowerCase())
      }
    }
    setVoicePeers(map)
  }, [])

  const refreshChannels = useCallback(async () => {
    if (!loggedIn || !approved) {
      applyChannels([])
      return
    }
    setLoading(true)
    try {
      const data = await api.get<{ channels?: VoiceChannel[] }>('/voice/channels')
      applyChannels(Array.isArray(data?.channels) ? data.channels : [])
    } catch {
      // ignore offline
    } finally {
      setLoading(false)
    }
  }, [loggedIn, approved, applyChannels])

  useEffect(() => {
    if (loggedIn && approved) {
      void pullVoicePrefs()
      void refreshChannels()
    } else {
      stopVoiceSync()
      leaveVoice()
      applyChannels([])
    }
  }, [loggedIn, approved, refreshChannels, applyChannels])

  useEffect(() => {
    return subscribe((event, data) => {
      if (event === 'voice' && data && Array.isArray(data.channels)) {
        applyChannels(data.channels)
      } else if (event === 'identity') {
        void refreshChannels()
      }
    })
  }, [subscribe, applyChannels, refreshChannels])

  const session: VoiceSessionState = useMemo(
    () => ({
      status: raw.status,
      channelId: raw.channel?.id || '',
      channelName: raw.channel?.name || '',
      muted: raw.muted,
      deaf: raw.deaf,
      error: raw.error,
      speaking: raw.speaking || {},
      selfSpeaking: Boolean(raw.talking),
    }),
    [raw]
  )

  const join = useCallback(async (ch: { id: string; name: string }) => {
    await joinVoice(ch)
  }, [])

  const leave = useCallback(() => {
    leaveVoice()
  }, [])

  const toggleMute = useCallback(() => {
    setMuted(!raw.muted)
  }, [raw.muted])

  const toggleDeaf = useCallback(() => {
    setDeaf(!raw.deaf)
  }, [raw.deaf])

  return (
    <VoiceContext.Provider
      value={{
        supported: voiceSupported(),
        channels,
        session,
        loading,
        refreshChannels,
        join,
        leave,
        toggleMute,
        toggleDeaf,
      }}
    >
      {children}
    </VoiceContext.Provider>
  )
}

export function useVoice(): VoiceContextValue {
  return useContext(VoiceContext)
}
