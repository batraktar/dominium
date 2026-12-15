// Card of one town: how many objects, median price per m², price range and a small histogram.
import { usd, num } from '../core.js';
import { cityStats } from './data.js';
import { searchUrl as routeSearch, objUrl, asset } from '../routes.js';

const BINS = ['до 50', '50–100', '100–200', '200–400', '400+'];
const plural = (n) => (n % 10 === 1 && n % 100 !== 11 ? "об'єкт" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? "об'єкти" : "об'єктів");

export function createCard(host, points, onClose) {
  const box = document.createElement('aside');
  box.className = 'r-card';
  box.setAttribute('aria-live', 'polite');
  box.hidden = true;
  host.append(box);
  const close = () => { box.classList.remove('on'); setTimeout(() => { box.hidden = true; }, 260); onClose(); };
  box.addEventListener('click', (e) => { if (e.target.closest('.r-x')) close(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !box.hidden) close(); });

  const open = (city) => {
    const st = cityStats(points, city.name);
    const top = Math.max(1, ...st.hist);
    const bars = st.hist.map((v, i) => `<li style="--h:${Math.max(v ? 8 : 2, (v / top) * 100)}%"><i></i><b>${v || ''}</b><span>${BINS[i]}</span></li>`).join('');
    const url = routeSearch({ city: city.name });
    box.innerHTML = `<button class="r-x" type="button" aria-label="Закрити">×</button>
      <p class="r-eyebrow">${num(city.n)} ${plural(city.n)}</p>
      <h3>${city.name}</h3>
      <dl class="r-facts">
        ${city.ppm ? `<div><dt>${city.ppm_hand ? "Ціна м²" : "Медіана м²"}</dt><dd>${usd(city.ppm)}</dd></div>` : ''}
        ${st.med ? `<div><dt>Типова ціна</dt><dd>${usd(st.med)}</dd></div>` : ''}
        ${st.sale > 1 ? `<div class="wide"><dt>Від — до</dt><dd>${usd(st.min)} — ${usd(st.max)}</dd></div>` : ''}
      </dl>
      ${st.sale > 2 ? `<p class="r-sub">Скільки об'єктів у продажу за ціною, тис. $</p><ol class="r-hist">${bars}</ol>` : ''}
      <a class="r-go" href="${url}">Усі об'єкти: ${city.name} →</a>`;
    box.hidden = false;
    window.clarity?.('event', 'map_city_open'); // the 3D map is a canvas: Clarity sees taps only as events
    requestAnimationFrame(() => box.classList.add('on'));
  };
  return { open, close, get isOpen() { return !box.hidden; } };
}
