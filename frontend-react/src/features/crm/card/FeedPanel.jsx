// «Стрічка»: everything that happened to the object, newest first, grouped by day; a note can be added on top.
import { useState } from 'react'

const ICONS = { change: 'ri-edit-2-line', status: 'ri-flag-line', people: 'ri-user-add-line', note: 'ri-sticky-note-line',
  sync: 'ri-refresh-line', lead: 'ri-inbox-line', deal: 'ri-handshake-line' }
const day = (iso) => new Date(iso).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' })
const time = (iso) => new Date(iso).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })

function FeedPanel({ feed, onNote }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const send = async () => {
    if (!text.trim() || busy) return
    setBusy(true)
    try { await onNote(text); setText('') } finally { setBusy(false) }
  }
  let last = ''
  return (
    <div className="crm-feed">
      <div className="crm-feed__add">
        <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Замітка: дзвінок власнику, показ, домовленість…"
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send() }} />
        <button type="button" className="admin-button admin-button--primary" disabled={!text.trim() || busy} onClick={send}>Додати</button>
      </div>
      {feed.length ? (
        <ol className="crm-feed__list">
          {feed.map((e, i) => {
            const d = day(e.at)
            const head = d !== last ? (last = d) : null
            return (
              <li key={`${e.at}-${i}`} className={`is-${e.kind}`}>
                {head ? <h4>{head}</h4> : null}
                <div className="crm-feed__row">
                  <i className={ICONS[e.kind] || 'ri-time-line'} aria-hidden="true" />
                  <div>
                    <p className="crm-feed__meta"><b>{e.kind_label}</b> · {e.who} · {time(e.at)}</p>
                    <p className="crm-feed__text">{e.text}</p>
                    {e.link ? <a href={`#${e.link.tab}/${e.link.id}`} className="crm-feed__link">Відкрити в «{e.link.tab === 'leads' ? 'Заявках' : 'Угодах'}»</a> : null}
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      ) : <p className="crm-feed__empty">Поки нічого. Зміни ціни, статусу, людей і замітки з’являтимуться тут самі.</p>}
    </div>
  )
}

export default FeedPanel
