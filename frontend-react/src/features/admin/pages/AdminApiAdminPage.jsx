import { useCallback, useEffect, useState } from 'react'
import useAdminDashboard from '../hooks/useAdminDashboard.js'
import AdminDashboard from '../components/AdminDashboard.jsx'
import AdminPropertiesTable from '../components/AdminPropertiesTable.jsx'
import PropertyEditModal from '../components/PropertyEditModal.jsx'
import HighlightTab from '../components/HighlightTab.jsx'
import SettingsTab from '../components/SettingsTab.jsx'
import ClientsTab from '../components/ClientsTab.jsx'
import LeadsTab from '../components/leads/LeadsTab.jsx'
import DealsTab from '../components/deals/DealsTab.jsx'
import ChannelTab from '../components/channel/ChannelTab.jsx'
import SnowTab from '../components/snow/SnowTab.jsx'
import CertsTab from '../components/certs/CertsTab.jsx'
import ArticlesTab from '../components/ArticlesTab.jsx'
import SearchConsoleTab from '../components/SearchConsoleTab.jsx'
import JourneyAnalyticsTab from '../components/JourneyAnalyticsTab.jsx'
import AdminRail from '../components/shell/AdminRail.jsx'
import StatusFunnel from '../components/shell/StatusFunnel.jsx'
import PropertiesMap from '../components/site/PropertiesMap.jsx'
import CityPriceEditor from '../components/site/CityPriceEditor.jsx'
import MarqueeSettings from '../components/site/MarqueeSettings.jsx'
import './admin-api-admin.css'
import './admin-shell.css'
import './admin-carpaty.css'
import './admin-carpaty-parts.css'

const HEADINGS = {
  leads: ['Заявки', 'Усі заявки з сайту й дзвінки: статус, менеджер, наступний крок і нагадування в Telegram.'],
  telegram: ['Telegram-канал', 'Фабрика постів: коли й що публікувати, черга, історія. Об’єкти, новини ринку й статті; частина статей сторінками Telegraph.'],
  certs: ['Сертифікати', 'Члени Спілки фахівців з нерухомості в команді: введіть номер, решту підтягне реєстр СФНУ. Список і картка «Сертифіковано» на головній.'],
  snow: ['Сніг', 'Зимовий сніг на сайті: коли падає, скільки, як швидко, який вигляд і скільки збирається на блоках. Прев’ю поруч.'],
  default: ['Керування об’єктами', 'Єдиний робочий простір для об’єктів, клієнтів, блоку «Топ 3» і CRM-налаштувань.'],
}

function AdminApiAdminPage({ userName = '' }) {
  // The open section lives in the address (#telegram), so a reload or a link opens the same one.
  const [activeTab, setActiveTabState] = useState(() => window.location.hash.slice(1) || 'properties')
  const setActiveTab = (tab) => {
    setActiveTabState(tab)
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#${tab}`)
  }
  const { stats, refreshStats } = useAdminDashboard()
  const [editingPropertyId, setEditingPropertyId] = useState(null)
  const [city, setCity] = useState('')
  const [preset, setPreset] = useState(null)
  const openFunnel = (key) => { setPreset({ key, at: Date.now() }); setActiveTab('properties') }

  const clearEditQuery = useCallback(() => {
    const url = new URL(window.location.href)
    if (!url.searchParams.has('edit')) return

    url.searchParams.delete('edit')
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
  }, [])

  const closeEditModal = useCallback(() => {
    setEditingPropertyId(null)
    clearEditQuery()
  }, [clearEditQuery])

  useEffect(() => {
    const openFromQuery = () => {
      const params = new URLSearchParams(window.location.search)
      const editId = params.get('edit')
      if (!editId) return

      const parsedId = Number.parseInt(editId, 10)
      if (!Number.isFinite(parsedId) || String(parsedId) !== editId.trim() || parsedId <= 0) {
        clearEditQuery()
        return
      }

      setActiveTab('properties')
      setEditingPropertyId(parsedId)
    }

    openFromQuery()
    window.addEventListener('popstate', openFromQuery)
    return () => window.removeEventListener('popstate', openFromQuery)
  }, [clearEditQuery])

  return (
    <section className="admin-page admin-page--shell admin-page--carpaty">
      <AdminRail activeTab={activeTab} onTabChange={setActiveTab} stats={stats} userName={userName} />
      <div className="admin-page__inner">
        <header className="admin-page__header">
          <div className="admin-page__title-block">
            <span className="admin-page__eyebrow">Адмінка DOMINIUM</span>
            <h1>{(HEADINGS[activeTab] || HEADINGS.default)[0]}</h1>
            <p>{(HEADINGS[activeTab] || HEADINGS.default)[1]}</p>
          </div>

          <div className="admin-page__actions" aria-label="Швидкі дії">
            <button
              type="button"
              onClick={refreshStats}
              className="admin-button admin-button--secondary"
              disabled={stats.loading}
            >
              <i className={`ri-refresh-line ${stats.loading ? 'admin-spin' : ''}`}></i>
              Оновити
            </button>
            <a href="/" target="_blank" rel="noopener noreferrer" className="admin-button admin-button--secondary">
              <i className="ri-external-link-line"></i>
              На сайт
            </a>
            <a href="/admin/house/property/add/" className="admin-button admin-button--primary">
              <i className="ri-add-line"></i>
              Новий об’єкт
            </a>
          </div>
        </header>

        {stats.error ? (
          <div className="admin-alert admin-alert--error" role="status">
            <i className="ri-error-warning-line" aria-hidden="true"></i>
            {stats.error}
          </div>
        ) : null}

        {['leads', 'deals', 'telegram', 'snow', 'certs'].includes(activeTab) ? null : <StatusFunnel stats={stats} onOpen={openFunnel} />}

        <div className="admin-content">
          {activeTab === 'dashboard' && (
            <AdminDashboard stats={stats} onRefresh={refreshStats} />
          )}

          {activeTab === 'properties' && <PropertiesMap city={city} onCity={setCity} />}

          {activeTab === 'properties' && (
            <AdminPropertiesTable
              cityQuery={city}
              preset={preset}
              onEditProperty={(property) => {
                setEditingPropertyId(property.id)
                clearEditQuery()
              }}
              onDataChange={refreshStats}
            />
          )}

          {activeTab === 'prices' && (
            <div className="admin-site-grid">
              <CityPriceEditor />
              <MarqueeSettings />
            </div>
          )}

          {activeTab === 'leads' && <LeadsTab onChange={refreshStats} />}
          {activeTab === 'deals' && <DealsTab />}

          {activeTab === 'telegram' && <ChannelTab />}

          {activeTab === 'snow' && <SnowTab />}

          {activeTab === 'certs' && <CertsTab />}

          {activeTab === 'clients' && <ClientsTab />}

          {activeTab === 'highlight' && <HighlightTab />}

          {activeTab === 'articles' && <ArticlesTab />}

          {activeTab === 'analytics' && <JourneyAnalyticsTab />}

          {activeTab === 'search-console' && <SearchConsoleTab />}

          {activeTab === 'settings' && <SettingsTab />}
        </div>
      </div>

      {editingPropertyId && (
        <PropertyEditModal
          propertyId={editingPropertyId}
          onClose={closeEditModal}
          onSave={() => {
            setEditingPropertyId(null)
            clearEditQuery()
            refreshStats()
          }}
        />
      )}
    </section>
  )
}

export default AdminApiAdminPage
