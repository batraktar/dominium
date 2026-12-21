// Real clustered map of DOMINIUM objects. Clusters zoom in on tap, an object opens a small card,
// a settlement name opens the search for that settlement.
import { usd, num } from '../core.js';
import { areaText } from '../area.js';
import { brandStyle } from './style.js';
import { addOblast, OBLAST } from './oblast.js';
import { searchUrl as routeSearch, objUrl, asset } from '../routes.js';

const BOUNDS = OBLAST;
// the page scrolls over the map; zoom needs Ctrl/⌘ or two fingers, with a hint in Ukrainian
const COOP = { 'CooperativeGesturesHandler.WindowsHelpText': 'Щоб наблизити мапу, тримайте Ctrl і крутіть коліщатко',
  'CooperativeGesturesHandler.MacHelpText': 'Щоб наблизити мапу, тримайте ⌘ і крутіть коліщатко',
  'CooperativeGesturesHandler.MobileHelpText': 'Рухайте мапу двома пальцями' };
export const objectUrl = (o) => objUrl(o);
export const searchUrl = (city, extra = {}) => routeSearch({ city, ...extra });

const geo = (list) => ({ type: 'FeatureCollection', features: list.filter((o) => o.lat).map((o) => ({
  type: 'Feature', geometry: { type: 'Point', coordinates: [o.lng, o.lat] },
  properties: { id: o.id, rent: o.d === 'Оренда' ? 1 : 0 } })) });

function townsOf(list) {
  const m = new Map();
  for (const o of list) {
    if (!o.lat || !o.city) continue;
    const t = m.get(o.city) || m.set(o.city, { n: 0, la: 0, lo: 0 }).get(o.city);
    t.n++; t.la += o.lat; t.lo += o.lng;
  }
  return { type: 'FeatureCollection', features: [...m].map(([name, t]) => ({ type: 'Feature',
    geometry: { type: 'Point', coordinates: [t.lo / t.n, t.la / t.n] }, properties: { name, n: t.n, label: `${name} · ${t.n}` } })) };
}

// a filled circle with a dark ring, drawn on a canvas, as image data for a map icon
function disc(size, fill) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.beginPath(); g.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
  g.fillStyle = fill; g.fill(); g.lineWidth = 3; g.strokeStyle = '#0d2d31'; g.stroke();
  return g.getImageData(0, 0, size, size);
}

export function cardHTML(o) {
  return `<a class="rm-pop" href="${objectUrl(o)}"><img src="${o.th || o.img}" alt="" loading="lazy">
    <span class="rm-k">${o.d === 'Оренда' ? 'Оренда' : 'Продаж'} · ${o.k || "Об'єкт"}</span>
    <b>${usd(o.p)}${o.d === 'Оренда' ? ' / міс' : ''}</b>
    <span class="rm-a">${o.a}${o.m ? ` · ${areaText(o)}` : ''}</span><span class="rm-go">Детальніше →</span></a>`;
}

// The home page does not block on maplibre (171 KB): it is fetched when the map is about to be seen.
const ML = 'https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.js';
let mlLoading;
function maplibre() {
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  mlLoading ??= new Promise((ok, fail) => {
    if (!document.querySelector('link[href*="maplibre-gl.css"]')) {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = ML.replace(/\.js$/, '.css');
      document.head.append(css);
    }
    const s = document.createElement('script');
    s.src = ML;
    s.onload = () => (window.maplibregl ? ok(window.maplibregl) : fail(new Error('maplibre')));
    s.onerror = () => fail(new Error('maplibre'));
    document.head.append(s);
  });
  return mlLoading;
}

