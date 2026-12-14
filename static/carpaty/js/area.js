// Area with its real unit: the CRM keeps land in sotkas (1 sotka = 100 m²), everything else in m².
import { num, usd } from './core.js';

export const isLand = (o) => (o.k || '').startsWith('Земля');
export const areaText = (o) => {
  if (!o.m) return '';
  if (!isLand(o)) return `${num(o.m)} м²`;
  return o.m >= 100 ? `${(o.m / 100).toLocaleString('uk-UA', { maximumFractionDigits: 2 })} га` : `${num(o.m)} сот.`;
};
export const unitOf = (o) => (isLand(o) ? 'сотку' : 'м²');
// price of one unit, e.g. «1 200 $/м²» or «2 500 $/сот.»; empty for rent and objects without a price
export const unitPrice = (o) => (o.d !== 'Оренда' && o.m && o.p > 1000 ? `${usd(o.p / o.m)}/${isLand(o) ? 'сот.' : 'м²'}` : '');
export const pricePerM2 = (o) => (o.m ? o.p / (isLand(o) ? o.m * 100 : o.m) : Infinity);
