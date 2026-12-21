import { api } from '../lib/api'
import { useAction, useApi, useTitle, useToast } from '../lib/state'
import { MapartEditor, Thumb } from '../maps/Editor.jsx'
import { Empty, ErrorNote, Loading, Steps, useConfirm } from '../ui/kit'
import './Tools.css'

const STATUS = {
  approved: { label: 'одобрен', tone: 'on' },
  pending: { label: 'на модерации', tone: 'info' },
  rejected: { label: 'отклонён', tone: 'stop' },
}

/* ===========================================================================
   Мапарты игрока: редактор + библиотека миниатюр
   ========================================================================= */

export function MapsPage() {
  useTitle('Мапарты')
  const { data, error, reload } = useApi('/maps/mine')
  const [run, busy] = useAction()
  const [confirm, dialog] = useConfirm()
  const toast = useToast()
  const limits = data?.limits

  const save = async (body) => {
    const created = await run(() => api.post('/maps', body), 'Мапарт сохранён')
    if (!created?.mapart) return
    if (created.mapart.status === 'pending') {
      toast.ok('Он ждёт одобрения администрации.')
      reload()
      return
    }
    const mode = body.mode || 'super'
    const given = await run(() => api.post(`/maps/${created.mapart.id}/give`, { mode }))
    if (given?.delivered) toast.ok(mode === 'separate' ? 'Отдельные карты уже в инвентаре.' : 'Суперкарта уже в инвентаре.')
    else if (given) toast.ok('Игрока нет в сети: карты появятся при следующем входе.')
    reload()
  }

  const give = (art, mode) =>
    run(
      () => api.post(`/maps/${art.id}/give`, { mode }),
      mode === 'separate' ? 'Отдельные карты отправлены в игру' : 'Суперкарта отправлена в игру',
    )

  const remove = async (art) => {
    if (!(await confirm('Удалить мапарт?', `«${art.name}» пропадёт и снимется со стен.`, 'Удалить'))) return
    if (await run(() => api.del(`/maps/${art.id}`), 'Мапарт удалён')) reload()
  }

  return (
    <div className="stack">
      <header className="pagehead">
        <div>
          <p className="crumb">Мастерская</p>
          <h1>Мапарты</h1>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {data ? (
            <span className="badge">
              {data.maparts.length}
              {limits ? ` / ${limits.maxMaparts}` : ''}
            </span>
          ) : null}
          {limits ? (
            <span className="hint">
              до {limits.maxWidth}×{limits.maxHeight} карт
            </span>
          ) : null}
        </div>
      </header>

      {error ? <ErrorNote error={error} /> : null}

      {!data ? (
        <Loading />
      ) : (
        <>
          {!limits?.allowed ? (
            <p className="hint stop">Загрузка мапартов для вас выключена — можно смотреть и получать готовые.</p>
          ) : null}

          <section className="panel flush">
            <h2 className="title">Новый мапарт</h2>
            <div className="body stack">
              <Steps
                items={[
                  { title: 'Принесите картинку', text: 'PNG, JPG или GIF — до лимита карт по ширине и высоте.' },
                  { title: 'Проверьте и сохраните', text: 'До одобрения мапарт виден только вам и админам.' },
                  { title: 'Получите карты в игре', text: 'Кнопки под мапартом кладут карты сразу в инвентарь.' },
                ]}
              />
              <p className="hint">
                «Суперкарта» — одна карта в рамке, картина открывается целиком. «По картам» — разбивка на отдельные карты: так
                вешают большие полотна на стену.
              </p>
              <MapartEditor limits={limits} busy={busy} onSave={save} onError={(message) => toast.error(message)} />
            </div>
          </section>

          <section className="panel flush">
            <h2 className="title">
              Сохранённые
              <span className="aside">
                {data.maparts.length}
                {limits ? ` / ${limits.maxMaparts}` : ''}
              </span>
            </h2>
            <div className="body">
              {data.maparts.length ? (
                <div className="maps-grid">
                  {data.maparts.map((art) => {
                    const status = STATUS[art.status] || { label: art.status, tone: '' }
                    const ready = art.status === 'approved'
                    return (
                      <article key={art.id} className="maps-card">
                        <div className="maps-thumb">
                          <Thumb art={art} />
                        </div>
                        <b className="maps-name" title={art.name}>
                          {art.name}
                        </b>
                        <div className="row" style={{ gap: 6 }}>
                          <span className="maps-meta">
                            {art.width}×{art.height}
                            {art.frames > 1 ? ` · ${art.frames} кадр.` : ''}
                          </span>
                          <span className={`badge ${status.tone}`}>{status.label}</span>
                        </div>
                        <div className="maps-actions">
                          <button
                            type="button"
                            className="btn sm"
                            disabled={busy || !ready}
                            onClick={() => give(art, 'super')}
                          >
                            Суперкарта
                          </button>
                          <button
                            type="button"
                            className="btn sm"
                            disabled={busy || !ready}
                            onClick={() => give(art, 'separate')}
                          >
                            По картам
                          </button>
                          <button type="button" className="btn quiet sm" disabled={busy} onClick={() => remove(art)}>
                            Удалить
                          </button>
                        </div>
                      </article>
                    )
                  })}
                </div>
              ) : (
                <Empty title="Пока пусто">Загрузите картинку выше — она станет картиной на стене в игре.</Empty>
              )}
            </div>
          </section>
        </>
      )}

      {dialog}
    </div>
  )
}
