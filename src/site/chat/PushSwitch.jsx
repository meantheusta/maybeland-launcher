import { useToast } from '../lib/state'
import { IOS_HINT, usePush } from '../lib/push'
import { Checkbox } from '../ui/controls'

const DENIED = 'Уведомления запрещены в настройках браузера.'

function BellIcon({ on, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 9a6 6 0 1 1 12 0c0 5 2 6.5 2 6.5H4S6 14 6 9Z" />
      <path d="M10 19a2 2 0 0 0 4 0" fill="none" />
      {on ? null : <path d="M3 3l18 18" />}
    </svg>
  )
}

/** Настройки профиля. */
export function PushSetting() {
  const toast = useToast()
  const { state, busy, enable, disable } = usePush()
  if (state === 'none' || state === 'loading') return null
  return (
    <section className="panel stack push-setting" style={{ gap: 8 }}>
      <h2 className="title">Уведомления</h2>
      {state === 'ios' ? (
        <p className="hint">{IOS_HINT}</p>
      ) : state === 'denied' ? (
        <p className="hint">{DENIED}</p>
      ) : (
        <Checkbox
          checked={state === 'on'}
          disabled={busy}
          label="Сообщения и открытие сервера"
          onChange={(value) => (value ? enable() : disable()).catch((err) => toast.error(err))}
        />
      )}
    </section>
  )
}

/** Колокольчик в сообщениях. */
export function PushBell() {
  const toast = useToast()
  const { state, busy, enable, disable } = usePush()
  if (state === 'none' || state === 'loading') return null
  const on = state === 'on'
  const click = async () => {
    if (state === 'ios') return toast.ok(IOS_HINT)
    if (state === 'denied') return toast.error(DENIED)
    try {
      if (on) {
        await disable()
        toast.ok('Уведомления выключены')
      } else if (await enable()) toast.ok('Уведомления включены')
    } catch (err) {
      toast.error(err)
    }
  }
  return (
    <button
      type="button"
      className={`push-bell${on ? ' is-on' : ''}`}
      aria-pressed={on}
      aria-label={on ? 'Выключить уведомления' : 'Включить уведомления'}
      title={on ? 'Уведомления включены' : 'Уведомления'}
      disabled={busy}
      onClick={click}
    >
      <BellIcon on={on} />
    </button>
  )
}
