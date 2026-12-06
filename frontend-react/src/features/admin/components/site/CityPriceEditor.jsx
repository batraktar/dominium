// Price per m² by settlement, from cheap (red) to dear (green), each value editable in place
// (chosen block «Аналітика» from variant C, plus editing). A typed price replaces the automatic
// median on the site (bars on the home page, price sentence, town cards) until it is reset.
import { useEffect, useMemo, useState } from 'react'
import apiClient from '../../../../shared/api/client.js'
import { apiEndpoints } from '../../../../shared/api/endpoints.js'
import { rampColor } from '../../model/siteMarket.js'

const NUMBER = new Intl.NumberFormat('uk-UA')

function PriceRow({ row, rank, max, onSave, busy }) {
  const [draft, setDraft] = useState(null)
  const value = row.hand ?? row.auto
  const t = rank // 0 the cheapest … 1 the dearest, by place in the list (one outlier does not repaint the rest)
  const save = () => {
    const raw = String(draft ?? '').replace(/\D/g, '')
    setDraft(null)
    if (raw && Number(raw) !== value) onSave(row.name, Number(raw))
  }
  return (
    <li className={`admin-ppm__row ${row.hand ? 'is-hand' : ''}`}>
      <span className="admin-ppm__city">{row.name}<small>{row.ppm_n ? `у вибірці: ${row.ppm_n}` : 'немає своїх даних'}</small></span>
      <span className="admin-ppm__track" aria-hidden="true">
        <i style={{ width: `${Math.max(4, (value / max) * 100)}%`, background: rampColor(t) }} />
      </span>
      {draft == null ? (
        <button type="button" className="admin-ppm__value" onClick={() => setDraft(String(value))} disabled={busy}
          aria-label={`Змінити ціну м² для ${row.name}, зараз ${value} $`}>
          {NUMBER.format(value)} $ <i className="ri-pencil-line" aria-hidden="true" />
        </button>
      ) : (
        <input className="admin-ppm__input" autoFocus inputMode="numeric" value={draft} aria-label={`Ціна м² для ${row.name}, $`}
          onChange={(e) => setDraft(e.target.value)} onBlur={save}
          onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setDraft(null) }} />
      )}
      <span className="admin-ppm__src">
        {row.hand ? (
          <button type="button" className="admin-chip-reset" onClick={() => onSave(row.name, null)} disabled={busy}
            title={row.auto ? `Автоматично: ${row.auto} $` : 'Повернути автоматичне значення'}>
            вручну · скинути
          </button>
        ) : 'медіана'}
      </span>
    </li>
  )
}

function CityPriceEditor() {
  const [rows, setRows] = useState([])
  const [state, setState] = useState({ loading: true, busy: false, error: '', note: '' })
  const [showAll, setShowAll] = useState(false)

  const take = (response) => setRows((response.data?.results || []).filter((r) => r.auto || r.hand))
  useEffect(() => {
    apiClient.get(apiEndpoints.siteDesignPpm).then(take)
      .then(() => setState((s) => ({ ...s, loading: false })))
      .catch((e) => setState((s) => ({ ...s, loading: false, error: e?.message || 'Не вдалося завантажити ціни.' })))
  }, [])

  const onSave = async (city, ppm) => {
    setState((s) => ({ ...s, busy: true, error: '', note: '' }))
    try {
      take(await apiClient.postJson(apiEndpoints.siteDesignPpm, { city, ppm }))
      setState((s) => ({ ...s, busy: false, note: ppm == null ? `${city}: повернули медіану.` : `${city}: ${ppm} $ за м² — уже на сайті.` }))
    } catch (e) {
      setState((s) => ({ ...s, busy: false, error: e?.message || 'Не збереглось.' }))
    }
  }

  const sorted = useMemo(() => [...rows].sort((a, b) => (b.hand ?? b.auto) - (a.hand ?? a.auto)), [rows])
  const values = sorted.map((r) => r.hand ?? r.auto)
  const shown = showAll ? sorted : sorted.slice(0, 12)

  return (
    <section className="admin-panel admin-ppm">
      <header className="admin-panel__head">
        <div>
          <h2>Ціна за м² по містах</h2>
          <p>Будинки й квартири у продажі. Натисніть на ціну, щоб вписати свою: вона заміне медіану на сайті. «Скинути» повертає автоматичне значення.</p>
        </div>
        <span className="admin-ppm__legend"><i style={{ background: rampColor(0) }} />дешевше <i style={{ background: rampColor(1) }} />дорожче</span>
      </header>
      {state.error ? <div className="admin-alert admin-alert--error" role="status">{state.error}</div> : null}
      {state.note ? <div className="admin-alert admin-alert--success" role="status">{state.note}</div> : null}
      {state.loading ? <div className="admin-empty-state"><i className="ri-loader-4-line admin-spin" /> <p>Рахуємо ціни</p></div> : (
        <ol className="admin-ppm__list">
          {shown.map((row, i) => (
            <PriceRow key={row.name} row={row} rank={sorted.length > 1 ? 1 - i / (sorted.length - 1) : 1} max={Math.max(...values)} onSave={onSave} busy={state.busy} />
          ))}
        </ol>
      )}
      {sorted.length > 12 ? (
        <button type="button" className="admin-load-more" onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Згорнути' : `Показати всі (${sorted.length})`}
        </button>
      ) : null}
    </section>
  )
}

export default CityPriceEditor
