import { useEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { useApi, useTitle } from '../lib/state'
import './Core.css'
import BENCH from './coreBench.json'

/* Сравнение возможностей. Pumpkin — релиз 0.2.2, FerrumC — ветка master (декабрь 2026). */
const COMPARE_COLS = ['MaybeLand', 'Pumpkin', 'FerrumC', 'Ванилла']
const COMPARE = [
  ['Версия', 'Java 26.4', 'Java 26.3', 'Java 1.21.8', 'Java 26.4'],
  ['Многопоточность', 'Параллельно по регионам, порядок тиков ваниллы', 'Свой порядок тиков, расходится с ваниллой', 'Свой порядок тиков, расходится с ваниллой', 'Один поток'],
  ['Генерация мира', 'Полный паритет с ваниллой', 'Есть артефакты', 'Своя, 7 биомов, без структур', 'Эталон'],
  ['Редстоун', 'Полный паритет с ваниллой', 'Свой порядок, сложные механизмы не реализуемы', 'Нет', 'Эталон'],
  ['Мобы и ИИ', 'Полный паритет с ваниллой', 'Нет или примитивные', 'Нет', 'Эталон'],
  [
    'Механики ваниллы',
    'Дюпы TNT, ковров, рельсов, нитей, сыпучих блоков (песок и гравий через портал в Энд), поломка бедрока головой поршня',
    'Нет',
    'Нет',
    'Эталон',
  ],
]

const METHOD = [
  ['Машина', 'AMD Ryzen 9 7900X3D, 12 ядер / 24 потока, 64 ГБ ОЗУ, NVMe, Ubuntu 22.04.'],
  ['Серверы', 'MaybeLand 26.4 — 15.12.2026, ванилла 26.4 на Java 25 с -Xms4G -Xmx16G — 17.12.2026. Один сид мира, прорисовка 20 чанков, симуляция 10.'],
  ['Боты', 'Свой клиент протокола по loopback в изолированной сети, 8 потоков процессора под ботов. Одна расстановка на все прогоны: часть стоит, часть ходит у групп, часть уходит вдаль.'],
  ['Замер', 'Старт, когда все боты встали на свои точки и получили полный обзор (не меньше 1500 чанков), затем 30 с прогрева и 60 с замера.\nЧто делали боты. План один для всех прогонов и всех серверов. Боты расставлены у спавна и четырёх баз.\n• Стоят — 50% (5 / 15 / 25 / 38 / 50 ботов при 10 / 30 / 50 / 75 / 100): стоят на месте группами по 2–8.\n• Ходят — 35% (4 / 10 / 18 / 26 / 35): две трети кружат вокруг своей базы в радиусе 70 блоков, треть ходит между своей базой и ближайшей в радиусе 1000–1630 блоков. Движутся отрезками по 8–21 с: 60% отрезков шагом 4,3 блока/с, 40% бегом 5,6 блока/с, в каждом отрезке меняют направление, в 20% отрезков останавливаются на 2–7 с, через блоки высотой в один блок перепрыгивают.\n• Уходят вдаль — 15% (1 / 5 / 7 / 11 / 15) от края исследованной части мира в сторону неисследованной: половина бежит по прямой бегом 5,6 блока/с, половина летит на элитрах 24 блока/с примерно в 60 блоках над землёй. На 10 ботах вдаль уходит один бот, он бежит.\nБоты заходят с интервалом 120 мс. Блоки не ставят и не ломают, в чат не пишут.\nРежим игры. При расстановке бот включает креатив, телепортируется над своей точкой и опускается на землю. В прогонах MaybeLand и Pumpkin после этого бот возвращался в выживание. В прогонах ваниллы 26.4 сервер держал креатив для всех (gamemode=creative, force-gamemode=true), и для них включён HOLD: вставший на точку бот стоит на месте, пока полный обзор не получат все боты, затем по команде go все начинают своё поведение одновременно.\nМетрики. TPS — прирост игрового времени по time query gametime, делённый на прошедшее реальное время. MSPT и P95 — среднее по ответам tick query каждые 5 с (12 ответов, каждый по последним 100 тикам). «Макс.» — наибольший P99 среди этих ответов. RAM — наибольший RSS процесса сервера за время замера, CPU — процессорное время процесса, делённое на время замера.'],
]

const SERIES = BENCH.servers
const OURS = SERIES[0]
const RIVALS = SERIES.slice(1)
const SIZES = BENCH.sizes

const fmt = (v, d = 1) => (v == null ? '—' : Number(v).toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d }))
const run = (n, key) => {
  const r = BENCH.runs[n]?.[key]
  return r && !r.invalid && !r.crash ? r : null
}

