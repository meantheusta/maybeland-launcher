import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { useAction, useApi, useSession } from '../lib/state'
import { Empty, Stamp, useConfirm } from '../ui/kit'
import { Segmented } from '../ui/controls'
import '../pages/Regions.css'
import { MAP_SOURCE, editableShape, knownMap, postMap, selectCommand } from './mapChannel'
import { RegionShape } from './Shape'
import { Select } from '../ui/Select.jsx'

const STATUS = {
  pending: { label: 'На рассмотрении', tone: 'info' },
  approved: { label: 'Занят', tone: 'on' },
  rejected: { label: 'Отклонён', tone: 'stop' },
  applied: { label: 'Изменение принято', tone: 'on' },
  withdrawn: { label: 'Снят', tone: '' },
}

const SHAPES = [
  ['rect', 'Прямоугольник'],
  ['polygon', 'Полигон'],
]

const emptyForm = {
  name: '',
  description: '',
  color: '#15994a',
  kind: 'base',
  dimension: 'overworld',
  shapeKind: 'rect',
  clan: false,
  replacesId: '',
}

const pointsReady = (mode, points) => (mode === 'rect' ? points.length === 2 : points.length >= 3)

function shapeArea(mode, points) {
  let outline = points
  if (mode === 'rect') {
    if (points.length !== 2) return 0
    return Math.abs(points[1].x - points[0].x) * Math.abs(points[1].z - points[0].z)
  }
  let sum = 0
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]
    const b = outline[(i + 1) % outline.length]
    sum += a.x * b.z - b.x * a.z
  }
  return Math.abs(sum) / 2
}

/**
 * Форма заявки на регион. Рисование происходит внутри карты
 * (`deploy/web-map/web/maybeland-regions.js`); панель только собирает поля
 * и общается с `/api/regions`.
 */
