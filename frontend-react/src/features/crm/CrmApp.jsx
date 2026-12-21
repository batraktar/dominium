// CRM DOMINIUM — the managers' own app at /crm/: today's work, leads, deals, analytics.
// Shares the database and sign-in with the site: objects (list, map, photos, «Скрипт фото»), leads, deals, analytics.
import { useCallback, useEffect, useState } from 'react'
import apiClient from '../../shared/api/client.js'
import { apiEndpoints } from '../../shared/api/endpoints.js'
import LeadsTab from '../admin/components/leads/LeadsTab.jsx'
import DealsTab from '../admin/components/deals/DealsTab.jsx'
import CrmRail, { CRM_SECTIONS } from './CrmRail.jsx'
import TodayView from './today/TodayView.jsx'
import StatsView from './stats/StatsView.jsx'
import ObjectsView from './objects/ObjectsView.jsx'
import './objects/objects.css'
import './objects/shot.css'
import '../admin/pages/admin-api-admin.css'
import '../admin/pages/admin-shell.css'
import '../admin/pages/admin-carpaty.css'
import '../admin/pages/admin-carpaty-parts.css'
import './crm.css'

const HEADINGS = {
  today: ['Сьогодні', 'Що зробити зараз: прострочені й сьогоднішні кроки, заявки без відповіді, угоди без наступного кроку.'],
  objects: ['Об’єкти', 'Усі об’єкти списком і на карті. Додайте новий кліком на карті, киньте фото або зніміть їх за «Скриптом фото».'],
  leads: ['Заявки', 'Усі звернення з сайту, дзвінків і порталів. Відповісти, призначити менеджера, запланувати крок, перевести в угоду.'],
  deals: ['Угоди', 'Від першого показу до нотаріуса. Перетягніть картку, щоб змінити етап; клік відкриває угоду.'],
  stats: ['Аналітика', 'Звідки приходять клієнти, скільки доходить до угоди і що закриває кожен менеджер.'],
}
const known = (tab) => CRM_SECTIONS.some((s) => s.id === tab)

function CrmApp({ userName = '' }) {
  const [tab, setTab] = useState(() => (known(window.location.hash.slice(1)) ? window.location.hash.slice(1) : 'today'))
  const [mine, setMine] = useState(() => window.localStorage.getItem('crm-mine') === '1')
  const [today, setToday] = useState(null)
  const [error, setError] = useState('')

  const open = (next) => {
    setTab(next)
    window.history.replaceState(null, '', `/crm/#${next}`)
  }
  const loadToday = useCallback(async () => {
    try {
      const response = await apiClient.get(apiEndpoints.crmToday, { query: { mine: mine ? '1' : '' } })
      setToday(response.data)
      setError('')
    } catch (loadError) {
      setError(loadError?.message || 'Не вдалося завантажити задачі.')
    }
  }, [mine])
  useEffect(() => {
    loadToday()
    const timer = window.setInterval(loadToday, 60000)
    return () => window.clearInterval(timer)
  }, [loadToday, tab])
  useEffect(() => {
    const follow = () => { const next = window.location.hash.slice(1); if (known(next)) setTab(next) }
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [])
  useEffect(() => { document.title = `${HEADINGS[tab][0]} · CRM DOMINIUM` }, [tab])

  const badges = { todo: today ? today.steps.length + today.waiting_count : 0, waiting: today?.waiting_count || 0 }
  const toggleMine = () => { window.localStorage.setItem('crm-mine', mine ? '0' : '1'); setMine(!mine) }

  return (
    <section className="admin-page admin-page--shell admin-page--carpaty crm-app">
      <CrmRail active={tab} onOpen={open} badges={badges} userName={userName} />
      <div className="admin-page__inner">
        <header className="admin-page__header">
          <div className="admin-page__title-block">
            <span className="admin-page__eyebrow">CRM DOMINIUM</span>
            <h1>{HEADINGS[tab][0]}</h1>
            <p>{HEADINGS[tab][1]}</p>
          </div>
          {tab === 'today' ? (
            <div className="admin-page__actions">
              <button type="button" className={`admin-button ${mine ? 'admin-button--primary' : 'admin-button--secondary'}`} onClick={toggleMine} aria-pressed={mine}>
                <i className="ri-user-line" aria-hidden="true"></i> {mine ? 'Тільки мої' : 'Уся команда'}
              </button>
            </div>
          ) : null}
        </header>
        {error ? <div className="admin-alert admin-alert--error" role="status">{error}</div> : null}
        <div className="admin-content">
          {tab === 'today' && <TodayView data={today} onOpen={open} />}
          {tab === 'objects' && <ObjectsView />}
          {tab === 'leads' && <LeadsTab onChange={loadToday} />}
          {tab === 'deals' && <DealsTab />}
          {tab === 'stats' && <StatsView />}
        </div>
      </div>
    </section>
  )
}

export default CrmApp
