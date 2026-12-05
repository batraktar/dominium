// Idea 4: "What does $60 000 buy?" — the floor slab grows or shrinks by real median $/m² per city.
import { load, num, usd, reduced, gsapReady } from './core.js';

const ISO = (x, y, z) => [(x - y) * 0.866, (x + y) * 0.5 - z];

function slab(side, h = 14) {
  const p = (x, y, z) => ISO(x, y, z).map((v) => v.toFixed(1)).join(',');
  const s = side;
  const top = `${p(0, 0, h)} ${p(s, 0, h)} ${p(s, s, h)} ${p(0, s, h)}`;
  const left = `${p(0, s, h)} ${p(s, s, h)} ${p(s, s, 0)} ${p(0, s, 0)}`;
  const right = `${p(s, 0, h)} ${p(s, s, h)} ${p(s, s, 0)} ${p(s, 0, 0)}`;
  let grid = '';
  for (let i = 10; i < s; i += 10) grid += `M${p(i, 0, h)}L${p(i, s, h)}M${p(0, i, h)}L${p(s, i, h)}`;
  return `<polygon class="s-top" points="${top}"/><polygon class="s-l" points="${left}"/><polygon class="s-r" points="${right}"/><path class="s-grid" d="${grid}"/>`;
}

export async function mountBudget(node) {
  const { cities, date } = await load('market');
  const rows = cities.filter((c) => c.ppm);
  node.classList.add('budget');
  node.innerHTML = `
    <div class="b-ctl">
      <label class="b-sum"><span class="eyebrow">Бюджет</span><output>60 000 $</output>
        <input type="range" min="30000" max="200000" step="5000" value="60000" aria-label="Бюджет у доларах"></label>
      <div class="chips" role="group" aria-label="Місто">${rows.map((c, i) =>
        `<button class="chip" aria-pressed="${i === 0}" data-i="${i}">${c.name}</button>`).join('')}</div>
    </div>
    <div class="b-stage"><svg viewBox="-235 -30 470 300" aria-hidden="true"><g class="b-slab"></g></svg>
      <div class="b-read"><span class="d b-m2">—</span><span class="b-txt"></span></div></div>
    <p class="note">Медіана ціни за м² будинків і квартир у продажі на сайті DOMINIUM, ${date.split('-').reverse().join('.')}. Скільки об'єктів у вибірці — під цифрою.</p>`;
  const g = node.querySelector('.b-slab');
  const out = node.querySelector('output');
  const input = node.querySelector('input');
  const m2El = node.querySelector('.b-m2');
  const txt = node.querySelector('.b-txt');
  let city = rows[0];
  const shown = { m2: 0 };
  const gsap = gsapReady();

  const paint = (m2) => {
    const side = Math.sqrt(m2) * 10;
    g.setAttribute('transform', `translate(0 ${120 - side * 0.5})`);
    g.innerHTML = slab(side);
    m2El.textContent = `${num(m2)} м²`;
  };
  const update = () => {
    const budget = +input.value;
    out.textContent = usd(budget);
    const target = budget / city.ppm;
    txt.textContent = `у місті ${city.name} · ${num(city.ppm)} $/м² · ${city.ppm_n} об'єктів`;
    if (!gsap || reduced) { shown.m2 = target; paint(target); return; }
    gsap.to(shown, { m2: target, duration: 0.7, ease: 'power3.out', onUpdate: () => paint(shown.m2) });
  };
  input.addEventListener('input', update);
  node.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => {
    node.querySelectorAll('.chip').forEach((o) => o.setAttribute('aria-pressed', o === b));
    city = rows[+b.dataset.i];
    update();
  }));
  update();
}
