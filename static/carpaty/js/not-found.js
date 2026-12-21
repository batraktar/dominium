// 404 of the «Карпати» pages: instead of a dead end, the four newest objects as search cards.
import { load } from './core.js';
import { card } from './search-page/results.js';

const box = document.getElementById('nf-new');
load('objects').then((objects) => {
  const fresh = objects.filter((o) => o.d !== 'Оренда' && o.p).slice(0, 4); // the list comes newest first
  if (!fresh.length) return;
  document.getElementById('nf-grid').innerHTML = fresh.map(card).join('');
  box.hidden = false;
}).catch(() => {});
