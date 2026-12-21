// One deal opened on the right: stage steps, money, manager, next step with a reminder, history.
import { useEffect, useState } from 'react'
import { DATE, money, toLocalInput } from './format.js'
import ContactLinks from '../../../crm/shared/ContactLinks.jsx'

function DealPanel({ deal, error = '', stages, managers, onClose, onSave, onNote }) {
  const [step, setStep] = useState({ at: toLocalInput(deal.next_action_at), text: deal.next_action })
  const [note, setNote] = useState('')
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  useEffect(() => { setStep({ at: toLocalInput(deal.next_action_at), text: deal.next_action }) }, [deal.id, deal.next_action_at, deal.next_action])

  const blurSave = (field) => (e) => { if (String(e.target.value) !== String(deal[field] ?? '')) onSave({ [field]: e.target.value }) }
  const addNote = async () => { if (note.trim() && (await onNote(note.trim()))) setNote('') }
  const reached = stages.findIndex((s) => s.key === deal.stage)

  return (
    <aside className="deal-panel" role="dialog" aria-label={`Угода: ${deal.client_name || deal.title}`}>
      <header className="deal-panel__head">
        <div><small>{deal.kind === 'rent' ? 'Оренда' : 'Продаж'} · створено {DATE.format(new Date(deal.created_at))}</small>
          <h3>{deal.client_name || deal.client_phone || 'Клієнт не вказаний'}</h3></div>
        <button type="button" className="deal-panel__x" onClick={onClose} aria-label="Закрити">×</button>
      </header>
      {error ? <p className="deals-error" role="alert">{error}</p> : null}
      <ol className="deal-steps" aria-label="Етап угоди">
        {stages.map((s, i) => (
          <li key={s.key}>
            <button type="button" className={`${i <= reached && deal.stage !== 'lost' ? 'is-done' : ''} ${s.key === deal.stage ? 'is-now' : ''} deal-steps--${s.key}`}
              aria-pressed={s.key === deal.stage} onClick={() => s.key !== deal.stage && onSave({ stage: s.key })}>{s.label}</button>
          </li>
        ))}
      </ol>
      <div className="deal-panel__row">
        {deal.client_phone ? <ContactLinks phone={deal.client_phone} compact /> : null}
        {deal.property ? <a className="admin-button admin-button--secondary" href={`#objects/${deal.property.id}`}>Об'єкт #{deal.property.id} у CRM</a> : null}
        {deal.property ? <a className="admin-button admin-button--secondary" href={deal.property.url} target="_blank" rel="noreferrer">На сайті</a> : null}
        {deal.lead_id ? <a className="admin-button admin-button--secondary" href={`#leads/${deal.lead_id}`}>Заявка</a> : null}
      </div>
      <div className="deal-panel__grid">
        <label>Клієнт<input defaultValue={deal.client_name} key={`n${deal.id}`} onBlur={blurSave('client_name')} /></label>
        <label>Телефон<input defaultValue={deal.client_phone} key={`p${deal.id}`} type="tel" onBlur={blurSave('client_phone')} /></label>
        <label>Сума угоди<input defaultValue={deal.amount ?? ''} key={`a${deal.id}${deal.amount}`} inputMode="decimal" onBlur={blurSave('amount')} /></label>
        <label>Валюта
          <select value={deal.currency} onChange={(e) => onSave({ currency: e.target.value })}>
            <option value="USD">$</option><option value="UAH">грн</option><option value="EUR">€</option>
          </select>
        </label>
        <label>Комісія агенції<input defaultValue={deal.commission ?? ''} key={`c${deal.id}${deal.commission}`} inputMode="decimal" onBlur={blurSave('commission')} /></label>
        <label>Плануємо закрити<input type="date" defaultValue={deal.expected_close || ''} key={`d${deal.id}`} onBlur={blurSave('expected_close')} /></label>
        <label className="deal-panel__wide">Об'єкт: номер з розділу «Об'єкти»
          <input defaultValue={deal.property?.id ?? ''} key={`o${deal.id}${deal.property?.id ?? ''}`} inputMode="numeric" placeholder="Напр. 785, порожньо — без об'єкта"
            onBlur={(e) => { const v = e.target.value.replace(/\D/g, ''); if (v !== String(deal.property?.id ?? '')) onSave({ property_id: v }) }} />
          {deal.property ? <small>{deal.property.title}</small> : null}
        </label>
        <label className="deal-panel__wide">Менеджер
          <select value={deal.manager_id || ''} onChange={(e) => onSave({ manager_id: e.target.value ? Number(e.target.value) : null })}>
            <option value="">— не призначено —</option>
            {managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
      </div>
      <p className="deal-panel__sum">Сума {money(deal.amount, deal.currency)} · комісія {money(deal.commission, deal.currency)}</p>
      <div className="deal-panel__step">
        <span>Наступний крок</span>
        <input type="text" value={step.text} placeholder="Показ, завдаток, документи нотаріусу…" aria-label="Наступний крок" onChange={(e) => setStep({ ...step, text: e.target.value })} />
        <input type="datetime-local" value={step.at} aria-label="Коли" onChange={(e) => setStep({ ...step, at: e.target.value })} />
        <button type="button" className="admin-button admin-button--secondary"
          onClick={() => onSave({ next_action: step.text, next_action_at: step.at ? new Date(step.at).toISOString() : '' })}>Зберегти крок</button>
      </div>
      {deal.stage === 'lost' ? (
        <input className="deal-panel__lost" defaultValue={deal.lost_reason} key={`l${deal.id}`} placeholder="Чому зірвалась: ціна, документи, передумав…"
          aria-label="Причина" onBlur={blurSave('lost_reason')} />
      ) : null}
      <ul className="deal-panel__events">
        {[...deal.events].reverse().map((e, i) => (
          <li key={i} className={`is-${e.kind}`}><small>{e.author || 'Система'} · {DATE.format(new Date(e.created_at))}</small>{e.text}</li>
        ))}
      </ul>
      <div className="deal-panel__note">
        <textarea rows="2" value={note} placeholder="Нотатка: про що домовились" aria-label="Нова нотатка" onChange={(e) => setNote(e.target.value)} />
        <button type="button" className="admin-button admin-button--secondary" onClick={addNote} disabled={!note.trim()}>Додати</button>
      </div>
    </aside>
  )
}

export default DealPanel
