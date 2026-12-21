// «Робота»: who works the object, its status, commission, where it came from, tags and a note for the team.
// Every change saves at once and lands in the object's feed; Realtsoft sync never touches these fields.
import { useState } from 'react'

function WorkPanel({ card, onSave }) {
  const w = card.work
  const [note, setNote] = useState(w.note)
  const [commission, setCommission] = useState(w.commission)
  const [tag, setTag] = useState('')
  const addTag = () => { const t = tag.trim(); if (t && !w.tags.includes(t)) onSave({ tags: [...w.tags, t] }); setTag('') }

  return (
    <div className="crm-work">
      <div className="crm-work__status" role="group" aria-label="Статус об’єкта">
        {card.statuses.map((s, i) => (
          <button key={s.id} type="button" className={`is-s${i} ${w.status === s.id ? 'is-on' : ''}`} onClick={() => onSave({ status: s.id })}>{s.label}</button>
        ))}
      </div>
      <label className="crm-f"><span>Відповідальний</span>
        <select value={w.manager_id || ''} onChange={(e) => onSave({ manager_id: e.target.value ? Number(e.target.value) : null })}>
          <option value="">Не призначено</option>
          {card.managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        {card.realtsoft_manager ? <small className="crm-work__hint">У Realtsoft: {card.realtsoft_manager}</small> : null}
      </label>
      <div className="crm-f2">
        <label className="crm-f"><span>Комісія</span>
          <input inputMode="decimal" value={commission} placeholder={w.commission_kind === 'percent' ? '3' : '2000'}
            onChange={(e) => setCommission(e.target.value)} onBlur={() => commission !== w.commission && onSave({ commission })} />
        </label>
        <div className="crm-f crm-f--cur"><span>У чому</span>
          <div className="crm-seg">
            {[['percent', '%'], ['fixed', 'сума']].map(([k, l]) => (
              <button key={k} type="button" className={w.commission_kind === k ? 'is-on' : ''} onClick={() => onSave({ commission_kind: k, commission })}>{l}</button>
            ))}
          </div>
        </div>
      </div>
      <label className="crm-f"><span>Звідки об’єкт</span>
        <select value={w.source} onChange={(e) => onSave({ source: e.target.value })}>
          {card.sources.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </label>
      <div className="crm-f"><span>Теги</span>
        <div className="crm-tags">
          {w.tags.map((t) => (
            <button key={t} type="button" onClick={() => onSave({ tags: w.tags.filter((x) => x !== t) })} title="Прибрати">{t} <i className="ri-close-line" aria-hidden="true" /></button>
          ))}
          <input value={tag} placeholder="+ тег, Enter" onChange={(e) => setTag(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag() } }} onBlur={addTag} />
        </div>
      </div>
      <label className="crm-f"><span>Замітка для своїх <small>(клієнт не бачить)</small></span>
        <textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => note !== w.note && onSave({ note })}
          placeholder="Ключі в сусіда, торг до 5%, показ тільки після 17:00…" />
      </label>
    </div>
  )
}

export default WorkPanel
