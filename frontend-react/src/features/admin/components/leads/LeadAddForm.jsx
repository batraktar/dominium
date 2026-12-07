// Quick add for a call or a walk-in: name, phone, channel, what they want.
import { useState } from 'react'

const BLANK = { name: '', phone: '', channel: 'phone', message: '' }

function LeadAddForm({ channels, onAdd }) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(BLANK)
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))

  if (!open) {
    return (
      <button type="button" className="admin-button admin-button--primary leads-add-btn" onClick={() => setOpen(true)}>
        <i className="ri-phone-line" aria-hidden="true"></i> Додати дзвінок або заявку
      </button>
    )
  }
  const submit = async (event) => {
    event.preventDefault()
    if (await onAdd(form)) {
      setForm(BLANK)
      setOpen(false)
    }
  }
  return (
    <form className="leads-add" onSubmit={submit}>
      <input value={form.name} onChange={set('name')} placeholder="Ім'я" aria-label="Ім'я" />
      <input value={form.phone} onChange={set('phone')} placeholder="Телефон" aria-label="Телефон" inputMode="tel" />
      <select value={form.channel} onChange={set('channel')} aria-label="Звідки">
        {channels.filter((c) => c.key !== 'site_form').map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
      </select>
      <input className="leads-add__msg" value={form.message} onChange={set('message')} placeholder="Що шукає" aria-label="Що шукає" />
      <button type="submit" className="admin-button admin-button--primary">Зберегти</button>
      <button type="button" className="admin-button admin-button--secondary" onClick={() => setOpen(false)}>Скасувати</button>
    </form>
  )
}

export default LeadAddForm
