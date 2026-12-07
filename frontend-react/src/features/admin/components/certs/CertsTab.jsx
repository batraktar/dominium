// «Сертифікати»: agency people in the SFNU register, shown on the home page card «Сертифіковано».
// Add by number (the register fills the rest), edit, hide, reorder, delete.
import { useCallback, useEffect, useState } from 'react'
import apiClient from '../../../../shared/api/client.js'
import { apiEndpoints } from '../../../../shared/api/endpoints.js'
import MemberForm from './MemberForm.jsx'
import MemberPlate from './MemberPlate.jsx'
import './certs.css'

const DATE = new Intl.DateTimeFormat('uk-UA')
const fmt = (iso) => (iso ? DATE.format(new Date(iso)) : '')

function CertsTab() {
  const [members, setMembers] = useState(null)
  const [editing, setEditing] = useState(null) // null | 'new' | member
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    apiClient.get(apiEndpoints.adminSfnu)
      .then((response) => setMembers(response.data.members))
      .catch((loadError) => setError(loadError?.message || 'Не вдалося завантажити список.'))
  }, [])

  const send = useCallback(async (body, done) => {
    setBusy(true)
    setError('')
    try {
      const response = await apiClient.postJson(apiEndpoints.adminSfnu, body)
      setMembers(response.data.members)
      setNote(done)
      return true
    } catch (sendError) {
      setError(sendError?.message || 'Не вдалося зберегти.')
      return false
    } finally {
      setBusy(false)
    }
  }, [])

  const save = async (member, checked) => {
    const ok = await send({ action: 'save', member, checked }, 'Збережено. На сайті з’явиться протягом 5 хвилин.')
    if (ok) setEditing(null)
  }
  const move = (index, step) => {
    const ids = members.map((m) => m.id)
    const [id] = ids.splice(index, 1)
    ids.splice(index + step, 0, id)
    send({ action: 'order', ids }, 'Порядок змінено.')
  }
  const remove = (member) => {
    if (window.confirm(`Прибрати ${member.full_name} зі списку? Запис у реєстрі СФНУ це не змінює.`)) {
      send({ action: 'delete', id: member.id }, `${member.full_name}: прибрано.`)
    }
  }

  if (error && !members) return <div className="admin-alert admin-alert--error">{error}</div>
  if (!members) return <div className="ce-loading">Завантажуємо список…</div>

  const shown = members.filter((m) => m.visible).length

  return (
    <section className="ce-tab">
      <div className="ce-card">
        <div className="ce-head">
          <h3>Члени Спілки на сайті</h3>
          <span className="ce-count">{shown} показано з {members.length}</span>
          <button type="button" className="admin-button" onClick={() => { setEditing('new'); setNote('') }} disabled={busy || editing === 'new'}>
            <i className="ri-add-line" aria-hidden="true"></i> Додати за номером
          </button>
        </div>
        {note ? <p className="ce-note" role="status">{note}</p> : null}
        {error ? <p className="ce-error" role="alert">{error}</p> : null}

        <ol className="ce-list">
          {members.map((m, index) => (
            <li key={m.id} className={m.visible ? '' : 'is-hidden'}>
              <MemberPlate member={m} dim={!m.visible} />
              <div className="ce-meta">
                {m.is_director ? <span className="ce-tag is-dir">Директор</span> : null}
                {m.fdmu_no ? <span className="ce-tag">Сертифікат №{m.fdmu_no}{m.fdmu_valid_to ? ` до ${fmt(m.fdmu_valid_to)}` : ''}</span> : null}
                {!m.visible ? <span className="ce-tag is-off">Приховано</span> : null}
                <small>{m.checked_at ? `Звірено з реєстром ${fmt(m.checked_at)}` : 'Внесено вручну'}</small>
              </div>
              <div className="ce-row-actions">
                <button type="button" title="Вище" aria-label="Вище" disabled={busy || index === 0} onClick={() => move(index, -1)}><i className="ri-arrow-up-line"></i></button>
                <button type="button" title="Нижче" aria-label="Нижче" disabled={busy || index === members.length - 1} onClick={() => move(index, 1)}><i className="ri-arrow-down-line"></i></button>
                <button type="button" title={m.visible ? 'Сховати з сайту' : 'Показати на сайті'} aria-label={m.visible ? 'Сховати з сайту' : 'Показати на сайті'} disabled={busy}
                  onClick={() => send({ action: 'save', member: { ...m, visible: !m.visible } }, m.visible ? `${m.full_name}: сховано з сайту.` : `${m.full_name}: знову на сайті.`)}>
                  <i className={m.visible ? 'ri-eye-off-line' : 'ri-eye-line'}></i>
                </button>
                <button type="button" title="Редагувати" aria-label="Редагувати" disabled={busy} onClick={() => { setEditing(m); setNote('') }}><i className="ri-pencil-line"></i></button>
                <button type="button" title="Прибрати" aria-label="Прибрати" disabled={busy} onClick={() => remove(m)}><i className="ri-delete-bin-6-line"></i></button>
              </div>
            </li>
          ))}
        </ol>
        <p className="ce-tip">На сайті плашка веде на сторінку людини в реєстрі СФНУ. Сертифікат директора показується у великій картці «Сертифіковано».</p>
      </div>

      {editing ? (
        <MemberForm key={editing === 'new' ? 'new' : editing.id} initial={editing === 'new' ? null : editing}
          busy={busy} onSave={save} onCancel={() => setEditing(null)} />
      ) : (
        <div className="ce-empty">
          <i className="ri-award-line" aria-hidden="true"></i>
          <p>Новий працівник вступив до Спілки? Натисніть «Додати за номером» і введіть номер його свідоцтва. Ім’я і посилання на реєстр підставляться самі.</p>
        </div>
      )}
    </section>
  )
}

export default CertsTab
