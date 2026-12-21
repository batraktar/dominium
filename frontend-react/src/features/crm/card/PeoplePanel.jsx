// «Люди» of one object: owner from Realtsoft plus people we add (co-owner, relative, agent, contact).
// Add someone already known by name or phone, or a new person; a known phone never makes a twin.
import { useEffect, useState } from 'react'
import { findPeople } from './cardApi.js'
import PersonChips from './PersonChips.jsx'

const blank = { name: '', phone: '', role: 'owner' }

function PeoplePanel({ card, onAdd, onRemove }) {
  const [form, setForm] = useState(null)
  const [hits, setHits] = useState([])
  const [error, setError] = useState('')
  const query = form ? (form.phone.replace(/\D/g, '').length >= 5 ? form.phone : form.name) : ''

  useEffect(() => {
    if (!query || query.trim().length < 2) return undefined
    let off = false
    const t = window.setTimeout(() => findPeople(query).then((r) => { if (!off) setHits(r.slice(0, 5)) }).catch(() => {}), 300)
    return () => { off = true; window.clearTimeout(t) }
  }, [query])

  const submit = async (body) => {
    setError('')
    try { await onAdd(body); setForm(null); setHits([]) } catch (e) { setError(e?.message || 'Не вдалося додати.') }
  }
  return (
    <div className="crm-people">
      {card.people.length ? card.people.map((p) => (
        <article key={`${p.id}-${p.link_id}`} className="crm-person">
          <div className="crm-person__who">
            <small>{p.role_label}{p.from === 'realtsoft' ? ' · з Realtsoft' : ''}</small>
            <b>{p.name || 'Без імені'}</b>
            <PersonChips p={p} />
            {p.link_note ? <em>{p.link_note}</em> : null}
          </div>
          <div className="crm-person__acts">
            {p.phone ? <a href={`tel:${p.phone}`} className="crm-person__tel"><i className="ri-phone-line" aria-hidden="true" /> {p.phone}</a> : null}
            {p.telegram ? <a href={`https://t.me/${p.telegram.replace(/^@/, '')}`} target="_blank" rel="noreferrer" aria-label="Telegram"><i className="ri-telegram-line" /></a> : null}
            <a href={`#people/${p.id}`} aria-label="Картка людини" title="Картка людини"><i className="ri-contacts-book-2-line" /></a>
            {p.link_id ? <button type="button" onClick={() => onRemove(p.link_id)} aria-label="Прибрати з об’єкта" title="Прибрати з об’єкта"><i className="ri-user-unfollow-line" /></button> : null}
          </div>
        </article>
      )) : <p className="crm-feed__empty">Власника ще не вказано. Додайте, хто продає або здає цей об’єкт.</p>}

      {form ? (
        <div className="crm-padd">
          <div className="crm-f2">
            <label className="crm-f"><span>Ім’я</span><input autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Іван Петренко" /></label>
            <label className="crm-f"><span>Телефон</span><input inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="067 123 45 67" /></label>
          </div>
          <div className="crm-seg crm-seg--wrap" role="group" aria-label="Роль">
            {card.roles.map((r) => <button key={r.id} type="button" className={form.role === r.id ? 'is-on' : ''} onClick={() => setForm({ ...form, role: r.id })}>{r.label}</button>)}
          </div>
          {hits.length && query.trim().length >= 2 ? (
            <ul className="crm-padd__hits" aria-label="Вже є в базі">
              {hits.map((h) => (
                <li key={h.id}><button type="button" onClick={() => submit({ person_id: h.id, role: form.role })}>
                  <b>{h.name || h.phone}</b> <span>{h.phone}</span> <PersonChips p={h} /> <i>Обрати</i>
                </button></li>
              ))}
            </ul>
          ) : null}
          {error ? <p className="crm-photos__state is-error">{error}</p> : null}
          <div className="crm-padd__go">
            <button type="button" className="admin-button" onClick={() => { setForm(null); setHits([]) }}>Скасувати</button>
            <button type="button" className="admin-button admin-button--primary" disabled={!form.name.trim() && !form.phone.trim()}
              onClick={() => submit({ name: form.name, phone: form.phone, role: form.role })}>Додати нову людину</button>
          </div>
        </div>
      ) : <button type="button" className="crm-padd__open" onClick={() => setForm(blank)}><i className="ri-user-add-line" aria-hidden="true" /> Додати людину</button>}
    </div>
  )
}

export default PeoplePanel
