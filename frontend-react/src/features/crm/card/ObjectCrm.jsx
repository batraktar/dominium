// The CRM side of one object, shown in the editor tabs «Робота», «Люди», «Стрічка»: loads its card once
// and keeps it fresh after every save, so the feed shows the change right away.
import { useCallback, useEffect, useState } from 'react'
import { addNote, addPerson, loadCard, removePerson, saveWork } from './cardApi.js'
import FeedPanel from './FeedPanel.jsx'
import PeoplePanel from './PeoplePanel.jsx'
import WorkPanel from './WorkPanel.jsx'
import './card.css'

function ObjectCrm({ id, tab, onCounts, stamp }) {
  const [card, setCard] = useState(null)
  const [error, setError] = useState('')
  const take = useCallback((c) => { setCard(c); setError(''); onCounts?.({ people: c.people.length, feed: c.feed.length }) }, [onCounts])

  useEffect(() => {
    let off = false
    loadCard(id).then((c) => { if (!off) take(c) }).catch(() => { if (!off) setError('Не вдалося завантажити.') })
    return () => { off = true }
  }, [id, stamp, take])

  const run = async (call) => {
    try { take(await call()) } catch (e) { setError(e?.message || 'Не збереглося.'); throw e }
  }
  if (error && !card) return <p className="crm-photos__state is-error">{error}</p>
  if (!card) return <div className="crm-pin__wait">Завантажую…</div>
  return (
    <>
      {error ? <p className="crm-photos__state is-error" role="status">{error}</p> : null}
      {tab === 'work' ? <WorkPanel key={card.work.note + card.work.commission} card={card} onSave={(patch) => run(() => saveWork(id, patch)).catch(() => {})} /> : null}
      {tab === 'people' ? <PeoplePanel card={card} onAdd={(body) => run(() => addPerson(id, body))} onRemove={(link) => run(() => removePerson(id, link)).catch(() => {})} /> : null}
      {tab === 'feed' ? <FeedPanel feed={card.feed} onNote={(text) => run(() => addNote(id, text))} /> : null}
    </>
  )
}

export default ObjectCrm
