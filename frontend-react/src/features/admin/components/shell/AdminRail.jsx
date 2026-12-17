// Left menu of the admin in the «Карпати» style: logo, sections in groups with counts, the signed-in person.
// On a phone it turns into a bottom bar of icons.
const NUMBER = new Intl.NumberFormat('uk-UA')
const LOGO = '/static/carpaty/img/logo-white.webp'

const ADMIN_SECTIONS = [
  { id: 'crm', label: 'CRM: заявки й угоди', icon: 'ri-shake-hands-line', stat: 'new_leads', group: 'Робота', href: '/crm/' },
  { id: 'properties', label: 'Об’єкти', icon: 'ri-home-4-line', stat: 'active', group: 'Робота' },
  { id: 'dashboard', label: 'Дашборд', icon: 'ri-dashboard-line', stat: 'total', group: 'Робота' },
  { id: 'clients', label: 'Клієнти', icon: 'ri-user-line', stat: 'total_clients', group: 'Робота' },
  { id: 'highlight', label: 'Топ на головній', icon: 'ri-star-smile-line', stat: 'featured', group: 'Робота' },
  { id: 'prices', label: 'Ціни м² і стрічка', icon: 'ri-price-tag-3-line', group: 'Сайт' },
  { id: 'articles', label: 'Статті', icon: 'ri-article-line', group: 'Сайт' },
  { id: 'telegram', label: 'Telegram-канал', icon: 'ri-telegram-line', group: 'Сайт' },
  { id: 'snow', label: 'Сніг', icon: 'ri-snowy-line', group: 'Сайт' },
  { id: 'certs', label: 'Сертифікати', icon: 'ri-award-line', group: 'Сайт' },
  { id: 'analytics', label: 'Відвідувачі', icon: 'ri-route-line', group: 'Аналітика' },
  { id: 'search-console', label: 'Пошук Google', icon: 'ri-line-chart-line', group: 'Аналітика' },
  { id: 'settings', label: 'Налаштування', icon: 'ri-settings-3-line', group: 'Система' },
]

function AdminRail({ activeTab, onTabChange, stats, userName = '' }) {
  return (
    <aside className="admin-rail" aria-label="Розділи адмінки">
      <a className="admin-rail__logo" href="/" aria-label="DOMINIUM — на сайт">
        <img src={LOGO} alt="DOMINIUM" width="720" height="143" />
      </a>
      <nav className="admin-rail__nav">
        {ADMIN_SECTIONS.map((section, index) => {
          const count = section.stat && !stats.loading ? stats[section.stat] : null
          const active = activeTab === section.id
          const head = index === 0 || ADMIN_SECTIONS[index - 1].group !== section.group ? section.group : null
          return (
            <div key={section.id} className="admin-rail__slot">
              {head ? <span className="admin-rail__group">{head}</span> : null}
              <button
                type="button"
                className={`admin-rail__item ${active ? 'is-active' : ''}`}
                onClick={() => (section.href ? window.location.assign(section.href) : onTabChange(section.id))}
                aria-current={active ? 'page' : undefined}
                aria-label={count != null ? `${section.label} · ${NUMBER.format(count)}` : section.label}
              >
                <i className={section.icon} aria-hidden="true"></i>
                <span className="admin-rail__label">{section.label}</span>
                {count != null ? <b className="admin-rail__count">{NUMBER.format(count)}</b> : null}
              </button>
            </div>
          )
        })}
      </nav>
      <div className="admin-rail__me">
        <span className="admin-rail__avatar" aria-hidden="true">{(userName || 'A').trim().charAt(0).toUpperCase()}</span>
        <div>{userName || 'Співробітник'}<small>адміністратор</small></div>
      </div>
    </aside>
  )
}

export default AdminRail
