// Mounts the relief model into a node: renderer, camera rig, town labels, style chips, town card.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.165.0/build/three.module.js';
import { loadRelief, WX } from './data.js';
import { buildScene } from './scene.js';
import { STYLES } from './styles.js';
import { autoLook } from './sun.js';
import { createRig } from './camera.js';
import { mountZoom } from './zoom.js';
import { createCard } from './card.js';
import { mountNeighbours } from './neighbours.js';
import { buildFar } from './far.js';
import { num } from '../core.js';

// ?poster renders only the model in its home view, for the still pictures (scripts/hero_posters.sh)
const shot = new URLSearchParams(location.search).has('poster');

export async function mountRelief(node, { top = () => 0 } = {}) {
  if (shot) document.documentElement.classList.add('poster-shot');
  const R = await loadRelief();
  const mobile = innerWidth < 700;
  node.classList.add('relief');
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 2 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  node.append(renderer.domElement);

  const first = autoLook().key;
  node.dataset.look = first;
  const { scene, towns, setStyle: setNear } = buildScene(R, { mobile, look: first });
  const far = await buildFar(R, { mobile, look: first });
  scene.add(far.mesh);
  const setStyle = (k) => { setNear(k); far.setStyle(k); };
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);
  const home = { yaw: -0.06, tilt: 0.72, dist: 18, tx: 0.1, ty: 0, tz: 0.35 };
  const rig = createRig(camera, node, home);
  const zoom = mountZoom(node, rig, home);

  // distance at which the projected oblast border fits the free part of the screen (right of the text on desktop)
  const ring = R.meta.boundary.filter((_, i) => i % 6 === 0).map(([lng, lat]) => new THREE.Vector3(...R.place(lat, lng)));
  const pv = new THREE.Vector3();
  const bounds = () => {
    camera.updateMatrixWorld();
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of ring) {
      pv.copy(p).project(camera);
      x0 = Math.min(x0, pv.x); x1 = Math.max(x1, pv.x); y0 = Math.min(y0, pv.y); y1 = Math.max(y1, pv.y);
    }
    return { x0, x1, y0, y1 };
  };
  // returns the distance and the centre of the projected model (NDC), measured without view offset
  const fit = () => {
    const w = node.clientWidth, h = node.clientHeight;
    const availW = w * (mobile ? 1.3 : 0.92), availH = (h - top()) * (mobile ? 0.84 : 0.86);
    let d = rig.s.dist;
    for (let k = 0; k < 5; k++) {
      rig.s.dist = d; rig.apply();
      const b = bounds();
      d = Math.min(40, d * Math.max(((b.x1 - b.x0) / 2) * w / availW, ((b.y1 - b.y0) / 2) * h / availH));
    }
    rig.s.dist = d; rig.apply();
    const b = bounds();
    return { d, x0: b.x0, cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2 };
  };

  // labels
  const layer = document.createElement('div');
  layer.className = 'r-labels';
  node.append(layer);
  const lands = mountNeighbours(layer, R);
  const labels = towns.map((t) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `${t.city.name} <b>${num(t.city.n)}</b>`;
    b.addEventListener('click', () => focusTown(t));
    layer.append(b);
    return { t, b };
  });

  // style chips: the look follows the sun in the region and the device theme until the visitor picks one
  const chips = document.createElement('div');
  chips.className = 'r-chips';
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', 'Вигляд макета');
  chips.innerHTML = Object.entries(STYLES).map(([k, v]) => `<button type="button" data-k="${k}" aria-pressed="false">${v.name}</button>`).join('')
    + '<small class="r-why"></small>';
  node.append(chips);
  let manual = false;
  const look = (k, why) => {
    chips.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.k === k));
    chips.querySelector('.r-why').textContent = why ? `авто: ${why}` : '';
    if (node.dataset.look !== k) { node.dataset.look = k; setStyle(k); }
  };
  const auto = () => { if (!manual) { const a = autoLook(); look(a.key, a.why); } };
  chips.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-k]');
    if (!b) return;
    manual = true;
    look(b.dataset.k, '');
  });
  auto();
  const forced = shot && new URLSearchParams(location.search).get('poster');
  if (STYLES[forced]) { manual = true; look(forced, ''); }
  setInterval(auto, 5 * 60e3);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', auto);

  const card = createCard(mobile ? node.parentNode : node, R.points, () => { node.classList.remove('focus'); rig.flyTo(home, 1.3).then(zoom.sync); });
  function focusTown(t) {
    node.classList.add('focus');
    tip.classList.remove('on');
    labels.forEach(({ t: x, b }) => b.classList.toggle('act', x.city === t.city));
    card.open(t.city);
    const back = mobile ? 0 : 0.6; // keep the town left of the card on desktop
    rig.flyTo({ tx: t.at.x + back, ty: t.at.y, tz: t.at.z + 0.2, dist: mobile ? 6 : 5, tilt: 0.62, yaw: rig.s.yaw }, 1.6);
  }

  // every settlement is clickable on the model itself, not only through its label
  const groups = new Map();
  for (const p of R.points) { const g = groups.get(p[2]) || groups.set(p[2], []).get(p[2]); g.push(p); }
  const places = [...groups].filter(([name]) => name).map(([name, ps]) => {
    const known = R.cities.find((c) => c.name === name);
    const lat = known?.lat ?? ps.reduce((a, p) => a + p[0], 0) / ps.length;
    const lng = known?.lng ?? ps.reduce((a, p) => a + p[1], 0) / ps.length;
    return { city: known || { name, n: ps.length, lat, lng }, at: new THREE.Vector3(...R.place(lat, lng)) };
  });
  const tip = document.createElement('span');
  tip.className = 'r-tip';
  node.append(tip);
  const pick = (e) => {
    const r = node.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    let best = null, bd = mobile ? 30 : 22;
    for (const p of places) {
      pv.copy(p.at).project(camera);
      const d = Math.hypot((pv.x * 0.5 + 0.5) * r.width - mx, (-pv.y * 0.5 + 0.5) * r.height - my);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  };
  let down = null;
  node.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  node.addEventListener('click', (e) => {
    if (e.target.closest('button,a,.r-card') || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const p = pick(e);
    if (p) focusTown(p);
  });
  node.addEventListener('pointerleave', () => { tip.classList.remove('on'); labels.forEach(({ b }) => b.classList.remove('hov')); });
  node.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons || node.classList.contains('focus')) { tip.classList.remove('on'); return; }
    const p = e.target.closest('button,a,.r-card') ? null : pick(e);
    node.classList.toggle('hot', !!p);
    // a town that already has its label on screen lights that label instead of showing a second one
    const own = p && labels.find(({ t, b }) => t.city.name === p.city.name && !b.classList.contains('off'));
    labels.forEach(({ b }) => b.classList.toggle('hov', !!own && b === own.b));
    tip.classList.toggle('on', !!p && !own);
    if (!p || own) return;
    const r = node.getBoundingClientRect();
    tip.innerHTML = `${p.city.name} <b>${num(p.city.n)}</b>`;
    tip.style.transform = `translate(${e.clientX - r.left + 14}px,${e.clientY - r.top - 34}px)`;
  });

  // size and the shifted view (model sits right of the headline on desktop)
  const resize = () => {
    const w = node.clientWidth, h = node.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    if (!node.classList.contains('focus')) {
      const same = rig.s.dist === home.dist, s0 = { ...rig.s };
      Object.assign(rig.s, home);
      const f = fit();
      Object.assign(rig.s, s0);
      if (same) rig.s.dist = f.d;
      home.dist = f.d;
      // shift the view so the model is centred in the free area (below the headline on desktop)
      const t = top(), cxPx = ((f.cx + 1) / 2) * w, cyPx = ((1 - f.cy) / 2) * h;
      // on phones the west, where most objects are, starts at the left edge; the eastern ridges run off screen
      const offX = mobile ? ((f.x0 + 1) / 2) * w - 10 : cxPx - w / 2;
      camera.setViewOffset(w, h, offX, cyPx - (t + (h - t) / 2), w, h);
      camera.updateProjectionMatrix();
    }
    rig.apply();
  };
  new ResizeObserver(resize).observe(node);
  resize();

  // place labels each frame, hide the ones that would collide
  const v = new THREE.Vector3();
  const placeLabels = () => {
    const w = node.clientWidth, h = node.clientHeight, taken = [];
    lands(camera, w, h, mobile ? 0 : top());
    for (const { t, b } of labels) {
      v.copy(t.tip).project(camera);
      const bw = b.offsetWidth, bh = b.offsetHeight;
      const ax = (v.x * 0.5 + 0.5) * w, ay = (-v.y * 0.5 + 0.5) * h;
      const out = v.z > 1 || ax < 0 || ax > w || ay < 0 || ay > h;
      // try above, then to the left, to the right and below the town; keep the first free place
      const spots = [[ax - bw / 2, ay - bh - 4], [ax - bw - 2, ay - bh / 2], [ax + 2, ay - bh / 2], [ax - bw / 2, ay + 10]];
      let x = 0, y = 0, hit = true;
      for (const [sx, sy] of spots) {
        x = Math.min(w - bw - 6, Math.max(6, sx));
        y = Math.min(h - bh - 6, Math.max(6, sy));
        hit = taken.some((r) => x < r[0] + r[2] + 4 && x + bw + 4 > r[0] && y < r[1] + r[3] + 2 && y + bh + 2 > r[1]);
        if (!hit) break;
      }
      const show = !out && !hit;
      if (show) taken.push([x, y, bw, bh]);
      b.style.transform = `translate(${x}px,${y}px)`;
      b.classList.toggle('off', !show);
      b.tabIndex = show ? 0 : -1;
    }
  };

  let visible = true, last = 0;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(node);
  let lastShift = null;
  renderer.setAnimationLoop((now) => {
    if (!visible) return;
    const focus = node.classList.contains('focus');
    if (focus !== lastShift) { lastShift = focus; resize(); }
    const t = now / 1000;
    for (const tw of towns) { const k = 1 + ((t * 0.6 + tw.at.x) % 1) * 1.6; tw.ring.scale.set(k, k, k); tw.ring.material.opacity = 0.7 * (1 - (k - 1) / 1.6); }
    if (scene.fog) { scene.fog.near = rig.s.dist + 1; scene.fog.far = rig.s.dist + 17; }
    renderer.render(scene, camera);
    if (!node.classList.contains('live')) node.classList.add('live'); // fades the still out
    if (now - last > 30) { placeLabels(); last = now; }
  });

  // intro: from straight above, the camera lowers and turns to the angled view. When the still of the
  // first frame is already on screen, the model starts right in that view, so the swap is seamless.
  const still = node.querySelector('.b-poster');
  if (still && (still.querySelector('img').complete || shot)) rig.flyTo(home, 0);
  else {
    rig.flyTo({ ...home, tilt: 1.45, dist: home.dist * 1.25, yaw: -0.9 }, 0);
    requestAnimationFrame(() => rig.flyTo(home, 2.8));
  }
  if (shot) setTimeout(() => { document.documentElement.dataset.heroReady = '1'; }, 1500);

  const api = {
    // screen point of a settlement, used by tests
    screenOf: (name) => { const p = places.find((x) => x.city.name === name); if (!p) return null; pv.copy(p.at).project(camera);
      const r = node.getBoundingClientRect(); return [r.left + (pv.x * 0.5 + 0.5) * r.width, r.top + (-pv.y * 0.5 + 0.5) * r.height]; },
    setTilt: (tilt) => { if (!node.classList.contains('focus')) { rig.stop(); rig.s.tilt = tilt; rig.apply(); } },
    setStyle: (k) => chips.querySelector(`[data-k="${k}"]`)?.click(),
    focus: (name) => { const t = towns.find((x) => x.city.name === name); if (t) focusTown(t); },
  };
  node.relief = api;
  return api;
}
