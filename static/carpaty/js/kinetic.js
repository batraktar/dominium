// Idea 9: settlement names with real counts run in two rows; scroll speed nudges them a little.
// Between the names: the owner's own SVG/PNG icons from the admin (market.marquee), in turn,
// or the ✦ star when none are uploaded. Speed (seconds per pass) also comes from the admin.
import { load, reduced, gsapReady } from './core.js';
import { searchUrl as routeSearch, objUrl, asset } from './routes.js';

export async function mountKinetic(node, { links = false } = {}) {
  const { cities, marquee = {} } = await load('market');
  const icons = (marquee.icons || []).filter((u) => typeof u === 'string' && u.startsWith('/'));
  const sep = (n) => (icons.length
    ? `<i class="kin-ic"><img src="${icons[n % icons.length]}" alt="" width="64" height="64" loading="lazy" decoding="async"></i>`
    : '<i>✦</i>');
  const word = (c) => (links
    ? `<a href="${routeSearch({ city: c.name })}">${c.name}<sup>${c.n}</sup></a>`
    : `<span>${c.name}<sup>${c.n}</sup></span>`);
  const line = cities.map((c, n) => word(c) + sep(n)).join('');
  node.classList.add('kin');
  node.innerHTML = `<div class="kin-row"><div class="kin-in">${line}${line}</div></div>
    <div class="kin-row rev"><div class="kin-in">${line}${line}</div></div>`;
  const gsap = gsapReady();
  if (!gsap || reduced) return;
  const rows = [...node.querySelectorAll('.kin-in')].map((row, i) => {
    const dir = i ? 1 : -1;
    const tween = gsap.fromTo(row, { xPercent: dir < 0 ? 0 : -50 }, { xPercent: dir < 0 ? -50 : 0, duration: marquee.speed || 90, ease: 'none', repeat: -1 });
    return tween;
  });
  const { ScrollTrigger } = window;
  ScrollTrigger.create({
    trigger: node, start: 'top bottom', end: 'bottom top',
    onUpdate: (self) => {
      const boost = 1 + Math.min(Math.abs(self.getVelocity()) / 1500, 1.5);
      rows.forEach((t) => gsap.to(t, { timeScale: boost, duration: 0.2, overwrite: true }));
      gsap.to(rows, { timeScale: 1, duration: 1.2, delay: 0.2, overwrite: false });
    },
  });
}

// Headline that rises word by word (SplitText). Leaves text intact without GSAP.
export async function riseHeadline(node, delay = 0.1) {
  const gsap = gsapReady();
  if (!gsap || reduced || !window.SplitText || !node) return;
  await document.fonts.ready; // lines must be measured with the real display font
  const split = new window.SplitText(node, { type: 'words,lines', linesClass: 'ln-mask' });
  gsap.from(split.words, { yPercent: 110, opacity: 0, duration: 1, ease: 'expo.out', stagger: 0.06, delay });
}
