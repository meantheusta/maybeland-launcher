import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { renderMarkdown } from '../lib/markdown'
import { renderRich } from '../lib/rich.js'
import { useApi, useSession, useTitle } from '../lib/state'
import { DelayedLoading, ErrorNote, Icon } from '../ui/kit'
import { Item, Reveal, Stagger, motion, press } from '../ui/motion'
import './Mods.css'

const LOADERS = [
  ['fabric', 'Fabric'],
  ['neoforge', 'NeoForge'],
]
const KEY = 'ml-loader'

/** Выбор загрузчика общий для всех карточек и помнится между заходами. */
function useLoader() {
  const [loader, setLoader] = useState('fabric')
  useEffect(() => {
    try {
      setLoader(localStorage.getItem(KEY) || 'fabric')
    } catch { /* browser storage unavailable */ }
    const sync = (event) => event.detail && setLoader(event.detail)
    window.addEventListener('ml-loader', sync)
    return () => window.removeEventListener('ml-loader', sync)
  }, [])
  const choose = (next) => {
    try {
      localStorage.setItem(KEY, next)
    } catch {
      /* приватный режим */
    }
    window.dispatchEvent(new CustomEvent('ml-loader', { detail: next }))
  }
  return [loader, choose]
}

const compact = new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 1 })

function ModCard({ mod, mcVersion, loader, onLoader }) {
  const available = LOADERS.filter(([id]) => mod.builds?.[id])
  const current = mod.builds?.[loader] ? loader : available[0]?.[0] || loader
  const build = mod.builds?.[current]

  return (
    <motion.article className="mod-card" {...press} style={mod.color ? { '--mod-tint': mod.color } : undefined}>
      <a className={`mod-art${mod.image ? '' : ' is-icon'}`} href={mod.url} target="_blank" rel="noreferrer" tabIndex={-1} aria-hidden="true">
        {mod.image ? <img src={mod.image} alt="" loading="lazy" /> : null}
        {mod.icon ? <img className="mod-icon" src={mod.icon} alt="" loading="lazy" /> : null}
      </a>
      <div className="mod-body">
        <header className="mod-head">
          <h3>
            <a href={mod.url} target="_blank" rel="noreferrer">
              {mod.title}
            </a>
          </h3>
          <a className="mod-ext" href={mod.url} target="_blank" rel="noreferrer" title="Страница на Modrinth">
            Modrinth <Icon name="external" size={12} />
          </a>
        </header>
        {mod.description ? <p className="mod-desc">{mod.description}</p> : null}
        <footer className="mod-foot">
          <div className="seg mod-seg" role="group" aria-label="Загрузчик">
            {LOADERS.map(([id, label]) => {
              const has = Boolean(mod.builds?.[id])
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={current === id}
                  disabled={!has}
                  title={has ? `${label} · ${mod.builds[id].version}` : `Нет сборки ${label} под ${mcVersion}`}
                  onClick={() => onLoader(id)}
                >
                  {label}
                </button>
              )
            })}
          </div>
          {build ? (
            <motion.a className="btn go sm mod-get" href={build.url} {...press} title={build.file}>
              <Icon name="download" size={14} /> Скачать
            </motion.a>
          ) : (
            <span className="badge warn">нет под {mcVersion}</span>
          )}
        </footer>
        {build ? (
          <p className="mod-file mono">
            {build.file}
            {mod.downloads ? <span> · {compact.format(mod.downloads)} загрузок</span> : null}
          </p>
        ) : null}
      </div>
    </motion.article>
  )
}

