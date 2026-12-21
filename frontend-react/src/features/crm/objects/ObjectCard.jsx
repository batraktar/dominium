// One row of the objects list: photo, price, title, address and what is missing (photos, pin, draft).
const money = (v, c) => (v == null ? '—' : `${Math.round(v).toLocaleString('uk-UA')} ${({ USD: '$', EUR: '€', UAH: '₴' })[c] || c}`)

function ObjectCard({ o, active, onOpen, onHover }) {
  const flags = [
    o.archived ? ['draft', 'Чернетка'] : ['live', 'На сайті'],
    o.photos < 5 ? ['warn', `${o.photos} фото`] : ['ok', `${o.photos} фото`],
    !(o.lat && o.lng) ? ['warn', 'без точки'] : null,
    o.work_label ? ['work', o.work_label] : null,
    o.manager ? ['work', o.manager] : null,
    o.source === 'realtsoft' ? ['src', 'Realtsoft'] : null,
  ].filter(Boolean)
  return (
    <button type="button" className={`crm-obj ${active ? 'is-active' : ''}`} onClick={onOpen}
      onMouseEnter={() => onHover(true)} onMouseLeave={() => onHover(false)} onFocus={() => onHover(true)} onBlur={() => onHover(false)}>
      <span className="crm-obj__img">{o.img ? <img src={o.img} alt="" loading="lazy" onError={(e) => { e.currentTarget.dataset.broken = '1' }} /> : <i className="ri-image-add-line" aria-hidden="true" />}</span>
      <span className="crm-obj__main">
        <b className="crm-obj__price">{money(o.price, o.currency)}</b>
        <span className="crm-obj__title">{o.title}</span>
        <small className="crm-obj__addr">#{o.id} · {[o.type, o.address].filter(Boolean).join(' · ')}</small>
        <span className="crm-obj__flags">{flags.map(([k, t]) => <em key={t} className={`is-${k}`}>{t}</em>)}</span>
      </span>
    </button>
  )
}

export default ObjectCard
