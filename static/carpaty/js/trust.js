// Trust band: bars grow and the base counter counts up once it scrolls in; cards tilt to the pointer.
import { num, reduced } from './core.js';

function countUp(node, to, ms = 1400) {
  const t0 = performance.now();
  const tick = (t) => {
    const k = Math.min(1, (t - t0) / ms);
    node.textContent = num(to * (1 - Math.pow(1 - k, 3)));
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function tilt(card) {
  card.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    card.style.setProperty('--ry', `${(x - 0.5) * 6}deg`);
    card.style.setProperty('--rx', `${(0.5 - y) * 6}deg`);
    card.style.setProperty('--gx', `${x * 100}%`);
    card.style.setProperty('--gy', `${y * 100}%`);
  });
  card.addEventListener('pointerleave', () => {
    for (const p of ['--rx', '--ry', '--gx', '--gy']) card.style.removeProperty(p);
  });
}

export function mountTrust(root) {
  const counter = root.querySelector('[data-count]');
  if (reduced) return;
  root.querySelectorAll('.t-card').forEach(tilt);
  if (root.getBoundingClientRect().top < innerHeight * 0.85) return; // already on screen: no hide-and-show
  root.classList.add('pre');
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    root.classList.add('in');
    root.classList.remove('pre');
    if (counter) countUp(counter, Number(counter.dataset.count) || 0);
  }, { threshold: 0.2 });
  io.observe(root);
}
