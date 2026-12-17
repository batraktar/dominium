// Left menu of CRM DOMINIUM: the brand, the manager's sections with live counts, a way back to the site admin.
const LOGO = '/static/carpaty/img/logo-white.webp'

export const CRM_SECTIONS = [
  { id: 'today', label: 'Сьогодні', icon: 'ri-sun-line', badge: 'todo' },
  { id: 'leads', label: 'Заявки', icon: 'ri-inbox-line', badge: 'waiting' },
  { id: 'deals', label: 'Угоди', icon: 'ri-shake-hands-line' },
  { id: 'stats', label: 'Аналітика', icon: 'ri-bar-chart-2-line' },
]

function CrmRail({ active, onOpen, badges, userName = '' }) {
  return (
    <aside className="admin-rail crm-rail" aria-label="Розділи CRM">
      <a className="admin-rail__logo crm-rail__brand" href="/crm/" aria-label="CRM DOMINIUM">
        <img src={LOGO} alt="DOMINIUM" width="720" height="143" />
        <span>CRM</span>
      </a>
      <nav className="admin-rail__nav">
        {CRM_SECTIONS.map((s) => {
          const count = s.badge ? badges[s.badge] : null
          return (
            <div key={s.id} className="admin-rail__slot">
              <button type="button" className={`admin-rail__item ${active === s.id ? 'is-active' : ''}`}
                onClick={() => onOpen(s.id)} aria-current={active === s.id ? 'page' : undefined}>
                <i className={s.icon} aria-hidden="true"></i>
                <span className="admin-rail__label">{s.label}</span>
                {count ? <b className={`admin-rail__count ${s.badge === 'todo' ? 'crm-rail__hot' : ''}`}>{count}</b> : null}
              </button>
            </div>
          )
        })}
        <span className="admin-rail__group">Інше</span>
        <a className="admin-rail__item" href="/api/admin/#properties"><i className="ri-home-4-line" aria-hidden="true"></i><span className="admin-rail__label">Об’єкти</span></a>
        <a className="admin-rail__item" href="/api/admin/"><i className="ri-settings-3-line" aria-hidden="true"></i><span className="admin-rail__label">Адмінка сайту</span></a>
      </nav>
      <div className="admin-rail__me">
        <span className="admin-rail__avatar" aria-hidden="true">{(userName || 'M').trim().charAt(0).toUpperCase()}</span>
        <div>{userName || 'Менеджер'}<small>CRM DOMINIUM</small></div>
      </div>
    </aside>
  )
}

export default CrmRail
