// Loads the relief of Zakarpattia: heights + oblast mask from relief.png (R*256+G metres, B = inside),
// the OSM boundary, and every object as a point. Also maps lat/lng to scene coordinates.
import { load } from '../core.js';
import { searchUrl as routeSearch, objUrl, asset } from '../routes.js';

export const WX = 10; // scene width in units, west → east
export const ZK = 0.00034; // metres → units (about 6× vertical exaggeration, so the ridges read on a phone)

function pixels(src) {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      ok(g.getImageData(0, 0, img.width, img.height).data);
    };
    img.onerror = () => fail(new Error('relief.png'));
    img.src = src;
  });
}

export async function loadRelief() {
  const [meta, px, points, market] = await Promise.all([
    load('relief'), pixels(asset('data/relief.png')), load('points3d'), load('market'),
  ]);
  const { w, h, bbox: [la0, la1, lo0, lo1] } = meta;
  const heights = new Float32Array(w * h);
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    heights[i] = px[i * 4] * 256 + px[i * 4 + 1];
    mask[i] = px[i * 4 + 2] > 127 ? 1 : 0;
  }
  const WZ = (WX * h) / w;
  const gx = (lng) => ((lng - lo0) / (lo1 - lo0)) * (w - 1);
  const gy = (lat) => ((la1 - lat) / (la1 - la0)) * (h - 1);
  const heightAt = (lat, lng) => {
    const x = Math.min(w - 1.001, Math.max(0, gx(lng))), y = Math.min(h - 1.001, Math.max(0, gy(lat)));
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const at = (a, b) => heights[b * w + a];
    return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
  };
  // scene position of a place: x east, z south, y up
  const place = (lat, lng, lift = 0) => [
    (gx(lng) / (w - 1) - 0.5) * WX, heightAt(lat, lng) * ZK + lift, (gy(lat) / (h - 1) - 0.5) * WZ,
  ];
  return { meta, w, h, WZ, heights, mask, points, cities: market.cities, place, heightAt };
}

// Price facts of one settlement, from the objects for sale.
export function cityStats(points, name) {
  const all = points.filter((p) => p[2] === name);
  const sale = all.filter((p) => !p[4] && p[3] > 1000).map((p) => p[3]).sort((a, b) => a - b);
  const q = (f) => sale[Math.min(sale.length - 1, Math.floor(f * sale.length))];
  const bins = [0, 50e3, 100e3, 200e3, 400e3, Infinity];
  const hist = bins.slice(0, -1).map((b, i) => sale.filter((v) => v >= b && v < bins[i + 1]).length);
  return { total: all.length, rent: all.filter((p) => p[4]).length, sale: sale.length,
    min: sale[0], med: sale.length ? q(0.5) : null, max: sale[sale.length - 1], hist };
}
