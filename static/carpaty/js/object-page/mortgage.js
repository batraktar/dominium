// «Скільки це в іпотеку»: monthly payment for a flat or a house for sale, from the down payment,
// the term and the yearly rate the visitor sets. The hryvnia figure uses the same rate the price
// panel shows (o.cur), so the two never disagree. It is an estimate; the bank names the real terms.
import { usd, num } from '../core.js';
import { kindOf } from '../search-page/state.js';

const RATES = [[3, 'єОселя 3%'], [7, 'єОселя 7%']];

export function payment(loan, yearRate, years) {
  const n = years * 12, r = yearRate / 1200;
  if (loan <= 0 || n <= 0) return 0;
  return r ? (loan * r) / (1 - (1 + r) ** -n) : loan / n;
}

export function mountMortgage(after, o) {
  if (!after || o.d === 'Оренда' || !['house', 'flat'].includes(kindOf(o.k)) || !(o.p >= 5000)) return;
  const uahTotal = (o.cur || []).find((c) => c.code === 'UAH')?.value;
  const uah = uahTotal ? uahTotal / o.p : 0;
  const sec = document.createElement('section');
  sec.className = 'o-sec mg';
  sec.id = 'o-mortgage';
  sec.innerHTML = `<h2 class="d">Скільки це в іпотеку</h2>
    <p class="mg-lead">Пересуньте повзунки: покажемо щомісячний платіж і скільки ви віддасте банку понад ціну.</p>
    <div class="mg-grid">
      <div class="mg-in" data-snow="off">
        <label><span>Перший внесок <b data-o="down"></b></span><input type="range" name="down" min="20" max="90" step="5" value="20"></label>
        <label><span>Строк <b data-o="years"></b></span><input type="range" name="years" min="3" max="20" step="1" value="20"></label>
        <div class="mg-rate"><span>Ставка, % річних</span>
          <div class="mg-rate__row">${RATES.map(([v, t]) => `<button type="button" class="chip" data-rate="${v}">${t}</button>`).join('')}
          <input name="rate" type="number" inputmode="decimal" min="0" max="40" step="0.1" value="7" aria-label="Ставка, відсотків річних"></div></div>
      </div>
      <div class="mg-out" aria-live="polite">
        <p class="mg-k">Щомісячний платіж</p>
        <p class="mg-pay d" data-o="pay"></p>
        <p class="mg-alt" data-o="alt"></p>
        <div class="mg-bar" role="img" data-o="bar"><i class="mg-b1"></i><i class="mg-b2"></i><i class="mg-b3"></i></div>
        <ul class="mg-key"><li><i class="mg-b1"></i>Внесок <b data-o="k1"></b></li><li><i class="mg-b2"></i>Кредит <b data-o="k2"></b></li><li><i class="mg-b3"></i>Відсотки <b data-o="k3"></b></li></ul>
        <a class="btn sand mg-cta" href="#o-lead">Запитати про іпотеку</a>
      </div>
    </div>
    <p class="mg-note">Розрахунок орієнтовний. Державна програма «єОселя» дає 3% або 7% річних залежно від категорії позичальника, перший внесок від 20% і строк до 20 років. Чи підходять під неї цей об'єкт і ви, вирішує банк.</p>`;
  after.after(sec);

  const f = (n) => sec.querySelector(`[name=${n}]`);
  const out = (k) => sec.querySelector(`[data-o=${k}]`);
  const money = (v) => (uah ? `${num(v * uah)} ₴` : usd(v));
  const years = (y) => `${y} ${y % 10 === 1 && y % 100 !== 11 ? 'рік' : y % 10 >= 2 && y % 10 <= 4 && (y % 100 < 10 || y % 100 >= 20) ? 'роки' : 'років'}`;
  const paint = () => {
    const d = +f('down').value, y = +f('years').value, rate = Math.min(40, Math.max(0, +f('rate').value || 0));
    const down = (o.p * d) / 100, loan = o.p - down, pay = payment(loan, rate, y), interest = pay * y * 12 - loan;
    out('down').textContent = `${d}% · ${money(down)}`;
    out('years').textContent = years(y);
    out('pay').textContent = money(pay);
    out('alt').textContent = uah ? `≈ ${usd(pay)} на місяць · ${years(y)}, ${rate}% річних` : `${years(y)}, ${rate}% річних`;
    const all = o.p + interest;
    [[1, down], [2, loan], [3, interest]].forEach(([i, v]) => {
      sec.querySelector(`.mg-bar .mg-b${i}`).style.flexGrow = String(Math.max(0, v / all));
      out(`k${i}`).textContent = money(v);
    });
    out('bar').setAttribute('aria-label', `Внесок ${money(down)}, кредит ${money(loan)}, відсотки ${money(interest)}`);
    sec.querySelectorAll('[data-rate]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.rate === rate)));
  };
  sec.addEventListener('input', paint);
  sec.addEventListener('click', (e) => {
    const b = e.target.closest('[data-rate]');
    if (b) { f('rate').value = b.dataset.rate; paint(); }
  });
  paint();
}
