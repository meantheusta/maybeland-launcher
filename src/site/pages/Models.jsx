import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useAction, useApi, useTitle } from '../lib/state'
import { readImportFile } from '../models/bdengine.js'
import { ModelPreview } from '../models/Preview.jsx'
import { Checkbox, FileDrop } from '../ui/controls'
import { Command, Empty, ErrorNote, Icon, Loading, OfflineNotice, Steps } from '../ui/kit'
// Разбор .bdengine/`summon` — тот же чистый модуль, что и в v1: без node-API.
import { importSource } from '../models/model-import.js'
import './Tools.css'

const NAME = /^[\p{L}\p{N}_-]{1,32}$/u

/* ===========================================================================
   Модели игрока: сцена + сохранение + каталог плиток
   ========================================================================= */

export function ModelsPage() {
  useTitle('Модели')
  const { data, error, reload } = useApi('/models/mine')
  const [run, busy] = useAction()
  const [name, setName] = useState('')
  const [source, setSource] = useState('')
  const [parts, setParts] = useState(null)
  const [problem, setProblem] = useState('')
  const [asHat, setAsHat] = useState(false)
  const [fileName, setFileName] = useState('')
  const [tried, setTried] = useState(false)
  const [shown, setShown] = useState('')
  const limits = data?.limits
  const nameError = name.trim() && !NAME.test(name.trim()) ? 'Имя: 1–32 буквы, цифры, _ или -.' : ''

  /* Пустая команда — не ошибка: просто чистая сцена. */
  const apply = (text) => {
    if (!text.trim()) {
      setParts(null)
      setProblem('')
      return
    }
    const parsed = importSource(text)
    if (parsed.error) {
      setProblem(parsed.error)
      setParts(null)
      return
    }
    setProblem('')
    setParts(parsed.parts)
    setShown('')
  }

  const onFile = async (file) => {
    if (!file) return
    setFileName(file.name)
    try {
      apply(await readImportFile(file))
    } catch {
      setProblem('Файл .bdengine не читается.')
      setParts(null)
    }
  }

  const clearScene = () => {
    setParts(null)
    setProblem('')
    setShown('')
  }

  const take = (model) => {
    setParts(model.parts)
    setProblem('')
    setName(model.name)
    setShown(model.id)
  }

  const save = async (event) => {
    event.preventDefault()
    setTried(true)
    if (!name.trim() || nameError || !parts?.length || !limits?.models) return
    const created = await run(
      () => api.post('/models', { name: name.trim(), parts, hat: Boolean(asHat && limits.modelHat) }),
      'Модель сохранена',
    )
    if (!created?.model) return
    setName('')
    setSource('')
    setParts(null)
    setProblem('')
    setFileName('')
    setShown('')
    setTried(false)
    reload()
  }

  const remove = async (model) => {
    if (await run(() => api.del(`/models/${model.id}`), 'Модель удалена')) {
      if (shown === model.id) clearScene()
      reload()
    }
  }

  const hatOn = Boolean(asHat && limits?.modelHat)
  const caption = parts?.length ? `${name.trim() || 'без имени'} · ${parts.length} дет.${hatOn ? ' · шапка' : ''}` : 'Сцена пуста'

  return (
    <div className="stack">
      <header className="pagehead">
        <div>
          <p className="crumb">Мастерская</p>
          <h1>Модели</h1>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {data ? (
            <span className="badge">
              {data.models.length}
              {limits ? ` / ${limits.maxSavedModels}` : ''}
            </span>
          ) : null}
          <a className="btn sm" href="https://bdengine.app" target="_blank" rel="noreferrer">
            <Icon name="globe" size={13} /> bdengine.app
          </a>
        </div>
      </header>

      {error ? <ErrorNote error={error} /> : null}

      {!data ? (
        <Loading />
      ) : (
        <>
          <div className="cols" style={{ alignItems: 'start' }}>
            <section className="c7 panel flush stack scene-pin" style={{ gap: 0 }}>
              <h2 className="title">
                Сцена
                <span className="aside">{parts?.length ? `${parts.length} дет.` : 'пусто'}</span>
              </h2>
              <div className="body stack" style={{ gap: 8 }}>
                <div className="orbit">
                  <ModelPreview parts={parts || []} hat={asHat} hatOffset={limits?.hatOffsetY ?? 0.55} />
                  <p className="orbit-caption">{caption}</p>
                </div>
                <div className="row between" style={{ gap: 8 }}>
                  <span className="hint">
                    {parts?.length
                      ? 'Мышью — поворот, колесом — масштаб.'
                      : 'Загрузите файл .bdengine или вставьте команду /summon.'}
                  </span>
                  <button type="button" className="btn quiet sm" disabled={!parts?.length} onClick={clearScene}>
                    Очистить сцену
                  </button>
                </div>
                {parts?.length && limits?.maxParts && parts.length > limits.maxParts ? (
                  <p className="hint stop">
                    В сцене {parts.length} деталей, лимит {limits.maxParts} — такую модель сервер не примет.
                  </p>
                ) : null}
                <Command label="Скопировать" hint="Команда ставится в игре перед вами: имя — то, под которым модель сохранена.">
                  {`/model place ${name.trim() || '<имя>'}`}
                </Command>
              </div>
            </section>

            <form className="c5 panel stack" onSubmit={save}>
              <h2 className="title">Новая модель</h2>

              <Steps
                items={[
                  { title: 'Соберите сцену в BDEngine', text: 'Или возьмите готовую команду /summon.' },
                  { title: 'Загрузите файл или вставьте команду', text: 'Сцена справа покажет, что получилось.' },
                  { title: 'Сохраните и поставьте в игре', text: 'Команда /model place <имя> — под вашим ником.' },
                ]}
              />

              <label className="field">
                <span className="label">Имя</span>
                <input
                  className="input"
                  maxLength={32}
                  value={name}
                  aria-invalid={Boolean(nameError) || Boolean(tried && !name.trim())}
                  onChange={(event) => setName(event.target.value)}
                />
                {nameError ? <span className="hint stop">{nameError}</span> : null}
                {tried && !name.trim() ? <span className="hint stop">Введите имя.</span> : null}
              </label>

              <Checkbox
                checked={asHat}
                onChange={setAsHat}
                label="Носить как шапку"
                hint={limits && !limits.modelHat ? 'Модель как шапка вам не разрешена — сохранится без шапки.' : undefined}
              />

              <div className="field">
                <span className="label">Файл .bdengine</span>
                <FileDrop
                  accept=".bdengine,.json,.txt"
                  fileName={fileName}
                  hint="Экспорт сцены BDEngine или JSON с деталями"
                  onFile={onFile}
                />
              </div>

              <label className="field">
                <span className="label">Команда /summon</span>
                <textarea
                  className="textarea"
                  rows={5}
                  value={source}
                  placeholder={'summon block_display ~ ~ ~ {block_state:{Name:"minecraft:stone"}}'}
                  onChange={(event) => {
                    setSource(event.target.value)
                    apply(event.target.value)
                  }}
                />
              </label>

              {problem ? <p className="hint stop">{problem}</p> : null}
              {tried && !parts?.length ? <p className="hint stop">Нужен файл или команда.</p> : null}
              {tried && !limits?.models ? <p className="hint stop">Сохранять модели вам нельзя.</p> : null}

              <button className="btn go wide" type="submit" disabled={busy}>
                Сохранить <Icon name="check" size={14} />
              </button>
            </form>
          </div>

          <section className="panel flush">
            <h2 className="title">
              Мои модели
              <span className="aside">
                {data.models.length}
                {limits ? ` / ${limits.maxSavedModels}` : ''}
              </span>
            </h2>
            <div className="body">
              {data.models.length ? (
                <div className="models-grid">
                  {data.models.map((model) => {
                    const on = shown === model.id
                    return (
                      <div key={model.id} className={on ? 'models-tile is-on' : 'models-tile'}>
                        <button
                          type="button"
                          className="models-pick"
                          aria-pressed={on}
                          aria-label={`${model.name}, ${model.parts.length} деталей — показать на сцене`}
                          onClick={() => take(model)}
                        >
                          <span className="models-cube">
                            <Icon name="cube" size={18} />
                          </span>
                          <b title={model.name}>{model.name}</b>
                          <span className="models-parts">{model.parts.length} дет.</span>
                        </button>
                        <button
                          type="button"
                          className="models-del"
                          aria-label={`Удалить модель ${model.name}`}
                          disabled={busy}
                          onClick={() => remove(model)}
                        >
                          <Icon name="trash" size={12} />
                        </button>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <Empty title="Пока пусто">Соберите сцену в BDEngine, вставьте команду /summon и сохраните.</Empty>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  )
}