const METRICS = {
  mspt: { title: 'MSPT', unit: 'мс', get: (r) => r.mspt, digits: 1, budget: 50, lower: true },
  p95: { title: 'P95', unit: 'мс', get: (r) => r.p95, digits: 1, lower: true },
  max: { title: 'Макс.', unit: 'мс', get: (r) => r.max, digits: 0, lower: true },
  tps: { title: 'TPS', unit: 'тиков/с', get: (r) => r.tps, digits: 1, fixedTop: 20, lower: false },
  ram: { title: 'RAM', unit: 'ГБ', get: (r) => (r.ram == null ? null : r.ram / 1024), digits: 1, lower: true },
}

function niceMax(v) {
  if (v <= 0) return 1
  const p = Math.pow(10, Math.floor(Math.log10(v)))
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p
  return 10 * p
}

function useWidth(ref, fallback) {
  const [w, setW] = useState(fallback)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return w
}

/* во сколько раз MaybeLand лучше ваниллы по метрике при n ботах */
function gain(metric, n) {
  const a = run(n, OURS.key)
  const b = run(n, 'vanilla')
  if (!a || !b) return null
  const x = metric.get(a)
  const y = metric.get(b)
  if (x == null || y == null || x <= 0 || y <= 0) return null
  return metric.lower ? y / x : x / y
}

function Hero() {
  const items = useMemo(() => {
    const out = []
    for (const [key, label] of [
      ['mspt', 'короче средний тик'],
      ['p95', 'ниже P95 тика'],
      ['max', 'ниже пиковый тик'],
      ['ram', 'меньше памяти'],
    ]) {
      let best = null
      for (const n of SIZES) {
        const g = gain(METRICS[key], n)
        if (g != null && (!best || g > best.g)) best = { g, n }
      }
      if (best && best.g >= 1.15) out.push({ key, label, ...best })
    }
    return out.slice(0, 3)
  }, [])
  if (!items.length) return null
  return (
    <ul className="core-hero" aria-label="Главное">
      {items.map((it) => (
        <li key={it.key}>
          <b>
            ×{fmt(it.g, it.g >= 10 ? 0 : 1)}
          </b>
          <span>{it.label}</span>
          <em>{it.n} ботов</em>
        </li>
      ))}
    </ul>
  )
}

function Legend() {
  return (
    <ul className="core-legend">
      {SERIES.map((s) => (
        <li key={s.key} className={'s-' + s.key}>
          <i aria-hidden="true" />
          {s.name}
        </li>
      ))}
    </ul>
  )
}

/* поединок при выбранном числе ботов: пары полос, как в бенчмарках bun.sh */
function Versus() {
  const avail = SIZES.filter((n) => run(n, OURS.key))
  const [n, setN] = useState(avail[avail.length - 1] ?? SIZES[0])
  const rows = ['mspt', 'p95', 'max', 'ram'].map((k) => {
    const m = METRICS[k]
    const a = run(n, OURS.key)
    return { k, m, a: a ? m.get(a) : null }
  }).filter((r) => r.a != null)
  const notes = RIVALS.map((s) => BENCH.runs[n]?.[s.key]?.crash ? { s, text: BENCH.runs[n][s.key].crash } : null).filter(Boolean)
  return (
    <div className="core-vs">
      <div className="core-vs-head">
        <span className="core-vs-label" id="vs-n">Ботов</span>
        <div className="core-seg" role="radiogroup" aria-labelledby="vs-n">
          {avail.map((v) => (
            <button key={v} type="button" role="radio" aria-checked={v === n} className={v === n ? 'on' : ''} onClick={() => setN(v)}>
              {v}
            </button>
          ))}
        </div>
      </div>
      {notes.length ? (
        <ul className="core-vs-notes">
          {notes.map(({ s, text }) => (
            <li key={s.key} className={'core-vs-down s-' + s.key}><i className={'core-dot s-' + s.key} aria-hidden="true" />{text.startsWith('Сервер') ? text : s.name + ': ' + text}</li>
          ))}
        </ul>
      ) : null}
      <dl className="core-vs-rows">
        {rows.map(({ k, m, a }) => {
          const others = RIVALS.map((s) => { const r = run(n, s.key); return { s, v: r ? m.get(r) : null } })
          const top = Math.max(a, ...others.map((o) => o.v || 0)) || 1
          const best = Math.max(...others.map((o) => o.v || 0))
          const g = best > 0 ? (m.lower ? best / a : a / best) : null
          return (
            <div key={k} className="core-vs-row">
              <dt>
                {m.title} <span>{m.unit}</span>
              </dt>
              <dd>
                <div className="core-vs-bar s-ours">
                  <i style={{ width: (a / top) * 100 + '%' }} />
                  <b>{fmt(a, m.digits)}</b>
                </div>
                {others.map(({ s, v }) => v == null ? null : (
                  <div key={s.key} className={'core-vs-bar s-' + s.key}>
                    <i style={{ width: (v / top) * 100 + '%' }} />
                    <b>{fmt(v, m.digits)}</b>
                  </div>
                ))}
              </dd>
              <dd className="core-vs-x">{g != null && g >= 1.05 ? '×' + fmt(g, g >= 10 ? 0 : 1) : ''}</dd>
            </div>
          )
        })}
      </dl>
    </div>
  )
}

