// «Ви переглядали»: the last objects this visitor opened, kept only in this browser (localStorage),
// never sent anywhere. The object page records a visit; search, home and the object page show the strip.
import { usd } from './core.js';
import { objUrl } from './routes.js';

const KEY = 'dm:recent';
const MAX = 12;

export function readRecent() {
  try {
    const ids = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(ids) ? ids.map(Number).filter(Boolean) : [];
  } catch { return []; }
}

export function rememberVisit(id) {
  if (!id) return;
  const ids = [Number(id), ...readRecent().filter((x) => x !== Number(id))].slice(0, MAX);
  try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch { /* storage off: nothing to remember */ }
}

export function forgetRecent() {
  try { localStorage.removeItem(KEY); } catch { /* storage off */ }
}

const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function tile(o) {
  const rent = o.d === 'Оренда';
  return `<a class="rc-tile" href="${objUrl(o)}"><img src="${esc(o.th || o.img)}" alt="" loading="lazy" decoding="async" width="96" height="72">
    <span class="rc-tx"><b>${usd(o.p)}${rent ? '<small> / міс</small>' : ''}</b><span>${esc(o.k || "Об'єкт")} · ${esc(o.city)}</span></span></a>`;
}

// Draws the strip into `node`; objects that left the site are skipped; nothing is drawn when the list is empty.
export function mountRecent(node, objects, { title = 'Ви переглядали', skip = 0 } = {}) {
  if (!node) return;
  const byId = new Map(objects.map((o) => [o.id, o]));
  const list = readRecent().filter((id) => id !== Number(skip)).map((id) => byId.get(id)).filter(Boolean).slice(0, 8);
  if (!list.length) { node.hidden = true; return; }
  node.hidden = false;
  node.classList.add('rc');
  node.innerHTML = `<div class="rc-h"><h2 class="rc-t">${esc(title)}</h2><button type="button" class="rc-x">Очистити</button></div>
    <div class="rc-row">${list.map(tile).join('')}</div>`;
  node.querySelector('.rc-x').addEventListener('click', () => { forgetRecent(); node.hidden = true; node.innerHTML = ''; });
}
