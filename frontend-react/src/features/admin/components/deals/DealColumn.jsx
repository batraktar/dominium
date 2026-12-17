// One stage of the board: header with count and sum, cards of its deals.
import { money } from './format.js'

function DealColumn({ stage, deals, onOpen }) {
  return (
    <section className={`deals-col deals-col--${stage.key}`} aria-label={stage.label}>
      <header>
        <span>{stage.label}</span><b>{stage.count}</b>
        {stage.amount ? <small>{money(stage.amount, 'USD')}</small> : null}
      </header>
      <ul>
        {deals.map((deal) => {
          const overdue = deal.next_action_at && new Date(deal.next_action_at) < new Date() && !['won', 'lost'].includes(deal.stage)
          return (
            <li key={deal.id}>
              <button type="button" className="deal-card" onClick={() => onOpen(deal.id)}>
                <b>{deal.client_name || deal.client_phone || 'Клієнт не вказаний'}</b>
                <span>{deal.property ? deal.property.title : deal.title || 'Без об\'єкта'}</span>
                <span className="deal-card__foot">
                  <em>{money(deal.amount, deal.currency)}</em>
                  <small>{deal.manager || 'без менеджера'}</small>
                </span>
                {overdue ? <span className="deal-card__warn">крок прострочено</span> : null}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default DealColumn
