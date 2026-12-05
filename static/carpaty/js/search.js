// Search panel used by all three concepts. The button shows a live count from real objects
// and opens the real search on dominium.com.ua.
import { load, num } from './core.js';

const KINDS = [['all', 'Будь-що'], ['house', 'Будинок'], ['flat', 'Квартира'], ['land', 'Земля'], ['biz', 'Комерція']];
const kindOf = (k) => (k === 'Будинок' ? 'house' : k === 'Квартира' ? 'flat' : k.startsWith('Земля') ? 'land' : 'biz');

export async function mountSearch(node, { local = false } = {}) {
  const { all, cities } = await load('market');
  node.classList.add('search');
  node.innerHTML = `
    <div class="s-deal" role="group" aria-label="Угода">
      <button aria-pressed="true" data-r="0">Купити</button><button aria-pressed="false" data-r="1">Орендувати</button></div>
    <label class="s-f"><span>Населений пункт</span><select name="city"><option value="">Усе Закарпаття</option>
      ${cities.map((c) => `<option value="${c.name}">${c.name} · ${c.n}</option>`).join('')}</select></label>
    <label class="s-f"><span>Тип</span><select name="kind">${KINDS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>
    <a class="btn s-go" href="https://dominium.com.ua/search/" target="_blank" rel="noopener">Показати <b>—</b></a>`;
  const state = { r: '0', city: '', kind: 'all' };
  const go = node.querySelector('.s-go');
  const update = () => {
    const n = all.filter((p) => String(p[1]) === state.r && (!state.city || p[0] === state.city)
      && (state.kind === 'all' || kindOf(p[2]) === state.kind)).length;
    go.querySelector('b').textContent = n === 0 ? 'поки немає, дивитись схожі' : `${num(n)} об'єкт${n % 10 === 1 && n % 100 !== 11 ? '' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'и' : 'ів'}`;
    go.href = local
      ? `/search/?${new URLSearchParams({ deal: state.r === '1' ? 'rent' : 'sale', ...(state.city && { city: state.city }), ...(state.kind !== 'all' && { kind: state.kind }) })}`
      : `https://dominium.com.ua/search/${state.city ? `?location=${encodeURIComponent(state.city)}` : ''}`;
    if (local) { go.removeAttribute('target'); go.removeAttribute('rel'); }
    go.classList.remove('pulse'); void go.offsetWidth; go.classList.add('pulse');
  };
  node.querySelectorAll('.s-deal button').forEach((b) => b.addEventListener('click', () => {
    node.querySelectorAll('.s-deal button').forEach((o) => o.setAttribute('aria-pressed', o === b));
    state.r = b.dataset.r; update();
  }));
  node.querySelector('[name=city]').addEventListener('change', (e) => { state.city = e.target.value; update(); });
  node.querySelector('[name=kind]').addEventListener('change', (e) => { state.kind = e.target.value; update(); });
  update();
}
