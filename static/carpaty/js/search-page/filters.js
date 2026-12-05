// Filter panel: deal, settlement, type, rooms, and a price range drawn over a histogram of real prices.
import { KINDS, SORTS, baseMatch } from './state.js';

const BINS = 24;
const short = (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(v >= 1e7 ? 0 : 1)} млн $` : v >= 1e3 ? `${Math.round(v / 1e3)} тис. $` : `${Math.round(v)} $`);

export function mountFilters(node, objects, s, onChange) {
  const cities = [...objects.reduce((m, o) => m.set(o.city, (m.get(o.city) || 0) + 1), new Map())]
    .filter(([c]) => c).sort((a, b) => b[1] - a[1]);
  node.innerHTML = `
    <div class="f-deal s-deal" role="group" aria-label="Угода"><button data-deal="sale">Купити</button><button data-deal="rent">Орендувати</button></div>
    <label class="s-f"><span>Населений пункт</span><select name="city"><option value="">Усе Закарпаття</option>
      ${cities.map(([c, n]) => `<option value="${c}">${c} · ${n}</option>`).join('')}</select></label>
    <div class="f-grp"><span class="f-l">Тип</span><div class="chips" data-g="kind">${KINDS.map(([v, t]) => `<button class="chip" data-v="${v}">${t}</button>`).join('')}</div></div>
    <div class="f-grp"><span class="f-l">Кімнат від</span><div class="chips" data-g="rooms">${[0, 1, 2, 3, 4].map((v) => `<button class="chip" data-v="${v}">${v ? `${v}+` : 'Будь-скільки'}</button>`).join('')}</div></div>
    <div class="f-grp f-price"><span class="f-l">Ціна <b class="f-pr"></b></span>
      <div class="f-hist" aria-hidden="true"></div>
      <div class="f-range"><input type="range" name="lo" min="0" max="${BINS}" step="1" aria-label="Мінімальна ціна">
        <input type="range" name="hi" min="0" max="${BINS}" step="1" aria-label="Максимальна ціна"></div></div>
    <label class="s-f"><span>Сортування</span><select name="sort">${SORTS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>
    <button class="f-reset" type="button">Скинути фільтри</button>`;

  // price scale: logarithmic bins between the cheapest and dearest object of the current deal
  let edges = [];
  const scale = () => {
    const ps = objects.filter((o) => (s.deal === 'rent' ? o.d === 'Оренда' : o.d !== 'Оренда') && o.p > 0).map((o) => o.p);
    const lo = Math.log(Math.max(1, Math.min(...ps))), hi = Math.log(Math.max(...ps));
    edges = Array.from({ length: BINS + 1 }, (_, i) => Math.exp(lo + ((hi - lo) * i) / BINS));
  };
  const idx = (v, def) => (v ? edges.findIndex((e) => e >= v - 0.5) : def);
  const lo = node.querySelector('[name=lo]'), hi = node.querySelector('[name=hi]');

  const paint = () => {
    node.querySelectorAll('.f-deal button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.deal === s.deal));
    node.querySelector('[name=city]').value = s.city;
    node.querySelector('[name=sort]').value = s.sort;
    node.querySelectorAll('[data-g] .chip').forEach((b) => b.setAttribute('aria-pressed', String(s[b.parentNode.dataset.g] || (b.parentNode.dataset.g === 'rooms' ? 0 : '')) === b.dataset.v));
    lo.value = idx(s.pmin, 0); hi.value = idx(s.pmax, BINS);
    const base = objects.filter(baseMatch(s)).map((o) => o.p);
    const counts = edges.slice(0, -1).map((e, i) => base.filter((p) => p >= e && (i === BINS - 1 ? p <= edges[BINS] + 1 : p < edges[i + 1])).length);
    const top = Math.max(1, ...counts);
    node.querySelector('.f-hist').innerHTML = counts.map((c, i) => `<i class="${i >= +lo.value && i < +hi.value ? 'in' : ''}" style="--h:${c ? Math.max(6, (c / top) * 100) : 0}%"></i>`).join('');
    node.querySelector('.f-pr').textContent = `${short(edges[+lo.value])} — ${short(edges[+hi.value])}`;
  };
  const set = (patch) => { Object.assign(s, patch); paint(); onChange(); };

  node.addEventListener('click', (e) => {
    const deal = e.target.closest('[data-deal]');
    if (deal) { Object.assign(s, { deal: deal.dataset.deal, pmin: 0, pmax: 0 }); scale(); paint(); onChange(); return; }
    const chip = e.target.closest('[data-g] .chip');
    if (chip) { const g = chip.parentNode.dataset.g; set({ [g]: g === 'rooms' ? +chip.dataset.v : chip.dataset.v }); return; }
    if (e.target.closest('.f-reset')) set({ city: '', kind: '', rooms: 0, pmin: 0, pmax: 0, sort: 'new' });
  });
  node.querySelector('[name=city]').addEventListener('change', (e) => set({ city: e.target.value }));
  node.querySelector('[name=sort]').addEventListener('change', (e) => set({ sort: e.target.value }));
  const range = () => {
    if (+lo.value >= +hi.value) { if (document.activeElement === lo) lo.value = +hi.value - 1; else hi.value = +lo.value + 1; }
    set({ pmin: +lo.value ? Math.floor(edges[+lo.value]) : 0, pmax: +hi.value < BINS ? Math.ceil(edges[+hi.value]) : 0 });
  };
  lo.addEventListener('input', range); hi.addEventListener('input', range);
  scale(); paint();
  return { paint };
}
