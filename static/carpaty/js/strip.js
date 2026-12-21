// New listings as a curved 3D gallery (after React Bits CircularGallery): cards ride along an arc and
// turn away from the centre as they pass; the card under the pointer tilts and catches a glare
// (after TiltedCard and GlareHover). Wide screens: pinned and driven by vertical scroll.
// Phones and reduced motion: a swipe strip with snap points; the arc follows the swipe.
import { load, usd, reduced, gsapReady, cardHTML } from './core.js';
import { areaText } from './area.js';
import { searchUrl as routeSearch, objUrl, asset } from './routes.js';
import { heart } from './favorites.js';

const card = (x) => `<div class="arc"><a class="card tilt" href="${objUrl(x)}">
  <div class="ph"><img src="${x.th || x.img}" alt="${x.t}" loading="lazy" decoding="async"></div>
  <span class="tag">${x.k} · ${x.city}</span><i class="glare"></i>
  <div class="bd"><div class="pr">${usd(x.p)}</div>
  <div class="meta">${[areaText(x), x.rm && `${x.rm} кімн.`, x.a].filter(Boolean).join(' · ')}</div></div></a>${x.id ? heart(x.id) : ''}</div>`;

function bend(node, arcs) {
  const vw = innerWidth, mid = vw / 2;
  for (const a of arcs) {
    const r = a.getBoundingClientRect();
    const rel = Math.max(-4, Math.min(4, (r.left + r.width / 2 - mid) / (r.width * 1.9)));
    const k = Math.abs(rel);
    a.style.transform = `translateZ(${-k * 70}px) translateY(${k * k * 10}px) rotateY(${-rel * 16}deg)`;
    a.style.setProperty('--shade', Math.min(0.55, k * 0.16).toFixed(3));
  }
}

function tilt(el) {
  el.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    el.style.setProperty('--rx', `${(0.5 - y) * 14}deg`);
    el.style.setProperty('--ry', `${(x - 0.5) * 16}deg`);
    el.style.setProperty('--gx', `${x * 100}%`);
    el.style.setProperty('--gy', `${y * 100}%`);
    el.classList.add('hot');
  });
  el.addEventListener('pointerleave', () => { el.classList.remove('hot'); el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); });
}

export async function mountStrip(node, { pin = false, limit = 12, curve = false } = {}) {
  const items = (await load('listings')).slice(0, limit);
  node.classList.add('strip');
  if (!curve) return flat(node, items, pin);
  node.classList.add('strip3d');
  node.innerHTML = `<div class="strip-track">${items.map(card).join('')}</div>`;
  const track = node.firstElementChild, arcs = [...track.children];
  track.querySelectorAll('.tilt').forEach(tilt);
  const gsap = gsapReady();
  if (!reduced) {
    let on = false;
    const loop = () => { if (!on) return; bend(node, arcs); requestAnimationFrame(loop); };
    new IntersectionObserver(([e]) => { on = e.isIntersecting; if (on) loop(); }).observe(node);
  }
  if (!pin || !gsap || reduced || innerWidth < 900) { node.classList.add('swipe'); return; }
  // start and end with the first and last card in the centre of the arc
  const pad = () => innerWidth / 2 - arcs[0].offsetWidth / 2 - node.getBoundingClientRect().left;
  track.style.paddingLeft = `${pad()}px`;
  track.style.paddingRight = `${pad()}px`;
  const dist = () => track.scrollWidth - node.clientWidth;
  // the whole section (heading and cards) stays on screen while the cards ride by
  const sec = node.closest('section') || node;
  gsap.to(track, {
    x: () => -dist(), ease: 'none',
    scrollTrigger: { trigger: sec, start: 'top top', end: () => `+=${dist()}`, pin: sec, scrub: 0.6, invalidateOnRefresh: true },
  });
}

// the plain strip of the other concepts
function flat(node, items, pin) {
  node.innerHTML = `<div class="strip-track">${items.map(cardHTML).join('')}</div>`;
  const track = node.firstElementChild, gsap = gsapReady();
  if (!pin || !gsap || reduced || innerWidth < 900) { node.classList.add('swipe'); return; }
  const dist = () => track.scrollWidth - node.clientWidth;
  gsap.to(track, { x: () => -dist(), ease: 'none',
    scrollTrigger: { trigger: node, start: 'center center', end: () => `+=${dist()}`, pin: true, scrub: 0.6, invalidateOnRefresh: true } });
}
