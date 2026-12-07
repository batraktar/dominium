// Entry: counts the page view, the object view and every contact click (phone, messengers,
// socials, mail) for the staff journey report, so a visit from DOM.RIA or OLX can be followed
// up to the call it ended with.
import { track, trackPageView } from './analytics.js';

const CHANNELS = [
  [/^tel:/, 'phone'], [/^mailto:/, 'email'], [/t\.me\//, 'telegram'], [/^viber:|viber\.com/, 'viber'],
  [/wa\.me\/|whatsapp/, 'whatsapp'], [/instagram\.com/, 'instagram'], [/facebook\.com/, 'facebook'], [/tiktok\.com/, 'tiktok'],
];

function channelOf(href) {
  const hit = CHANNELS.find(([re]) => re.test(href || ''));
  return hit ? hit[1] : '';
}

trackPageView();
if (document.body.dataset.objectId) track('property_view');

document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href]');
  if (!a) return;
  const channel = channelOf(a.getAttribute('href'));
  if (channel) track('contact_click', { metadata: { channel } });
}, { capture: true });
