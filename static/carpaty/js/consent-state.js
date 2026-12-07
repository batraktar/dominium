// The visitor's cookie choice: "all" (analytics allowed) or "necessary". Stored as the first-party
// cookie dm_consent for 180 days; no choice yet means analytics stays in the anonymous mode.
const NAME = 'dm_consent';
const DAYS = 180;

export function consentValue() {
  const m = document.cookie.match(/(?:^|;\s*)dm_consent=(all|necessary)/);
  return m ? m[1] : '';
}

export const analyticsAllowed = () => consentValue() === 'all';

export function saveConsent(value) {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${NAME}=${value}; Max-Age=${DAYS * 86400}; Path=/; SameSite=Lax${secure}`;
  if (value !== 'all') {
    // Withdrawing consent also forgets the long-lived visitor id.
    ['dominium_journey_visitor', 'dominium_journey_session', 'dominium_journey_last_activity', 'dominium_journey_attribution']
      .forEach((k) => { try { localStorage.removeItem(k); } catch { /* storage blocked */ } });
  }
  document.dispatchEvent(new CustomEvent('dm:consent', { detail: value }));
}
