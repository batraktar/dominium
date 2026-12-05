// SVG markup of the evening scene: sky, sun and moon, three mountain ridges with mist, a forest,
// a Carpathian log house with lit windows and chimney smoke, foreground firs and fireflies.
// Fill colours are set by mount.js through data-c="role"; nothing here is coloured by hand.
const W = 1000, H = 620, GROUND = 548;
const r = (n) => Math.round(n * 10) / 10;

// a seeded mountain line: a few sines, sharpened so the peaks look like peaks
function ridge(y0, amp, seed, step = 8) {
  let d = `M0 ${H}`;
  for (let x = 0; x <= W; x += step) {
    const s = 0.55 * Math.sin(x * 0.006 + seed) + 0.3 * Math.sin(x * 0.017 + seed * 2.1) + 0.15 * Math.sin(x * 0.041 + seed * 3.7);
    d += `L${x} ${r(y0 - amp * (1 - Math.abs(s - 0.2)) )}`;
  }
  return `${d}L${W} ${H}Z`;
}
const ridgeY = (y0, amp, seed, x) => {
  const s = 0.55 * Math.sin(x * 0.006 + seed) + 0.3 * Math.sin(x * 0.017 + seed * 2.1) + 0.15 * Math.sin(x * 0.041 + seed * 3.7);
  return y0 - amp * (1 - Math.abs(s - 0.2));
};

// a fir: three tiers and a trunk, base at (x, y), height h
const fir = (x, y, h) => {
  const w = h * 0.42;
  return `M${r(x)} ${r(y - h)}L${r(x - w * 0.55)} ${r(y - h * 0.58)}H${r(x - w * 0.3)}L${r(x - w * 0.8)} ${r(y - h * 0.28)}H${r(x - w * 0.45)}L${r(x - w)} ${r(y - h * 0.04)}H${r(x + w)}L${r(x + w * 0.45)} ${r(y - h * 0.28)}H${r(x + w * 0.8)}L${r(x + w * 0.3)} ${r(y - h * 0.58)}H${r(x + w * 0.55)}Z`;
};
function forest(y0, amp, seed) {
  let d = '';
  for (let x = -10, i = 0; x < W + 20; x += 13 + (i * 37 % 11), i++) d += fir(x, ridgeY(y0, amp, seed, x) + 6, 22 + (i * 53 % 19));
  return d;
}

// deterministic stars in the upper sky
const stars = Array.from({ length: 90 }, (_, i) => {
  const x = (i * 97.3) % W, y = (i * 61.7) % 300, s = 0.6 + (i * 13 % 7) / 6;
  return `<circle cx="${r(x)}" cy="${r(y)}" r="${r(s)}" style="--d:${(i % 9) * 0.4}s"/>`;
}).join('');
const flies = Array.from({ length: 12 }, (_, i) => `<circle cx="${80 + i * 79 % 860}" cy="${GROUND - 10 - (i * 23 % 60)}" r="1.8" style="--d:${i * 0.7}s;--x:${(i % 2 ? 1 : -1) * (8 + i % 5 * 3)}px"/>`).join('');

const logs = Array.from({ length: 8 }, (_, i) => `M412 ${r(420 + i * 13.5)}H708`).join('');
const boards = Array.from({ length: 13 }, (_, i) => { const x = 446 + i * 18; return `M${x} 410V${r(Math.max(306, 410 - (130 - Math.abs(560 - x)) * 0.82))}`; }).join('');
const win = (x, y, w, h) => `<g class="dn-win"><rect data-c="woodD" x="${x - 5}" y="${y - 5}" width="${w + 10}" height="${h + 10}" rx="3"/>
  <rect class="dn-pane" data-c="glass" x="${x}" y="${y}" width="${w}" height="${h}" rx="2"/>
  <path class="dn-ln" d="M${x + w / 2} ${y}v${h}M${x} ${y + h * 0.45}h${w}"/>
  <rect data-c="woodD" x="${x - 8}" y="${y + h + 4}" width="${w + 16}" height="5" rx="2"/></g>`;

