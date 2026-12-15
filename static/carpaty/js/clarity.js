// Microsoft Clarity: heatmaps and session recordings. Mode comes from the cookie choice
// (clarityMode): no choice yet → runs without cookies; «Дозволити аналітику» → full;
// «Лише необхідні» → never loaded, and stopped if it already runs. Form fields are masked
// in the markup (data-clarity-mask).
import { clarityMode } from './consent-state.js';

const id = document.body.dataset.clarity;
let loaded = false;

const signal = (granted) => window.clarity('consentv2', {
  ad_Storage: 'denied',
  analytics_Storage: granted ? 'granted' : 'denied',
});

function apply() {
  const mode = clarityMode();
  if (mode === 'off') {
    if (loaded) signal(false);
    return;
  }
  if (!loaded && id) {
    loaded = true;
    window.clarity = window.clarity || function queue(...args) { (window.clarity.q = window.clarity.q || []).push(args); };
    signal(mode === 'full'); // queued before the tag arrives, so no cookie is ever set without consent
    const tag = document.createElement('script');
    tag.async = true;
    tag.src = `https://www.clarity.ms/tag/${encodeURIComponent(id)}`;
    document.head.append(tag);
    return;
  }
  if (loaded) signal(mode === 'full');
}

apply();
document.addEventListener('dm:consent', apply);
