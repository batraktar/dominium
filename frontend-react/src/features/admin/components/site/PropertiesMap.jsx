// Real map of every public object plus the list of settlements (chosen block «Список об’єктів» from variant C).
// A click on a settlement filters the list below and flies the map there; a second click clears it.
import { useEffect, useMemo, useRef, useState } from 'react'
import { loadSiteMarket } from '../../model/siteMarket.js'
import { mountObjectsMap } from '../../map/objects.js'

function PropertiesMap({ city, onCity }) {
  const [market, setMarket] = useState(null)
  const [error, setError] = useState('')
  const [mapFailed, setMapFailed] = useState(false)
  const box = useRef(null)
  const map = useRef(null)
  const onCityRef = useRef(onCity)
  useEffect(() => { onCityRef.current = onCity })

  useEffect(() => {
    let alive = true
    loadSiteMarket().then((data) => alive && setMarket(data)).catch(() => alive && setError('Мапа не завантажилась.'))
    return () => { alive = false }
  }, [])

  const top = useMemo(() => (market?.cities || []).slice(0, 14), [market])

  useEffect(() => {
    if (!market?.points?.length || !box.current) return undefined
    let alive = true
    let made = null
    mountObjectsMap(box.current, market.points, (name) => onCityRef.current(name))
      .then((m) => { if (alive) { made = m; map.current = m } else m.destroy() })
      .catch(() => alive && setMapFailed(true))
    return () => { alive = false; made?.destroy(); map.current = null }
  }, [market])

  useEffect(() => {
    const c = top.find((t) => t.name === city)
    map.current?.focus(city, c?.lat, c?.lng)
  }, [city, top])

  if (error) return <div className="admin-alert admin-alert--error" role="status">{error}</div>
  if (!market) return <div className="admin-map admin-map--loading" aria-busy="true" />
  const max = top[0]?.n || 1

  return (
    <figure className="admin-map">
      <div className="admin-map__split">
        <div className="admin-map__real" ref={box} role="img" aria-label="Мапа об’єктів на сайті">
          {mapFailed ? <p className="admin-loc__fail">Мапа не завантажилась. Список міст праворуч працює.</p> : null}
        </div>
        <ul className="admin-map__cities" aria-label="Населені пункти">
          {top.map((c) => (
            <li key={c.name}>
              <button type="button" className={city === c.name ? 'is-on' : ''} aria-pressed={city === c.name}
                onClick={() => onCity(city === c.name ? '' : c.name)}>
                <span>{c.name}</span>
                <i style={{ width: `${Math.max(6, (c.n / max) * 100)}%` }} aria-hidden="true" />
                <b>{c.n}</b>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <figcaption>
        <span><i className="admin-map__key" /> продаж <i className="admin-map__key is-rent" /> оренда</span>
        <span>{city ? <button type="button" className="admin-chip-reset" onClick={() => onCity('')}>× {city}</button> : 'Клік по місту або точці — список нижче лише по цьому місту'}</span>
      </figcaption>
    </figure>
  )
}

export default PropertiesMap
