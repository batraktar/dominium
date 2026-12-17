// New deal by hand: client, phone, sale or rent, price. A deal from a lead is made on the lead card.
import { useState } from 'react'

const BLANK = { client_name: '', client_phone: '', kind: 'sale', amount: '' }

function DealAddForm({ onAdd }) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(BLANK)
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const submit = async (e) => {
    e.preventDefault()
    if (await onAdd(form)) { setForm(BLANK); setOpen(false) }
  }
  if (!open) {
    return <button type="button" className="admin-button admin-button--primary" onClick={() => setOpen(true)}><i className="ri-add-line" aria-hidden="true"></i> Нова угода</button>
  }
  return (
    <form className="deals-add" onSubmit={submit}>
      <input value={form.client_name} placeholder="Клієнт" aria-label="Клієнт" onChange={set('client_name')} />
      <input value={form.client_phone} placeholder="+380" type="tel" aria-label="Телефон" onChange={set('client_phone')} />
      <select value={form.kind} aria-label="Тип" onChange={set('kind')}><option value="sale">Продаж</option><option value="rent">Оренда</option></select>
      <input value={form.amount} placeholder="Сума, $" inputMode="decimal" aria-label="Сума" onChange={set('amount')} />
      <button type="submit" className="admin-button admin-button--primary" disabled={!form.client_name.trim() && !form.client_phone.trim()}>Створити</button>
      <button type="button" className="admin-button admin-button--secondary" onClick={() => setOpen(false)}>Скасувати</button>
    </form>
  )
}

export default DealAddForm
