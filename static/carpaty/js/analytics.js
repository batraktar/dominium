// Visit analytics for the staff journey report, the same keys and endpoint as the React app
// (frontend-react/src/shared/analytics/journey.js), so visits keep counting across both designs.
// Without analytics consent (see consent.js and /cookies/) the visit is still counted with its
// source, but the ids live only in this tab and the server keeps no IP or browser string.
import { analyticsAllowed } from './consent-state.js';

const K = { session: 'dominium_journey_session', visitor: 'dominium_journey_visitor', last: 'dominium_journey_last_activity',
  tab: 'dominium_journey_tab', attr: 'dominium_journey_attribution' };
const VISIT_MS = 30 * 60 * 1000;
const UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
const rid = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;

function context() {
  const full = analyticsAllowed();
  const store = full ? localStorage : sessionStorage, ss = sessionStorage, now = Date.now();
  let visitor = full ? store.getItem(K.visitor) : '';
  if (full && !visitor) { visitor = rid(); store.setItem(K.visitor, visitor); }
  const last = Number(store.getItem(K.last) || 0);
  let visit = store.getItem(K.session);
  if (!visit || (last > 0 && now - last > VISIT_MS)) { visit = rid(); store.setItem(K.session, visit); store.setItem(K.attr, ''); }
  store.setItem(K.last, String(now));
  let tab = ss.getItem(K.tab);
  if (!tab) { tab = rid(); ss.setItem(K.tab, tab); }
  let attribution = null;
  try { attribution = JSON.parse(store.getItem(K.attr) || 'null'); } catch { attribution = null; }
  const q = new URLSearchParams(location.search);
  // A new campaign link starts a fresh attribution even inside the same visit.
  if (!attribution || (q.get('utm_source') && q.get('utm_source') !== attribution.utm_source)) {
    attribution = { referrer_host: document.referrer || '' };
    for (const k of UTM) attribution[k] = q.get(k) || '';
    store.setItem(K.attr, JSON.stringify(attribution));
  }
  return { full, visitor: visitor || visit, visit, tab, attribution };
}

export function track(eventType, extra = {}) {
  try {
    const c = context();
    const token = document.getElementById('django-csrf-token')?.value || '';
    const body = { event_id: rid(), session_id: c.visit, visitor_id: c.visitor, tab_id: c.tab, event_type: eventType,
      path: location.pathname, target_path: extra.target || '', property_id: +document.body.dataset.objectId || null,
      article_slug: '', metadata: { design: 'carpaty', ...(extra.metadata || {}) }, attribution: c.attribution,
      anonymous: !c.full };
    fetch('/api/journey/events/', { method: 'POST', credentials: 'same-origin', keepalive: true,
      headers: { 'Content-Type': 'application/json', 'X-CSRFToken': token }, body: JSON.stringify(body) }).catch(() => {});
  } catch { /* storage blocked: analytics is optional */ }
}

export const trackPageView = () => track('page_view');

// Id of the current visit, so a request form can tell the manager where the person came from.
export function visitId() {
  try { return context().visit; } catch { return ''; }
}
