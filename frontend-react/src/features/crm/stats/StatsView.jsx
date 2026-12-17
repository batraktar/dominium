// Analytics: period switch, four headline numbers, leads by day, sources with how many reached
// a deal, the team table and why deals fell apart. Bars are plain HTML so every number is real text.
import { useEffect, useState } from 'react'
import apiClient from '../../../shared/api/client.js'
import { apiEndpoints } from '../../../shared/api/endpoints.js'

const NUM = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 0 })
const DAY = new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'short' })
const PERIODS = [7, 30, 90, 365]

function StatsView() {
  const [days, setDays] = useState(30)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    apiClient.get(apiEndpoints.crmStats, { query: { days } })
      .then((r) => { if (alive) { setData(r.data); setError('') } })
      .catch((e) => alive && setError(e?.message || 'Не вдалося завантажити аналітику.'))
    return () => { alive = false }
  }, [days])
  if (error) return <p className="admin-alert admin-alert--error">{error}</p>
  if (!data) return <p className="crm-muted">Рахую…</p>
  const peak = Math.max(1, ...data.per_day.map((d) => d.leads))
  const topSource = Math.max(1, ...data.sources.map((s) => s.leads))
  const tiles = [
    ['Заявок', NUM.format(data.leads), `за ${days} днів`],
    ['Дійшли до угоди', `${data.lead_to_deal}%`, 'заявок зі статусом «Угода»'],
    ['Закрито угод', NUM.format(data.won), data.won_other_currency ? `${data.won_other_currency} не в доларах` : 'етап «Закрито»'],
    ['Комісія', `$${NUM.format(data.commission_usd)}`, 'закриті угоди в доларах'],
  ]
  return (
    <div className="crm-stats">
      <div className="crm-periods" role="group" aria-label="Період">
        {PERIODS.map((p) => (
          <button key={p} type="button" className={p === days ? 'is-on' : ''} aria-pressed={p === days} onClick={() => setDays(p)}>
            {p === 365 ? 'Рік' : `${p} днів`}
          </button>
        ))}
      </div>
      <div className="crm-tiles crm-tiles--4">
        {tiles.map(([label, value, hint]) => <div key={label} className="crm-tile"><span>{label}</span><b>{value}</b><small>{hint}</small></div>)}
      </div>
      <section className="crm-card">
        <h2>Заявки по днях</h2>
        <div className={`crm-days ${days > 90 ? 'is-dense' : ''}`} role="img" aria-label="Кількість заявок по днях">
          {data.per_day.map((d) => (
            <span key={d.day} className="crm-days__bar" style={{ '--h': `${(d.leads / peak) * 100}%` }} title={`${DAY.format(new Date(d.day))}: ${d.leads}`}>
              {d.leads && days <= 30 ? <i>{d.leads}</i> : null}
            </span>
          ))}
        </div>
        <div className="crm-days__axis"><span>{DAY.format(new Date(data.per_day[0].day))}</span><span>сьогодні</span></div>
      </section>
      <div className="crm-two">
        <section className="crm-card">
          <h2>Джерела <small>заявки → угоди</small></h2>
          {data.sources.length ? (
            <ul className="crm-bars">
              {data.sources.map((s) => (
                <li key={s.label}>
                  <span className="crm-bars__label">{s.label}</span>
                  <span className="crm-bars__track">
                    <span className="crm-bars__fill" style={{ width: `${(s.leads / topSource) * 100}%` }}></span>
                    <span className="crm-bars__deal" style={{ width: `${(s.deals / topSource) * 100}%` }}></span>
                  </span>
                  <b>{s.leads}<small> / {s.deals}</small></b>
                </li>
              ))}
            </ul>
          ) : <p className="crm-muted">За цей період заявок немає.</p>}
        </section>
        <section className="crm-card">
          <h2>Чому угоди зриваються</h2>
          {data.lost_reasons.length ? (
            <ul className="crm-bars">
              {data.lost_reasons.map((r) => (
                <li key={r.label}><span className="crm-bars__label">{r.label}</span>
                  <span className="crm-bars__track"><span className="crm-bars__fill crm-bars__fill--lost" style={{ width: `${(r.count / data.lost_reasons[0].count) * 100}%` }}></span></span>
                  <b>{r.count}</b></li>
              ))}
            </ul>
          ) : <p className="crm-muted">Зірваних угод за період немає. Причину пишуть у картці угоди на етапі «Зірвалась».</p>}
        </section>
      </div>
      <section className="crm-card">
        <h2>Команда</h2>
        <table className="crm-table">
          <thead><tr><th>Менеджер</th><th>Заявки</th><th>Угоди</th><th>Закрито</th><th>Комісія, $</th></tr></thead>
          <tbody>
            {data.team.length ? data.team.map((m) => (
              <tr key={m.name}><td>{m.name}</td><td>{m.leads}</td><td>{m.deals}</td><td>{m.won}</td><td>{NUM.format(m.commission)}</td></tr>
            )) : <tr><td colSpan="5" className="crm-muted">Даних за період немає.</td></tr>}
          </tbody>
        </table>
      </section>
    </div>
  )
}

export default StatsView