export async function mountRealMap(node, { objects, onCity, interactive = true, relief = false, coop = false } = {}) {
  const ml = await maplibre();
  const { style, font, bold } = await brandStyle();
  node.classList.add('rm');
  const map = new ml.Map({ container: node, style, bounds: BOUNDS, fitBoundsOptions: { padding: 24 }, attributionControl: { compact: true },
    cooperativeGestures: coop || matchMedia('(pointer: coarse)').matches, locale: COOP, dragRotate: relief, pitchWithRotate: relief, maxZoom: 17, minZoom: 6.3, interactive,
    ...(relief ? { pitch: 48, bearing: -8, maxPitch: 70 } : {}) });
  node._map = map;
  map.addControl(new ml.NavigationControl({ showCompass: relief, visualizePitch: relief }), 'top-right');
  const byId = new Map(objects.map((o) => [o.id, o]));
  let list = objects;
  await new Promise((ok) => map.on('load', ok));
  await addOblast(map, { relief });

  map.addSource('obj', { type: 'geojson', data: geo(list), cluster: true, clusterRadius: 44, clusterMaxZoom: 14 });
  map.addSource('towns', { type: 'geojson', data: townsOf(list) });
  map.addLayer({ id: 'halo', type: 'circle', source: 'obj', filter: ['has', 'point_count'], paint: {
    'circle-color': 'rgba(202,169,136,.22)', 'circle-radius': ['step', ['get', 'point_count'], 23, 10, 27, 50, 33, 150, 39], 'circle-blur': 0.2 } });
  // clusters and single objects are symbols with circle icons, so the map keeps names off them
  map.addImage('clu', disc(128, '#CAA988'), { pixelRatio: 2 });
  map.addImage('sale', disc(28, '#E9DFC7'), { pixelRatio: 2 });
  map.addImage('rent', disc(28, '#9fb8b6'), { pixelRatio: 2 });
  map.addLayer({ id: 'towns', type: 'symbol', source: 'towns', minzoom: 7, layout: {
    'text-field': ['get', 'label'], 'text-font': bold, 'text-size': ['interpolate', ['linear'], ['zoom'], 8, 12, 12, 15],
    'text-variable-anchor': ['top', 'bottom', 'left', 'right'], 'text-radial-offset': ['step', ['get', 'n'], 1.1, 10, 1.9, 50, 2.6], 'symbol-sort-key': ['-', 0, ['get', 'n']] },
    paint: { 'text-color': '#E9DFC7', 'text-halo-color': '#0d2d31', 'text-halo-width': 2 } });
  map.addLayer({ id: 'one', type: 'symbol', source: 'obj', filter: ['!', ['has', 'point_count']], layout: {
    'icon-image': ['case', ['==', ['get', 'rent'], 1], 'rent', 'sale'], 'icon-size': ['interpolate', ['linear'], ['zoom'], 9, 0.8, 15, 1.3],
    'icon-allow-overlap': true } });
  map.addLayer({ id: 'clusters', type: 'symbol', source: 'obj', filter: ['has', 'point_count'], layout: {
    'icon-image': 'clu', 'icon-size': ['step', ['get', 'point_count'], 0.5, 10, 0.62, 50, 0.8, 150, 1],
    'icon-allow-overlap': true, 'text-allow-overlap': true,
    'text-field': ['get', 'point_count_abbreviated'], 'text-font': bold, 'text-size': 13 },
    paint: { 'text-color': '#0d2d31' } });
  // hide base-map names of towns we already label with a count
  const ours = townsOf(objects).features.map((f) => f.properties.name);
  for (const id of ['label_village', 'label_town', 'label_city', 'label_other']) {
    if (map.getLayer(id)) map.setFilter(id, ['all', map.getFilter(id) || true, ['!', ['in', ['coalesce', ['get', 'name:uk'], ['get', 'name']], ['literal', ours]]]]);
  }

  const pointer = (id) => {
    map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', id, () => { map.getCanvas().style.cursor = ''; });
  };
  ['clusters', 'one', 'towns'].forEach(pointer);
  map.on('click', 'clusters', async (e) => {
    const f = e.features[0];
    const z = await map.getSource('obj').getClusterExpansionZoom(f.properties.cluster_id);
    map.easeTo({ center: f.geometry.coordinates, zoom: z + 0.3, duration: 700 });
  });
  const popup = new ml.Popup({ closeButton: true, maxWidth: '280px', offset: 12, className: 'rm-popup' });
  map.on('click', 'one', (e) => {
    const o = byId.get(e.features[0].properties.id);
    if (o) popup.setLngLat(e.features[0].geometry.coordinates).setHTML(cardHTML(o)).addTo(map);
  });
  map.on('click', 'towns', (e) => {
    const name = e.features[0].properties.name;
    if (onCity) onCity(name); else location.href = searchUrl(name);
  });

  const api = {
    map,
    setObjects(next, fit = true) {
      list = next;
      map.getSource('obj').setData(geo(list));
      map.getSource('towns').setData(townsOf(list));
      const pts = list.filter((o) => o.lat);
      if (!fit || !pts.length) return;
      // frame the middle 90% of objects, so one badly placed pin does not zoom the map out
      const q = (arr, f) => { const v = [...arr].sort((a, b) => a - b); return v[Math.min(v.length - 1, Math.floor(f * (v.length - 1)))]; };
      const lo = pts.map((o) => o.lng), la = pts.map((o) => o.lat), cut = pts.length > 12 ? 0.05 : 0;
      map.fitBounds([[q(lo, cut), q(la, cut)], [q(lo, 1 - cut), q(la, 1 - cut)]], { padding: 50, maxZoom: 13, duration: 800 });
    },
    showObject(o) { if (o?.lat) popup.setLngLat([o.lng, o.lat]).setHTML(cardHTML(o)).addTo(map); },
  };
  return api;
}