export function ClaimPanel({ viewerUrl, frameRef }) {
  const { user, isApproved } = useSession()
  const { data, reload } = useApi(isApproved ? '/regions/mine' : null)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [points, setPoints] = useState([])
  const [y, setY] = useState(80)
  const [drawn, setDrawn] = useState(false)
  const [stage, setStage] = useState('idle')
  const [run, busy] = useAction()
  const [confirm, dialog] = useConfirm()
  const lastKnownMap = useRef('')
  const dimensionRef = useRef(form.dimension)
  dimensionRef.current = form.dimension

  const origin = (() => {
    try {
      return new URL(viewerUrl).origin
    } catch {
      return ''
    }
  })()

  useEffect(() => {
    if (!origin) return undefined
    const onMessage = (event) => {
      if (event.origin !== origin || event.data?.source !== MAP_SOURCE) return
      const mapId = knownMap(event.data.map)
      if (mapId && (event.data.type === 'ready' || event.data.type === 'map' || event.data.type === 'shape')) {
        lastKnownMap.current = mapId
      }
      // Never answer ready/map with `map: form.dimension`. That was yanking
      // the iframe back to the overworld whenever the player opened the nether.
      if (event.data.type === 'map' && open && mapId && mapId !== dimensionRef.current) {
        dimensionRef.current = mapId
        setForm((current) => ({ ...current, dimension: mapId }))
        setPoints([])
        setDrawn(false)
      }
      if (event.data.type === 'stage') setStage(String(event.data.stage || 'idle'))
      if (event.data.type === 'shape') {
        setPoints(Array.isArray(event.data.points) ? event.data.points : [])
        setY(Number.isInteger(event.data.y) ? event.data.y : 80)
        setDrawn(true)
        if (mapId && mapId !== dimensionRef.current) {
          dimensionRef.current = mapId
          setForm((current) => ({ ...current, dimension: mapId }))
        }
      }
    }
    window.addEventListener('message', onMessage)
    const frame = frameRef.current
    const onLoad = () => postMap(frame, viewerUrl, { type: 'hello' })
    frame?.addEventListener('load', onLoad)
    return () => {
      window.removeEventListener('message', onMessage)
      frame?.removeEventListener('load', onLoad)
    }
  }, [origin, open, frameRef, viewerUrl])

  const tellMap = (message) => postMap(frameRef.current, viewerUrl, message)

  const start = (next = emptyForm, stored = null) => {
    const keepWorld = !next.replacesId
    const dimension = keepWorld ? lastKnownMap.current || next.dimension : next.dimension
    const editable = stored ? editableShape(stored.shape) : null
    const formValue = { ...next, dimension, shapeKind: editable?.points.length ? editable.kind : next.shapeKind }
    dimensionRef.current = dimension
    setForm(formValue)
    setPoints([])
    setDrawn(false)
    setOpen(true)
    tellMap(
      selectCommand({
        mode: formValue.shapeKind,
        color: formValue.color,
        map: keepWorld ? undefined : dimension,
        reset: true,
        shape: editable?.points,
        y: stored?.y,
        maxArea: data?.limits?.maxArea,
        maxVertices: data?.limits?.maxVertices,
      }),
    )
  }

  const stop = () => {
    setOpen(false)
    setPoints([])
    setDrawn(false)
    setStage('idle')
    tellMap(selectCommand({ mode: null }))
  }

  if (!user) {
    return (
      <p className="dim">
        <Link to="/login">Войдите</Link>, чтобы занять регион.
      </p>
    )
  }
  if (!isApproved) return <p className="dim">Ждите одобрения заявки.</p>

  const limits = data?.limits
  const storedShape = form.replacesId ? data?.regions?.find((region) => region.id === form.replacesId)?.shape : null
  const ready = drawn ? pointsReady(form.shapeKind, points) && stage !== 'draw' : Boolean(storedShape?.length)
  const area = drawn ? Math.round(shapeArea(form.shapeKind, points)) : 0
  const areaProblem =
    !drawn || !limits || stage === 'draw'
      ? ''
      : area > limits.maxArea
        ? `больше лимита ${limits.maxArea.toLocaleString('ru-RU')}`
        : area < limits.minArea
          ? `меньше минимума ${limits.minArea.toLocaleString('ru-RU')}`
          : ''

  const submit = async (event) => {
    event.preventDefault()
    const body = {
      name: form.name,
      description: form.description,
      color: form.color,
      kind: form.kind,
      dimension: form.dimension,
      y,
      clanId: form.clan && data?.clan ? data.clan.id : '',
      shapeKind: drawn ? form.shapeKind : 'polygon',
      shape: drawn ? points : storedShape,
    }
    const ok = form.replacesId
      ? await run(() => api.post(`/regions/${form.replacesId}/changes`, body), 'Заявка на изменение отправлена')
      : await run(() => api.post('/regions', body), 'Заявка отправлена администрации')
    if (ok) {
      stop()
      setForm(emptyForm)
      reload()
    }
  }

  return (
    <div className="stack">
      {dialog}

      <div className="row between">
        <div className="row">
          {open ? (
            <button type="button" className="btn" onClick={stop}>
              Закрыть выделение
            </button>
          ) : (
            <button type="button" className="btn diamond" onClick={() => start()}>
              Занять регион
            </button>
          )}
          {limits ? (
            <span className="hint">
              Лимит: {limits.maxRegions} на игрока, один не больше {limits.maxArea.toLocaleString('ru-RU')} блоков
            </span>
          ) : null}
        </div>
      </div>

      {open ? (
        <form className="panel stack" onSubmit={submit}>
          <Segmented
            label="Форма участка"
            value={form.shapeKind}
            items={SHAPES}
            onChange={(id) => {
              setForm({ ...form, shapeKind: id })
              tellMap(selectCommand({ mode: id, color: form.color, convert: true }))
            }}
          />

          <div className="row claim-tools">
            {stage === 'draw' ? (
              <button type="button" className="btn sm" onClick={() => tellMap({ type: 'edit' })}>
                Отменить рисование
              </button>
            ) : (
              <button type="button" className="btn sm" onClick={() => tellMap({ type: 'draw' })}>
                Нарисовать заново
              </button>
            )}
            <button type="button" className="btn sm quiet" onClick={() => tellMap({ type: 'center' })}>
              В центр карты
            </button>
            {drawn && stage !== 'draw' ? (
              <span className={`hint mono${areaProblem ? ' stop' : ''}`}>
                {area.toLocaleString('ru-RU')} блоков{areaProblem ? ` — ${areaProblem}` : ''}
              </span>
            ) : null}
          </div>

          <p className="hint">
            {stage === 'draw'
              ? form.shapeKind === 'rect'
                ? 'Зажмите на карте и растяните прямоугольник.'
                : 'Ставьте точки по углам участка, замкните контур кликом по первой. Esc — убрать последнюю.'
              : form.shapeKind === 'rect'
                ? 'Тяните углы и стороны, регион целиком — зажав внутри.'
                : 'Тяните точки, «+» на стороне добавляет точку, двойной клик по точке удаляет. Регион целиком — зажав внутри.'}
          </p>

          <div className="cols" style={{ gap: 8 }}>
            <label className="field c6">
              <span className="label">Название</span>
              <input className="input" value={form.name} maxLength={32} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </label>
            <label className="field c6">
              <span className="label">Измерение</span>
              <Select
                className="select"
                value={form.dimension}
                onChange={(e) => {
                  const dimension = e.target.value
                  dimensionRef.current = dimension
                  lastKnownMap.current = knownMap(dimension) || lastKnownMap.current
                  setForm({ ...form, dimension })
                  tellMap(selectCommand({ mode: form.shapeKind, color: form.color, map: dimension, reset: true }))
                  setPoints([])
                  setDrawn(false)
                }}
              >
                {(data?.dimensions || []).map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </label>
            <label className="field c6">
              <span className="label">Тип</span>
              <Select className="select" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                {(data?.kinds || []).map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </label>
            <label className="field c6">
              <span className="label">Цвет на карте</span>
              <input
                className="input"
                type="color"
                value={form.color}
                style={{ padding: 3, height: 38, cursor: 'pointer' }}
                onChange={(e) => {
                  const color = e.target.value
                  setForm({ ...form, color })
                  tellMap(selectCommand({ mode: form.shapeKind, color, map: undefined }))
                }}
              />
            </label>
          </div>

          <label className="field">
            <span className="label">Описание</span>
            <textarea
              className="textarea"
              rows={3}
              maxLength={500}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </label>

          {data?.clan ? (
            <label className="toggle">
              <input type="checkbox" checked={form.clan} onChange={(e) => setForm({ ...form, clan: e.target.checked })} />
              <span>
                Привязать к клану {data.clan.name} [{data.clan.tag}]
              </span>
            </label>
          ) : null}

          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn go" type="submit" disabled={busy || !ready || form.name.trim().length < 2}>
              {form.replacesId ? 'Отправить изменение' : 'Отправить заявку'}
            </button>
          </div>
        </form>
      ) : null}

      <div className="rows">
        {!data ? null : !data.regions.length ? (
          <Empty title="Пусто">Пока ни одного региона</Empty>
        ) : (
          data.regions.map((region) => {
            const status = STATUS[region.status] || STATUS.pending
            return (
              <article key={region.id} style={{ alignItems: 'flex-start', padding: '10px 6px', flexWrap: 'wrap' }}>
                <RegionShape shape={region.shape} color={region.color} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="row">
                    <b>{region.name}</b>
                    <Stamp tone={status.tone}>{status.label}</Stamp>
                  </div>
                  <p className="dim" style={{ fontSize: '0.86rem' }}>
                    {region.kindLabel} · {region.dimensionLabel} · {Math.round(region.area).toLocaleString('ru-RU')} блоков
                    {region.clanName ? ` · клан ${region.clanName}` : ''}
                  </p>
                  {region.reviewNote ? <p style={{ fontSize: '0.86rem' }}>Комментарий: {region.reviewNote}</p> : null}
                  <div className="row" style={{ marginTop: 6 }}>
                    {region.status === 'approved' ? (
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() =>
                          start(
                            {
                              name: region.name,
                              description: region.description,
                              color: region.color,
                              kind: region.kind,
                              dimension: region.dimension,
                              shapeKind: 'polygon',
                              clan: Boolean(region.clanId),
                              replacesId: region.id,
                            },
                            region,
                          )
                        }
                      >
                        Изменить
                      </button>
                    ) : null}
                    {region.status === 'approved' || region.status === 'pending' ? (
                      <button
                        type="button"
                        className="btn quiet sm"
                        onClick={async () => {
                          const title = region.status === 'pending' ? 'Отозвать заявку?' : 'Отказаться от региона?'
                          if (await confirm(title, region.name, region.status === 'pending' ? 'Отозвать' : 'Отказаться')) {
                            if (await run(() => api.post(`/regions/${region.id}/abandon`), 'Готово')) reload()
                          }
                        }}
                      >
                        {region.status === 'pending' ? 'Отозвать' : 'Отказаться'}
                      </button>
                    ) : null}
                  </div>
                </div>
              </article>
            )
          })
        )}
      </div>
    </div>
  )
}

