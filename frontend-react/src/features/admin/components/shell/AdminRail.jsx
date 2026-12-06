// Narrow column of section icons with a tooltip and a count (chosen block «Навігація» from variant C).
const NUMBER = new Intl.NumberFormat('uk-UA')

export const ADMIN_SECTIONS = [
  { id: 'properties', label: 'Об’єкти', icon: 'ri-home-4-line', stat: 'active' },
  { id: 'dashboard', label: 'Дашборд', icon: 'ri-dashboard-line', stat: 'total' },
  { id: 'prices', label: 'Ціни м² і стрічка міст', icon: 'ri-price-tag-3-line' },
  { id: 'clients', label: 'Клієнти', icon: 'ri-user-line', stat: 'total_clients' },
  { id: 'highlight', label: 'Топ', icon: 'ri-star-smile-line', stat: 'featured' },
  { id: 'articles', label: 'Статті', icon: 'ri-article-line' },
  { id: 'analytics', label: 'Аналітика відвідувачів', icon: 'ri-route-line' },
  { id: 'search-console', label: 'Пошук Google', icon: 'ri-line-chart-line' },
  { id: 'settings', label: 'Налаштування', icon: 'ri-settings-3-line' },
]

function AdminRail({ activeTab, onTabChange, stats }) {
  return (
    <nav className="admin-rail" aria-label="Розділи адмінки">
      <span className="admin-rail__mark" aria-hidden="true">D</span>
      {ADMIN_SECTIONS.map((section) => {
        const count = section.stat && !stats.loading ? stats[section.stat] : null
        const tip = count != null ? `${section.label} · ${NUMBER.format(count)}` : section.label
        const active = activeTab === section.id
        return (
          <button
            key={section.id}
            type="button"
            className={`admin-rail__item ${active ? 'is-active' : ''}`}
            onClick={() => onTabChange(section.id)}
            aria-current={active ? 'page' : undefined}
            aria-label={tip}
            data-tip={tip}
          >
            <i className={section.icon} aria-hidden="true"></i>
            <span className="admin-rail__label">{section.label}</span>
          </button>
        )
      })}
    </nav>
  )
}

export default AdminRail
