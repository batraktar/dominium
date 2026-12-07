// Real clustered map of every public object for the «Об’єкти» section, the same tiles as the site's search.
// A cluster zooms in on click; a chosen settlement keeps its points bright and dims the rest.
import { foldCredits, maplibre, style, ZAK } from './picker.js'

const COOP = {
  'CooperativeGesturesHandler.WindowsHelpText': 'Щоб наблизити мапу, тримайте Ctrl і крутіть коліщатко',
  'CooperativeGesturesHandler.MacHelpText': 'Щоб наблизити мапу, тримайте ⌘ і крутіть коліщатко',
  'CooperativeGesturesHandler.MobileHelpText': 'Рухайте мапу двома пальцями',
}

// market.points: [lat, lng, settlement, …, rent]
const geo = (points) => ({
  type: 'FeatureCollection',
  features: points.filter((p) => p[0] && p[1]).map((p) => ({
    type: 'Feature', geometry: { type: 'Point', coordinates: [p[1], p[0]] }, properties: { city: p[2] || '', rent: p[4] ? 1 : 0 },
  })),
})

export async function mountObjectsMap(el, points, onCity) {
  const [ml, { style: st, bold }] = await Promise.all([maplibre(), style()])
  const map = new ml.Map({
    container: el, style: st, bounds: ZAK, fitBoundsOptions: { padding: 20 }, locale: COOP,
    attributionControl: { compact: true }, cooperativeGestures: true,
  })
  map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right')
  foldCredits(map)
  const ready = new Promise((ok) => map.on('load', ok))
  map.on('load', () => {
    map.addSource('objs', { type: 'geojson', cluster: true, clusterRadius: 42, clusterMaxZoom: 13, data: geo(points) })
    map.addLayer({ id: 'cl', type: 'circle', source: 'objs', filter: ['has', 'point_count'], paint: {
      'circle-color': '#CAA988', 'circle-opacity': 0.92, 'circle-stroke-color': '#0d2d31', 'circle-stroke-width': 3,
      'circle-radius': ['step', ['get', 'point_count'], 14, 10, 18, 40, 24, 120, 30] } })
    map.addLayer({ id: 'cl-n', type: 'symbol', source: 'objs', filter: ['has', 'point_count'],
      layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': bold, 'text-size': 13 }, paint: { 'text-color': '#0d2d31' } })
    map.addLayer({ id: 'pt', type: 'circle', source: 'objs', filter: ['!', ['has', 'point_count']], paint: {
      'circle-color': ['case', ['==', ['get', 'rent'], 1], '#9fd0b6', '#E7E0CE'], 'circle-radius': 7,
      'circle-stroke-color': '#0d2d31', 'circle-stroke-width': 2.5 } })
    map.on('click', 'cl', async (e) => {
      const f = e.features[0]
      const z = await map.getSource('objs').getClusterExpansionZoom(f.properties.cluster_id)
      map.easeTo({ center: f.geometry.coordinates, zoom: z + 0.3 })
    })
    map.on('click', 'pt', (e) => onCity?.(e.features[0].properties.city))
    for (const l of ['cl', 'pt']) {
      map.on('mouseenter', l, () => { map.getCanvas().style.cursor = 'pointer' })
      map.on('mouseleave', l, () => { map.getCanvas().style.cursor = '' })
    }
  })
  return {
    async focus(city, lat, lng) {
      await ready
      map.setPaintProperty('pt', 'circle-opacity', city ? ['case', ['==', ['get', 'city'], city], 1, 0.25] : 1)
      if (city && lat && lng) map.flyTo({ center: [lng, lat], zoom: 12 })
      else map.fitBounds(ZAK, { padding: 20 })
    },
    destroy() { map.remove() },
  }
}
