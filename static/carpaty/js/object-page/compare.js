// "Is this a good price?": the object's price per m² among every comparable object for sale
// in the same settlement (same type group), as a dot strip. The median is not shown (owner 06.12):
// the verdict says what share of similar objects cost more or less per m².
import { usd, num } from '../core.js';
import { unitOf } from '../area.js';
import { kindOf } from '../search-page/state.js';

export function mountCompare(node, o, objects) {
  const ppm = (x) => x.p / x.m;
  if (o.d === 'Оренда' || !o.m || o.p < 1000) { node.hidden = true; return; }
  const sale = objects.filter((x) => x.d !== 'Оренда' && x.m && x.p > 1000);
  const g = kindOf(o.k), home = (k) => ['house', 'flat'].includes(kindOf(k));
  const word = o.k ? o.k.toLowerCase() : "об'єкти";
  // closest honest group with at least 5 objects: same type in the town, all housing in the town, same type in the oblast
  const levels = [
    [sale.filter((x) => x.city === o.city && kindOf(x.k) === g), `${word}, ${o.city}`],
    home(o.k) ? [sale.filter((x) => x.city === o.city && home(x.k)), `будинки й квартири, ${o.city}`] : [[], ''],
    [sale.filter((x) => kindOf(x.k) === g), `${word}, усе Закарпаття`],
  ];
  const [peers, scope] = levels.find(([l]) => l.length >= 5) || levels[2];
  const vals = peers.map(ppm).sort((a, b) => a - b);
  if (vals.length < 5) { node.hidden = true; return; }
  const med = vals[Math.floor(vals.length / 2)];
  const lo = vals[Math.floor(vals.length * 0.03)], hi = vals[Math.ceil(vals.length * 0.97) - 1];
  const pos = (v) => Math.min(100, Math.max(0, ((Math.log(v) - Math.log(lo)) / (Math.log(hi) - Math.log(lo))) * 100));
  const me = ppm(o), diff = Math.round(((me - med) / med) * 100);
  const dearer = Math.round((vals.filter((v) => v > me).length / vals.length) * 100);
  const verdict = Math.abs(diff) < 5 ? 'ціна типова для схожих об\'єктів'
    : diff < 0 ? `дешевше, ніж ${dearer}% схожих об'єктів` : `дорожче, ніж ${100 - dearer}% схожих об'єктів`;
  node.innerHTML = `<h2 class="d">Чи це хороша ціна?</h2>
    <p class="cmp-lead"><b>${usd(me)} за ${unitOf(o)}</b> — ${verdict}. Порівняли з ${num(vals.length)} об'єктами: ${scope}.</p>
    <div class="cmp" role="img" aria-label="Ціна за ${unitOf(o)} цього об'єкта серед ${vals.length} схожих">
      ${vals.map((v, i) => `<i style="left:${pos(v)}%;top:${30 + ((i * 37) % 41)}%"></i>`).join('')}
      <span class="cmp-me ${diff < 0 ? 'good' : ''}" style="left:${pos(me)}%"><em>цей об'єкт</em></span>
    </div>
    <div class="cmp-ax"><span>${usd(lo)}</span><span>${usd(hi)}</span></div>`;
}
