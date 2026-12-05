// Zakarpattia on the real map: neighbours stay visible but dimmed, the oblast is outlined with a glow,
// panning is kept to the region around it, and on wide screens the mountains rise as 3D terrain.
import { load } from '../core.js';

// the region the map may show: the oblast plus the neighbouring parts of HU, SK, PL, RO and Lviv/Ivano-Frankivsk
export const AREA = [[20.6, 47.0], [26.2, 49.95]];
export const OBLAST = [[22.13, 47.89], [24.64, 49.1]];

export async function addOblast(map, { relief = false } = {}) {
  const { boundary } = await load('relief');
  const ring = boundary[0][0] === boundary.at(-1)[0] && boundary[0][1] === boundary.at(-1)[1] ? boundary : [...boundary, boundary[0]];
  const world = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]];
  map.addSource('oblast', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } } });
  map.addSource('outside', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [world, [...ring].reverse()] } } });
  const before = map.getLayer('waterway_line_label') ? 'waterway_line_label' : undefined;
  map.addLayer({ id: 'outside-dim', type: 'fill', source: 'outside', paint: { 'fill-color': '#061c20', 'fill-opacity': 0.5 } }, before);
  map.addLayer({ id: 'oblast-glow', type: 'line', source: 'oblast', paint: {
    'line-color': '#CAA988', 'line-opacity': 0.35, 'line-blur': 6, 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 6, 11, 14] } }, before);
  map.addLayer({ id: 'oblast-line', type: 'line', source: 'oblast', paint: {
    'line-color': '#E9DFC7', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1.4, 11, 2.6] } }, before);
  map.setMaxBounds(AREA);
  if (relief) {
    map.setTerrain({ source: 'dem', exaggeration: 1.6 });
    map.setSky?.({ 'sky-color': '#0d2d31', 'horizon-color': '#1a4a50', 'fog-color': '#0d2d31', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.4 });
  }
}
