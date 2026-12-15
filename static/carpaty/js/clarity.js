// Microsoft Clarity: heatmaps and session recordings. Loads only after «Дозволити аналітику»
// given with the current consent text (CONSENT_VERSION), and stops and forgets its cookies
// when the visitor withdraws it. Form fields are masked in the markup (data-clarity-mask).
import { clarityAllowed } from './consent-state.js';

const id = document.body.dataset.clarity;
let loaded = false;

function load() {
  if (loaded || !id) return;
  loaded = true;
  window.clarity = window.clarity || function queue(...args) { (window.clarity.q = window.clarity.q || []).push(args); };
  const tag = document.createElement('script');
  tag.async = true;
  tag.src = `https://www.clarity.ms/tag/${encodeURIComponent(id)}`;
  document.head.append(tag);
  window.clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' });
}

if (clarityAllowed()) load();
document.addEventListener('dm:consent', () => {
  if (clarityAllowed()) load();
  else if (loaded) window.clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'denied' });
});
