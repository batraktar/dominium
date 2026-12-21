// Small conveniences of the object page, kept apart from main.js:
// «До результатів» back to the exact search, «Додано» date, Telegram in the phone bar,
// «Усі схожі в пошуку» and «Ви переглядали».
import { searchUrl } from '../routes.js';
import { kindOf } from '../search-page/state.js';
import { mountRecent, rememberVisit } from '../recent.js';

const $ = (id) => document.getElementById(id);

function backToResults() {
  let last = '';
  try { last = sessionStorage.getItem('dm:last-search') || ''; } catch { /* private mode */ }
  if (!last.startsWith('/search')) return;
  const crumbs = $('o-crumbs');
  if (!crumbs) return;
  const a = Object.assign(document.createElement('a'), { className: 'o-back', href: last, textContent: '← До результатів' });
  // came straight from that search: a real «Назад» keeps the list and the scroll as they were
  const fromSearch = (() => { try { const r = new URL(document.referrer); return r.origin === location.origin && r.pathname.startsWith('/search'); } catch { return false; } })();
  if (fromSearch && history.length > 1) a.addEventListener('click', (e) => { e.preventDefault(); history.back(); });
  crumbs.prepend(a);
}

function addedFact(o) {
  if (!o.c || !$('o-facts')) return;
  const day = new Date(`${o.c}T12:00:00`);
  if (Number.isNaN(day.getTime())) return;
  const text = day.toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' });
  $('o-facts').insertAdjacentHTML('beforeend', `<div><dt>Додано на сайт</dt><dd>${text}</dd></div>`);
}

function stickyTelegram() {
  const tg = document.querySelector('.o-tg');
  const btns = document.querySelector('.o-sticky__btns');
  if (!tg || !btns) return;
  const a = Object.assign(document.createElement('a'), { className: 'btn o-sticky__tg', href: tg.href, target: '_blank', rel: 'noopener' });
  a.setAttribute('aria-label', 'Запитати в Telegram');
  a.innerHTML = tg.querySelector('svg')?.outerHTML || 'TG';
  btns.prepend(a);
}

function similarLink(o) {
  const grid = $('o-similar');
  if (!grid) return;
  if (!grid.children.length) { grid.closest('section').hidden = true; return; }
  const params = { city: o.city, kind: kindOf(o.k), ...(o.d === 'Оренда' && { deal: 'rent' }) };
  grid.insertAdjacentHTML('afterend', `<a class="o-all" href="${searchUrl(params)}">Усі схожі в пошуку →</a>`);
}

export function mountExtras(o, objects) {
  rememberVisit(o.id);
  backToResults();
  addedFact(o);
  stickyTelegram();
  similarLink(o);
  const box = document.createElement('section');
  box.className = 'o-sec';
  box.id = 'o-recent';
  $('o-similar')?.closest('section')?.after(box);
  mountRecent(box, objects, { title: 'Ви переглядали', skip: o.id });
}
