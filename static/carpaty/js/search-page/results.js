// Result cards: photo, deal and type, price with price per m², area, rooms, address. 24 at a time.
import { usd, num } from '../core.js';
import { areaText, unitPrice } from '../area.js';
import { objectUrl } from '../realmap/mount.js';
import { heart } from '../favorites.js';

const PAGE = 24;
const plural = (n, a, b, c) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c);
export const objWord = (n) => plural(n, "об'єкт", "об'єкти", "об'єктів");

export function card(o) {
  const rent = o.d === 'Оренда';
  const ppm = unitPrice(o) && `<span class="o-ppm">${unitPrice(o)}</span>`;
  return `<div class="o-item"><a class="o-card" href="${objectUrl(o)}" data-id="${o.id}">
    <div class="o-ph"><img src="${o.img}" alt="${o.t.replace(/"/g, '&quot;')}" loading="lazy" decoding="async">
      <span class="o-tag">${rent ? 'Оренда' : 'Продаж'} · ${o.k || "Об'єкт"}</span>${o.n > 1 ? `<span class="o-n">${o.n} фото</span>` : ''}</div>
    <div class="o-bd"><div class="o-pr">${usd(o.p)}${rent ? '<small> / міс</small>' : ''}${ppm}</div>
      <div class="o-meta">${[areaText(o), o.rm && `${o.rm} ${plural(o.rm, 'кімната', 'кімнати', 'кімнат')}`].filter(Boolean).join(' · ')}</div>
      <div class="o-a">${o.a}</div></div></a>${heart(o.id)}</div>`;
}

export function mountResults(node, { onHover }) {
  let list = [], shown = 0;
  const grid = document.createElement('div');
  grid.className = 'o-grid';
  const more = document.createElement('button');
  more.className = 'btn ghost o-more';
  node.append(grid, more);
  const draw = () => {
    grid.insertAdjacentHTML('beforeend', list.slice(shown, shown + PAGE).map(card).join(''));
    shown = Math.min(list.length, shown + PAGE);
    more.hidden = shown >= list.length;
    more.textContent = `Показати ще ${Math.min(PAGE, list.length - shown)} з ${num(list.length - shown)}`;
  };
  more.addEventListener('click', draw);
  grid.addEventListener('mouseover', (e) => { const c = e.target.closest('.o-card'); if (c) onHover(+c.dataset.id); });
  return {
    set(next, reset) {
      list = next; shown = 0; grid.innerHTML = '';
      if (!list.length) {
        grid.innerHTML = `<div class="o-empty"><p class="d">Нічого не знайшли</p><p>Спробуйте ширший діапазон ціни або інший населений пункт. Або напишіть нам — підберемо вручну.</p>${reset}</div>`;
        more.hidden = true; return;
      }
      draw();
    },
  };
}
