// Search state: read from and written to the URL, so a search can be shared and the back button works.
import { pricePerM2 } from '../area.js';

export const KINDS = [['', 'Будь-що'], ['house', 'Будинок'], ['flat', 'Квартира'], ['land', 'Земля'], ['biz', 'Комерція']];
export const kindOf = (k) => (k === 'Будинок' ? 'house' : k === 'Квартира' ? 'flat' : (k || '').startsWith('Земля') ? 'land' : 'biz');
export const SORTS = [['new', 'Спершу нові'], ['cheap', 'Спершу дешевші'], ['dear', 'Спершу дорожчі'], ['ppm', 'Найдешевший м²']];

export function readState() {
  const q = new URLSearchParams(location.search);
  const kind = q.get('kind') || '';
  return {
    deal: q.get('deal') === 'rent' ? 'rent' : 'sale', city: q.get('city') || document.body.dataset.city || '', kind,
    pmin: +q.get('pmin') || 0, pmax: +q.get('pmax') || 0, rooms: kind === 'land' ? 0 : +q.get('rooms') || 0, sort: q.get('sort') || 'new',
  };
}

export function writeState(s) {
  const q = new URLSearchParams();
  if (s.deal === 'rent') q.set('deal', 'rent');
  // a city page (/search/city/<slug>/) already names its city; another city moves to /search/
  const landing = document.body.dataset.city || '';
  for (const k of ['city', 'kind', 'pmin', 'pmax', 'rooms']) if (s[k] && !(k === 'city' && s[k] === landing)) q.set(k, s[k]);
  if (s.sort !== 'new') q.set('sort', s.sort);
  const path = landing && s.city !== landing ? '/search/' : location.pathname;
  history.replaceState(null, '', `${path}${q.size ? `?${q}` : ''}`);
}

// everything except the price range: the price histogram is drawn from this set
export const baseMatch = (s) => (o) => (s.deal === 'rent' ? o.d === 'Оренда' : o.d !== 'Оренда')
  && (!s.city || o.city === s.city) && (!s.kind || kindOf(o.k) === s.kind) && (!s.rooms || (o.rm || 0) >= s.rooms);

export function apply(objects, s) {
  const base = objects.filter(baseMatch(s));
  const list = base.filter((o) => (!s.pmin || o.p >= s.pmin) && (!s.pmax || o.p <= s.pmax));
  const by = { new: (a, b) => (b.c > a.c ? 1 : -1), cheap: (a, b) => a.p - b.p, dear: (a, b) => b.p - a.p, ppm: (a, b) => pricePerM2(a) - pricePerM2(b) };
  list.sort(by[s.sort] || by.new);
  return { base, list };
}
