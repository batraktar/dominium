// Cookie card: shown until the visitor picks «Лише необхідні» or «Дозволити аналітику»;
// «Налаштування кукі» in the legal bar opens it again to change the choice.
import { CONSENT_VERSION, consentValue, consentVersion, saveConsent } from './consent-state.js';

const card = document.getElementById('cookie-card');

function open() {
  if (!card) return;
  card.hidden = false;
  requestAnimationFrame(() => card.classList.add('on'));
}

function close() {
  card.classList.remove('on');
  setTimeout(() => { card.hidden = true; }, 250);
}

if (card) {
  card.querySelectorAll('[data-consent]').forEach((b) => b.addEventListener('click', () => {
    saveConsent(b.dataset.consent);
    close();
  }));
  // asked again when analytics was allowed under an older text
  if (!consentValue() || (consentValue() === 'all' && consentVersion() < CONSENT_VERSION)) open();
}
document.querySelectorAll('[data-cookie-settings]').forEach((b) => b.addEventListener('click', open));
