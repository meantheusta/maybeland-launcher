import { useCallback, useState } from 'react'

// В нативном лаунчере уведомления работают напрямую через системные уведомления ОС.
export const isIos = () => false
export const IOS_HINT = ''

export function usePush() {
  const supported = typeof Notification !== 'undefined'
  const [permission, setPermission] = useState(() => (supported ? Notification.permission : 'denied'))
  const [enabled, setEnabled] = useState(() => supported && Notification.permission === 'granted' && localStorage.getItem('ml-desktop-notify') !== '0')
  const [busy, setBusy] = useState(false)

  const enable = useCallback(async () => {
    if (!supported) return false
    setBusy(true)
    try {
      const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
      setPermission(perm)
      const ok = perm === 'granted'
      if (ok) localStorage.setItem('ml-desktop-notify', '1')
      setEnabled(ok)
      return ok
    } finally {
      setBusy(false)
    }
  }, [supported])

  const disable = useCallback(async () => {
    localStorage.setItem('ml-desktop-notify', '0')
    setEnabled(false)
    return true
  }, [])

  return {
    supported,
    enabled,
    subscribed: enabled,
    permission,
    busy,
    denied: permission === 'denied',
    needsInstall: false,
    enable,
    disable,
    toggle: () => (enabled ? disable() : enable()),
  }
}

export function useFocusScope(_scope) {
  // Фокус окна отслеживается через document.hidden.
}
