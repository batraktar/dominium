// Where the object is: a real map with a draggable pin, city/street search and exact lat/lng fields.
// All three move together; the values go into the editor form and are saved with the object.
import { useEffect, useRef, useState } from 'react'
import { findPlace, mountPicker, validCoords } from '../../map/picker.js'

const num = (v) => (v === '' || v == null ? NaN : Number.parseFloat(String(v).replace(',', '.')))

function LocationPicker({ latitude, longitude, onChange }) {
  const box = useRef(null)
  const picker = useRef(null)
  const onChangeRef = useRef(onChange)
  const start = useRef({ lat: num(latitude), lng: num(longitude) })
  const [failed, setFailed] = useState(false)
  const [q, setQ] = useState('')
  const [found, setFound] = useState([])
  useEffect(() => { onChangeRef.current = onChange })

  useEffect(() => {
    let alive = true
    let made = null
    mountPicker(box.current, start.current, (lat, lng) => onChangeRef.current({ latitude: String(lat), longitude: String(lng) }))
      .then((p) => { if (alive) { made = p; picker.current = p } else p.destroy() })
      .catch(() => alive && setFailed(true))
    return () => { alive = false; made?.destroy(); picker.current = null }
  }, [])

  useEffect(() => {
    if (q.trim().length < 2) return undefined
    const t = setTimeout(() => { findPlace(q).then(setFound) }, 250)
    return () => clearTimeout(t)
  }, [q])

  const fromFields = () => {
    const la = num(latitude), lo = num(longitude)
    if (validCoords(la, lo)) picker.current?.set(la, lo)
  }
  const choose = (place) => {
    setFound([])
    onChange({ latitude: place.lat.toFixed(6), longitude: place.lng.toFixed(6) })
    picker.current?.set(place.lat, place.lng, 13)
    setQ('')
  }
  const has = validCoords(num(latitude), num(longitude))

  return (
    <section className="admin-loc" aria-label="Розташування об’єкта">
      <div className="admin-loc__map" ref={box}>
        {failed ? <p className="admin-loc__fail">Мапа не завантажилась. Координати можна вписати нижче.</p> : null}
      </div>
      <div className="admin-loc__search">
        <input className="admin-input" type="search" value={q} onChange={(e) => setQ(e.target.value)}
          placeholder="Знайти місто або вулицю на мапі" autoComplete="off" aria-label="Пошук місця на мапі" />
        {q.trim().length >= 2 ? (
          <div className="admin-loc__list" role="listbox">
            {found.length ? found.map((p, i) => (
              <button type="button" key={`${p.name}-${i}`} onClick={() => choose(p)}>
                <b>{p.name}</b><small>{p.hint}</small>
              </button>
            )) : <p>Нічого не знайдено</p>}
          </div>
        ) : null}
      </div>
      <p className="admin-loc__hint">{has ? 'Тягніть мітку або клікніть на мапі, щоб змінити розташування' : 'Координат ще немає: знайдіть місто пошуком або клікніть на мапі'}</p>
      <div className="admin-loc__coords">
        <label>Широта<input className="admin-input" inputMode="decimal" placeholder="48.62…" value={latitude}
          onChange={(e) => onChange({ latitude: e.target.value })} onBlur={fromFields} /></label>
        <label>Довгота<input className="admin-input" inputMode="decimal" placeholder="22.29…" value={longitude}
          onChange={(e) => onChange({ longitude: e.target.value })} onBlur={fromFields} /></label>
      </div>
    </section>
  )
}

export default LocationPicker
