// Bakes a relief texture: hillshade (light from the north-west), colour by style, contour lines.
// The oblast stays bright, the neighbouring lands are dimmed, the border glows, and the edges of
// the frame fade out (alpha), so the model reads as part of a bigger landscape, not a cut-out.
import { STYLES } from './styles.js';

const SCALE = 1.6; // texture pixels per height sample
const FEATHER = 0.11; // share of the frame over which the edges fade out
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function hyps(stops, h) {
  if (h <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) if (h <= stops[i][0]) {
    const [h0, c0] = stops[i - 1], [h1, c1] = stops[i];
    return mix(c0, c1, (h - h0) / (h1 - h0));
  }
  return stops[stops.length - 1][1];
}

const cache = {};
// R: { w, h, heights, mask (null = all outside), meta: { bbox, hmin, hmax, boundary } }
export function bakeTexture(R, key, { id = 'near', feather = FEATHER, border = true } = {}) {
  if (cache[id + key]) return cache[id + key];
  const s = STYLES[key];
  const { w, h, heights, meta, mask } = R;
  const bg = rgb(s.bg);
  const W = w * SCALE, H = h * SCALE;
  const sample = (arr, x, y) => {
    const x0 = Math.min(w - 2, Math.floor(x)), y0 = Math.min(h - 2, Math.floor(y)), fx = x - x0, fy = y - y0;
    const i = y0 * w + x0;
    return (arr[i] * (1 - fx) + arr[i + 1] * fx) * (1 - fy) + (arr[i + w] * (1 - fx) + arr[i + w + 1] * fx) * fy;
  };
  const cell = ((meta.bbox[3] - meta.bbox[2]) * 74000 / w) / SCALE; // metres per texture pixel, roughly
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  const d = img.data;
  const lv = [-0.55, -0.55, 0.63]; // light from the north-west, 40° high
  const span = meta.hmax - meta.hmin;
  const hgt = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) hgt[y * W + x] = sample(heights, x / SCALE, y / SCALE);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const k = y * W + x, o = k * 4;
    const z = hgt[k];
    const dx = ((hgt[k + 1] - hgt[k - 1]) / (2 * cell)) * 2.2, dy = ((hgt[k + W] - hgt[k - W]) / (2 * cell)) * 2.2;
    const n = 1 / Math.hypot(dx, dy, 1);
    const shade = Math.max(0, (-dx * lv[0] - dy * lv[1] + lv[2]) * n);
    const base = s.hyps ? hyps(s.hyps, z) : mix(s.lo, s.hi, Math.min(1, (z - meta.hmin) / span) ** 0.7);
    let col = mix(s.dark, base, Math.min(1, 0.25 + shade * 0.95));
    if (s.contour) {
      const band = (v, st) => Math.floor(v / st);
      const edge = (st) => band(z, st) !== band(hgt[k + 1], st) || band(z, st) !== band(hgt[k + W], st);
      if (edge(s.step)) col = mix(col, s.contour, s.index && edge(s.index) ? s.contour[3] * 2.2 : s.contour[3]);
    }
    const inside = mask && mask[Math.min(h - 1, Math.round(y / SCALE)) * w + Math.min(w - 1, Math.round(x / SCALE))];
    if (!inside) col = mix(col, bg, s.dim ?? 0.5);
    const e = Math.min(1, Math.min(x / W, (W - x) / W, y / H, (H - y) / H) / feather);
    d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255 * Math.min(1, e * e * (3 - 2 * e));
  }
  g.putImageData(img, 0, 0);
  if (border) {
  // the oblast border: a soft glow and a crisp line along the OSM boundary
  const [la0, la1, lo0, lo1] = meta.bbox;
  g.beginPath();
  meta.boundary.forEach(([lng, lat], i) => g[i ? 'lineTo' : 'moveTo'](((lng - lo0) / (lo1 - lo0)) * W, ((la1 - lat) / (la1 - la0)) * H));
  g.closePath();
  g.lineJoin = 'round';
  g.strokeStyle = s.edge; g.shadowColor = s.edge; g.shadowBlur = 14; g.lineWidth = 3.2; g.globalAlpha = 0.55; g.stroke();
  g.shadowBlur = 0; g.lineWidth = 2; g.globalAlpha = 1; g.stroke();
  }
  cache[id + key] = c;
  return c;
}
