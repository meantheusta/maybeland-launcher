import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { dimension, plural } from '../lib/format'
import { useLive, useTitle } from '../lib/state'
import { Empty, Head, Loading } from '../ui/kit'

export function PlayersPage() {
  useTitle('Игроки')
  const { overview, online } = useLive()
  const [query, setQuery] = useState('')
  const players = overview?.onlinePlayers || (online === false ? [] : null)
  const count = overview?.server?.onlineCount ?? players?.length ?? 0

  const list = useMemo(() => {
    const all = [...(players || [])].sort((a, b) => a.nickname.localeCompare(b.nickname, 'ru'))
    const needle = query.trim().toLowerCase()
    return needle ? all.filter((player) => player.nickname.toLowerCase().includes(needle)) : all
  }, [players, query])

  let status = 'подключаемся'
  if (online === false) status = 'сервер офлайн'
  else if (online) status = `${count} ${plural(count, 'игрок', 'игрока', 'игроков')} в игре`

  return (
    <div className="stack" style={{ gap: 12 }}>
      <header className="pagehead">
        <h1>Игроки</h1>
        <span className="row hint" style={{ gap: 6 }}>
          <span className={`dot ${online ? 'on' : online === false ? 'off' : 'wait'}`} />
          {status}
        </span>
      </header>

      <section className="panel stack" style={{ gap: 10 }}>
        {online === false ? (
          <Empty title="Сервер офлайн">Список появится, когда мир снова будет в сети</Empty>
        ) : !players ? (
          <Loading />
        ) : !players.length ? (
          <Empty title="Никого нет">Сервер пустует прямо сейчас</Empty>
        ) : (
          <>
            {players.length > 8 ? (
              <input
                className="input"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Найти по нику"
                aria-label="Найти игрока"
              />
            ) : null}
            {list.length ? (
              <div className="rows">
                {list.map((player) => (
                  <Link key={player.nickname} to={`/players/${encodeURIComponent(player.nickname)}`}>
                    <Head nickname={player.nickname} skin={player.skinTextureUrl} size={36} />
                    <span style={{ minWidth: 0, flex: 1 }}>
                      <b className="mono" style={{ display: 'block', overflowWrap: 'anywhere' }}>
                        {player.nickname}
                      </b>
                      <span className="dim" style={{ fontSize: '0.84rem' }}>
                        {dimension(player.dimensionId)}
                        {player.ping ? ` · ${player.ping} мс` : ''}
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <Empty title="Никого">По этому запросу никого нет</Empty>
            )}
          </>
        )}
      </section>
    </div>
  )
}
