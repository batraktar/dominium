// Left page of the object editor spread (chosen block «Редагування об’єкта» from variant C):
// the main photo large, the other photos as a strip, and where the settlement is on the map.
import { useEffect, useMemo, useState } from 'react'
import { frameOf, inFrame, loadSiteMarket, projector } from '../../model/siteMarket.js'

const W = 300
const H = 170


// 1 об’єкт · 2 об’єкти · 5 об’єктів
function objectsWord(n) {
  const d = n % 10, h = n % 100
  const end = d === 1 && h !== 11 ? '' : d >= 2 && d <= 4 && (h < 12 || h > 14) ? 'и' : 'ів'
  return `${n} об’єкт${end}`
}
function MiniMap({ address }) {
  const [market, setMarket] = useState(null)
  useEffect(() => { loadSiteMarket().then(setMarket).catch(() => setMarket(null)) }, [])
  const view = useMemo(() => {
    if (!market?.points?.length) return null
    const frame = frameOf(market.points)
    const at = projector(frame, W, H, 12)
    const text = (address || '').toLowerCase()
    const city = market.cities.filter((c) => text.includes(c.name.toLowerCase())).sort((a, b) => b.name.length - a.name.length)[0]
    const dots = market.points.filter((p, i) => i % 2 === 0 && inFrame(frame, p[0], p[1])).map((p) => at(p[0], p[1]))
    return { dots, city, pin: city && inFrame(frame, city.lat, city.lng) ? at(city.lat, city.lng) : null }
  }, [market, address])
  if (!view) return null
  return (
    <div className="admin-spread__map">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={view.city ? `Населений пункт на мапі: ${view.city.name}` : 'Населений пункт не знайдено на мапі'}>
        {view.dots.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.6" />)}
        {view.pin ? (
          <g transform={`translate(${view.pin[0].toFixed(1)} ${view.pin[1].toFixed(1)})`} className="admin-spread__pin">
            <path d="M0 0 C-6 -9 -8 -12 -8 -16 a8 8 0 0 1 16 0 c0 4 -2 7 -8 16z" />
          </g>
        ) : null}
      </svg>
      <p>{view.city ? <>⌖ {view.city.name} · {objectsWord(view.city.n)} у цьому місті на сайті</> : 'Місто з адреси не знайдено на мапі сайту'}</p>
    </div>
  )
}

function EditorSpreadAside({ images, title, address, siteUrl }) {
  const main = images.find((image) => image.is_main) || images[0]
  return (
    <aside className="admin-spread__aside">
      <figure className="admin-spread__photo">
        {main ? <img src={main.url} alt={title || ''} /> : <span className="admin-spread__nophoto"><i className="ri-image-add-line" /> Фото ще немає</span>}
        {images.length ? <figcaption>{images.length} фото · головне перше</figcaption> : null}
      </figure>
      {images.length > 1 ? (
        <div className="admin-spread__thumbs">
          {images.slice(0, 6).map((image) => <img key={image.id} src={image.url} alt="" className={image === main ? 'is-main' : ''} />)}
        </div>
      ) : null}
      <MiniMap address={address} />
      {siteUrl ? <a className="admin-spread__site" href={siteUrl} target="_blank" rel="noopener noreferrer">Відкрити на сайті ↗</a> : null}
    </aside>
  )
}

export default EditorSpreadAside
