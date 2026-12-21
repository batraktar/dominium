// «Люди»: everyone the agency knows — owners from Realtsoft and people added here — searched by name or phone.
// Filters show owners, clients, or everyone; a click opens the person with their objects, leads and deals.
import { useEffect, useState } from 'react'
import { findPeoplePage } from '../card/cardApi.js'
import PersonChips from '../card/PersonChips.jsx'
import PersonCard from './PersonCard.jsx'

const ROLES = [['', 'Усі'], ['owner', 'Власники'], ['client', 'Клієнти']]

function PeopleView({ openId = null }) {
  const [q, setQ] = useState('')
  const [role, setRole] = useState('')
  const [rows, setRows] = useState(null)
  const [total, setTotal] = useState(0)
  const [limit, setLimit] = useState(60)
  const [open, setOpenRaw] = useState(() => (openId ? { id: openId } : null))
  const setOpen = (next) => { setOpenRaw(next); window.history.replaceState(null, '', `/crm/#people${next?.id ? `/${next.id}` : ''}`) }
  const [stamp, setStamp] = useState(0)

  useEffect(() => {
    let off = false
    const t = window.setTimeout(() => findPeoplePage(q, role, limit)
      .then((r) => { if (!off) { setRows(r.results || []); setTotal(r.total || 0) } })
      .catch(() => { if (!off) setRows([]) }), q ? 300 : 0)
    return () => { off = true; window.clearTimeout(t) }
  }, [q, role, stamp, limit])

  return (
    <div className="crm-peoplev">
      <div className="crm-objects__bar">
        <label className="crm-search"><i className="ri-search-line" aria-hidden="true" />
          <input value={q} onChange={(e) => { setQ(e.target.value); setLimit(60) }} placeholder="Ім’я, телефон, email або Telegram" aria-label="Пошук людей" />
        </label>
        <button type="button" className="admin-button admin-button--primary" onClick={() => setOpen({ id: null })}>
          <i className="ri-user-add-line" aria-hidden="true" /> Нова людина
        </button>
      </div>
      <div className="crm-quick" role="group" aria-label="Роль">
        {ROLES.map(([k, l]) => <button key={k} type="button" className={role === k ? 'is-on' : ''} onClick={() => { setRole(k); setLimit(60) }}>{l}{role === k && rows ? <b>{total}</b> : null}</button>)}
      </div>
      {rows === null ? <div className="crm-pin__wait">Завантажую…</div> : null}
      {rows && !rows.length ? <p className="crm-feed__empty">{role === 'client' && !q
        ? 'Клієнтів ще немає. Людина стає клієнтом, щойно її телефон з’являється в заявці або угоді.'
        : `Нікого не знайдено.${q ? ' Спробуйте інакше або додайте нову людину.' : ''}`}</p> : null}
      <ul className="crm-plist">
        {(rows || []).map((p) => (
          <li key={p.id}>
            <button type="button" className={open?.id === p.id ? 'is-on' : ''} onClick={() => setOpen({ id: p.id })}>
              <span className="crm-plist__ava" aria-hidden="true">{(p.name || p.phone || '?').trim().charAt(0).toUpperCase()}</span>
              <span className="crm-plist__main"><b>{p.name || 'Без імені'}</b><small>{p.phone || p.email || '—'}</small></span>
              <PersonChips p={p} />
            </button>
          </li>
        ))}
      </ul>
      {rows && total > rows.length ? (
        <button type="button" className="admin-button admin-button--secondary crm-plist__more" onClick={() => setLimit(limit + 60)}>
          Показати ще · показано {rows.length} з {total}
        </button>
      ) : null}
      {open ? (
        <div className="crm-editor-wrap">
          <button type="button" className="crm-editor__shade" aria-label="Закрити" onClick={() => setOpen(null)} />
          <PersonCard key={open.id || 'new'} id={open.id} onSaved={(pid) => { setStamp((n) => n + 1); if (pid) setOpen({ id: pid }) }} onClose={() => setOpen(null)} />
        </div>
      ) : null}
    </div>
  )
}

export default PeopleView
