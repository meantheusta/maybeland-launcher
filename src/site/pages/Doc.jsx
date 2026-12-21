import { Link } from 'react-router-dom'
import { renderRich, richToc } from '../lib/rich.js'
import { useApi, useSession, useTitle } from '../lib/state'
import { DelayedLoading, ErrorNote } from '../ui/kit'

const DOC_TITLES = { rules: 'Правила', faq: 'FAQ', mods: 'Моды' }

export function DocPage({ slug }) {
  const { data, error } = useApi(`/pages/${slug}`)
  
  const page = data?.page
  useTitle(page?.title || DOC_TITLES[slug] || '')
  const toc = page ? richToc(page.body) : []
  const body = page ? <article className="prose" dangerouslySetInnerHTML={{ __html: renderRich(page.body) }} /> : null

  return (
    <div className="stack" style={{ gap: 14 }}>
      {error ? <ErrorNote error={error} /> : null}
      <DelayedLoading show={!page && !error} />

      {page ? (
        <>
          <header className="pagehead">
            <h1>{page.title}</h1>
            
          </header>

          {toc.length ? (
            <div className="doc-layout">
              {body}
              <nav className="toc" aria-label="Разделы">
                {toc.map((item) => (
                  <a key={item.id} href={`#${item.id}`}>
                    {item.text}
                  </a>
                ))}
              </nav>
            </div>
          ) : (
            <div className="panel">{body}</div>
          )}
        </>
      ) : null}
    </div>
  )
}
