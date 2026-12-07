// Agency offices on the real map: a raised «D» pin per office with a card and route buttons.
const APPLE = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.2 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8 0 0-2.5-1-2.5-3.9zM14 5.5c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.1-.6 2.8-1.4z"/></svg>';
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function card(o) {
  const r = o.routes;
  const a = (href, cls, ico, name) => `<a href="${esc(href)}" target="_blank" rel="noopener"><span class="ri ${cls}" aria-hidden="true">${ico}</span>${name}</a>`;
  return `<div class="rm-office-card"><p class="k">Офіс DOMINIUM</p><h4>${esc(o.city)}</h4><p>${esc(o.street)}<br>${esc(o.room)}</p>`
    + `<nav class="routes" aria-label="Маршрут">${a(r.google, 'ri-g', 'G', 'Google')}${a(r.waze, 'ri-w', 'W', 'Waze')}${a(r.apple, 'ri-a', APPLE, 'Apple')}</nav></div>`;
}

export function readOffices() {
  try { return JSON.parse(document.getElementById('offices-data')?.textContent || '[]'); } catch { return []; }
}

export function addOffices(map, offices) {
  const ml = window.maplibregl;
  if (!ml || !offices.length) return [];
  return offices.map((o) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'rm-office';
    el.setAttribute('aria-label', `Офіс DOMINIUM, ${o.city}`);
    el.innerHTML = '<b>D</b><span>Офіс</span>';
    const popup = new ml.Popup({ offset: 30, maxWidth: '300px', className: 'rm-popup' }).setHTML(card(o));
    return new ml.Marker({ element: el, anchor: 'bottom' }).setLngLat([o.lng, o.lat]).setPopup(popup).addTo(map);
  });
}
