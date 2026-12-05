// Carpathian wooden house drawn in SVG. Used by ideas 1, 5, 6 and concept A.
import { reduced, gsapReady } from './core.js';

const logs = Array.from({ length: 6 }, (_, i) => `M140 ${202 + i * 13}H340`).join('');
const boards = Array.from({ length: 9 }, (_, i) => {
  const x = 172 + i * 17;
  const top = 190 - (120 - Math.abs(240 - x)) * 0.68;
  return `M${x} 190V${Math.max(top, 112).toFixed(0)}`;
}).join('');
const shingles = [0.25, 0.45, 0.65, 0.85].map((t) => {
  const ly = 70 + 126 * t, lx1 = 240 - 130 * t, lx2 = 240 + 130 * t;
  return `M${lx1.toFixed(0)} ${ly.toFixed(0)}L${(lx1 + 22).toFixed(0)} ${(ly + 6).toFixed(0)}M${lx2.toFixed(0)} ${ly.toFixed(0)}L${(lx2 - 22).toFixed(0)} ${(ly + 6).toFixed(0)}`;
}).join('');
const fir = (x, s) => `M${x} ${300 - 110 * s}L${x - 34 * s} ${300 - 50 * s}H${x - 16 * s}L${x - 42 * s} ${300 - 8 * s}H${x + 42 * s}L${x + 16 * s} ${300 - 50 * s}H${x + 34 * s}Z`;
const win = (x, y, w, h) => `<g class="win"><rect class="fl glass" x="${x}" y="${y}" width="${w}" height="${h}" rx="2"/>
  <path class="ln" d="M${x} ${y}h${w}v${h}h-${w}zM${x + w / 2} ${y}v${h}M${x} ${y + h / 2}h${w}"/></g>`;

export function houseSVG({ sky = false, floors = false } = {}) {
  return `<svg class="house" viewBox="0 0 480 330" role="img" aria-label="Дерев'яний будинок у Карпатах">
  ${sky ? '<rect class="sky" width="480" height="330"/><circle class="sun" cx="390" cy="70" r="22"/>' : ''}
  <path class="fl hill" d="M0 240L80 158L132 196L212 112L292 204L352 156L480 246V330H0Z"/>
  <path class="ln" d="M0 240L80 158L132 196L212 112L292 204L352 156L480 246"/>
  <path class="fl tree" d="${fir(62, 1)}"/><path class="ln" d="${fir(62, 1)}"/>
  <path class="fl tree" d="${fir(424, 0.8)}"/><path class="ln" d="${fir(424, 0.8)}"/>
  <path class="ln" d="M16 300H464"/>
  <rect class="fl stone" x="130" y="280" width="220" height="20"/><path class="ln" d="M130 280h220v20H130zM160 280v20M200 280v20M246 280v20M290 280v20M326 280v20"/>
  <rect class="fl wood" x="140" y="190" width="200" height="90"/><path class="ln" d="M140 190h200v90H140z${logs}"/>
  <path class="fl wood2" d="M160 190L240 108L320 190Z"/><path class="ln" d="M160 190L240 108L320 190${boards}"/>
  <rect class="fl roofc" x="290" y="92" width="16" height="48"/><path class="ln" d="M290 140V92h16v48M286 92h24"/>
  <path class="fl roof" d="M104 198L240 66L376 198L360 202L240 86L120 202Z"/>
  <path class="ln" d="M104 198L240 66L376 198L360 202L240 86L120 202Z${shingles}"/>
  ${win(224, 136, 32, 30)}${win(158, 212, 42, 40)}${win(280, 212, 42, 40)}
  <path class="fl door" d="M222 280V240a18 18 0 0 1 36 0v40Z"/><path class="ln" d="M222 280V240a18 18 0 0 1 36 0v40M250 262h2"/>
  <path class="ln" d="M206 222h68M210 222v58M270 222v58"/>
  ${floors ? `<g class="floor" data-floor="Мансарда"><path d="M160 190L240 108L320 190Z"/></g>
  <g class="floor" data-floor="Перший поверх"><rect x="140" y="190" width="200" height="90"/></g>
  <g class="floor" data-floor="Цоколь / фундамент"><rect x="130" y="280" width="220" height="20"/></g>` : ''}
</svg>`;
}

// Idea 1: lines draw themselves, then wood and roof fill in, tied to scroll.
export function mountAssemble(node, { scrub = true } = {}) {
  node.innerHTML = houseSVG();
  const gsap = gsapReady();
  const lines = node.querySelectorAll('.ln');
  const fills = node.querySelectorAll('.fl');
  if (!gsap || reduced) return;
  const tl = gsap.timeline(scrub
    ? { scrollTrigger: { trigger: node, start: 'top 85%', end: 'bottom 35%', scrub: 0.6 } }
    : { delay: 0.2 });
  tl.from(lines, { drawSVG: '0%', duration: 1, stagger: 0.04, ease: 'power1.inOut' })
    .from(fills, { opacity: 0, duration: 0.6, stagger: 0.03 }, '-=0.4')
    .from(node.querySelectorAll('.glass'), { fill: '#E7E0CE', duration: 0.4 }, '-=0.2');
  return tl;
}

// Idea 6: day ↔ night slider; windows light up after dusk.
export function mountDayNight(node) {
  node.innerHTML = `${houseSVG({ sky: true })}
    <label class="range"><span>День</span><input type="range" min="0" max="100" value="15" aria-label="Час доби"><span>Ніч</span></label>`;
  const root = node.querySelector('svg');
  const input = node.querySelector('input');
  const apply = () => root.style.setProperty('--t', input.value / 100);
  input.addEventListener('input', apply);
  apply();
}

// Idea 5: hovering or tapping a floor highlights it and names it.
export function mountSection(node) {
  node.innerHTML = `${houseSVG({ floors: true })}<p class="floor-label" aria-live="polite">Наведіть або торкніться поверху</p>`;
  const label = node.querySelector('.floor-label');
  node.querySelectorAll('.floor').forEach((g) => {
    const on = () => {
      node.querySelectorAll('.floor').forEach((o) => o.classList.toggle('on', o === g));
      label.textContent = g.dataset.floor;
    };
    g.addEventListener('mouseenter', on);
    g.addEventListener('click', on);
  });
}
