// What the factory posts next, in order: objects and articles take turns.
const DATE = new Intl.DateTimeFormat('uk-UA', { day: '2-digit', month: '2-digit' })

function ChannelQueue({ items }) {
  return (
    <section className="ch-card ch-queue" aria-label="Черга">
      <h3>Далі в каналі</h3>
      {!items.length ? <p className="ch-muted">Черга порожня: нових об'єктів і статей за обраний період немає.</p> : null}
      <ol>
        {items.map((item, n) => (
          <li key={`${item.kind}-${item.id}`}>
            <span className="ch-q__n">{n + 1}</span>
            {item.image ? <img src={item.image} alt="" loading="lazy" /> : <span className="ch-q__ph" aria-hidden="true"></span>}
            <div>
              <a href={item.url} target="_blank" rel="noopener noreferrer">{item.title}</a>
              <small>
                <span className={`ch-kind ch-kind--${item.kind}`}>{item.kind === 'object' ? "Об'єкт" : 'Стаття'}</span>
                {item.telegraph ? <span className="ch-kind ch-kind--tgph">Telegraph</span> : null}
                {item.date ? DATE.format(new Date(item.date)) : ''}
              </small>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

export default ChannelQueue
