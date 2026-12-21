// One lead: who, phone, where from, which object; status, manager, next step with a Telegram
// reminder, and the notes history. Opens on click so the list stays short.
import { useEffect, useRef, useState } from 'react'
import ContactLinks from '../../../crm/shared/ContactLinks.jsx'

const DATE = new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const pad = (n) => String(n).padStart(2, '0')
// one tap for the usual «when»: in an hour, tomorrow morning, in three days
const soon = (kind) => {
  const d = new Date()
  if (kind === 'hour') d.setHours(d.getHours() + 1, 0, 0, 0)
  else { d.setDate(d.getDate() + (kind === 'tomorrow' ? 1 : 3)); d.setHours(10, 0, 0, 0) }
  return d.toISOString()
}
const toLocalInput = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function LeadCard({ lead, managers, statuses, onSave, onNote, onDeal, focus = false }) {
  const [open, setOpen] = useState(lead.status === 'new' || focus)
  const [saved, setSaved] = useState('')
  const box = useRef(null)
  useEffect(() => { if (focus) box.current?.scrollIntoView({ block: 'center' }) }, [focus])
  const [step, setStep] = useState({ at: toLocalInput(lead.next_action_at), text: lead.next_action })
  const [note, setNote] = useState('')
  const overdue = lead.next_action_at && new Date(lead.next_action_at) < new Date() && !['deal', 'lost'].includes(lead.status)

  const saveStep = async () => {
    const ok = await onSave({ next_action_at: step.at ? new Date(step.at).toISOString() : '', next_action: step.text })
    setSaved(ok ? (step.at ? 'Крок збережено, нагадаю в Telegram' : 'Крок збережено') : '')
  }
  const addNote = async () => { if (note.trim() && (await onNote(note.trim()))) setNote('') }

  return (
    <li ref={box} className={`lead lead--${lead.status} ${open ? 'is-open' : ''} ${focus ? 'is-focus' : ''}`}>
      <button type="button" className="lead__head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="lead__dot" aria-hidden="true" />
        <span className="lead__who"><b>{lead.name || 'Без імені'}</b><small>{lead.phone || lead.email}</small></span>
        <span className="lead__src" title={lead.source}>{lead.source}</span>
        <span className="lead__obj" title={lead.property ? lead.property.title : lead.message}>{lead.property ? lead.property.title : lead.message}</span>
        <span className="lead__when">{DATE.format(new Date(lead.created_at))}</span>
        {lead.times > 1 ? <span className="lead__again" title="Скільки разів цей номер уже звертався">звертається {lead.times}-й раз</span> : null}
        {overdue ? <span className="lead__warn">крок прострочено</span> : null}
      </button>
      {open ? (
        <div className="lead__body">
          <div className="lead__row">
            {lead.phone ? <ContactLinks phone={lead.phone} /> : null}
            {lead.email ? <a className="admin-button admin-button--secondary" href={`mailto:${lead.email}`}><i className="ri-mail-line" aria-hidden="true"></i> {lead.email}</a> : null}
            {lead.property ? <a className="admin-button admin-button--secondary" href={lead.property.url} target="_blank" rel="noreferrer">Об'єкт на сайті</a> : null}
            {lead.deal_id ? <a className="admin-button admin-button--secondary" href={`#deals/${lead.deal_id}`}><i className="ri-shake-hands-line" aria-hidden="true"></i> Відкрити угоду</a>
              : onDeal ? <button type="button" className="admin-button admin-button--secondary" onClick={onDeal}><i className="ri-shake-hands-line" aria-hidden="true"></i> Створити угоду</button> : null}
            <label>Статус
              <select value={lead.status} onChange={(e) => onSave({ status: e.target.value })}>
                {statuses.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </label>
            <label>Менеджер
              <select value={lead.manager_id || ''} onChange={(e) => onSave({ manager_id: e.target.value ? Number(e.target.value) : null })}>
                <option value="">— не призначено —</option>
                {managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </label>
          </div>
          {lead.message ? <p className="lead__msg">{lead.message}</p> : null}
          <p className="lead__meta">
            {lead.crm_manager_name ? <>Менеджер об'єкта в Realtsoft: {lead.crm_manager_name} · </> : null}
            {lead.utm_campaign ? <>Кампанія: {lead.utm_campaign} · </> : null}
            Канал: {lead.channel_label}
          </p>
          <div className="lead__step">
            <span>Наступний крок</span>
            <input type="text" value={step.text} placeholder="Передзвонити, показ, надіслати добірку…" aria-label="Наступний крок"
              onChange={(e) => setStep({ ...step, text: e.target.value })} />
            <input type="datetime-local" value={step.at} aria-label="Коли нагадати" onChange={(e) => setStep({ ...step, at: e.target.value })} />
            <button type="button" className="admin-button admin-button--secondary" onClick={saveStep}>Нагадати в Telegram</button>
          </div>
          <div className="lead__soon" role="group" aria-label="Швидко обрати час">
            {[['hour', 'За годину'], ['tomorrow', 'Завтра 10:00'], ['three', 'Через 3 дні']].map(([k, l]) => (
              <button key={k} type="button" onClick={() => setStep({ ...step, at: toLocalInput(soon(k)) })}>{l}</button>
            ))}
          </div>
          {saved ? <p className="lead__saved" role="status">{saved}</p> : null}
          {lead.status === 'lost' ? (
            <input className="lead__lost" defaultValue={lead.lost_reason} placeholder="Чому відмова: ціна, вже купив, не відповідає…"
              aria-label="Причина відмови" onBlur={(e) => e.target.value !== lead.lost_reason && onSave({ lost_reason: e.target.value })} />
          ) : null}
          <ul className="lead__notes">
            {lead.notes.map((n) => (
              <li key={n.id}><small>{n.author || 'Співробітник'} · {DATE.format(new Date(n.created_at))}</small>{n.text}</li>
            ))}
          </ul>
          <div className="lead__add-note">
            <textarea rows="2" value={note} placeholder="Нотатка: про що домовились" aria-label="Нова нотатка" onChange={(e) => setNote(e.target.value)} />
            <button type="button" className="admin-button admin-button--secondary" onClick={addNote} disabled={!note.trim()}>Додати</button>
          </div>
        </div>
      ) : null}
    </li>
  )
}

export default LeadCard
