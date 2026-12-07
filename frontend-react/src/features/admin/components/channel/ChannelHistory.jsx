// What already went out: when, what, by the factory or by whom, link to the post and to the Telegraph page.
const WHEN = new Intl.DateTimeFormat('uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

function ChannelHistory({ posts }) {
  return (
    <section className="ch-card ch-history" aria-label="Історія постів">
      <h3>Історія</h3>
      {!posts.length ? <p className="ch-muted">Постів ще не було.</p> : null}
      <ul>
        {posts.map((p) => (
          <li key={p.id} className={p.status === 'sent' ? 'is-ok' : 'is-bad'}>
            <span className="ch-h__dot" aria-hidden="true"></span>
            <div>
              <b>{p.title || '-'}</b>
              <small>
                {WHEN.format(new Date(p.at))} · {({ object: "об'єкт", article: 'стаття', news: 'новина' })[p.kind] || p.kind} ·{' '}
                {p.auto ? `фабрика, слот ${p.slot}` : (p.author || 'вручну')}
                {p.url ? <> · <a href={p.url} target="_blank" rel="noopener noreferrer">пост</a></> : null}
                {p.telegraph_url ? <> · <a href={p.telegraph_url} target="_blank" rel="noopener noreferrer">Telegraph</a></> : null}
              </small>
              {p.status !== 'sent' ? <em>{p.error}</em> : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default ChannelHistory
