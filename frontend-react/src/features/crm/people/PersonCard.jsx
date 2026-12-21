// One person: contacts and a team note saved on leaving a field, roles, the objects they own,
// their leads and deals. A new person whose phone is already known opens that person instead of a twin.
import { useEffect, useState } from 'react'
import { createPerson, loadPerson, savePerson } from '../card/cardApi.js'
import PersonChips from '../card/PersonChips.jsx'

const FIELDS = [['name', 'Ім’я', 'Іван Петренко'], ['phone', 'Телефон', '067 123 45 67'], ['telegram', 'Telegram', '@nick'], ['email', 'Email', 'mail@…']]

function PersonCard({ id, onSaved, onClose }) {
  const [p, setP] = useState(id ? null : { name: '', phone: '', telegram: '', email: '', note: '' })
  const [form, setForm] = useState({ name: '', phone: '', telegram: '', email: '', note: '' })
  const [state, setState] = useState('')

  useEffect(() => {
    if (!id) return undefined
    let off = false
    loadPerson(id).then((d) => { if (!off) { setP(d); setForm(d) } }).catch(() => { if (!off) setState('Не вдалося завантажити.') })
    return () => { off = true }
  }, [id])

  const save = async (key) => {
    if (id && (form[key] || '') === (p[key] || '')) return
    if (!id && !form.name.trim() && !form.phone.trim()) return
    setState('Зберігаю…')
    try {
      const r = id ? await savePerson(id, { [key]: form[key] }) : await createPerson(form)
      const d = r.person || r
      setP(d); setForm(d)
      setState(!id && r.created === false ? 'Ця людина вже є в базі — відкрив її картку.' : 'Збережено')
      onSaved?.(d.id)
    } catch (e) { setState(e?.message || 'Не збереглося.') }
  }
  if (!p) return <aside className="crm-editor"><div className="crm-pin__wait">{state || 'Завантажую…'}</div></aside>
  return (
    <aside className="crm-editor crm-pcard" aria-label="Людина">
      <header className="crm-editor__head">
        <div><small>{id ? `Людина #${id}` : 'Нова людина'}{p.realtsoft ? ' · з Realtsoft' : ''}</small><h2>{form.name || form.phone || 'Без імені'}</h2></div>
        <button type="button" className="crm-editor__x" onClick={onClose} aria-label="Закрити"><i className="ri-close-line" /></button>
      </header>
      <p className="crm-editor__status" role="status">{state || (id ? 'Зміни зберігаються, щойно виходите з поля' : 'Вкажіть ім’я або телефон')}</p>
      {id ? <PersonChips p={p} /> : null}
      <div className="crm-f2 crm-f2--wrap">
        {FIELDS.map(([k, l, ph]) => (
          <label key={k} className="crm-f"><span>{l}</span>
            <input value={form[k] || ''} placeholder={ph} inputMode={k === 'phone' ? 'tel' : undefined} onChange={(e) => setForm({ ...form, [k]: e.target.value })} onBlur={() => save(k)} />
          </label>
        ))}
      </div>
      <label className="crm-f"><span>Замітка для своїх</span>
        <textarea rows={3} value={form.note || ''} onChange={(e) => setForm({ ...form, note: e.target.value })} onBlur={() => save('note')} placeholder="Хоче продати швидко, дзвонити після 18:00…" />
      </label>
      {p.phone ? <a className="crm-person__tel crm-pcard__call" href={`tel:${p.phone}`}><i className="ri-phone-line" aria-hidden="true" /> Подзвонити {p.phone}</a> : null}
      {id ? (
        <>
          <h3 className="crm-pcard__h">Об’єкти <small>{p.object_list?.length || 0}</small></h3>
          {p.object_list?.length ? <ul className="crm-pcard__list">{p.object_list.map((o) => (
            <li key={o.id}><a href={`#objects/${o.id}`}><b>{o.title}</b><small>{o.role_label} · #{o.id}</small></a></li>))}</ul>
            : <p className="crm-muted">Об’єктів немає.</p>}
          <h3 className="crm-pcard__h">Заявки й угоди <small>{(p.leads?.length || 0) + (p.deals?.length || 0)}</small></h3>
          {(p.leads?.length || p.deals?.length) ? <ul className="crm-pcard__list">
            {p.leads.map((l) => <li key={`l${l.id}`}><a href="#leads"><b>{l.title || 'Заявка'}</b><small>Заявка · {l.status} · {l.date}</small></a></li>)}
            {p.deals.map((d) => <li key={`d${d.id}`}><a href="#deals"><b>{d.title}</b><small>Угода · {d.stage} · {d.date}</small></a></li>)}
          </ul> : <p className="crm-muted">Як клієнт ще не звертався.</p>}
          {p.realtsoft_url ? <a className="crm-editor__site" href={p.realtsoft_url} target="_blank" rel="noreferrer">Відкрити в Realtsoft</a> : null}
        </>
      ) : null}
    </aside>
  )
}

export default PersonCard
