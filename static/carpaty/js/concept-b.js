// Concept B "Карпати 3D": dark; the first screen is the 3D relief with every object.
import { load, num, safeMount, gsapReady, reduced } from './core.js';
import { mountSearch } from './search.js';
import { mountBars } from './bars.js';
import { mountStrip } from './strip.js';
import { mountRealMap } from './realmap/mount.js';
import { mountKinetic, riseHeadline } from './kinetic.js';
import { footHTML } from './foot.js';
import { mountTrust } from './trust.js';
import { addOffices, readOffices } from './realmap/offices.js';

const $ = (id) => document.getElementById(id);
const gsap = gsapReady();
riseHeadline($('b-title'), 0.3);
load('market').then((m) => { $('b-total').textContent = num(m.total); });

safeMount($('b-scene'), async (n) => {
  const { mountRelief } = await import('./relief/mount.js');
  const model = await mountRelief(n, {
    // height taken by the headline; the model is framed below it on desktop
    top: () => (innerWidth > 860 ? $('b-title').parentNode.getBoundingClientRect().bottom - n.getBoundingClientRect().top + 8 : 0),
  });
  if (!gsap || reduced) return;
  // scrolling down lifts the camera towards a view from above
  window.ScrollTrigger?.create({ trigger: '.b-hero', start: 'top top', end: 'bottom top', scrub: 0.6,
    onUpdate: (st) => { if (st.progress > 0.02) model.setTilt(0.72 + st.progress * 0.5); } });
  gsap.to('.b-over', { yPercent: -18, opacity: 0.15, ease: 'none',
    scrollTrigger: { trigger: '.b-hero', start: '20% top', end: 'bottom top', scrub: true } });
});
safeMount($('b-search'), (n) => mountSearch(n, { local: true }));
safeMount($('b-trust'), mountTrust);
safeMount($('b-strip'), (n) => mountStrip(n, { pin: true, curve: true }));
// mount a section only when it is about to scroll into view, so the hero gets the network and CPU first
const near = (node, fn) => {
  if (!node) return;
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); safeMount(node, fn); } }, { rootMargin: '900px 0px' });
  io.observe(node);
};
near($('b-bars'), mountBars);
near($('b-map'), async (n) => {
  const objects = await load('objects');
  const api = await mountRealMap(n, { objects, relief: innerWidth > 700, coop: true });
  addOffices(api.map, readOffices());
  // deal filter above the map; the counts are the same as in the search, also for the few objects without a map point
  const bar = $('b-map-f');
  const count = (d) => objects.filter((o) => !d || o.d === d).length;
  bar.innerHTML = [['', 'Усі'], ['Продаж', 'Продаж'], ['Оренда', 'Оренда']]
    .map(([d, t], i) => `<button class="chip" type="button" data-d="${d}" aria-pressed="${!i}">${t} · ${count(d)}</button>`).join('');
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-d]');
    if (!b) return;
    bar.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
    api.setObjects(objects.filter((o) => !b.dataset.d || o.d === b.dataset.d), false);
  });
});
safeMount($('b-kin'), (n) => mountKinetic(n, { links: true }));
$('b-foot').innerHTML = footHTML('Знайдемо вашу точку на мапі');
