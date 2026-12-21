// The CRM objects map: every object with a point, clustered; a click opens the object,
// and in «add» mode a click anywhere starts a new object at that spot.
import { foldCredits, maplibre, style, ZAK } from '../../admin/map/picker.js'

const toGeo = (items) => ({
  type: 'FeatureCollection',
  features: items.filter((o) => o.lat && o.lng).map((o) => ({
    type: 'Feature', id: o.id, geometry: { type: 'Point', coordinates: [o.lng, o.lat] },
    properties: { id: o.id, draft: o.archived ? 1 : 0, rent: /оренд/i.test(o.deal) ? 1 : 0 },
  })),
})

export async function mountObjectsMap(el, { onOpen, onAdd }) {
  const [ml, { style: st, bold }] = await Promise.all([maplibre(), style()])
  const map = new ml.Map({ container: el, style: st, bounds: ZAK, fitBoundsOptions: { padding: 20 }, attributionControl: { compact: true } })
  map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right')
  foldCredits(map)
  let adding = false
  let pending = null
  const ready = new Promise((ok) => map.on('load', ok))
  map.on('load', () => {
    map.addSource('o', { type: 'geojson', cluster: true, clusterRadius: 40, clusterMaxZoom: 13, data: pending || toGeo([]) })
    map.addLayer({ id: 'cl', type: 'circle', source: 'o', filter: ['has', 'point_count'], paint: {
      'circle-color': '#CAA988', 'circle-stroke-color': '#0d2d31', 'circle-stroke-width': 3,
      'circle-radius': ['step', ['get', 'point_count'], 14, 10, 18, 40, 24, 120, 30] } })
    map.addLayer({ id: 'cl-n', type: 'symbol', source: 'o', filter: ['has', 'point_count'],
      layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': bold, 'text-size': 13 }, paint: { 'text-color': '#0d2d31' } })
    map.addLayer({ id: 'pt', type: 'circle', source: 'o', filter: ['!', ['has', 'point_count']], paint: {
      'circle-color': ['case', ['==', ['get', 'draft'], 1], '#8f9ca0', ['==', ['get', 'rent'], 1], '#9fd0b6', '#E7E0CE'],
      'circle-radius': ['case', ['boolean', ['feature-state', 'hot'], false], 11, 7],
      'circle-stroke-color': ['case', ['boolean', ['feature-state', 'hot'], false], '#e07a55', '#0d2d31'], 'circle-stroke-width': 2.5 } })
    map.on('click', 'cl', async (e) => {
      if (adding) return
      const f = e.features[0]
      const z = await map.getSource('o').getClusterExpansionZoom(f.properties.cluster_id)
      map.easeTo({ center: f.geometry.coordinates, zoom: z })
    })
    map.on('click', 'pt', (e) => { if (!adding) onOpen(e.features[0].properties.id) })
    for (const id of ['cl', 'pt']) {
      map.on('mouseenter', id, () => { if (!adding) map.getCanvas().style.cursor = 'pointer' })
      map.on('mouseleave', id, () => { if (!adding) map.getCanvas().style.cursor = '' })
    }
    map.on('click', (e) => {
      if (!adding) return
      onAdd(+e.lngLat.lat.toFixed(6), +e.lngLat.lng.toFixed(6))
    })
  })
  let hot = null
  return {
    async setItems(items) {
      pending = toGeo(items)
      await ready
      map.getSource('o')?.setData(pending)
    },
    setAdding(on) {
      adding = on
      map.getCanvas().style.cursor = on ? 'crosshair' : ''
    },
    async highlight(id) {
      await ready
      if (hot != null) map.setFeatureState({ source: 'o', id: hot }, { hot: false })
      hot = id
      if (id != null) map.setFeatureState({ source: 'o', id }, { hot: true })
    },
    flyTo(lat, lng) { map.flyTo({ center: [lng, lat], zoom: 15 }) },
    resize() { map.resize() },
    destroy() { map.remove() },
  }
}
