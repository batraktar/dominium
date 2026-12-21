// "Is this a good price?": the object's price per unit of area among comparable objects for sale nearby, as a histogram.
// Кепіч 19.12: always say "cheaper than N%" (the share of neighbours that cost more per unit), a different chart,
// and compare within its own area: the settlement first, then 10 and 20 km around it, the oblast only as a last resort.
import { usd, num } from '../core.js';
import { unitOf } from '../area.js';
import { kindOf } from '../search-page/state.js';

const MIN = 5;
const WORD = { house: 'будинки', flat: 'квартири', land: 'ділянки', biz: "комерційні об'єкти" };
const km = (a, b) => {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

// The closest honest group with at least MIN other objects, and the words that name it.
export function peersOf(o, objects) {
  const g = kindOf(o.k), home = (k) => ['house', 'flat'].includes(kindOf(k));
  const sale = objects.filter((x) => x.id !== o.id && x.d !== 'Оренда' && x.m && x.p > 1000);
  const same = sale.filter((x) => kindOf(x.k) === g);
  const near = (list, r) => (o.lat ? list.filter((x) => x.lat && km(o, x) <= r) : []);
  const word = WORD[g];
  const town = same.filter((x) => x.city === o.city);
  const levels = [
    [town, `${word} у населеному пункті ${o.city}`],
    [near(same, 10), `${word} в радіусі 10 км`],
    [near(same, 20), `${word} в радіусі 20 км`],
    home(o.k) ? [near(sale.filter((x) => home(x.k)), 20), 'будинки й квартири в радіусі 20 км'] : [[], ''],
    [same, `${word}, усе Закарпаття`],
  ];
  const [peers, scope] = levels.find(([l]) => l.length >= MIN) || levels[levels.length - 1];
  return { peers, scope, alone: town.length === 0 && peers !== town };
}

function histogram(vals, me, pos) {
  const n = Math.max(6, Math.min(16, Math.round(Math.sqrt(vals.length) * 2)));
  const bins = Array.from({ length: n }, () => 0);
  vals.forEach((v) => { bins[Math.min(n - 1, Math.floor((pos(v) / 100) * n))] += 1; });
  const top = Math.max(...bins);
  return bins.map((c, i) => {
    const up = ((i + 0.5) / n) * 100 > pos(me) ? ' class="up"' : '';
    return `<i${up} style="height:${c ? Math.max(10, (c / top) * 100) : 0}%"></i>`;
  }).join('');
}

export function mountCompare(node, o, objects) {
  const ppm = (x) => x.p / x.m;
  if (o.d === 'Оренда' || !o.m || o.p < 1000) { node.hidden = true; return; }
  const { peers, scope, alone } = peersOf(o, objects);
  if (peers.length < MIN) { node.hidden = true; return; }
  const me = ppm(o), vals = peers.map(ppm).sort((a, b) => a - b);
  const dearer = vals.filter((v) => v > me).length, share = Math.round((dearer / vals.length) * 100);
  const verdict = dearer ? `дешевше, ніж ${share}% схожих об'єктів` : 'у верхньому ціновому сегменті серед схожих';
  const lo = Math.min(vals[0], me), hi = Math.max(vals[vals.length - 1], me);
  const pos = (v) => (hi === lo ? 50 : ((Math.log(v) - Math.log(lo)) / (Math.log(hi) - Math.log(lo))) * 100);
  const note = alone ? ` У населеному пункті ${o.city} інших таких об'єктів на продаж зараз немає, тому порівняли із сусідніми.` : '';
  node.innerHTML = `<h2 class="d">Чи це хороша ціна?</h2>
    <p class="cmp-lead"><b>${usd(me)} за ${unitOf(o)}</b> — ${verdict}. Порівняли з ${num(vals.length)} об'єктами: ${scope}.${note}</p>
    <div class="cmp2" role="img" aria-label="Ціна за ${unitOf(o)} цього об'єкта серед ${vals.length} схожих: дорожчі ${dearer}">
      <div class="cmp2-bars">${histogram(vals, me, pos)}</div>
      <span class="cmp2-me${pos(me) > 70 ? ' flip' : ''}" style="left:calc(14px + (100% - 28px) * ${(pos(me) / 100).toFixed(4)})"><em>цей об'єкт</em></span>
    </div>
    <div class="cmp-ax"><span>${usd(lo)}</span><span>${usd(hi)}</span></div>
    <p class="cmp2-key"><i></i>дорожчі за цей об'єкт: ${num(dearer)} з ${num(vals.length)}</p>`;
}
