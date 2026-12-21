// «Угоди» — the deals board: one column per stage from first showing to the notary, totals in
// dollars on top, a card opens the deal. Replaces the deal work managers do in Realtsoft.
import { useCallback, useEffect, useState } from 'react'
import apiClient from '../../../../shared/api/client.js'
import { apiEndpoints } from '../../../../shared/api/endpoints.js'
import DealColumn from './DealColumn.jsx'
import DealPanel from './DealPanel.jsx'
import DealAddForm from './DealAddForm.jsx'
import { money } from './format.js'
import './deals.css'

const EMPTY = { summary: [], stages: [], managers: [], results: [] }

function DealsTab({ openId: startId = null, onChange }) {
  const [data, setData] = useState(EMPTY)
  const [manager, setManager] = useState('')
  const [query, setQuery] = useState('')
  const [openId, setOpenRaw] = useState(startId)
  // the open deal lives in the address (#deals/5), so a link or a reload opens the same deal
  const setOpenId = (id) => { setOpenRaw(id); window.history.replaceState(null, '', `/crm/#deals${id ? `/${id}` : ''}`) }
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const response = await apiClient.get(apiEndpoints.adminDeals, { query: { manager, q: query.trim() } })
      setData({ ...EMPTY, ...(response.data || {}) })
      setError('')
    } catch (loadError) {
      setError(loadError?.message || 'Не вдалося завантажити угоди.')
    } finally {
      setLoading(false)
    }
  }, [manager, query])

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

  const open = data.results.find((deal) => deal.id === openId)
  const active = data.summary.filter((s) => !['won', 'lost'].includes(s.key))
  const pipeline = active.reduce((sum, s) => sum + s.amount, 0)
  const won = data.summary.find((s) => s.key === 'won')

  return (
    <div className="deals">
      <div className="deals-top">
        <div className="deals-kpi"><span>У роботі</span><b>{active.reduce((n, s) => n + s.count, 0)}</b><small>угод</small></div>
        <div className="deals-kpi"><span>Сума в роботі</span><b>{money(pipeline, 'USD')}</b><small>лише угоди в доларах</small></div>
        <div className="deals-kpi deals-kpi--won"><span>Закрито</span><b>{won?.count || 0}</b><small>комісія {money(won?.commission || 0, 'USD')}</small></div>
      </div>
      <div className="deals-toolbar">
        <DealAddForm onAdd={async (json) => { const made = await send(apiEndpoints.adminDeals, json); if (made?.id) setOpenId(made.id); return Boolean(made) }} />
        <select value={manager} aria-label="Менеджер" onChange={(e) => setManager(e.target.value)}>
          <option value="">Усі менеджери</option>
          <option value="me">Мої угоди</option>
          {data.managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <input className="deals-search" type="search" value={query} placeholder="Клієнт, телефон, об'єкт"
          aria-label="Пошук угод" onChange={(e) => setQuery(e.target.value)} />
      </div>
      {error ? <p className="deals-error" role="alert">{error}</p> : null}
      {!loading && !data.results.length ? (
        <p className="deals-empty">{query.trim() || manager ? 'За цим пошуком або менеджером угод немає.' : 'Угод ще немає. Створіть першу кнопкою вище або з картки заявки: «Створити угоду».'}</p>
      ) : null}
      <div className="deals-jump" role="group" aria-label="Перейти до етапу">
        {data.summary.map((stage) => (
          <button key={stage.key} type="button" onClick={() => document.getElementById(`deal-col-${stage.key}`)?.scrollIntoView({ inline: 'start', block: 'nearest', behavior: 'smooth' })}>
            {stage.label}<b>{stage.count}</b>
          </button>
        ))}
      </div>
      <div className="deals-board">
        {data.summary.map((stage) => (
          <DealColumn key={stage.key} stage={stage} deals={data.results.filter((d) => d.stage === stage.key)} onOpen={setOpenId}
            onMove={(id, key) => { const d = data.results.find((x) => x.id === id); if (d && d.stage !== key) send(apiEndpoints.adminDealItem(id), { stage: key }) }} />
        ))}
      </div>
      {open ? (
        <DealPanel deal={open} error={error} stages={data.stages} managers={data.managers} onClose={() => setOpenId(null)}
          onSave={(json) => send(apiEndpoints.adminDealItem(open.id), json)}
          onNote={(text) => send(apiEndpoints.adminDealNotes(open.id), { text })} />
      ) : null}
    </div>
  )
}

export default DealsTab
