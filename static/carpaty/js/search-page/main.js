// Search page: filters on the left, results and the real map side by side; state lives in the URL.
import { load, num, safeMount } from '../core.js';
import { readState, writeState, apply, activeCount } from './state.js';
import { mountRecent } from '../recent.js';
import { mountFilters } from './filters.js';
import { mountResults, objWord } from './results.js';
import { mountRealMap } from '../realmap/mount.js';

const $ = (id) => document.getElementById(id);
const objects = await load('objects');
const byId = new Map(objects.map((o) => [o.id, o]));
const s = readState();
let map = null;
if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; // results.js puts the visitor back

const results = mountResults($('s-results'), { onHover: (id) => map?.showObject(byId.get(id)) });
const update = (fit = true) => {
  writeState(s);
  const { list } = apply(objects, s);
  $('s-count').textContent = `${num(list.length)} ${objWord(list.length)}`;
  $('s-apply').textContent = list.length ? `Показати ${num(list.length)} ${objWord(list.length)}` : 'Нічого не знайдено';
  const deal = s.deal === 'rent' ? 'оренда' : 'продаж';
  $('s-title').textContent = s.city ? `${s.city}: ${deal}` : `${deal[0].toUpperCase()}${deal.slice(1)} на Закарпатті`;
  results.set(list, '<button class="btn sand" type="button" data-reset>Скинути фільтри</button>');
  const n = activeCount(s);
  $('s-open').textContent = n ? `Фільтри · ${n}` : 'Фільтри';
  $('s-open').setAttribute('aria-label', n ? `Фільтри, увімкнено ${n}` : 'Фільтри');
  // the object page offers «До результатів» back to exactly this search
  try { sessionStorage.setItem('dm:last-search', location.pathname + location.search); } catch { /* private mode */ }
  map?.setObjects(list, fit);
};
const filters = mountFilters($('s-filters'), objects, s, () => update());
document.addEventListener('click', (e) => { if (e.target.closest('[data-reset]')) document.querySelector('.f-reset').click(); });

// phone: filters slide in from the bottom, the map is a toggle
const closeFilters = () => document.body.classList.remove('f-open');
$('s-open').addEventListener('click', () => document.body.classList.add('f-open'));
for (const k of ['s-close', 's-shade']) $(k).addEventListener('click', closeFilters);
$('s-apply').addEventListener('click', () => { closeFilters(); scrollTo({ top: 0 }); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeFilters(); });
$('s-view').addEventListener('click', (e) => {
  const on = document.body.classList.toggle('map-view');
  e.currentTarget.textContent = on ? 'Список' : 'Мапа';
  map?.map.resize();
});

update(false);
mountRecent($('s-recent'), objects, { title: 'Ви переглядали' });
safeMount($('s-map'), async (n) => {
  map = await mountRealMap(n, { objects, onCity: (city) => { Object.assign(s, { city }); filters.paint(); update(); } });
  update();
});
