// Small map in the object form: click or drag the pin; «Я тут» puts it where the phone stands.
// A new pin also suggests the street address when the address field is still empty.
import { useEffect, useRef, useState } from 'react'
import { mountPicker } from '../../admin/map/picker.js'
import { addressAt } from './objectsApi.js'

function PinMap({ lat, lng, onMove }) {
  const box = useRef(null)
  const api = useRef(null)
  const move = useRef(onMove)
  const [note, setNote] = useState('')
  useEffect(() => { move.current = onMove }, [onMove])

  useEffect(() => {
    let gone = false
    mountPicker(box.current, { lat, lng }, async (la, lo) => {
      move.current(la, lo, '')
      const address = await addressAt(la, lo)
      if (!gone && address) move.current(la, lo, address)
    }).then((m) => { if (gone) m.destroy(); else api.current = m }).catch(() => setNote('Карта не завантажилась.'))
    return () => { gone = true; api.current?.destroy() }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- the map mounts once, the pin moves by api.set

  const here = () => {
    if (!navigator.geolocation) { setNote('Телефон не дає місце.'); return }
    setNote('Шукаю, де ви…')
    navigator.geolocation.getCurrentPosition(async (p) => {
      const la = +p.coords.latitude.toFixed(6)
      const lo = +p.coords.longitude.toFixed(6)
      api.current?.set(la, lo, 16)
      setNote(`Точність ${Math.round(p.coords.accuracy)} м`)
      move.current(la, lo, await addressAt(la, lo))
    }, () => setNote('Немає дозволу на місце.'), { enableHighAccuracy: true, timeout: 12000 })
  }

  return (
    <div className="crm-pin">
      <div className="crm-pin__head">
        <span>Точка на карті {lat && lng ? '' : '· клікніть на карту'}</span>
        <button type="button" onClick={here}><i className="ri-focus-3-line" aria-hidden="true" /> Я тут</button>
      </div>
      <div ref={box} className="crm-pin__map" />
      {note ? <small className="crm-pin__note">{note}</small> : null}
    </div>
  )
}

export default PinMap
