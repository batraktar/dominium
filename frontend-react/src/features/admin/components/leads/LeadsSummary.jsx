// Pipeline of statuses as raised blocks and sources as bars, with how many deals each source gave.
const TONE = { new: 'sand', in_progress: 'sage', showing: 'ocean', deal: 'mint', lost: 'rust' }

function LeadsSummary({ summary, onStatus }) {
  if (!summary) return null
  const peak = Math.max(1, ...summary.status.map((row) => row.count))
  const top = Math.max(1, ...summary.sources.map((row) => row.count))
  return (
    <section className="leads-summary" aria-label="Огляд заявок">
      <div className="leads-pipe">
        {summary.status.map((row) => (
          <button key={row.key} type="button" className={`leads-step leads-step--${TONE[row.key]}`}
            onClick={() => onStatus(row.key)} aria-label={`${row.label}: ${row.count}`}>
            <span className="leads-step__bar" style={{ '--h': `${Math.round((row.count / peak) * 100)}%` }} />
            <b>{row.count}</b>
            <span>{row.label}</span>
          </button>
        ))}
      </div>
      <div className="leads-sources">
        <h3>Звідки приходять</h3>
        {summary.sources.length ? summary.sources.map((row) => (
          <div key={row.label} className="leads-src" title={`${row.label}: ${row.count} заявок, ${row.deals} угод`}>
            <span className="leads-src__name">{row.label}</span>
            <span className="leads-src__track">
              <i style={{ width: `${(row.count / top) * 100}%` }} />
              <i className="is-deal" style={{ width: `${(row.deals / top) * 100}%` }} />
            </span>
            <b>{row.count}{row.deals ? <small> · {row.deals} угод</small> : null}</b>
          </div>
        )) : <p className="leads-muted">Ще немає заявок.</p>}
        <p className="leads-muted">
          Кліків на телефон і месенджери за 30 днів: <b>{summary.contact_clicks_30d}</b>
          {summary.overdue ? <> · прострочених кроків: <b className="is-warn">{summary.overdue}</b></> : null}
        </p>
      </div>
    </section>
  )
}

export default LeadsSummary
