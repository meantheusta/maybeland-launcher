import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { ago, plural } from '../lib/format'
import { useAction, useApi, useLive, useSession, useTitle } from '../lib/state'
import { isNickname } from '../lib/validate'
import { MAP_SOURCE, mapOrigin, postMap, regionHash } from '../regions/mapChannel'
import { RegionShape } from '../regions/Shape'
import { Checkbox } from '../ui/controls'
import { Empty, ErrorNote, Icon, Loading, OfflineNotice, Stamp, useConfirm } from '../ui/kit'
import './Regions.css'
import { Select } from '../ui/Select.jsx'

/* Статусы заявок. */
const STATUS = {
  pending: { label: 'На рассмотрении', tone: 'info' },
  approved: { label: 'Одобрен', tone: 'on' },
  rejected: { label: 'Отклонён', tone: 'stop' },
  applied: { label: 'Изменение принято', tone: 'on' },
  withdrawn: { label: 'Снят', tone: '' },
}

/* Те же типы, что в общая схема. */
const KINDS = [
  ['base', 'База'],
  ['city', 'Город'],
  ['shop', 'Магазин'],
  ['farm', 'Ферма'],
  ['other', 'Другое'],
]

const LIMITS = [
  ['maxRegions', 'Регионов у игрока'],
  ['maxArea', 'Площадь одного'],
  ['maxTotalArea', 'Площадь всего'],
  ['minArea', 'Минимум'],
  ['maxVertices', 'Точек полигона'],
]

const stampOf = (region) => STATUS[region.status] || STATUS.pending

const blocks = (value) => Math.round(Number(value) || 0).toLocaleString('ru-RU')

const canEdit = (region) => region.status === 'approved' || region.status === 'pending'

/** Личный стол регионов. Заявки рисуются на карте, здесь — учёт и ответы. */
export function RegionsPage() {
  useTitle('Регионы')
  return <RegionsDesk />
}

function RegionsDesk() {
  const [selected, setSelected] = useState("")
  const list = useApi("/regions/mine", [])
  const map = useApi("/map")
  const { online } = useLive()
  const regions = list.data?.regions || []
  const current = regions.find((region) => region.id === selected) || null
  const viewerUrl = map.data?.viewerUrl || ""
  const live = online === true
  const gone = () => { setSelected(""); list.reload() }
  return (
    <div className="stack">
      <header className="pagehead">
        <div><p className="crumb">Мастерская</p><h1>Регионы</h1></div>
        <div className="row"><Link className="btn go sm" to="/map">Нарисовать на карте</Link></div>
      </header>
      {list.error ? <ErrorNote error={list.error} /> : null}
      {!list.data ? (list.error ? null : <Loading />) : (
        <div className="region-desk">
          <section className="panel flush">
            <h2 className="title">Мои регионы<span className="aside">{regions.length}</span></h2>
            <div className="body">
              {regions.length ? (
                <RegionTable regions={regions} selected={selected} onSelect={setSelected} />
              ) : (
                <Empty title="Пока ни одного">Контур рисуется на карте — там же собирается заявка.</Empty>
              )}
            </div>
          </section>
          <div className="stack">
            {current ? (
              <MineRegionPanel key={current.id} region={current} viewerUrl={viewerUrl} live={live} onGone={gone} />
            ) : (<><LimitsCard limits={list.data?.limits} /><StepsCard /></>)}
          </div>
        </div>
      )}
    </div>
  )
}

/* ---- список ------------------------------------------------------------- */