export function sceneSVG() {
  return `<svg class="dn-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Дерев'яний будинок у Карпатах від полудня до ночі">
  <defs>
    <linearGradient id="dnSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0"/><stop offset=".62"/><stop offset="1"/></linearGradient>
    <radialGradient id="dnGlow"><stop offset="0" stop-opacity=".75"/><stop offset=".35" stop-opacity=".25"/><stop offset="1" stop-opacity="0"/></radialGradient>
    <linearGradient id="dnMist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-opacity="0"/><stop offset=".6" stop-opacity=".55"/><stop offset="1" stop-opacity="0"/></linearGradient>
    <radialGradient id="dnWarm"><stop offset="0" stop-color="#ffc766" stop-opacity=".55"/><stop offset="1" stop-color="#ffc766" stop-opacity="0"/></radialGradient>
    <linearGradient id="dnShade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>
    <mask id="dnMoon"><circle cx="0" cy="0" r="22" fill="#fff"/><circle cx="9" cy="-6" r="19" fill="#000"/></mask>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#dnSky)"/>
  <g class="dn-stars">${stars}</g>
  <g class="dn-moon"><circle r="60" fill="#dfe8ff" opacity=".08"/><circle r="22" fill="#f4f1e2" mask="url(#dnMoon)"/></g>
  <g class="dn-sun"><circle class="dn-halo" r="170" fill="url(#dnGlow)"/><circle class="dn-disc" r="34"/></g>
  <g class="dn-clouds" data-c="cloud">
    <path class="dn-cl" style="--s:90s" d="M120 150a26 26 0 0 1 48-12a32 32 0 0 1 58 10a20 20 0 0 1 4 40H128a20 20 0 0 1-8-38Z"/>
    <path class="dn-cl" style="--s:120s;--o:.7" d="M640 96a20 20 0 0 1 38-8a26 26 0 0 1 46 8a16 16 0 0 1 2 30h-82a15 15 0 0 1-4-30Z"/>
  </g>
  <g class="dn-l dn-far" data-p="3"><path data-c="far" d="${ridge(330, 150, 1.3)}"/></g>
  <rect y="250" width="${W}" height="180" fill="url(#dnMist)" class="dn-mist"/>
  <g class="dn-l" data-p="6"><path data-c="mid" d="${ridge(410, 120, 4.2)}"/><path data-c="mid" class="dn-dim" d="${forest(410, 120, 4.2)}"/></g>
  <g class="dn-l" data-p="10"><path data-c="near" d="${ridge(500, 70, 2.6)}"/><path data-c="tree" d="${forest(500, 70, 2.6)}"/></g>
  <g class="dn-l" data-p="14">
    <path data-c="ground" d="M0 ${GROUND - 20}Q250 ${GROUND - 44} 500 ${GROUND - 26}T1000 ${GROUND - 30}V${H}H0Z"/>
    <ellipse class="dn-warm" cx="560" cy="${GROUND + 8}" rx="260" ry="34" fill="url(#dnWarm)"/>
    <path data-c="stone" class="dn-path" d="M548 ${GROUND - 6}Q520 580 470 ${H}h90Q590 580 574 ${GROUND - 6}Z"/>
    <rect data-c="roof" x="628" y="268" width="26" height="80"/><rect data-c="stone" x="624" y="262" width="34" height="9" rx="2"/>
    <g class="dn-smoke"><circle cx="641" cy="250" r="9"/><circle cx="641" cy="250" r="12"/><circle cx="641" cy="250" r="10"/></g>
    <rect data-c="wood" x="412" y="410" width="296" height="112"/>
    <path class="dn-ln" d="${logs}"/>
    <rect x="412" y="410" width="296" height="112" fill="url(#dnShade)"/>
    <path data-c="gable" d="M430 410L560 300L690 410Z"/><path class="dn-ln" d="${boards}"/>
    <path data-c="roof" d="M372 430L560 262L748 430L728 438L560 290L392 438Z"/>
    <path class="dn-shing" d="M560 274L392 425M560 274L728 425"/>
    <rect data-c="stone" x="398" y="520" width="324" height="30" rx="3"/>
    <path class="dn-ln" d="M440 520v30M490 520v30M545 520v30M600 520v30M650 520v30M700 520v30"/>
    ${win(540, 334, 40, 46)}${win(434, 440, 62, 56)}${win(624, 440, 62, 56)}
    <path data-c="door" d="M541 522V470a19 19 0 0 1 38 0v52Z"/><circle cx="571" cy="498" r="2" fill="#e7c17a"/>
    <g class="dn-lamp"><circle cx="596" cy="462" r="26" fill="url(#dnWarm)"/><rect x="592" y="456" width="8" height="12" rx="2" fill="#ffd27f"/></g>
  </g>
  <g class="dn-l" data-p="22">
    <path data-c="tree" d="${fir(70, 600, 230)}${fir(168, 612, 170)}${fir(930, 606, 200)}"/>
    <path data-c="woodD" d="M760 560h200v5H760zM760 574h200v5H760zM772 552h7v40h-7zM822 552h7v40h-7zM872 552h7v40h-7zM922 552h7v40h-7z"/>
  </g>
  <g class="dn-flies">${flies}</g>
</svg>`;
}
