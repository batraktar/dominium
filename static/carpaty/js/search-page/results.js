// Result cards: photo, deal and type, price with price per m², area, rooms, address. 24 at a time.
import { usd, num } from '../core.js';
import { areaText, unitPrice } from '../area.js';
import { objectUrl } from '../realmap/mount.js';
import { heart } from '../favorites.js';

const PAGE = 24;
const plural = (n, a, b, c) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c);
export const objWord = (n) => plural(n, "об'єкт", "об'єкти", "об'єктів");

// «Нове»: added to the site in the last 7 days (o.c is the date the object was published)
const WEEK = 7 * 864e5;
export const isNew = (o) => !!o.c && Date.now() - Date.parse(`${o.c}T00:00:00`) < WEEK;

export function card(o) {
  const rent = o.d === 'Оренда';
  const ppm = unitPrice(o) && `<span class="o-ppm">${unitPrice(o)}</span>`;
  return `<div class="o-item"><a class="o-card" href="${objectUrl(o)}" data-id="${o.id}">
    <div class="o-ph"><img src="${o.th || o.img}" alt="${o.t.replace(/"/g, '&quot;')}" loading="lazy" decoding="async">
      <span class="o-tag">${rent ? 'Оренда' : 'Продаж'} · ${o.k || "Об'єкт"}</span>${isNew(o) ? '<span class="o-new">Нове</span>' : ''}${o.n > 1 ? `<span class="o-n">${o.n} фото</span>` : ''}</div>
    <div class="o-bd"><div class="o-pr">${usd(o.p)}${rent ? '<small> / міс</small>' : ''}${ppm}</div>
      <div class="o-meta">${[areaText(o), o.rm && `${o.rm} ${plural(o.rm, 'кімната', 'кімнати', 'кімнат')}`].filter(Boolean).join(' · ')}</div>
      <div class="o-a">${o.a}</div></div></a>${heart(o.id)}</div>`;
}

// the way back from an object: how many cards were open, so «Назад» lands on the same card
const KEEP = 'dm:shown';
const backNav = () => performance.getEntriesByType('navigation')[0]?.type === 'back_forward';
const kept = () => { if (!backNav()) return null; try { const v = JSON.parse(sessionStorage.getItem(KEEP) || 'null'); return v && v.url === location.href ? v : null; } catch { return null; } };
const keep = (n) => { try { sessionStorage.setItem(KEEP, JSON.stringify({ url: location.href, n, y: Math.round(scrollY) })); } catch { /* private mode */ } };

const EMPTY = `<div class="o-empty"><p class="d">Нічого не знайшли</p><p>Спробуйте ширший діапазон ціни або інший населений пункт. Або напишіть нам — підберемо вручну, у тому числі з об'єктів, яких ще немає на сайті.</p>
  <div class="o-empty__row">RESET<a class="btn ghost-l" href="tel:+380770032121">Подзвонити</a><a class="btn ghost-l" href="https://t.me/dominium_realty_agency" target="_blank" rel="noopener">Telegram</a></div></div>`;

export function mountResults(node, { onHover }) {
  let list = [], shown = 0, first = true, sig = '';
  addEventListener('pagehide', () => { if (shown) keep(shown); });
  const grid = document.createElement('div');
  grid.className = 'o-grid';
  const more = document.createElement('button');
  more.className = 'btn ghost o-more';
  node.append(grid, more);
  const draw = () => {
    grid.insertAdjacentHTML('beforeend', list.slice(shown, shown + PAGE).map(card).join(''));
    shown = Math.min(list.length, shown + PAGE);
    keep(shown);
    more.hidden = shown >= list.length;
    more.textContent = `Показати ще ${Math.min(PAGE, list.length - shown)} з ${num(list.length - shown)}`;
  };
  more.addEventListener('click', draw);
  grid.addEventListener('mouseover', (e) => { const c = e.target.closest('.o-card'); if (c) onHover(+c.dataset.id); });
  return {
    set(next, reset) {
      const nextSig = `${next.length}:${next.map((o) => o.id).join(',')}`;
      if (nextSig === sig) return; // the same cards in the same order: keep what is open
      sig = nextSig;
      list = next; shown = 0; grid.innerHTML = '';
      if (!list.length) { grid.innerHTML = EMPTY.replace('RESET', reset); more.hidden = true; return; }
      // first paint after «Назад»: open as many cards as were open and return to the same place
      const back = first ? kept() : null;
      first = false;
      draw();
      while (back && shown < Math.min(back.n, list.length)) draw();
      if (back?.y) { scrollTo(0, back.y); setTimeout(() => scrollTo(0, back.y), 60); }
    },
  };
}
