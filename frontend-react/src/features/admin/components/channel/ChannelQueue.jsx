// What the factory posts next, in order: objects, market news and articles take turns.
const KIND = { object: "Об'єкт", article: 'Стаття', news: 'Новина' }
const DATE = new Intl.DateTimeFormat('uk-UA', { day: '2-digit', month: '2-digit' })

function ChannelQueue({ items }) {
  return (
    <section className="ch-card ch-queue" aria-label="Черга">
      <h3>Далі в каналі</h3>
      {!items.length ? <p className="ch-muted">Черга порожня: нових об'єктів, статей і новин за обраний період немає.</p> : null}
      <ol>
        {items.map((item, n) => (
          <li key={`${item.kind}-${item.id}`}>
            <span className="ch-q__n">{n + 1}</span>
            {item.image ? <img src={item.image} alt="" loading="lazy" /> : <span className="ch-q__ph" aria-hidden="true"></span>}
            <div>
              <a href={item.url} target="_blank" rel="noopener noreferrer">{item.title}</a>
              <small>
                <span className={`ch-kind ch-kind--${item.kind}`}>{KIND[item.kind] || item.kind}</span>
                {item.telegraph ? <span className="ch-kind ch-kind--tgph">Telegraph</span> : null}
                {item.source ? `${item.source} · ` : ''}{item.date ? DATE.format(new Date(item.date)) : ''}
              </small>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

export default ChannelQueue
