// Real map of Zakarpattia in the colours of the site: OpenFreeMap "liberty" vector tiles (OpenStreetMap
// data: forests, meadows, wetlands, roads, rail, buildings) recoloured to the DOMINIUM palette,
// plus hillshade and 3D terrain from open Terrarium elevation tiles.
const BASE = 'https://tiles.openfreemap.org/styles/liberty';
export const DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';

const C = {
  bg: '#16434a', wood: '#123a3f', grass: '#1b4c52', wet: '#174549', town: '#21535a', water: '#0a2a2f',
  river: '#2a6670', build: '#2a5f66', minor: 'rgba(231,224,206,.2)', major: 'rgba(231,224,206,.42)',
  motor: 'rgba(202,169,136,.8)', rail: 'rgba(160,185,183,.45)', border: 'rgba(233,223,199,.7)',
  text: 'rgba(231,224,206,.78)', halo: '#0d2d31',
};

const paint = (l, p) => { l.paint = { ...(l.paint || {}), ...p }; };
const SKIP = /shield|aeroway|airport|poi|one_way|hatching|pattern|tunnel|ice|sand|pitch|track$|cemetery|hospital|school|park_outline|natural_earth|road_shield/;

function fill(l) {
  const id = l.id;
  if (id === 'water') return C.water;
  if (id === 'landcover_wood' || id === 'park') return C.wood;
  if (id === 'landcover_grass') return C.grass;
  if (id === 'landcover_wetland') return C.wet;
  if (id === 'landuse_residential') return C.town;
  if (id === 'building') return C.build;
  return null;
}

function line(l) {
  const id = l.id;
  if (id.startsWith('waterway')) return C.river;
  if (/casing/.test(id)) return 'rgba(0,0,0,0)';
  if (/motorway|trunk_primary/.test(id)) return C.motor;
  if (/secondary_tertiary/.test(id)) return C.major;
  if (/rail/.test(id)) return C.rail;
  if (/boundary/.test(id)) return C.border;
  return C.minor;
}

export async function brandStyle() {
  const style = await (await fetch(BASE)).json();
  delete style.sources.ne2_shaded;
  const keep = [];
  for (const l of style.layers) {
    if (SKIP.test(l.id)) continue;
    if (l.type === 'background') paint(l, { 'background-color': C.bg });
    else if (l.type === 'fill') {
      const c = fill(l);
      if (!c) continue;
      paint(l, { 'fill-color': c, 'fill-opacity': 1 });
      if (l.paint['fill-outline-color']) l.paint['fill-outline-color'] = c;
    } else if (l.type === 'fill-extrusion') {
      paint(l, { 'fill-extrusion-color': C.build, 'fill-extrusion-opacity': 0.85 });
    } else if (l.type === 'line') {
      paint(l, { 'line-color': line(l) });
      if (l.id === 'boundary_2') paint(l, { 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1, 10, 2.2], 'line-dasharray': [4, 2] });
    } else if (l.type === 'symbol') {
      const country = /country/.test(l.id);
      paint(l, { 'text-color': country ? 'rgba(202,169,136,.9)' : /water|highway/.test(l.id) ? 'rgba(231,224,206,.5)' : C.text,
        'text-halo-color': C.halo, 'text-halo-width': 1.4, 'text-halo-blur': 0 });
      if (l.layout?.['text-field']) l.layout['text-field'] = ['coalesce', ['get', 'name:uk'], ['get', 'name']];
      if (country) { l.layout['text-transform'] = 'uppercase'; l.layout['text-letter-spacing'] = 0.25; }
      if (/label_(village|town|city)/.test(l.id)) { l.layout['icon-image'] = ''; l.layout['text-anchor'] = 'center'; delete l.layout['text-offset']; }
    }
    keep.push(l);
  }
  style.layers = keep;
  style.sources.dem = { type: 'raster-dem', tiles: [DEM], tileSize: 256, maxzoom: 12, encoding: 'terrarium',
    attribution: 'Рельєф: Terrarium (Mapzen / AWS Open Data)' };
  const at = style.layers.findIndex((l) => l.id.startsWith('waterway'));
  style.layers.splice(at, 0, { id: 'hills', type: 'hillshade', source: 'dem', paint: {
    'hillshade-exaggeration': 0.7, 'hillshade-shadow-color': '#031418', 'hillshade-highlight-color': 'rgba(233,223,199,.4)',
    'hillshade-accent-color': '#082327', 'hillshade-illumination-direction': 315 } });
  const font = style.layers.find((l) => l.id === 'label_town')?.layout?.['text-font'] || ['Noto Sans Regular'];
  return { style, font, bold: font.map((f) => f.replace('Regular', 'Bold')) };
}
