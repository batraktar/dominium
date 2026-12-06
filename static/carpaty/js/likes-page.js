// «Обране» page: saved objects as the same cards as search; a card leaves the list when its
// heart is tapped off, and the empty note shows when nothing is left.
import { card } from './search-page/results.js';

const grid = document.getElementById('likes-grid');
const rows = JSON.parse(document.getElementById('carpaty-likes')?.textContent || '[]');
if (grid) {
  grid.innerHTML = rows.map(card).join('');
  document.addEventListener('fav:change', ({ detail }) => {
    if (detail.on) return;
    grid.querySelector(`.fav[data-fav="${detail.id}"]`)?.closest('.o-item')?.remove();
    const left = grid.querySelectorAll('.o-item').length;
    const count = document.getElementById('likes-count');
    if (count) count.textContent = left ? `${left} збережено` : '';
    document.getElementById('likes-empty').hidden = left > 0;
  });
}
