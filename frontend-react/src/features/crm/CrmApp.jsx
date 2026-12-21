// CRM DOMINIUM — the managers' own app at /crm/: today's work, leads, deals, analytics.
// Shares the database and sign-in with the site: objects (list, map, work, people, feed), people, leads, deals, analytics.
import { useCallback, useEffect, useState } from 'react'
import apiClient from '../../shared/api/client.js'
import { apiEndpoints } from '../../shared/api/endpoints.js'
import LeadsTab from '../admin/components/leads/LeadsTab.jsx'
import DealsTab from '../admin/components/deals/DealsTab.jsx'
import CrmRail, { CRM_SECTIONS } from './CrmRail.jsx'
import TodayView from './today/TodayView.jsx'
import StatsView from './stats/StatsView.jsx'
import ObjectsView from './objects/ObjectsView.jsx'
import PeopleView from './people/PeopleView.jsx'
import './people/people.css'
import './objects/objects.css'
import './objects/shot.css'
import '../admin/pages/admin-api-admin.css'
import '../admin/pages/admin-shell.css'
import '../admin/pages/admin-carpaty.css'
import '../admin/pages/admin-carpaty-parts.css'
import './crm.css'
import './shared/shared.css'

const HEADINGS = {
  today: ['Сьогодні', 'Що зробити зараз: прострочені й сьогоднішні кроки, заявки без відповіді, угоди без наступного кроку.'],
  objects: ['Об’єкти', 'Усі об’єкти списком і на карті. Додайте новий кліком на карті або кнопкою «Новий об’єкт».'],
  people: ['Люди', 'Власники й клієнти в одній базі: одна людина може і продавати, і купувати. Ролі видно з її об’єктів, заявок і угод.'],
  leads: ['Заявки', 'Усі звернення з сайту, дзвінків і порталів. Відповісти, призначити менеджера, запланувати крок, перевести в угоду.'],
  deals: ['Угоди', 'Від першого показу до нотаріуса. Перетягніть картку, щоб змінити етап; клік відкриває угоду.'],
  stats: ['Аналітика', 'Звідки приходять клієнти, скільки доходить до угоди і що закриває кожен менеджер.'],
}
const known = (tab) => CRM_SECTIONS.some((s) => s.id === tab)
// #people/12 opens a person, #objects/34 an object
const fromHash = () => { const [t, n] = window.location.hash.slice(1).split('/'); return { t: known(t) ? t : '', n: Number(n) || null } }

function CrmApp({ userName = '' }) {
  const [tab, setTab] = useState(() => fromHash().t || 'today')
  const [sub, setSub] = useState(() => fromHash().n)
  const [mine, setMine] = useState(() => window.localStorage.getItem('crm-mine') === '1')
  const [today, setToday] = useState(null)
  const [error, setError] = useState('')

  // open(tab) or open(tab, id): #leads/12 opens that lead, #deals/5 that deal
  const open = (next, id = null) => {
    setTab(next)
    setSub(id)
    window.history.replaceState(null, '', `/crm/#${next}${id ? `/${id}` : ''}`)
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
    const follow = () => { const h = fromHash(); if (h.t) { setTab(h.t); setSub(h.n) } }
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
          {tab === 'objects' && <ObjectsView key={`o${sub || ''}`} openId={sub} />}
          {tab === 'people' && <PeopleView key={`p${sub || ''}`} openId={sub} />}
          {tab === 'leads' && <LeadsTab key={`l${sub || ''}`} openId={sub} onChange={loadToday} onOpen={open} />}
          {tab === 'deals' && <DealsTab key={`d${sub || ''}`} openId={sub} onChange={loadToday} />}
          {tab === 'stats' && <StatsView />}
        </div>
      </div>
    </section>
  )
}

export default CrmApp
