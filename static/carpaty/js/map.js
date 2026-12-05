// Idea 10: map of all 620 objects with clusters and counts; tap a cluster to zoom in.
// Relief is drawn as dots from the elevation grid, no third-party tiles.
import { load, svg, num, reduced, gsapReady } from './core.js';

const BOX = { la0: 47.85, la1: 48.75, lo0: 22.1, lo1: 24.65 };
const K = Math.cos((48.3 * Math.PI) / 180);
const W = 1000, H = Math.round(((BOX.la1 - BOX.la0) / ((BOX.lo1 - BOX.lo0) * K)) * W);
const px = (lat, lng) => [((lng - BOX.lo0) / (BOX.lo1 - BOX.lo0)) * W, ((BOX.la1 - lat) / (BOX.la1 - BOX.la0)) * H];

// sizes are in screen pixels; u converts them to SVG units for the current view and width
const radius = (n) => Math.min(24, 8 + Math.sqrt(n) * 1.7);

// Grid pass, then merge any two clusters whose circles would touch, until none do.
function cluster(points, u) {
  const cell = 44 * u;
  const bins = new Map();
  for (const p of points) {
    const [x, y] = px(p[0], p[1]);
    const key = `${Math.floor(x / cell)}:${Math.floor(y / cell)}`;
    const b = bins.get(key) ?? { x: 0, y: 0, n: 0, cities: {} };
    b.x += x; b.y += y; b.n += 1; b.cities[p[2]] = (b.cities[p[2]] ?? 0) + 1;
    bins.set(key, b);
  }
  let list = [...bins.values()].map((b) => ({ ...b, x: b.x / b.n, y: b.y / b.n }));
  for (let merged = true; merged;) {
    merged = false;
    outer: for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      const gap = (radius(a.n) + radius(b.n)) * 1.12 * u;
      if (Math.hypot(a.x - b.x, a.y - b.y) > gap) continue;
      const n = a.n + b.n, cities = { ...a.cities };
      for (const [k, v] of Object.entries(b.cities)) cities[k] = (cities[k] ?? 0) + v;
      list[i] = { x: (a.x * a.n + b.x * b.n) / n, y: (a.y * a.n + b.y * b.n) / n, n, cities };
      list.splice(j, 1);
      merged = true;
      break outer;
    }
  }
  return list.map((b) => {
    const names = Object.keys(b.cities).sort((a, c) => b.cities[c] - b.cities[a]);
    return { ...b, city: names[0], label: names.length > 1 ? `${names[0]} і ще ${names.length - 1}` : names[0] };
  });
}

export async function mountMap(node, { dark = false } = {}) {
  const [{ points, cities }, terrain] = await Promise.all([load('market'), load('terrain').catch(() => null)]);
  node.classList.add('omap');
  if (dark) node.classList.add('dark');
  node.innerHTML = `<div class="chips" role="group" aria-label="Тип угоди">
      <button class="chip" aria-pressed="true" data-f="all">Усі · ${num(points.length)}</button>
      <button class="chip" aria-pressed="false" data-f="0">Продаж</button>
      <button class="chip" aria-pressed="false" data-f="1">Оренда</button>
      <button class="chip m-reset" aria-pressed="false" hidden>← Уся область</button></div>
    <div class="m-box"></div><p class="note">Точки — об'єкти DOMINIUM з координатами. Рельєф — висоти Open-Meteo (Copernicus DEM).</p>`;
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Карта обʼєктів Закарпаття' });
  node.querySelector('.m-box').append(root);
  const relief = svg('g', { class: 'relief' });
  if (terrain) {
    const { nx, ny, z } = terrain;
    const zmin = Math.min(...z), zmax = Math.max(...z);
    z.forEach((h, i) => {
      const x = ((i % nx) / (nx - 1)) * W, y = (Math.floor(i / nx) / (ny - 1)) * H;
      const k = Math.pow((h - zmin) / (zmax - zmin), 0.7);
      relief.append(svg('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: (1 + k * 7.5).toFixed(2), 'fill-opacity': (0.25 + k * 0.75).toFixed(2) }));
    });
  }
  const labels = svg('g', { class: 'labels' });
  const pins = svg('g', { class: 'pins' });
  root.append(relief, pins, labels);

  let filter = 'all';
  let view = [0, 0, W, H];
  const gsap = gsapReady();
  const draw = () => {
    const pts = filter === 'all' ? points : points.filter((p) => String(p[4]) === filter);
    const u = view[2] / (root.getBoundingClientRect().width || W);
    const named = new Set();
    labels.replaceChildren();
    const list = cluster(pts, u).sort((a, b) => b.n - a.n);
    const boxes = list.map((c) => { const r = radius(c.n) * 1.35 * u; return [c.x - r, c.y - r, c.x + r, c.y + r]; });
    const free = (b) => !boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
    pins.replaceChildren(...list.map((c) => {
      const r = radius(c.n) * u;
      const g = svg('g', { class: 'pin', tabindex: '0', role: 'button', 'aria-label': `${c.label}: ${c.n} обʼєктів` });
      g.append(svg('circle', { cx: c.x, cy: c.y, r: r * 1.35, class: 'halo' }), svg('circle', { cx: c.x, cy: c.y, r }));
      const t = svg('text', { x: c.x, y: c.y + 4.2 * u, 'font-size': 12 * u });
      t.textContent = c.n;
      g.append(t);
      let ly = c.y + r * 1.35 + 14 * u;
      if (ly + 3 * u > view[1] + view[3]) ly = c.y - r * 1.35 - 5 * u; // no room below: put the name above
      const lw = c.label.length * 7 * u;
      const box = [c.x - lw / 2, ly - 12 * u, c.x + lw / 2, ly + 3 * u];
      if (c.n >= 5 && !named.has(c.city) && free(box)) {
        named.add(c.city);
        boxes.push(box);
        const name = svg('text', { x: c.x, y: ly });
        name.textContent = c.label;
        labels.append(name);
      }
      g.addEventListener('click', () => zoomTo(c.x, c.y));
      return g;
    }));
    labels.setAttribute('font-size', 12 * u);
    labels.setAttribute('stroke-width', 3 * u);
  };
  const setView = (v) => { view = v; root.setAttribute('viewBox', v.map((n) => n.toFixed(1)).join(' ')); draw(); };
  const zoomTo = (x, y) => {
    const w = Math.max(view[2] / 2.6, 90), h = w * (H / W);
    const target = [x - w / 2, y - h / 2, w, h];
    node.querySelector('.m-reset').hidden = false;
    if (!gsap || reduced) return setView(target);
    const s = { a: view[0], b: view[1], c: view[2], d: view[3] };
    gsap.to(s, { a: target[0], b: target[1], c: target[2], d: target[3], duration: 0.9, ease: 'power3.inOut',
      onUpdate: () => setView([s.a, s.b, s.c, s.d]) });
  };
  node.querySelectorAll('.chip[data-f]').forEach((b) => b.addEventListener('click', () => {
    filter = b.dataset.f;
    node.querySelectorAll('.chip[data-f]').forEach((o) => o.setAttribute('aria-pressed', o === b));
    draw();
  }));
  node.querySelector('.m-reset').addEventListener('click', (e) => {
    e.currentTarget.hidden = true;
    zoomTo(W / 2, H / 2);
    setView([0, 0, W, H]);
  });
  setView(view);
  new ResizeObserver(() => draw()).observe(root);
}
