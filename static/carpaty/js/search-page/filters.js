// Filter panel: deal, settlement, type, rooms, and a price range drawn over a histogram of real prices.
import { num } from '../core.js';
import { KINDS, SORTS, baseMatch } from './state.js';

const BINS = 24;
const digits = (v) => +String(v).replace(/\D/g, '') || 0;

export function mountFilters(node, objects, s, onChange) {
  const cities = [...objects.reduce((m, o) => m.set(o.city, (m.get(o.city) || 0) + 1), new Map())]
    .filter(([c]) => c).sort((a, b) => b[1] - a[1]);
  node.innerHTML = `
    <label class="s-f s-q"><span>Адреса або номер об'єкта</span><input name="q" type="search" enterkeyhint="search" autocomplete="off" maxlength="80" placeholder="Вулиця, село або #1118"></label>
    <div class="f-deal s-deal" role="group" aria-label="Угода"><button data-deal="sale">Купити</button><button data-deal="rent">Орендувати</button></div>
    <label class="s-f"><span>Населений пункт</span><select name="city"><option value="">Усе Закарпаття</option>
      ${cities.map(([c, n]) => `<option value="${c.replace(/"/g, '&quot;')}">${c} · ${n}</option>`).join('')}</select></label>
    <div class="f-grp"><span class="f-l">Тип</span><div class="chips" data-g="kind">${KINDS.map(([v, t]) => `<button class="chip" data-v="${v}">${t}</button>`).join('')}</div></div>
    <div class="f-grp f-rooms"><span class="f-l">Кімнат від</span><div class="chips" data-g="rooms">${[0, 1, 2, 3, 4].map((v) => `<button class="chip" data-v="${v}">${v ? `${v}+` : 'Будь-скільки'}</button>`).join('')}</div></div>
    <div class="f-grp f-price"><span class="f-l">Ціна, $</span>
      <div class="f-sum"><label><span>від</span><input name="pmin" inputmode="numeric" autocomplete="off" placeholder="будь-яка"></label><label><span>до</span><input name="pmax" inputmode="numeric" autocomplete="off" placeholder="будь-яка"></label></div>
      <div class="f-hist" aria-hidden="true"></div>
      <div class="f-range"><input type="range" name="lo" min="0" max="${BINS}" step="1" aria-label="Мінімальна ціна">
        <input type="range" name="hi" min="0" max="${BINS}" step="1" aria-label="Максимальна ціна"></div></div>
    <div class="f-grp f-area"><span class="f-l">Площа, <b data-unit>м²</b></span>
      <div class="f-sum"><label><span>від</span><input name="amin" inputmode="numeric" autocomplete="off" placeholder="будь-яка"></label><label><span>до</span><input name="amax" inputmode="numeric" autocomplete="off" placeholder="будь-яка"></label></div></div>
    <label class="s-f"><span>Сортування</span><select name="sort">${SORTS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>
    <button class="f-reset" type="button">Скинути фільтри</button>`;

  // price scale: logarithmic bins between the cheapest and dearest object of the current deal
  let edges = [];
  const scale = () => {
    const ps = objects.filter((o) => (s.deal === 'rent' ? o.d === 'Оренда' : o.d !== 'Оренда') && o.p > 0).map((o) => o.p);
    const lo = Math.log(Math.max(1, Math.min(...ps))), hi = Math.log(Math.max(...ps));
    edges = Array.from({ length: BINS + 1 }, (_, i) => Math.exp(lo + ((hi - lo) * i) / BINS));
  };
  const idx = (v, def) => { if (!v) return def; const i = edges.findIndex((e) => e >= v - 0.5); return i < 0 ? BINS : i; };
  const sum = { pmin: node.querySelector('[name=pmin]'), pmax: node.querySelector('[name=pmax]') };
  const lo = node.querySelector('[name=lo]'), hi = node.querySelector('[name=hi]');
  const qIn = node.querySelector('[name=q]');
  const area = { amin: node.querySelector('[name=amin]'), amax: node.querySelector('[name=amax]') };

  const paint = () => {
    node.querySelectorAll('.f-deal button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.deal === s.deal));
    node.querySelector('.f-rooms').hidden = s.kind === 'land'; // land has no rooms
    node.querySelector('.f-area').hidden = !s.kind; // m² and sotkas only compare within one type
    node.querySelector('[data-unit]').textContent = s.kind === 'land' ? 'сот.' : 'м²';
    for (const k of ['amin', 'amax']) if (document.activeElement !== area[k]) area[k].value = s[k] || '';
    node.querySelector('[name=sort] [value=ppm]').textContent = s.kind === 'land' ? 'Найдешевша сотка' : 'Найдешевший м²';
    node.querySelector('[name=city]').value = s.city;
    node.querySelector('[name=sort]').value = s.sort;
    if (document.activeElement !== qIn) qIn.value = s.q || '';
    node.querySelectorAll('[data-g] .chip').forEach((b) => b.setAttribute('aria-pressed', String(s[b.parentNode.dataset.g] || (b.parentNode.dataset.g === 'rooms' ? 0 : '')) === b.dataset.v));
    lo.value = idx(s.pmin, 0); hi.value = idx(s.pmax, BINS);
    const base = objects.filter(baseMatch(s)).map((o) => o.p);
    const counts = edges.slice(0, -1).map((e, i) => base.filter((p) => p >= e && (i === BINS - 1 ? p <= edges[BINS] + 1 : p < edges[i + 1])).length);
    const top = Math.max(1, ...counts);
    node.querySelector('.f-hist').innerHTML = counts.map((c, i) => `<i class="${i >= +lo.value && i < +hi.value ? 'in' : ''}" style="--h:${c ? Math.max(6, (c / top) * 100) : 0}%"></i>`).join('');
    for (const k of ['pmin', 'pmax']) sum[k].value = s[k] ? num(s[k]) : '';
  };
  const set = (patch) => { Object.assign(s, patch); paint(); onChange(); };

  node.addEventListener('click', (e) => {
    const deal = e.target.closest('[data-deal]');
    if (deal) { Object.assign(s, { deal: deal.dataset.deal, pmin: 0, pmax: 0 }); scale(); paint(); onChange(); return; }
    const chip = e.target.closest('[data-g] .chip');
    if (chip) { const g = chip.parentNode.dataset.g, v = chip.dataset.v; set(g === 'rooms' ? { rooms: +v } : { [g]: v, amin: 0, amax: 0, ...(v === 'land' && { rooms: 0 }) }); return; }
    if (e.target.closest('.f-reset')) set({ city: '', kind: '', rooms: 0, pmin: 0, pmax: 0, sort: 'new', q: '', amin: 0, amax: 0 });
  });
  node.querySelector('[name=city]').addEventListener('change', (e) => set({ city: e.target.value }));
  node.querySelector('[name=sort]').addEventListener('change', (e) => set({ sort: e.target.value }));
  // a dragged handle changes only its own bound, so an exact sum typed for the other one stays
  lo.addEventListener('input', () => {
    if (+lo.value >= +hi.value) lo.value = +hi.value - 1;
    set({ pmin: +lo.value > 0 ? Math.floor(edges[+lo.value]) : 0 });
  });
  hi.addEventListener('input', () => {
    if (+hi.value <= +lo.value) hi.value = +lo.value + 1;
    set({ pmax: +hi.value < BINS ? Math.ceil(edges[+hi.value]) : 0 });
  });
  // a typed sum applies when the field is left or Enter is pressed, never in the middle of a number
  const typed = () => {
    let a = digits(sum.pmin.value), b = digits(sum.pmax.value);
    if (a && b && a > b) [a, b] = [b, a];
    if (a !== s.pmin || b !== s.pmax) set({ pmin: a, pmax: b }); else paint();
  };
  for (const i of Object.values(sum)) {
    i.addEventListener('change', typed);
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') i.blur(); });
  }
  const typedArea = () => {
    let a = digits(area.amin.value), b = digits(area.amax.value);
    if (a && b && a > b) [a, b] = [b, a];
    set({ amin: a, amax: b });
  };
  for (const i of Object.values(area)) {
    i.addEventListener('change', typedArea);
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') i.blur(); });
  }
  // the address search filters while typing, after a short pause
  let qt = 0;
  qIn.addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(() => set({ q: qIn.value.trim().slice(0, 80) }), 250); });
  qIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(qt); set({ q: qIn.value.trim().slice(0, 80) }); qIn.blur(); } });
  scale(); paint();
  return { paint };
}
