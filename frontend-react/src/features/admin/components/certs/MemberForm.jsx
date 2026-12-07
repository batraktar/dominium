// Add or edit one SFNU member. Type the membership or certificate number, press «Знайти в
// реєстрі»: name, page link, certificate and its date come from the public SFNU register.
// Every field stays editable; the preview below is the same plate the home page shows.
import { useState } from 'react'
import apiClient from '../../../../shared/api/client.js'
import { apiEndpoints } from '../../../../shared/api/endpoints.js'
import MemberPlate from './MemberPlate.jsx'

const PROFILE = (id) => `https://sfnu.ua/?rieltor=${id}`
const EMPTY = { full_name: '', role: '', sfnu_no: '', register_id: '', fdmu_no: '', fdmu_valid_to: '', is_director: false, visible: true }
const digits = (value) => value.replace(/\D/g, '').slice(0, 8)

function MemberForm({ initial, onSave, onCancel, busy }) {
  const [form, setForm] = useState({ ...EMPTY, ...(initial || {}) })
  const [number, setNumber] = useState('')
  const [found, setFound] = useState(null)
  const [lookupError, setLookupError] = useState('')
  const [looking, setLooking] = useState(false)
  const [checked, setChecked] = useState(false)
  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }))

  const find = async () => {
    if (!number) return
    setLooking(true)
    setLookupError('')
    try {
      const response = await apiClient.get(apiEndpoints.adminSfnuLookup(number))
      const hit = response.data.found
      setFound(hit)
      setChecked(true)
      const role = [hit.position && hit.position.toLowerCase(), hit.city].filter(Boolean).join(', ')
      setForm((prev) => ({
        ...prev,
        full_name: hit.full_name, sfnu_no: hit.sfnu_no, register_id: hit.register_id,
        fdmu_no: hit.fdmu_no, fdmu_valid_to: hit.fdmu_valid_to, role: prev.role || role,
      }))
    } catch (error) {
      setFound(null)
      setLookupError(error?.message || 'Не вдалося знайти.')
    } finally {
      setLooking(false)
    }
  }

  const submit = (event) => {
    event.preventDefault()
    onSave({ ...form, id: initial?.id }, checked)
  }

  const isNew = !initial?.id
  const ready = form.full_name.trim() && form.sfnu_no && form.register_id

  return (
    <form className="ce-form" onSubmit={submit}>
      <h3>{isNew ? 'Додати члена Спілки' : `Редагувати: ${initial.full_name}`}</h3>

      <div className="ce-find">
        <label htmlFor="ce-number">Номер свідоцтва СФНУ або сертифіката ФДМУ</label>
        <div className="ce-find__row">
          <input id="ce-number" inputMode="numeric" placeholder="наприклад, 2879" value={number}
            onChange={(e) => setNumber(digits(e.target.value))}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); find() } }} />
          <button type="button" className="admin-button" onClick={find} disabled={!number || looking}>
            {looking ? 'Шукаємо…' : 'Знайти в реєстрі'}
          </button>
        </div>
        {lookupError ? <p className="ce-error" role="alert">{lookupError}</p> : null}
        {found ? (
          <p className="ce-found" role="status">
            <i className="ri-checkbox-circle-fill" aria-hidden="true"></i>
            Знайдено: <b>{found.register_name}</b>{found.city ? `, ${found.city}` : ''}
            {found.company ? ` · ${found.company}` : ''}
            {found.exists_id && found.exists_id !== initial?.id ? <em> · вже є у списку</em> : null}
          </p>
        ) : null}
      </div>

      <div className="ce-fields">
        <label>Ім’я на сайті<input value={form.full_name} maxLength={80} onChange={(e) => set('full_name', e.target.value)} /></label>
        <label>Підпис<input value={form.role} maxLength={80} placeholder="агент, Виноградів" onChange={(e) => set('role', e.target.value)} /></label>
        <label>Свідоцтво СФНУ, №<input inputMode="numeric" value={form.sfnu_no} onChange={(e) => set('sfnu_no', digits(e.target.value))} /></label>
        <label>Сторінка в реєстрі, №<input inputMode="numeric" value={form.register_id} onChange={(e) => set('register_id', digits(e.target.value))} />
          {form.register_id ? <a href={PROFILE(form.register_id)} target="_blank" rel="noopener noreferrer">{PROFILE(form.register_id)} ↗</a> : <small>Підставиться після пошуку</small>}
        </label>
        <label>Сертифікат ФДМУ, №<input inputMode="numeric" value={form.fdmu_no} placeholder="якщо є" onChange={(e) => set('fdmu_no', digits(e.target.value))} /></label>
        <label>Сертифікат дійсний до<input type="date" value={form.fdmu_valid_to || ''} onChange={(e) => set('fdmu_valid_to', e.target.value)} /></label>
      </div>

      <div className="ce-checks">
        <label><input type="checkbox" checked={form.visible} onChange={(e) => set('visible', e.target.checked)} /> Показувати на сайті</label>
        <label><input type="checkbox" checked={form.is_director} onChange={(e) => set('is_director', e.target.checked)} /> Директор агенції: його сертифікат іде в картку «Сертифіковано»</label>
      </div>

      <div className="ce-preview">
        <span>Так буде на сайті</span>
        <MemberPlate member={form} />
      </div>

      <div className="ce-actions">
        <button type="submit" className="admin-button" disabled={!ready || busy}>{busy ? 'Зберігаємо…' : isNew ? 'Додати на сайт' : 'Зберегти'}</button>
        <button type="button" className="admin-button admin-button--secondary" onClick={onCancel} disabled={busy}>Скасувати</button>
      </div>
    </form>
  )
}

export default MemberForm
