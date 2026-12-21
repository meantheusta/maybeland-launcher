import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, ApiError } from '../lib/api'
import { plural } from '../lib/format'
import { useAction, useApi, useTitle, useToast } from '../lib/state'
import { SoundEditor } from '../sounds/Editor.jsx'
import { clock, PlayButton, usePlayer, Wave } from '../sounds/kit.jsx'
import { Empty, ErrorNote, Loading, Steps, useConfirm } from '../ui/kit'
import { ItemIcon } from './marketKit'
import './Tools.css'
import '../sounds/sounds.css'

const STATUS = {
  approved: { label: 'одобрен', tone: 'on' },
  pending: { label: 'на модерации', tone: 'info' },
  rejected: { label: 'отклонён', tone: 'stop' },
}

const KIND = { horn: 'Козий рог', disc: 'Пластинка' }

/** multipart с прогрессом: fetch не умеет показывать отправку. */
function upload(body, onProgress) {
  return new Promise((resolve, reject) => {
    const form = new FormData()
    form.append('name', body.name)
    form.append('kind', body.kind)
    form.append('start', String(body.start || 0))
    form.append('file', body.file)
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/sounds')
    xhr.responseType = 'json'
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total)
    }
    xhr.upload.onload = () => onProgress(1)
    xhr.onload = () => {
      const data = xhr.response
      if (xhr.status >= 200 && xhr.status < 300) resolve(data)
      else reject(new ApiError(data?.error || `Ошибка ${xhr.status}`, xhr.status, data))
    }
    xhr.onerror = () => reject(new ApiError('Нет связи с сайтом. Проверьте интернет.', 0))
    xhr.send(form)
  })
}

function DiscPicker({ discs, busy, onPick, onCancel }) {
  return (
    <div className="snd-discs" role="group" aria-label="Вид пластинки">
      <div className="snd-discs-grid">
        {discs.map((disc) => (
          <button key={disc.id} type="button" className="snd-disc" disabled={busy} onClick={() => onPick(disc.id)} title={`Сигнал компаратора ${disc.comparator}`}>
            <ItemIcon id={`music_disc_${disc.id}`} size={32} label={disc.id} />
            <span className="mono">{disc.comparator}</span>
          </button>
        ))}
      </div>
      <div className="row between">
        <span className="hint">Цифра — сигнал компаратора от проигрывателя.</span>
        <button type="button" className="btn quiet sm" onClick={onCancel}>
          Отмена
        </button>
      </div>
    </div>
  )
}

function SoundCard({ sound, discs, player, busy, onGive, onRemove }) {
  const [picking, setPicking] = useState(false)
  const status = STATUS[sound.status] || { label: sound.status, tone: '' }
  const ready = sound.status === 'approved'
  const url = `/api/sounds/${sound.id}/audio`
  const playing = player.state.id === sound.id && player.state.playing
  const progress = player.progressOf(sound.id, sound.durationMs)
  return (
    <article className={`snd-card ${playing ? 'is-playing' : ''}`}>
      <div className="snd-card-head">
        <span className="snd-slot">
          <ItemIcon id={sound.kind === 'horn' ? 'goat_horn' : 'music_disc_cat'} size={32} label={KIND[sound.kind]} />
        </span>
        <div className="snd-card-title">
          <b title={sound.name}>{sound.name}</b>
          <span className="snd-meta">
            {KIND[sound.kind]} · {clock(sound.durationMs)}
          </span>
        </div>
        <span className={`badge ${status.tone}`}>{status.label}</span>
      </div>
      <div className="snd-card-wave">
        <PlayButton playing={playing} onClick={() => player.toggle(sound.id, url, sound.durationMs)} />
        <Wave peaks={sound.peaks} progress={progress} onSeek={(ratio) => player.seek(sound.id, url, sound.durationMs, ratio)} />
      </div>
      {picking ? (
        <DiscPicker
          discs={discs}
          busy={busy}
          onCancel={() => setPicking(false)}
          onPick={async (disc) => {
            if (await onGive(sound, disc)) setPicking(false)
          }}
        />
      ) : (
        <div className="snd-actions">
          <button type="button" className="btn sm" disabled={busy || !ready} onClick={() => (sound.kind === 'disc' ? setPicking(true) : onGive(sound))}>
            {sound.kind === 'disc' ? 'Получить пластинку' : 'Получить рог'}
          </button>
          <button type="button" className="btn quiet sm" disabled={busy} onClick={() => onRemove(sound)}>
            Удалить
          </button>
        </div>
      )}
    </article>
  )
}

