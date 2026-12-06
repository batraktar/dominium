// Map of every public object with a bubble per settlement (chosen block «Список об’єктів» from variant C).
// A click on a bubble filters the list below by that settlement; a second click clears it.
import { useEffect, useMemo, useState } from 'react'
import { frameOfCities, freeLabels, inFrame, loadSiteMarket, projector } from '../../model/siteMarket.js'

const W = 520
const H = 360
const PAD = 26

function PropertiesMap({ city, onCity }) {
  const [market, setMarket] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    loadSiteMarket().then((data) => alive && setMarket(data)).catch(() => alive && setError('Мапа не завантажилась.'))
    return () => { alive = false }
  }, [])

  const view = useMemo(() => {
    if (!market?.points?.length) return null
    const top = market.cities.slice(0, 14)
    const frame = frameOfCities(top, 0.07)
    const at = projector(frame, W, H, PAD)
    const dots = market.points.filter((p) => inFrame(frame, p[0], p[1])).map((p) => [...at(p[0], p[1]), p[2], p[4]])
    const max = top[0]?.n || 1
    // big towns drawn last, so they sit on top of small neighbours
    const bubbles = top.map((c) => { const [x, y] = at(c.lat, c.lng); return { c, x, y, r: 8 + Math.sqrt(c.n / max) * 15 } }).reverse()
    return { dots, bubbles, labels: freeLabels([...bubbles].reverse()) }
  }, [market])

  if (error) return <div className="admin-alert admin-alert--error" role="status">{error}</div>
  if (!view) return <div className="admin-map admin-map--loading" aria-busy="true" />

  return (
    <figure className="admin-map">
      <div className="admin-map__split">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Мапа об’єктів на сайті по населених пунктах">
        {view.dots.map(([x, y, name, rent], i) => (
          <circle key={i} cx={x} cy={y} r="2.3" className={`admin-map__dot ${rent ? 'is-rent' : ''} ${city && name !== city ? 'is-dim' : ''}`} />
        ))}
        {view.bubbles.map(({ c, x, y, r }) => (
          <g key={c.name} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}
            className={`admin-map__bubble ${city === c.name ? 'is-on' : ''}`}
            role="button" tabIndex={0} aria-pressed={city === c.name} aria-label={`${c.name}: ${c.n} об’єктів`}
            onClick={() => onCity(city === c.name ? '' : c.name)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onCity(city === c.name ? '' : c.name) } }}>
            <circle r={r.toFixed(1)} />
            <text y="4">{c.n}</text>
          </g>
        ))}
        <g className="admin-map__labels">
          {view.labels.concat(view.labels.some((b) => b.c.name === city) ? [] : view.bubbles.filter((b) => b.c.name === city)).map(({ c, x, y, r }) => (
            <text key={`l-${c.name}`} x={x.toFixed(1)} y={(y + r + 12).toFixed(1)}>{c.name}</text>
          ))}
        </g>
      </svg>
      <ul className="admin-map__cities" aria-label="Населені пункти">
        {[...view.bubbles].reverse().map(({ c }) => (
          <li key={c.name}>
            <button type="button" className={city === c.name ? 'is-on' : ''} aria-pressed={city === c.name}
              onClick={() => onCity(city === c.name ? '' : c.name)}>
              <span>{c.name}</span>
              <i style={{ width: `${Math.max(6, (c.n / (view.bubbles[view.bubbles.length - 1]?.c.n || 1)) * 100)}%` }} aria-hidden="true" />
              <b>{c.n}</b>
            </button>
          </li>
        ))}
      </ul>
      </div>
      <figcaption>
        <span><i className="admin-map__key" /> продаж <i className="admin-map__key is-rent" /> оренда</span>
        <span>{city ? <button type="button" className="admin-chip-reset" onClick={() => onCity('')}>× {city}</button> : 'Клік по бульбашці — список нижче лише по цьому місту'}</span>
      </figcaption>
    </figure>
  )
}

export default PropertiesMap