function LineChart({ metric, big }) {
  const ref = useRef(null)
  const W = useWidth(ref, big ? 1100 : 540)
  const narrow = W < 520
  const H = big ? (narrow ? 280 : 380) : narrow ? 220 : 250
  const pad = { l: narrow ? 34 : 44, r: narrow ? 14 : 22, t: 26, b: 34 }
  const vals = []
  for (const n of SIZES) for (const s of SERIES) { const r = run(n, s.key); const v = r ? metric.get(r) : null; if (v != null) vals.push(v) }
  const top = metric.fixedTop ? Math.max(metric.fixedTop * 1.1, ...vals) : niceMax(Math.max(...vals, metric.budget || 0) * 1.1)
  const ih = H - pad.t - pad.b
  const iw = W - pad.l - pad.r
  const x = (i) => pad.l + (SIZES.length === 1 ? iw / 2 : (i / (SIZES.length - 1)) * iw)
  const y = (v) => pad.t + ih - (v / top) * ih
  const ticks = metric.fixedTop ? [0, 5, 10, 15, 20] : [0, 0.25, 0.5, 0.75, 1].map((f) => f * top)
  const pts = SERIES.map((s) => ({
    s,
    p: SIZES.map((n, i) => { const r = run(n, s.key); const v = r ? metric.get(r) : null; return v == null ? null : { i, v, X: x(i), Y: y(v) } }).filter(Boolean),
  }))
  const path = (p) => p.map((q, j) => (j ? 'L' : 'M') + q.X.toFixed(1) + ' ' + q.Y.toFixed(1)).join(' ')
  const area = (p) => (p.length ? path(p) + ' L' + p[p.length - 1].X.toFixed(1) + ' ' + (pad.t + ih) + ' L' + p[0].X.toFixed(1) + ' ' + (pad.t + ih) + ' Z' : '')
  const labels = {}
  const LW = 34
  const LH = 13
  for (const n of SIZES) {
    const i = SIZES.indexOf(n)
    const here = pts.map(({ s, p }, si) => { const q = p.find((o) => o.i === i); return q ? { si, q } : null }).filter(Boolean)
    const placed = []
    here.sort((x, z) => (x.si === 0 ? 0 : 1) - (z.si === 0 ? 0 : 1) || x.q.Y - z.q.Y)
    for (const { si, q } of here) {
      const dup = placed.some((pl) => fmt(pl.v, metric.digits) === fmt(q.v, metric.digits) && Math.abs(pl.Y - q.Y) < 3)
      if (dup) { labels[si + ':' + i] = null; continue }
      let best = null
      for (const dx of [0, -18, 18, -36, 36]) {
        for (let step = 0; step < 5; step++) {
          for (const dir of [-1, 1]) {
            const y = dir < 0 ? q.Y - 9 - step * LH : q.Y + 17 + step * LH
            if (y < pad.t - 14 || y > pad.t + ih + 6) continue
            const cx = q.X + dx
            const hitLabel = placed.some((pl) => Math.abs(pl.ly - y) < LH && Math.abs(pl.cx - cx) < LW)
            const hitPoint = here.some((h) => Math.abs(h.q.Y - (y - 4)) < 7 && Math.abs(h.q.X - cx) < LW / 2 + 5)
            const cost = step * 2 + (dx ? 1 + Math.abs(dx) / 18 : 0) + (dir > 0 ? 0.5 : 0)
            if (!hitLabel && !hitPoint && (best == null || cost < best.cost)) best = { dx, y, cost }
          }
        }
        if (best && best.cost <= 1.5) break
      }
      if (!best) best = { dx: 0, y: q.Y - 9 }
      placed.push({ ly: best.y, cx: q.X + best.dx, Y: q.Y, v: q.v })
      labels[si + ':' + i] = { y: best.y, dx: best.dx }
    }
  }
  const label = (si, q) => labels[si + ':' + q.i]
  return (
    <figure className={'core-chart' + (big ? ' big' : '')}>
      <figcaption>
        <span className="core-chart-title">{metric.title}</span>
        <span className="core-chart-unit">{metric.unit} · {metric.lower ? 'меньше — лучше' : 'больше — лучше'}</span>
      </figcaption>
      <div ref={ref} className="core-chart-box">
        <svg viewBox={'0 0 ' + W + ' ' + H} width={W} height={H} role="img" aria-label={metric.title + ' по числу ботов'}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="grid" />
              <text x={pad.l - 8} y={y(t)} className="tick" textAnchor="end" dominantBaseline="middle">{fmt(t, Number.isInteger(t) ? 0 : 1)}</text>
            </g>
          ))}
          {SIZES.map((n, i) => (
            <text key={n} x={x(i)} y={H - 10} className="xlab" textAnchor="middle">{n}</text>
          ))}
          {metric.budget ? (
            <g>
              <line x1={pad.l} x2={W - pad.r} y1={y(metric.budget)} y2={y(metric.budget)} className="budget" />
              <text x={W - pad.r} y={y(metric.budget) - 6} className="budget-t" textAnchor="end">50 мс — предел тика</text>
            </g>
          ) : null}
          {pts.map(({ s, p }) => (
            <g key={s.key} className={'s-' + s.key}>
              {s.key === OURS.key ? <path d={area(p)} className="area" /> : null}
              <path d={path(p)} className="ln" />
            </g>
          ))}
          {pts.map(({ s, p }, si) => (
            <g key={s.key} className={'s-' + s.key}>
              {p.map((q) => {
                const L = narrow && !big ? null : label(si, q)
                return (
                  <g key={q.i}>
                    <rect x={q.X - 4} y={q.Y - 4} width={8} height={8} className="pt" />
                    {L ? <text x={q.X + (L.dx || 0)} y={L.y} className="val" textAnchor="middle">{fmt(q.v, metric.digits)}</text> : null}
                  </g>
                )
              })}
            </g>
          ))}
        </svg>
      </div>
    </figure>
  )
}

