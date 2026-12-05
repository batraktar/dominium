// Page views for the staff journey analytics, the same keys and endpoint as the React app
// (frontend-react/src/shared/analytics/journey.js), so visits keep counting across both designs.
const K = { session: 'dominium_journey_session', visitor: 'dominium_journey_visitor', last: 'dominium_journey_last_activity',
  tab: 'dominium_journey_tab', attr: 'dominium_journey_attribution' };
const VISIT_MS = 30 * 60 * 1000;
const rid = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;

function context() {
  const ls = localStorage, ss = sessionStorage, now = Date.now();
  let visitor = ls.getItem(K.visitor);
  if (!visitor) { visitor = rid(); ls.setItem(K.visitor, visitor); }
  const last = Number(ls.getItem(K.last) || 0);
  let visit = ls.getItem(K.session);
  if (!visit || (last > 0 && now - last > VISIT_MS)) { visit = rid(); ls.setItem(K.session, visit); ls.setItem(K.attr, ''); }
  ls.setItem(K.last, String(now));
  let tab = ss.getItem(K.tab);
  if (!tab) { tab = rid(); ss.setItem(K.tab, tab); }
  let attribution = null;
  try { attribution = JSON.parse(ls.getItem(K.attr) || 'null'); } catch { attribution = null; }
  if (!attribution) {
    const q = new URLSearchParams(location.search);
    attribution = { referrer_host: document.referrer || '' };
    for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) attribution[k] = q.get(k) || '';
    ls.setItem(K.attr, JSON.stringify(attribution));
  }
  return { visitor, visit, tab, attribution };
}

export function trackPageView() {
  try {
    const c = context();
    const token = document.getElementById('django-csrf-token')?.value || '';
    const body = { event_id: rid(), session_id: c.visit, visitor_id: c.visitor, tab_id: c.tab, event_type: 'page_view',
      path: location.pathname, target_path: '', property_id: +document.body.dataset.objectId || null, article_slug: '',
      metadata: { design: 'carpaty' }, attribution: c.attribution };
    fetch('/api/journey/events/', { method: 'POST', credentials: 'same-origin', keepalive: true,
      headers: { 'Content-Type': 'application/json', 'X-CSRFToken': token }, body: JSON.stringify(body) }).catch(() => {});
  } catch { /* storage blocked: analytics is optional */ }
}
