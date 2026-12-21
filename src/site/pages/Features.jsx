import { Link } from 'react-router-dom'
import { renderRich } from '../lib/rich.js'
import { useApi, useSession, useTitle } from '../lib/state'
import { DelayedLoading, ErrorNote, Icon } from '../ui/kit'
import { Item, Reveal, Stagger, motion, press } from '../ui/motion'
import './Features.css'

function FeatureCard({ item }) {
  return (
    <motion.article className="feat-card" {...press}>
      {item.image ? (
        <div className="feat-art">
          <img src={item.image} alt="" loading="lazy" />
        </div>
      ) : null}
      <div className="feat-body">
        <h2>{item.title}</h2>
        {item.description ? <div className="feat-desc prose" dangerouslySetInnerHTML={{ __html: renderRich(item.description) }} /> : null}
      </div>
    </motion.article>
  )
}

export function FeaturesPage() {
  const { data, error } = useApi('/features')
  
  const list = data?.features || []
  useTitle('Фишки')

  return (
    <div className="stack feat-page" style={{ gap: 14 }}>
      {error ? <ErrorNote error={error} /> : null}
      <DelayedLoading show={!data && !error} />
      {data ? (
        <>
          <header className="pagehead">
            <h1>Фишки</h1>
            
          </header>
          {list.length ? (
            <Stagger className="feat-grid" gap={0.06}>
              {list.map((item) => (
                <Item key={item.id}>
                  <FeatureCard item={item} />
                </Item>
              ))}
            </Stagger>
          ) : (
            <p className="dim">Пока пусто.</p>
          )}
        </>
      ) : null}
    </div>
  )
}
