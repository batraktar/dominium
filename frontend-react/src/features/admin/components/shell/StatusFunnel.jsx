// Funnel strip: how objects move from the whole base to the site, the Top block and the archive
// (chosen block «Шапка й показники» from variant B). Each step opens the list with that filter.
const NUMBER = new Intl.NumberFormat('uk-UA')

function StatusFunnel({ stats, onOpen }) {
  const total = stats.total || 0
  const steps = [
    { key: 'all', label: 'Усього в базі', value: stats.total, hint: 'усі об’єкти з CRM і додані вручну' },
    { key: 'active', label: 'Активні', value: stats.active, hint: 'видно на сайті' },
    { key: 'featured', label: 'У блоці «Топ»', value: stats.featured, hint: 'перші на головній' },
    { key: 'archived', label: 'Архів', value: stats.archived, hint: 'приховані з сайту' },
  ]
  return (
    <ol className="admin-funnel" aria-label="Шлях об’єкта: база, сайт, Топ, архів">
      {steps.map((step, index) => {
        const value = Number(step.value) || 0
        const share = total ? Math.round((value / total) * 100) : 0
        return (
          <li key={step.key} style={{ '--depth': index }}>
            <button type="button" className="admin-funnel__step" onClick={() => onOpen(step.key)}>
              <span className="admin-funnel__label">{step.label}</span>
              <b className="admin-funnel__value">{stats.loading ? '…' : NUMBER.format(value)}</b>
              <span className="admin-funnel__bar" aria-hidden="true">
                <i style={{ width: `${Math.max(share, value ? 4 : 0)}%` }}></i>
              </span>
              <small>{index ? `${share}% бази · ${step.hint}` : step.hint}</small>
            </button>
          </li>
        )
      })}
    </ol>
  )
}

export default StatusFunnel
