// The evening scene: the sun travels along a real arc and sinks behind the ridges, the sky and the
// mountains change colour, windows and the porch lamp light up, stars and the moon come out.
// It plays once when it comes into view; the slider takes over at any moment. The scene follows
// the slider with an eased lag, so dragging feels like time passing, not jumping.
import { reduced } from '../core.js';
import { sceneSVG } from './scene.js';
import { colours, moment, smooth } from './palette.js';

const rad = (d) => (d * Math.PI) / 180;
const PLAY_MS = 12000, FROM = 0.04, TO = 0.94;

export function mountEvening(node) {
  node.classList.add('dn');
  node.innerHTML = `<div class="dn-stage">${sceneSVG()}<output class="dn-time" aria-live="off"><b></b><span></span></output></div>
    <div class="dn-bar"><button class="dn-play" type="button" aria-label="Програти день від полудня до ночі"><i></i></button>
    <label class="dn-range"><span>День</span><input type="range" min="0" max="1000" value="40" aria-label="Час доби"><span>Ніч</span></label></div>`;
  const svg = node.querySelector('svg'), input = node.querySelector('input'), play = node.querySelector('.dn-play');
  const clock = node.querySelector('.dn-time b'), phase = node.querySelector('.dn-time span');
  const paint = [...svg.querySelectorAll('[data-c]')];
  const sky = svg.querySelectorAll('#dnSky stop'), glow = svg.querySelectorAll('#dnGlow stop'), mist = svg.querySelectorAll('#dnMist stop');
  const sun = svg.querySelector('.dn-sun'), disc = svg.querySelector('.dn-disc'), halo = svg.querySelector('.dn-halo');
  const moon = svg.querySelector('.dn-moon'), layers = [...svg.querySelectorAll('.dn-l')];

  const draw = (t) => {
    const c = colours(t);
    for (const el of paint) el.setAttribute('fill', c[el.dataset.c]);
    ['skyTop', 'skyMid', 'skyBot'].forEach((k, i) => sky[i].setAttribute('stop-color', c[k]));
    glow.forEach((s) => s.setAttribute('stop-color', c.sun));
    mist.forEach((s) => s.setAttribute('stop-color', c.mist));
    // the sun on an elliptic arc: high in the afternoon, low and large at sunset, then behind the ridge
    const a = rad(80 - t * 65), low = smooth(0.3, 0.6, t);
    sun.setAttribute('transform', `translate(${440 + 470 * Math.cos(a)} ${560 - 440 * Math.sin(a)})`);
    disc.setAttribute('r', 34 + 9 * low);
    disc.setAttribute('fill', c.sun);
    halo.setAttribute('r', 150 + 140 * low);
    halo.style.opacity = (0.7 + 0.3 * low) * (1 - smooth(0.68, 0.86, t));
    // the moon rises from the left after sunset
    const b = rad(168 - smooth(0.55, 1, t) * 50);
    moon.setAttribute('transform', `translate(${560 + 470 * Math.cos(b)} ${600 - 480 * Math.sin(b)})`);
    svg.style.setProperty('--L', smooth(0.5, 0.74, t).toFixed(3));
    svg.style.setProperty('--N', smooth(0.66, 0.92, t).toFixed(3));
    const m = moment(t);
    clock.textContent = m.clock;
    phase.textContent = m.name;
  };

  // eased follow: the scene chases the target time, which the slider or the autoplay set
  let cur = FROM, target = FROM, auto = null, px = 0, py = 0, lx = 0, ly = 0, raf = 0;
  const loop = (now) => {
    raf = 0;
    if (auto) {
      const k = Math.min(1, (now - auto) / PLAY_MS);
      target = FROM + (TO - FROM) * (0.5 - Math.cos(Math.PI * k) / 2);
      input.value = Math.round(target * 1000);
      if (k >= 1) { auto = null; node.classList.remove('playing'); }
    }
    cur += (target - cur) * (reduced ? 1 : 0.08);
    lx += (px - lx) * 0.08; ly += (py - ly) * 0.08;
    draw(cur);
    layers.forEach((g) => { const p = +g.dataset.p; g.setAttribute('transform', `translate(${(lx * p).toFixed(2)} ${(ly * p * 0.4).toFixed(2)})`); });
    if (auto || Math.abs(target - cur) > 0.0005 || Math.abs(px - lx) > 0.002 || Math.abs(py - ly) > 0.002) raf = requestAnimationFrame(loop);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
  const start = () => { if (reduced) return; cur = target = FROM; auto = performance.now(); node.classList.add('playing'); kick(); };

  input.addEventListener('input', () => { auto = null; node.classList.remove('playing'); target = input.value / 1000; kick(); });
  play.addEventListener('click', () => { if (auto) { auto = null; node.classList.remove('playing'); } else start(); });
  svg.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || reduced) return;
    const r = svg.getBoundingClientRect();
    px = ((e.clientX - r.left) / r.width - 0.5) * -1; py = ((e.clientY - r.top) / r.height - 0.5) * -1; kick();
  });
  svg.addEventListener('pointerleave', () => { px = py = 0; kick(); });

  draw(cur);
  new IntersectionObserver(([e], io) => { if (e.isIntersecting) { io.disconnect(); start(); } }, { threshold: 0.45 }).observe(node);
}