export function SoundsPage() {
  useTitle('Звуки')
  const { data, error, reload } = useApi('/sounds/mine')
  const [run, busy] = useAction()
  const [sending, setSending] = useState(false)
  const [progress, setProgress] = useState(null)
  const [confirm, dialog] = useConfirm()
  const toast = useToast()
  const player = usePlayer()
  const limits = data?.limits
  const list = data?.sounds || []

  const give = async (sound, disc) => {
    const given = await run(() => api.post(`/sounds/${sound.id}/give`, { disc }))
    if (!given) return false
    const what = sound.kind === 'disc' ? 'Пластинка' : 'Рог'
    toast.ok(given.delivered ? `${what} «${sound.name}» уже в инвентаре.` : `Вас нет в игре: ${what.toLowerCase()} появится при следующем входе.`)
    return true
  }

  const save = async (body) => {
    setSending(true)
    setProgress(0)
    try {
      const created = await upload(body, setProgress)
      if (created.sound?.status === 'pending') toast.ok('Звук загружен и ждёт одобрения администрации.')
      else toast.ok('Звук загружен.')
      if (created.bridge?.ok === false) toast.error(`Сервер игры пока не получил звук: ${created.bridge.error}`)
      reload()
    } catch (cause) {
      toast.error(cause?.message || 'Не удалось загрузить звук.')
    } finally {
      setSending(false)
      setProgress(null)
    }
  }

  const remove = async (sound) => {
    if (!(await confirm('Удалить звук?', `«${sound.name}» замолчит в игре: выданные рога и пластинки станут обычными.`, 'Удалить'))) return
    if (player.state.id === sound.id) player.stop()
    if (await run(() => api.del(`/sounds/${sound.id}`), 'Звук удалён')) reload()
  }

  return (
    <div className="stack">
      <header className="pagehead">
        <div>
          <p className="crumb">Мастерская</p>
          <h1>Звуки</h1>
        </div>
        {data ? (
          <span className="badge">
            {list.length}
            {limits ? ` / ${limits.maxSounds}` : ''}
          </span>
        ) : null}
      </header>

      {error ? <ErrorNote error={error} /> : null}

      {!data ? (
        <Loading />
      ) : (
        <>
          {!limits?.allowed ? <p className="hint stop">Загрузка звуков для вас выключена — можно слушать и получать уже загруженные.</p> : null}

          {limits?.allowed && limits.maxSounds > list.length ? (
            <section className="panel flush">
              <h2 className="title">Новый звук</h2>
              <div className="body stack">
                <Steps
                  items={[
                    { title: 'Загрузите звук', text: `Рог играет ${limits.hornSeconds} с, пластинка — весь файл.` },
                    { title: 'Получите предмет', text: 'Кнопка под звуком кладёт рог или пластинку в инвентарь.' },
                    { title: 'Играйте', text: 'Слышат игроки с модом Simple Voice Chat.' },
                  ]}
                />
                <SoundEditor limits={limits} busy={sending} progress={progress} onSave={save} onError={(message) => toast.error(message)} />
              </div>
            </section>
          ) : limits?.allowed ? (
            <p className="hint">
              Загружено {list.length} {plural(list.length, 'звук', 'звука', 'звуков')} из {limits.maxSounds}. Удалите ненужный, чтобы загрузить новый.
            </p>
          ) : null}

          <section className="panel flush">
            <h2 className="title">
              Мои звуки
              <span className="aside">
                {list.length}
                {limits ? ` / ${limits.maxSounds}` : ''}
              </span>
            </h2>
            <div className="body">
              {list.length ? (
                <div className="snd-grid">
                  {list.map((sound) => (
                    <SoundCard key={sound.id} sound={sound} discs={data.discs || []} player={player} busy={busy} onGive={give} onRemove={remove} />
                  ))}
                </div>
              ) : (
                <Empty title="Пока тихо">Загрузите звук выше — он заиграет из рога или проигрывателя.</Empty>
              )}
            </div>
          </section>
          <p className="hint">
            Без мода звук не слышно. Где взять Simple Voice Chat — в разделе <Link to="/about/mods">Моды</Link>.
          </p>
        </>
      )}

      {dialog}
    </div>
  )
}
