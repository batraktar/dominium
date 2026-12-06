// Median $/m² by city as isometric 3D prisms on a lit floor (SVG). Medians are counted live from the
// objects for sale; a switch picks houses and flats, houses or flats. Hover shows the facts, a click
// opens the search for that city. The prisms grow when the chart enters the screen and morph on switch.
// «Будинки й квартири» uses the price typed by hand in the admin for a town, when there is one (market.ppm_hand).
import { load, num, reduced } from './core.js';
import { kindOf } from './search-page/state.js';
import { searchUrl } from './routes.js';

const MODES = [['', 'Будинки й квартири'], ['house', 'Будинки'], ['flat', 'Квартири']];
const NS = 'http://www.w3.org/2000/svg';
const q = (v, f) => v[Math.min(v.length - 1, Math.floor(f * v.length))];

function stats(objects, mode, hand = new Map()) {
  const by = new Map();
  for (const o of objects) {
    const k = kindOf(o.k);
    if (o.d === 'Оренда' || !o.city || !(o.p > 1000) || !(o.m > 10) || !['house', 'flat'].includes(k) || (mode && k !== mode)) continue;
    (by.get(o.city) || by.set(o.city, []).get(o.city)).push(o.p / o.m);
  }
  if (!mode) for (const name of hand.keys()) if (!by.has(name)) by.set(name, []);
  return [...by].filter(([name, v]) => v.length >= 5 || (!mode && hand.has(name))).map(([name, v]) => {
    v.sort((a, b) => a - b);
    const own = !mode && hand.get(name);
    const med = own || q(v, 0.5);
    return { name, n: v.length, med, lo: own ? med : q(v, 0.25), hi: own ? med : q(v, 0.75), hand: !!own };
  }).sort((a, b) => b.med - a.med);
}

const el = (tag, attrs = {}, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  parent?.append(e);
  return e;
};