function PackCard({ pack, loader, onLoader }) {
  const files = pack.files || []
  const byLoader = {}
  for (const file of files) {
    if (file.loader) byLoader[file.loader] = file
  }
  const hasLoaders = Boolean(byLoader.fabric || byLoader.neoforge)
  const current = byLoader[loader] ? loader : (byLoader.fabric ? 'fabric' : byLoader.neoforge ? 'neoforge' : '')
  const build = hasLoaders ? byLoader[current] : files[0]

  return (
    <motion.article className="mod-card" {...press}>
      <div className={`mod-art${pack.image ? '' : ' is-icon'}`}>
        {pack.image ? <img src={pack.image} alt="" loading="lazy" /> : null}
      </div>
      <div className="mod-body">
        <header className="mod-head">
          <h3>{pack.title}</h3>
        </header>
        {pack.description ? <div className="mod-desc prose" dangerouslySetInnerHTML={{ __html: renderRich(pack.description) }} /> : null}
        <footer className="mod-foot">
          {hasLoaders ? (
            <div className="seg mod-seg" role="group" aria-label="Загрузчик">
              {[['fabric', 'Fabric'], ['neoforge', 'NeoForge']].map(([id, label]) => (
                <button key={id} type="button" aria-pressed={current === id} disabled={!byLoader[id]} onClick={() => onLoader(id)}>
                  {label}
                </button>
              ))}
            </div>
          ) : null}
          {build ? (
            <motion.a className="btn go sm mod-get" href={build.url} {...press} title={build.name}>
              <Icon name="download" size={14} /> Скачать
            </motion.a>
          ) : (
            <span className="badge">файла нет</span>
          )}
        </footer>
        {build ? <p className="mod-file mono">{build.name}</p> : null}
        {!hasLoaders && files.length > 1
          ? files.slice(1).map((file) => (
              <p className="mod-file mono" key={file.id}>
                <a href={file.url}>{file.name}</a>
              </p>
            ))
          : null}
      </div>
    </motion.article>
  )
}

function split(body) {
  const at = body.search(/^## /m)
  return at < 0 ? [body, ''] : [body.slice(0, at), body.slice(at)]
}

export function ModsPage() {
  const { data: pageData, error: pageError } = useApi('/pages/mods')
  const { data, error } = useApi('/mods')
  const { data: packsData, error: packsError } = useApi('/packs')
  const [loader, setLoader] = useLoader()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'packs' ? 'packs' : 'mods'
  const page = pageData?.page
  useTitle(tab === 'packs' ? 'Сборки' : page?.title || 'Моды')

  const list = data?.mods || []
  const groups = []
  for (const mod of list) {
    const name = mod.category || 'Другое'
    let group = groups.find((g) => g.name === name)
    if (!group) groups.push((group = { name, mods: [] }))
    group.mods.push(mod)
  }
  const [intro, rest] = split(page?.body || '')
  const packList = packsData?.packs || []
  const switchTab = (next) => {
    const copy = new URLSearchParams(params)
    if (next === 'packs') copy.set('tab', 'packs')
    else copy.delete('tab')
    setParams(copy, { replace: true })
  }

  const errorNote = pageError || error || packsError
  const loading = tab === 'mods' ? (!page || !data) && !pageError && !error : !packsData && !packsError

  return (
    <div className="stack mods-page" style={{ gap: 14 }}>
      {errorNote ? <ErrorNote error={errorNote} /> : null}
      <DelayedLoading show={loading} />

      <header className="pagehead">
        <h1>{tab === 'packs' ? 'Сборки' : page?.title || 'Моды'}</h1>
      </header>

      <div className="seg mods-tabs" role="tablist" aria-label="Моды и сборки">
        <button type="button" role="tab" aria-selected={tab === 'mods'} onClick={() => switchTab('mods')}>
          Моды
        </button>
        <button type="button" role="tab" aria-selected={tab === 'packs'} onClick={() => switchTab('packs')}>
          Сборки
        </button>
      </div>

      {tab === 'mods' && page && data ? (
        <>
          {intro.trim() ? <div className="prose mods-intro" dangerouslySetInnerHTML={{ __html: renderMarkdown(intro) }} /> : null}
          {groups.map((group) => (
            <Reveal as="section" className="mods-group" key={group.name}>
              <header className="sec-head">
                <h2>{group.name}</h2>
                <span className="sec-count num">{group.mods.length}</span>
              </header>
              <Stagger className="mods-grid" gap={0.06}>
                {group.mods.map((mod) => (
                  <Item key={mod.id}>
                    <ModCard mod={mod} mcVersion={data.mcVersion} loader={loader} onLoader={setLoader} />
                  </Item>
                ))}
              </Stagger>
            </Reveal>
          ))}
          {rest.trim() ? (
            <Reveal className="panel mods-rules">
              <div className="prose" dangerouslySetInnerHTML={{ __html: renderMarkdown(rest) }} />
            </Reveal>
          ) : null}
        </>
      ) : null}

      {tab === 'packs' && packsData ? (
        packList.length ? (
          <Stagger className="mods-grid" gap={0.06}>
            {packList.map((pack) => (
              <Item key={pack.id}>
                <PackCard pack={pack} loader={loader} onLoader={setLoader} />
              </Item>
            ))}
          </Stagger>
        ) : (
          <p className="dim">Сборок пока нет.</p>
        )
      ) : null}
    </div>
  )
}
