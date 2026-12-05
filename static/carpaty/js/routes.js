// Addresses on the live site: pages are Django routes, data comes from /site-data/,
// static files (terrain, logo) from the static folder that the page names in <html data-static>.
export const STATIC = document.documentElement.dataset.static || '/static/carpaty/';
export const HOME = '/';
const STATIC_DATA = new Set(['relief', 'relief-far']);
export const dataUrl = (name) => (STATIC_DATA.has(name) ? `${STATIC}data/${name}.json` : `/site-data/${name}.json`);
export const asset = (path) => `${STATIC}${path}`;
// settlements with their own page (/search/city/<slug>/), named by the server
const LANDINGS = (() => {
  try { return JSON.parse(document.getElementById('carpaty-landings')?.textContent || '{}') || {}; } catch { return {}; }
})();
export const searchUrl = (params = {}) => {
  const { city, ...rest } = params;
  const own = city && LANDINGS[city];
  const q = new URLSearchParams(Object.entries(own ? rest : params).filter(([, v]) => v));
  return `${own || '/search/'}${q.size ? `?${q}` : ''}`;
};
export const objUrl = (o) => o.u || `/property/${o.s}/`;
