// One stage of the board: header with count and sum, cards of its deals. Cards are dragged
// between columns to change the stage; a click opens the deal.
import { useState } from 'react'
import { money } from './format.js'

function DealColumn({ stage, deals, onOpen, onMove }) {
  const [over, setOver] = useState(false)
  const drop = (e) => {
    e.preventDefault()
    setOver(false)
    const id = Number(e.dataTransfer.getData('text/deal'))
    if (id) onMove(id, stage.key)
  }
  return (
    <section id={`deal-col-${stage.key}`} className={`deals-col deals-col--${stage.key} ${over ? 'is-over' : ''}`} aria-label={stage.label}
      onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={drop}>
      <header>
        <span>{stage.label}</span><b>{stage.count}</b>
        {stage.amount ? <small>{money(stage.amount, 'USD')}</small> : null}
      </header>
      <ul>
        {deals.map((deal) => {
          const overdue = deal.next_action_at && new Date(deal.next_action_at) < new Date() && !['won', 'lost'].includes(deal.stage)
          return (
            <li key={deal.id}>
              <button type="button" className="deal-card" draggable onClick={() => onOpen(deal.id)}
                onDragStart={(e) => { e.dataTransfer.setData('text/deal', String(deal.id)); e.dataTransfer.effectAllowed = 'move' }}>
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
      {!deals.length ? <p className="deals-col__hint"><span className="is-mouse">Перетягніть угоду сюди</span><span className="is-touch">Угод на цьому етапі немає. Етап змінюють у картці угоди.</span></p> : null}
    </section>
  )
}

export default DealColumn
