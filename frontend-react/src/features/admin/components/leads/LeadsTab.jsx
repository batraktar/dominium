// «Заявки» — the leads inbox: every site request and every call a manager adds, with a status,
// a manager, the next step and notes. Works next to Realtsoft and does not touch it.
import { useCallback, useEffect, useState } from 'react'
import apiClient from '../../../../shared/api/client.js'
import { apiEndpoints } from '../../../../shared/api/endpoints.js'
import LeadsSummary from './LeadsSummary.jsx'
import LeadCard from './LeadCard.jsx'
import LeadAddForm from './LeadAddForm.jsx'
import './leads.css'

const EMPTY = { summary: null, managers: [], statuses: [], channels: [], results: [] }

function LeadsTab({ onChange, onOpen, openId = null }) {
  const [data, setData] = useState(EMPTY)
  // a link to one lead (#leads/12) shows every status, so a closed lead is not hidden by «Відкриті»
  const [filter, setFilter] = useState(openId ? '' : 'open')
  const [query, setQuery] = useState('')
  const [mine, setMine] = useState(() => window.localStorage.getItem('crm-leads-mine') === '1')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const response = await apiClient.get(apiEndpoints.adminLeads, { query: { status: filter, q: query.trim(), manager: mine ? 'me' : '' } })
      setData({ ...EMPTY, ...(response.data || {}) })
      setError('')
    } catch (loadError) {
      setError(loadError?.message || 'Не вдалося завантажити заявки.')
    } finally {
      setLoading(false)
    }
  }, [filter, query, mine])

  useEffect(() => {
    const timer = window.setTimeout(load, 250)
    return () => window.clearTimeout(timer)
  }, [load])

  const send = async (url, json) => {
    try {
      const response = await apiClient.postJson(url, json)
      await load()
      onChange?.()
      return response?.data || true
    } catch (sendError) {
      setError(sendError?.message || 'Не вдалося зберегти.')
      return false
    }
  }

  const counts = Object.fromEntries((data.summary?.status || []).map((row) => [row.key, row.count]))
  const openCount = ['new', 'in_progress', 'showing'].reduce((sum, key) => sum + (counts[key] || 0), 0)
  const filters = [{ key: 'open', label: 'Відкриті', count: openCount },
    ...data.statuses.map((row) => ({ ...row, count: counts[row.key] || 0 })),
    { key: '', label: 'Усі' }]

  return (
    <div className="leads">
      <LeadsSummary summary={data.summary} onStatus={setFilter} />
      <div className="leads-panel">
        <div className="leads-toolbar">
          <div className="leads-filters" role="tablist" aria-label="Фільтр за статусом">
            {filters.map((item) => (
              <button key={item.key || 'all'} type="button" role="tab" aria-selected={filter === item.key}
                className={`leads-chip ${filter === item.key ? 'is-on' : ''}`} onClick={() => setFilter(item.key)}>
                {item.label}{item.count != null ? <b>{item.count}</b> : null}
              </button>
            ))}
          </div>
          <button type="button" className={`leads-chip ${mine ? 'is-on' : ''}`} aria-pressed={mine}
            onClick={() => { window.localStorage.setItem('crm-leads-mine', mine ? '0' : '1'); setMine(!mine) }}>
            <i className="ri-user-line" aria-hidden="true"></i> {mine ? 'Тільки мої' : 'Усіх менеджерів'}
          </button>
          <input className="leads-search" type="search" value={query} placeholder="Ім'я, телефон або текст"
            aria-label="Пошук заявок" onChange={(event) => setQuery(event.target.value)} />
        </div>
        <LeadAddForm channels={data.channels} onAdd={(json) => send(apiEndpoints.adminLeads, json)} />
        {error ? <p className="leads-error" role="alert">{error}</p> : null}
        {!loading && !data.results.length ? (
          <p className="leads-empty">{query.trim() || filter || mine
            ? 'За цим фільтром або пошуком заявок немає. Спробуйте «Усі» або інший запит.'
            : "Тут поки порожньо. Нові заявки з сайту з'являтимуться самі, дзвінки додавайте кнопкою вище."}</p>
        ) : null}
        <ul className="leads-list">
          {data.results.map((lead) => (
            <LeadCard key={lead.id} lead={lead} managers={data.managers} statuses={data.statuses} focus={lead.id === openId}
              onSave={(json) => send(apiEndpoints.adminLeadItem(lead.id), json)}
              onNote={(text) => send(apiEndpoints.adminLeadNotes(lead.id), { text })}
              onDeal={async () => { const deal = await send(apiEndpoints.adminDeals, { lead_id: lead.id }); if (deal?.id) onOpen?.('deals', deal.id) }} />
          ))}
        </ul>
      </div>
    </div>
  )
}

export default LeadsTab
