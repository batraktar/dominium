// «Сьогодні»: three counters on top, then one list of what to do in time order, then two
// checklists — leads nobody answered and deals with no next step. Each row opens its section.
import { intlPhone } from '../shared/phone.js'

const TIME = new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function Row({ item, onOpen }) {
  return (
    <li className={`crm-row ${item.overdue ? 'is-overdue' : ''}`}>
      <span className={`crm-row__kind crm-row__kind--${item.kind}`}>{item.kind === 'deal' ? 'Угода' : 'Заявка'}</span>
      <button type="button" className="crm-row__main" onClick={() => onOpen(item.kind === 'deal' ? 'deals' : 'leads', item.id)}>
        <b>{item.what}</b>
        <span>{item.who} · {item.stage}{item.manager ? ` · ${item.manager}` : ''}</span>
      </button>
      <span className="crm-row__when">{item.at ? TIME.format(new Date(item.at)) : ''}{item.overdue ? <em>прострочено</em> : null}</span>
      {item.phone ? <a className="crm-row__call" href={`tel:${intlPhone(item.phone)}`} aria-label={`Подзвонити ${item.who}`}><i className="ri-phone-line" aria-hidden="true"></i></a> : <span />}
    </li>
  )
}

function TodayView({ data, onOpen }) {
  if (!data) return <p className="crm-muted">Завантажую задачі…</p>
  const tiles = [
    { label: 'Кроків на сьогодні', value: data.steps.length, hint: data.overdue ? `${data.overdue} прострочено` : 'все вчасно', hot: data.overdue > 0 },
    { label: 'Заявки без відповіді', value: data.waiting_count, hint: 'чекають понад 2 год', hot: data.waiting_count > 0 },
    { label: 'Нових заявок сьогодні', value: data.new_today, hint: 'з сайту, дзвінків і порталів' },
  ]
  return (
    <div className="crm-today">
      <div className="crm-tiles">
        {tiles.map((t) => (
          <div key={t.label} className={`crm-tile ${t.hot ? 'is-hot' : ''}`}>
            <span>{t.label}</span><b>{t.value}</b><small>{t.hint}</small>
          </div>
        ))}
      </div>
      <section className="crm-card">
        <h2>Що зробити</h2>
        {data.steps.length ? (
          <ul className="crm-list">{data.steps.map((s) => <Row key={`${s.kind}${s.id}`} item={s} onOpen={onOpen} />)}</ul>
        ) : <p className="crm-muted">На сьогодні запланованих кроків немає. Плануйте наступний крок у кожній заявці й угоді: тоді він з’явиться тут і прийде нагадуванням у Telegram.</p>}
      </section>
      <div className="crm-two">
        <section className="crm-card">
          <h2>Заявки без відповіді <small>{data.waiting_count}</small></h2>
          {data.waiting.length ? <ul className="crm-list">{data.waiting.map((s) => <Row key={`w${s.id}`} item={s} onOpen={onOpen} />)}</ul>
            : <p className="crm-muted">Усім відповіли.</p>}
        </section>
        <section className="crm-card">
          <h2>Угоди без наступного кроку <small>{data.no_step.length}</small></h2>
          {data.no_step.length ? <ul className="crm-list">{data.no_step.map((s) => <Row key={`n${s.id}`} item={s} onOpen={onOpen} />)}</ul>
            : <p className="crm-muted">У кожної угоди є наступний крок.</p>}
        </section>
      </div>
    </div>
  )
}

export default TodayView