export async function mountBars(node) {
  const [objects, market] = await Promise.all([load('objects'), load('market')]);
  const hand = new Map(market.cities.filter((c) => c.ppm_hand).map((c) => [c.name, c.ppm]));
  const narrow = innerWidth < 700;
  const VW = narrow ? 620 : 1200, VH = narrow ? 470 : 470, max = narrow ? 5 : 10;
  const base = VH - 92, top = 70, bw = narrow ? 52 : 58, dx = bw * 0.55, dy = bw * 0.32;
  node.className = 'iso';
  node.innerHTML = `<div class="iso-tabs chips" role="group" aria-label="Тип житла">${MODES.map(([k, t], i) =>
    `<button class="chip" type="button" data-k="${k}" aria-pressed="${!i}">${t}</button>`).join('')}</div>
    <div class="iso-stage"><div class="iso-tip" role="status"></div></div>`;
  const stage = node.querySelector('.iso-stage'), tip = node.querySelector('.iso-tip');
  const svg = el('svg', { viewBox: `0 0 ${VW} ${VH}`, class: 'iso-svg', role: 'img', 'aria-label': 'Медіанна ціна квадратного метра по містах' });
  stage.prepend(svg);
  const defs = el('defs', {}, svg);
  defs.innerHTML = `<linearGradient id="isoF" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9DFC7"/><stop offset=".55" stop-color="#CAA988"/><stop offset="1" stop-color="#5d6f66"/></linearGradient>
    <linearGradient id="isoS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9d8366"/><stop offset="1" stop-color="#22474b"/></linearGradient>
    <radialGradient id="isoGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#CAA988" stop-opacity=".28"/><stop offset="1" stop-color="#CAA988" stop-opacity="0"/></radialGradient>
    <filter id="isoBlur"><feGaussianBlur stdDeviation="7"/></filter>`;
  const gap = (VW - 120) / max, x0 = 70;
  // floor: an isometric slab with a grid, and a soft glow under the bars
  const fl = [[x0 - 30, base + 8], [x0 + gap * max + 10, base + 8], [x0 + gap * max + 10 + dx * 2, base + 8 - dy * 2], [x0 - 30 + dx * 2, base + 8 - dy * 2]];
  el('ellipse', { cx: VW / 2, cy: base + 2, rx: VW * 0.48, ry: 46, fill: 'url(#isoGlow)' }, svg);
  el('polygon', { points: fl.map((p) => p.join(',')).join(' '), class: 'iso-floor' }, svg);
  const grid = el('g', { class: 'iso-grid' }, svg);
  const yOf = (v, vmax) => base - (v / vmax) * (base - top);
  const bars = el('g', {}, svg);
  let rows = [], heights = [], vmax = 1, mode = '';

  const draw = (hs) => {
    bars.innerHTML = '';
    rows.forEach((r, i) => {
      const x = x0 + gap * (i + (max - rows.length) / 2) + (gap - bw - dx) / 2, h = hs[i] || 0, y = base - h;
      const g = el('g', { class: 'iso-bar', tabindex: 0, role: 'link', 'aria-label': `${r.name}: ${num(r.med)} доларів за метр, ${r.n} об'єктів` }, bars);
      g.dataset.i = i;
      el('ellipse', { cx: x + bw / 2 + dx / 2, cy: base + 4, rx: bw * 0.9, ry: 9, class: 'iso-shadow', filter: 'url(#isoBlur)' }, g);
      el('polygon', { points: `${x + bw},${base} ${x + bw + dx},${base - dy} ${x + bw + dx},${y - dy} ${x + bw},${y}`, fill: 'url(#isoS)' }, g);
      el('rect', { x, y, width: bw, height: Math.max(0, h), fill: 'url(#isoF)', class: 'iso-front' }, g);
      el('polygon', { points: `${x},${y} ${x + dx},${y - dy} ${x + bw + dx},${y - dy} ${x + bw},${y}`, class: 'iso-top' }, g);
      const v = el('text', { x: x + (bw + dx) / 2, y: y - dy - 12, class: 'iso-v', 'text-anchor': 'middle' }, g);
      v.textContent = h > 4 ? num((h / (base - top)) * vmax) : '';
      const t = el('text', { x: x + bw / 2, y: base + 34, class: 'iso-n', 'text-anchor': 'middle' }, g);
      t.textContent = r.name;
      const c = el('text', { x: x + bw / 2, y: base + 54, class: 'iso-c', 'text-anchor': 'middle' }, g);
      c.textContent = `${r.n} об'єкт.`;
    });
  };

  const tween = (from, to, ms) => {
    if (reduced) { draw(to); return; }
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms), e = 1 - (1 - k) ** 4;
      draw(to.map((v, i) => (from[i] || 0) + (v - (from[i] || 0)) * e));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  const set = (m, animate = true) => {
    mode = m;
    rows = stats(objects, m, hand).slice(0, max);
    vmax = Math.ceil(rows[0].med / 500) * 500;
    grid.innerHTML = '';
    for (let v = 500; v <= vmax; v += 500) {
      const y = yOf(v, vmax);
      el('line', { x1: x0 - 30, x2: VW - 20, y1: y, y2: y }, grid);
      el('text', { x: x0 - 34, y: y + 4, 'text-anchor': 'end' }, grid).textContent = `${num(v)} $`;
    }
    const next = rows.map((r) => (r.med / vmax) * (base - top));
    const from = heights.length ? rows.map((_, i) => heights[i] || 0) : rows.map(() => 0);
    heights = next;
    if (animate) tween(from, next, 900); else draw(next);
  };

  node.querySelector('.iso-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-k]');
    if (!b) return;
    node.querySelectorAll('.iso-tabs button').forEach((x) => x.setAttribute('aria-pressed', x === b));
    set(b.dataset.k);
  });
  const show = (g) => {
    const r = rows[+g.dataset.i];
    if (!r) return;
    const box = g.getBoundingClientRect(), sb = stage.getBoundingClientRect();
    tip.innerHTML = `<b>${r.name}</b><span class="iso-big">${num(r.med)} $ <small>за м²</small></span>
      ${r.hand ? '<span>Ціну вказала агенція</span>' : `<span>Половина цін: ${num(r.lo)}–${num(r.hi)} $/м²</span>`}<span>${r.n} об'єктів у продажі</span><em>Відкрити пошук →</em>`;
    // beside the bar: to the right, or to the left when there is no room
    const right = box.right - sb.left + 12, left = box.left - sb.left - 232;
    tip.style.left = `${right + 220 < sb.width ? right : Math.max(0, left)}px`;
    tip.style.top = `${Math.max(100, box.top - sb.top + 110)}px`;
    tip.classList.add('on');
    bars.querySelectorAll('.iso-bar').forEach((x) => x.classList.toggle('dim', x !== g));
  };
  const hide = () => { tip.classList.remove('on'); bars.querySelectorAll('.iso-bar').forEach((x) => x.classList.remove('dim')); };
  bars.addEventListener('pointerover', (e) => { const g = e.target.closest('.iso-bar'); if (g) show(g); });
  bars.addEventListener('focusin', (e) => { const g = e.target.closest('.iso-bar'); if (g) show(g); });
  svg.addEventListener('pointerleave', hide);
  bars.addEventListener('focusout', hide);
  const open = (g) => { const r = rows[+g.dataset.i]; if (!r) return; location.href = searchUrl({ city: r.name, kind: mode }); };
  bars.addEventListener('click', (e) => { const g = e.target.closest('.iso-bar'); if (g) open(g); });
  bars.addEventListener('keydown', (e) => { const g = e.target.closest('.iso-bar'); if (g && e.key === 'Enter') open(g); });

  set('', false);
  draw(rows.map(() => 0));
  new IntersectionObserver(([e], io) => { if (e.isIntersecting) { io.disconnect(); heights = []; set(mode); } }, { threshold: 0.35 }).observe(node);
}