function BenchTable() {
  return (
    <details className="core-details">
      <summary>Все значения</summary>
      <div className="core-scroll" tabIndex={0} role="region" aria-label="Таблица замеров">
        <table className="core-t core-bench">
          <thead>
            <tr>
              <th scope="col">Ботов</th>
              <th scope="col">Сервер</th>
              <th scope="col" className="num">TPS</th>
              <th scope="col" className="num">MSPT, мс</th>
              <th scope="col" className="num">P95, мс</th>
              <th scope="col" className="num">Макс., мс</th>
              <th scope="col" className="num">RAM, ГБ</th>
              <th scope="col" className="num">CPU, ядра</th>
            </tr>
          </thead>
          {SIZES.map((n) => {
            const rows = SERIES.filter((s) => run(n, s.key) || BENCH.runs[n]?.[s.key]?.crash || BENCH.runs[n]?.[s.key])
            return (
              <tbody key={n}>
                {rows.map((s, i) => {
                  const r = run(n, s.key)
                  if (!r) {
                    return (
                      <tr key={s.key} className={i === 0 ? 'first' : ''}>
                        {i === 0 ? <th scope="rowgroup" rowSpan={rows.length} className="core-n">{n}</th> : null}
                        <th scope="row"><i className={'core-dot s-' + s.key} aria-hidden="true" />{s.name}</th>
                        <td colSpan={6} className="core-crash">{BENCH.runs[n][s.key].crash}</td>
                      </tr>
                    )
                  }
                  return (
                    <tr key={s.key} className={(s.key === OURS.key ? 'ours' : '') + (i === 0 ? ' first' : '')}>
                      {i === 0 ? <th scope="rowgroup" rowSpan={rows.length} className="core-n">{n}</th> : null}
                      <th scope="row"><i className={'core-dot s-' + s.key} aria-hidden="true" />{s.name}</th>
                      <td className="num">{fmt(r.tps)}</td>
                      <td className="num">{fmt(r.mspt)}</td>
                      <td className="num">{fmt(r.p95)}</td>
                      <td className="num">{fmt(r.max)}</td>
                      <td className="num">{r.ram == null ? '—' : fmt(r.ram / 1024)}</td>
                      <td className="num">{fmt(r.cpu)}</td>
                    </tr>
                  )
                })}
              </tbody>
            )
          })}
        </table>
      </div>
    </details>
  )
}