function RegionTable({ regions, selected, onSelect }) {
  return (
    <div style={{ overflowX: 'auto' }}>
      <table className="table region-table">
        <thead>
          <tr>
            <th>Регион</th>
            <th>Статус</th>
            <th className="hide-sm">Тип</th>
            <th>Мир</th>
            <th>Площадь</th>
            <th className="hide-sm">Обновлён</th>
          </tr>
        </thead>
        <tbody>
          {regions.map((region) => {
            const stamp = stampOf(region)
            const here = selected === region.id
            return (
              <tr key={region.id} className={here ? 'region-on' : ''}>
                <td>
                  <button
                    type="button"
                    className="region-pick"
                    aria-pressed={here}
                    title={region.name}
                    onClick={() => onSelect(region.id)}
                  >
                    <span className="region-thumb" aria-hidden="true">
                      <RegionShape shape={region.shape} color={region.color} className="region-shape region-shape-sm" />
                    </span>
                    <span className="region-name">{region.name}</span>
                  </button>
                </td>
                <td>
                  <Stamp tone={stamp.tone}>{stamp.label}</Stamp>
                </td>
                <td className="dim">{region.kindLabel}</td>
                <td>{region.dimensionLabel}</td>
                <td className="num">{blocks(region.area)}</td>
                <td className="faint hide-sm">{ago(region.updatedAt)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/* ---- общие куски панели -------------------------------------------------- */

function RegionMeta({ region }) {
  return (
    <div className="stack" style={{ gap: 2 }}>
      <p className="dim" style={{ fontSize: '0.88rem' }}>
        {region.kindLabel} · {region.dimensionLabel} · {blocks(region.area)} блоков
        {region.clanName ? ` · клан ${region.clanName}${region.clanTag ? ` [${region.clanTag}]` : ''}` : ''}
        {region.replacesId ? ' · заявка на изменение' : ''}
      </p>
      <p className="hint">обновлён {ago(region.updatedAt)}</p>
    </div>
  )
}

/** Контур на живой карте; если карта недоступна — плоская схема. */
function RegionPreview({ region, viewerUrl, live }) {
  const [onMap, setOnMap] = useState(true)
  const frame = useRef(null)
  const hasShape = Boolean(region.shape?.length)
  const canMap = Boolean(live && viewerUrl && hasShape)

  useEffect(() => {
    if (!canMap || !onMap) return undefined
    const iframe = frame.current
    if (!iframe) return undefined
    const origin = mapOrigin(viewerUrl)
    const preview = () =>
      postMap(iframe, viewerUrl, {
        type: 'preview',
        map: region.dimension,
        shape: region.shape,
        y: region.y,
        color: region.color,
        label: region.name,
      })
    /* Скрипт регионов BlueMap подключается уже после события load у iframe,
       поэтому preview по load теряется. Шлём hello, пока карта не ответит
       ready/map, и только тогда рисуем контур; hello контур не стирает. */
    let answered = false
    let drawn = false
    const hello = () => {
      if (!answered) postMap(iframe, viewerUrl, { type: 'hello' })
    }
    const onLoad = () => {
      answered = false
      drawn = false
      hello()
    }
    const onMessage = (event) => {
      if (!origin || event.origin !== origin || event.source !== iframe.contentWindow) return
      const data = event.data
      if (!data || data.source !== MAP_SOURCE) return
      if (data.type !== 'ready' && data.type !== 'map') return
      answered = true
      // На preview карта тоже отвечает ready — повторно не шлём, иначе будет цикл.
      if (data.type === 'ready' && drawn) return
      drawn = true
      preview()
    }
    window.addEventListener('message', onMessage)
    iframe.addEventListener('load', onLoad)
    hello()
    const retry = setInterval(hello, 500)
    return () => {
      clearInterval(retry)
      window.removeEventListener('message', onMessage)
      iframe.removeEventListener('load', onLoad)
    }
  }, [canMap, onMap, viewerUrl, region])

  const showFrame = canMap && onMap

  return (
    <div className="stack" style={{ gap: 8 }}>
      {canMap ? (
        <Checkbox
          checked={onMap}
          onChange={setOnMap}
          label="Показывать на карте"
          hint={onMap ? 'контур подсвечен на живой карте' : 'плоская схема участка'}
        />
      ) : null}

      {showFrame ? (
        <div className="map-frame region-frame">
          <iframe ref={frame} title={`${region.name} на карте`} src={`${viewerUrl}${regionHash(region)}`} loading="lazy" />
        </div>
      ) : hasShape ? (
        <RegionShape shape={region.shape} color={region.color} className="region-shape region-shape-wide" />
      ) : null}

      {!canMap && hasShape ? (
        <p className="hint">Карта поднимется вместе с сервером — пока контур показан схемой.</p>
      ) : null}
    </div>
  )
}

/* ---- панель игрока ------------------------------------------------------ */

function MineRegionPanel({ region, viewerUrl, live, onGone }) {
  const stamp = stampOf(region)
  const [run, busy] = useAction()
  const [confirm, dialog] = useConfirm()
  const canLeave = region.status === 'approved' || region.status === 'pending'

  const leave = async () => {
    const pending = region.status === 'pending'
    const title = pending ? 'Отозвать заявку?' : 'Отказаться от региона?'
    const action = pending ? 'Отозвать' : 'Отказаться'
    if (!(await confirm(title, region.name, action))) return
    const ok = await run(
      () => api.post(`/regions/${api.enc(region.id)}/abandon`),
      pending ? 'Заявка отозвана' : 'Регион освобождён',
    )
    if (ok) onGone()
  }

  return (
    <section className="panel stack">
      {dialog}
      <div className="row between">
        <h2>{region.name}</h2>
        <Stamp tone={stamp.tone}>{stamp.label}</Stamp>
      </div>

      <RegionMeta region={region} />

      {region.description ? <p style={{ fontSize: '0.9rem' }}>{region.description}</p> : null}

      {region.reviewNote ? (
        <p className="region-note">
          <b>Ответ:</b> {region.reviewNote}
        </p>
      ) : null}

      <RegionPreview region={region} viewerUrl={viewerUrl} live={live} />

      {canLeave ? (
        <div className="row">
          <button type="button" className="btn quiet sm" disabled={busy} onClick={leave}>
            {region.status === 'pending' ? 'Отозвать заявку' : 'Отказаться от региона'}
          </button>
          {region.status === 'approved' ? (
            <Link className="btn sm" to="/map">
              Открыть на карте
            </Link>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

/* ---- панель администратора ---------------------------------------------- */

function LimitsCard({ limits }) {
  if (!limits) return null
  return (
    <section className="panel flush">
      <h2 className="title">Лимиты</h2>
      <div className="body stack" style={{ gap: 6 }}>
        <p className="dim" style={{ fontSize: '0.9rem' }}>
          {limits.maxRegions} {plural(limits.maxRegions, 'регион', 'региона', 'регионов')} на игрока, каждый до{' '}
          {blocks(limits.maxArea)} блоков, вместе до {blocks(limits.maxTotalArea)}.
        </p>
        <p className="hint">
          Минимум {blocks(limits.minArea)} блоков · контур до {limits.maxVertices} точек.
        </p>
      </div>
    </section>
  )
}

function StepsCard() {
  return (
    <section className="panel flush">
      <h2 className="title">Как это работает</h2>
      <div className="body">
        <ol className="region-steps">
          <li>Обведите участок на карте — прямоугольником или полигоном.</li>
          <li>Заполните название, тип и цвет, отправьте заявку.</li>
          <li>Администратор одобрит её или напишет, что поправить: ответ придёт в личные сообщения.</li>
          <li>Одобренный регион появится на карте. Заявку можно отозвать, а регион — освободить.</li>
        </ol>
      </div>
    </section>
  )
}
