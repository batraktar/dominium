// One object in a side panel: the few fields an agent fills on site, saved by itself a second after typing.
// A new object is created as a draft (not on the site) as soon as type, title, address and price are in.
import { useEffect, useRef, useState } from 'react'
import { addressAt, createObject, loadObject, saveObject } from './objectsApi.js'
import { kindOfType } from './shotScript.js'
import PhotosPanel from './PhotosPanel.jsx'
import { PHOTO_EDIT } from './shotScript.js'
import PinMap from './PinMap.jsx'
import ObjectCrm from '../card/ObjectCrm.jsx'
import { htmlToText, textToHtml } from './htmlText.js'

const empty = { title: '', address: '', price: '', price_currency: 'USD', area: '', rooms: '', description: '',
  property_type_id: '', deal_type_id: '', latitude: '', longitude: '', is_archived: true }
const fromObject = (o) => ({
  ...empty, title: o.title || '', address: o.address || '', price: o.price?.amount ?? o.price ?? '',
  price_currency: o.price_currency || o.price?.currency || 'USD', area: o.area ?? '', rooms: o.rooms ?? '',
  description: htmlToText(o.description || ''), property_type_id: o.property_type?.id ?? '', deal_type_id: o.deal_type?.id ?? '',
  latitude: o.latitude ?? '', longitude: o.longitude ?? '', is_archived: Boolean(o.is_archived),
})
const num = (v) => { const n = Number(String(v).replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : null }
const payloadOf = (f, withText) => ({
  ...(withText ? { description: textToHtml(f.description) } : {}), title: f.title.trim(), address: f.address.trim(), price: num(f.price),
  price_currency: f.price_currency, area: Math.round(num(f.area) || 0), rooms: Math.round(num(f.rooms) || 0),
  property_type_id: f.property_type_id ? Number(f.property_type_id) : null, deal_type_id: f.deal_type_id ? Number(f.deal_type_id) : null,
  latitude: num(f.latitude), longitude: num(f.longitude), is_archived: f.is_archived,
})
const missingOf = (f) => [
  !f.property_type_id && 'тип', !f.title.trim() && 'назву', !f.address.trim() && 'адресу', !(num(f.price) > 0) && 'ціну',
].filter(Boolean)

function ObjectEditor({ id: startId, draft, types, deals, onSaved, onClose }) {
  const [id, setId] = useState(startId || null)
  const [form, setForm] = useState(() => ({ ...empty, ...draft }))
  const [meta, setMeta] = useState(null)
  const [status, setStatus] = useState({ kind: 'idle', text: '' })
  const [photos, setPhotos] = useState(0)
  const dirty = useRef(false)
  const textEdited = useRef(false)
  const [tab, setTab] = useState('object')
  const [stamp, setStamp] = useState(0)
  const [counts, setCounts] = useState({ people: 0, feed: 0 })
  const timer = useRef(0)
  const saving = useRef(false)

  useEffect(() => {
    if (!startId) return
    loadObject(startId).then((o) => { setForm(fromObject(o)); setMeta(o) }).catch(() => setStatus({ kind: 'error', text: 'Об’єкт не завантажився.' }))
  }, [startId])

  // a point put on the big map: suggest its street address right away
  useEffect(() => {
    if (startId || !draft?.latitude || draft.address) return undefined
    let off = false
    addressAt(draft.latitude, draft.longitude).then((address) => {
      if (!off && address) setForm((f) => (f.address.trim() ? f : { ...f, address }))
    })
    return () => { off = true }
  }, [startId, draft])

  const set = (patch) => { dirty.current = true; setForm((f) => ({ ...f, ...patch })) }
  useEffect(() => {
    if (!dirty.current) return undefined
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(async () => {
      const missing = missingOf(form)
      if (missing.length) { setStatus({ kind: 'wait', text: `Щоб зберегти, додайте ${missing.join(', ')}` }); return }
      if (saving.current) return
      saving.current = true
      setStatus({ kind: 'busy', text: 'Зберігаю…' })
      try {
        const r = id ? await saveObject(id, payloadOf(form, textEdited.current)) : await createObject(payloadOf(form, true))
        const saved = r
        if (!id && saved?.id) setId(saved.id)
        dirty.current = false
        textEdited.current = false
        setStamp((n) => n + 1)
        setStatus({ kind: 'ok', text: `Збережено о ${new Date().toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })}` })
        onSaved?.()
      } catch (e) {
        const errs = e?.errors
        setStatus({ kind: 'error', text: errs ? Object.values(errs).flat().join(' ') : (e?.message || 'Не збереглося.') })
      } finally { saving.current = false }
    }, 900)
    return () => window.clearTimeout(timer.current)
  }, [form, id, onSaved])

  const typeName = types.find((t) => String(t.id) === String(form.property_type_id))?.name || ''
  const kind = kindOfType(typeName)
  const field = (key, label, props = {}) => (
    <label className="crm-f"><span>{label}</span><input value={form[key]} onChange={(e) => set({ [key]: e.target.value })} {...props} /></label>
  )
  return (
    <aside className="crm-editor" aria-label="Об’єкт">
      <header className="crm-editor__head">
        <div>
          <small>{id ? `Об’єкт #${id}` : 'Новий об’єкт'}{meta?.external_source === 'realtsoft' ? ' · з Realtsoft' : ''}</small>
          <h2>{form.title || 'Без назви'}</h2>
        </div>
        <button type="button" className="crm-editor__x" onClick={onClose} aria-label="Закрити"><i className="ri-close-line" /></button>
      </header>
      <p className={`crm-editor__status is-${status.kind}`} role="status">{status.text || (id ? 'Зміни зберігаються самі' : 'Заповніть тип, назву, адресу і ціну, далі збережеться само')}</p>
      {id ? (
        <nav className="crm-etabs" aria-label="Розділи об’єкта">
          {[['object', 'Об’єкт'], ['work', 'Робота'], ['people', `Люди${counts.people ? ` · ${counts.people}` : ''}`], ['feed', 'Стрічка']].map(([k, l]) => (
            <button key={k} type="button" className={tab === k ? 'is-on' : ''} aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>
          ))}
        </nav>
      ) : null}
      {id && tab !== 'object' ? <ObjectCrm id={id} tab={tab} stamp={stamp} onCounts={setCounts} /> : null}
      <div hidden={Boolean(id) && tab !== 'object'} className="crm-editor__object">
      {meta?.external_source === 'realtsoft' ? <p className="crm-editor__warn">Назву, ціну, адресу, точку й опис цього об’єкта щоночі оновлює Realtsoft. «Робота», «Люди» і «Стрічка» — тільки наші, їх синхронізація не чіпає.</p> : null}

      <div className="crm-chips" role="group" aria-label="Тип угоди">
        {deals.map((d) => (
          <button key={d.id} type="button" className={String(form.deal_type_id) === String(d.id) ? 'is-on' : ''} onClick={() => set({ deal_type_id: d.id })}>{d.name}</button>
        ))}
        <button type="button" className={`crm-chips__state ${form.is_archived ? '' : 'is-live'}`} onClick={() => set({ is_archived: !form.is_archived })}>
          <i className={form.is_archived ? 'ri-draft-line' : 'ri-global-line'} aria-hidden="true" /> {form.is_archived ? 'Чернетка' : 'На сайті'}
        </button>
      </div>
      <label className="crm-f"><span>Тип</span>
        <select value={form.property_type_id} onChange={(e) => set({ property_type_id: e.target.value })}>
          <option value="">Оберіть тип</option>
          {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </label>
      {field('title', 'Назва', { placeholder: 'Будинок з ремонтом у Мукачеві' })}
      <div className="crm-f2">
        <label className="crm-f"><span>Ціна</span><input inputMode="decimal" value={form.price} onChange={(e) => set({ price: e.target.value })} placeholder="110000" /></label>
        <label className="crm-f crm-f--cur"><span>Валюта</span>
          <select value={form.price_currency} onChange={(e) => set({ price_currency: e.target.value })}>{['USD', 'EUR', 'UAH'].map((c) => <option key={c}>{c}</option>)}</select>
        </label>
      </div>
      <div className="crm-f2">
        {field('area', kind === 'land' ? 'Площа, сотки' : 'Площа, м²', { inputMode: 'numeric' })}
        {kind === 'land' ? null : field('rooms', 'Кімнат', { inputMode: 'numeric' })}
      </div>
      {field('address', 'Адреса', { placeholder: 'Мукачево, вул. Миру 12' })}
      {startId && !meta ? <div className="crm-pin__wait">Завантажую карту…</div> : <PinMap lat={num(form.latitude)} lng={num(form.longitude)} onMove={(lat, lng, address) => set({ latitude: lat, longitude: lng, ...(address && !form.address.trim() ? { address } : {}) })} />}
      <label className="crm-f"><span>Опис</span><textarea rows={5} value={form.description} onChange={(e) => { textEdited.current = true; set({ description: e.target.value }) }} /></label>

      {id ? <PhotosPanel objectId={id} kind={kind} onCount={setPhotos} /> : (PHOTO_EDIT ? <p className="crm-muted crm-editor__later">Фото і «Скрипт фото» з’являться, щойно об’єкт збережеться.</p> : null)}
      {id && meta?.slug && !form.is_archived ? <a className="crm-editor__site" href={`/property/${meta.slug}/`} target="_blank" rel="noreferrer">Відкрити на сайті · {photos} фото</a> : null}
      </div>
    </aside>
  )
}

export default ObjectEditor