function Compare() {
  return (
    <div className="core-scroll" tabIndex={0} role="region" aria-label="Сравнение возможностей">
      <table className="core-t core-cmp">
        <thead>
          <tr>
            <th scope="col" aria-label="Параметр" />
            {COMPARE_COLS.map((name, i) => (
              <th key={name} scope="col" className={i === 0 ? 'ours' : undefined}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {COMPARE.map(([row, ...cells]) => (
            <tr key={row}>
              <th scope="row">{row}</th>
              {cells.map((text, i) => (
                <td key={i} className={i === 0 ? 'ours' : undefined}>
                  {text}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Showcase({ media, caption }) {
  const ref = useRef(null)
  const reduce = useReducedMotion()
  const isVideo = media.type === 'video'

  useEffect(() => {
    const video = ref.current
    if (!isVideo || !video || reduce || typeof IntersectionObserver === 'undefined') return undefined
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) video.play().catch(() => {})
        else video.pause()
      },
      { threshold: 0.35 },
    )
    io.observe(video)
    return () => io.disconnect()
  }, [isVideo, reduce, media.url])

  const ratio = media.width && media.height ? media.width + ' / ' + media.height : '16 / 9'

  return (
    <figure className="core-show" style={{ maxWidth: media.width ? media.width + 'px' : undefined }}>
      <div className="core-show-media" style={{ aspectRatio: ratio }}>
        {isVideo ? (
          <video ref={ref} src={media.url} width={media.width || undefined} height={media.height || undefined} muted loop playsInline preload="none" controls={Boolean(reduce)} aria-label="Видео" />
        ) : (
          <img src={media.url} width={media.width || undefined} height={media.height || undefined} loading="lazy" decoding="async" alt="" />
        )}
      </div>
      {caption ? <figcaption className="core-cap">{caption}</figcaption> : null}
    </figure>
  )
}

export function CorePage() {
  useTitle('Исключительная производительность')
  const { data } = useApi('/core')
  const media = data?.media
  const caption = data?.caption

  return (
    <div className="stack core">
      <header className="pagehead core-head">
        <h1>Исключительная производительность</h1>
        <p className="core-sub">Maybeland это первое в мире полноценное ядро для Minecraft, написанное на языке программирования Rust, куда с дотошностью были перенесены все механики обычного minecraft, вплоть до багов</p>
      </header>

      <Hero />

      <section className="core-sec" aria-labelledby="vs">
        <div className="core-sec-head">
          <h2 id="vs">Лицом к лицу</h2>
          <Legend />
        </div>
        <Versus />
      </section>

      <section className="core-sec" aria-labelledby="bench">
        <div className="core-sec-head">
          <h2 id="bench">Рост нагрузки</h2>
        </div>
        <LineChart metric={METRICS.mspt} big />
        <div className="core-chart-row">
          <LineChart metric={METRICS.tps} />
          <LineChart metric={METRICS.ram} />
        </div>
        <BenchTable />
      </section>

      <section className="core-sec" aria-labelledby="method">
        <h2 id="method">Как тестировали</h2>
        <dl className="core-method">
          {METHOD.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd style={{ whiteSpace: 'pre-line' }}>{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="core-sec" aria-labelledby="compare">
        <h2 id="compare">Сравнение возможностей</h2>
        <Compare />
      </section>

      {media ? (
        <section className="core-sec">
          <Showcase media={media} caption={caption} />
        </section>
      ) : null}
    </div>
  )
}
