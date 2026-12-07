// Real map for the object editor, the same tiles and colours as the site's search map.
// mountPicker: one object, the pin can be dragged or put with a click; findPlace: city search.
import { brandStyle } from './realmapStyle.js'
import { loadSiteMarket } from '../model/siteMarket.js'

const ML = 'https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.js'
const CSS = 'https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.css'
export const ZAK = [[22.08, 47.88], [24.65, 48.95]]
let mlLoading
let styleLoading

export function maplibre() {
  if (window.maplibregl) return Promise.resolve(window.maplibregl)
  if (!document.querySelector(`link[href="${CSS}"]`)) {
    document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: CSS }))
  }
  mlLoading ??= new Promise((ok, fail) => {
    const s = document.createElement('script')
    s.src = ML
    s.onload = () => ok(window.maplibregl)
    s.onerror = () => { mlLoading = null; fail(new Error('maplibre')) }
    document.head.append(s)
  })
  return mlLoading
}

export const style = () => (styleLoading ??= brandStyle().catch((e) => { styleLoading = null; throw e }))

// the credits stay one small «i» button instead of a long line over the map
export const foldCredits = (map) => map.once('load', () => map.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'))

export const validCoords = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && lat > 40 && lat < 55 && lng > 15 && lng < 45

// lat/lng may be empty (the CRM has not sent them yet): the map shows the whole region and waits for a click
export async function mountPicker(el, { lat, lng }, onMove) {
  const [ml, { style: st }] = await Promise.all([maplibre(), style()])
  const has = validCoords(lat, lng)
  const map = new ml.Map({
    container: el, style: st, attributionControl: { compact: true },
    ...(has ? { center: [lng, lat], zoom: 14 } : { bounds: ZAK, fitBoundsOptions: { padding: 10 } }),
  })
  map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right')
  foldCredits(map)
  const pin = document.createElement('div')
  pin.className = 'admin-pin'
  pin.innerHTML = '<span></span>'
  const marker = new ml.Marker({ element: pin, draggable: true, anchor: 'bottom' })
  if (has) marker.setLngLat([lng, lat]).addTo(map)
  const moved = () => { const p = marker.getLngLat(); onMove(+p.lat.toFixed(6), +p.lng.toFixed(6)) }
  marker.on('dragend', moved)
  map.on('click', (e) => { marker.setLngLat(e.lngLat).addTo(map); moved() })
  return {
    set(la, lo, zoom = 14) { marker.setLngLat([lo, la]).addTo(map); map.flyTo({ center: [lo, la], zoom }) },
    destroy() { map.remove() },
  }
}

// the cities of the site first (instant), then OpenStreetMap search (Photon) inside Закарпаття
export async function findPlace(q) {
  const s = q.trim().toLowerCase()
  if (s.length < 2) return []
  let local = []
  try {
    const market = await loadSiteMarket()
    local = (market?.cities || []).filter((c) => c.name.toLowerCase().includes(s)).slice(0, 5)
      .map((c) => ({ name: c.name, hint: `${c.n} об’єктів на сайті`, lat: c.lat, lng: c.lng }))
  } catch { /* the site market is optional here */ }
  if (local.length >= 3) return local
  try {
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=5&bbox=${ZAK[0][0]},${ZAK[0][1]},${ZAK[1][0]},${ZAK[1][1]}`
    const r = await (await fetch(url)).json()
    const osm = r.features.map((f) => ({
      name: f.properties.name,
      hint: [f.properties.street, f.properties.city, f.properties.county].filter(Boolean).join(', ') || f.properties.type,
      lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0],
    }))
    return [...local, ...osm].slice(0, 7)
  } catch { return local }
}
