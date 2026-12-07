// Winter snow over the whole site: flakes fall, settle on the top edges of the blocks, pile up,
// slide off the corners and fall on to the blocks below. A hover or a tap shakes a block's snow
// off, a hard scroll knocks some loose, the mouse stirs the wind. How much, how fast and how it
// looks comes from /api/site/snow/ (admin tab «Сніг»); in the admin preview (?snowpreview) the
// admin posts new settings live. Off for prefers-reduced-motion, paused in a hidden tab.
import { reduced } from '../core.js';
import { COL, findBlocks, makeCap, shape, surfaceY, deposit, relax, knock } from './caps.js';
import { attach, detach, paint } from './capcanvas.js';
import { flake, clump, step, drawFlakes } from './flakes.js';

const phone = () => innerWidth < 720;
const PREVIEW = new URLSearchParams(location.search).has('snowpreview');

// Admin percentages → multipliers the engine uses.
function toCfg(s) {
  const pct = (v, d = 100) => (Number.isFinite(+v) ? +v : d) / 100;
  return { amount: pct(s.amount), speed: pct(s.speed), wind: pct(s.wind), size: pct(s.size),
    opacity: pct(s.opacity), pile: pct(s.pile), look: s.look || 'dots', color: s.color || '#ffffff',
    shake: s.shake !== false, near: s.near !== false };
}

function start(initial) {
  let cfg = toCfg(initial);
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.className = 'snow-layer';
  Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '60' });
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const topbar = document.querySelector('.topbar');

  let w = 0, h = 0, dpr = 1, flakes = [], clumps = [], caps = new Map();
  let wind = 0, gust = 0, lastScroll = scrollY, last = performance.now(), running = true;

  const target = () => Math.round(Math.min(phone() ? 90 : 220, Math.max(50, (w * h) / 6000)) * cfg.amount);

  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1);
    w = innerWidth; h = innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    while (flakes.length < target()) flakes.push(flake(w, h, cfg, true));
    flakes.length = Math.min(flakes.length, target());
  }

  function scan() {
    const maxH = (phone() ? 9 : 14) * cfg.pile;
    const found = findBlocks();
    const next = new Map();
    for (const b of found) {
      const old = caps.get(b.el);
      if (old) { old.radius = b.radius; old.maxH = maxH; if (Math.abs(old.width - b.r.width) > 1) shape(old, b.r.width); next.set(b.el, old); }
      else { const cap = makeCap(b.el, b.r, b.radius, maxH); attach(cap); next.set(b.el, cap); }
    }
    for (const [el, cap] of caps) if (!next.has(el)) detach(cap);
    caps = next;
  }

  function drop(list, cap) {
    for (const c of list) clumps.push(Object.assign(clump(c.x, c.y, c.mass, (c.x - (cap.rect.left + cap.rect.width / 2)) / cap.rect.width), { from: cap }));
  }

  function shake(el, share) {
    const cap = caps.get(el);
    if (!cap || !cfg.shake || performance.now() - cap.knockedAt < 1500) return;
    cap.knockedAt = performance.now();
    drop(knock(cap, share), cap);
  }

  function capOf(node) {
    for (let n = node; n && n !== document.body; n = n.parentElement) if (caps.has(n)) return n;
    return null;
  }

  function land(f, live, floor) {
    if (cfg.pile <= 0) return false;
    for (const cap of live) {
      if (cap === f.from) continue;
      const { left, right } = cap.rect;
      if (f.x < left || f.x >= right) continue;
      const i = Math.floor((f.x - left) / COL);
      const now = surfaceY(cap, i);
      const before = now + (cap.prevTop - cap.rect.top);
      if (f.py < before + 0.5 && f.y >= now && now > floor) {
        const amount = f.kind === 'clump' ? f.mass * 0.7 : (f.r * f.r * 1.4) / COL;
        deposit(cap, f.x, amount);
        return true;
      }
    }
    return false;
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now / 1000;
    gust += (Math.sin(t * 0.13) * 14 + Math.sin(t * 0.41) * 6 - gust) * dt;
    wind += (gust * cfg.wind - wind) * dt * 0.8;

    const floor = topbar ? topbar.getBoundingClientRect().bottom : 0;
    const live = [];
    for (const cap of caps.values()) {
      cap.prevTop = cap.rect.top;
      const r = cap.el.getBoundingClientRect();
      if (!r.width || !cap.el.isConnected) continue;
      cap.rect = r;
      if (Math.abs(cap.width - r.width) > 1) shape(cap, r.width);
      if (r.bottom > floor - 20 && r.top < h + 20) live.push(cap);
    }

    const scrolled = scrollY - lastScroll;
    lastScroll = scrollY;
    if (cfg.shake && Math.abs(scrolled) > 70) for (const cap of live) if (Math.random() < 0.3) drop(knock(cap, 0.12), cap);

    for (const f of flakes) {
      step(f, dt, t, wind);
      const gone = f.y > h + 10 || f.x < -30 || f.x > w + 30;
      if (gone || (f.kind === 'flake' && land(f, live, floor))) Object.assign(f, flake(w, h, cfg));
    }
    clumps = clumps.filter((c) => {
      step(c, dt, t, wind);
      return c.y < h + 20 && !land(c, live, floor);
    });
    if (clumps.length > 400) clumps.splice(0, clumps.length - 400);

    for (const cap of live) {
      const out = relax(cap);
      const mid = cap.rect.top + cap.base[0] - 2;
      if (out.left > 1.2) clumps.push(Object.assign(clump(cap.rect.left + 1, mid - cap.h[0], out.left * COL * 0.5, -1), { from: cap }));
      if (out.right > 1.2) clumps.push(Object.assign(clump(cap.rect.right - 1, mid - cap.h[cap.n - 1], out.right * COL * 0.5, 1), { from: cap }));
    }

    ctx.clearRect(0, 0, w, h);
    for (const cap of live) paint(cap, cfg.color);
    drawFlakes(ctx, flakes, cfg.color, t);
    drawFlakes(ctx, clumps, cfg.color, t);
    requestAnimationFrame(frame);
  }

  let pmx = null;
  addEventListener('pointermove', (e) => {
    if (pmx !== null) gust += Math.max(-40, Math.min(40, (e.clientX - pmx) * 0.6));
    pmx = e.clientX;
    if (e.pointerType === 'mouse') { const el = capOf(e.target); if (el) shake(el, 0.7); }
  }, { passive: true });
  addEventListener('pointerdown', (e) => { const el = capOf(e.target); if (el) shake(el, 0.85); }, { passive: true });

  let rescan = 0;
  const later = () => { if (!rescan) rescan = setTimeout(() => { rescan = 0; scan(); }, 1500); };
  new MutationObserver((list) => { if (list.some((m) => m.addedNodes.length && m.target !== document.body)) later(); }).observe(document.body, { childList: true, subtree: true });
  // a new layout moves every block: drop the old caps instead of letting them float over text
  addEventListener('resize', () => { const wasW = w; resize(); if (Math.abs(w - wasW) > 40) { caps.forEach(detach); caps = new Map(); } later(); });
  document.addEventListener('visibilitychange', () => {
    running = !document.hidden;
    if (running) { last = performance.now(); requestAnimationFrame(frame); }
  });

  // Live preview from the admin: same origin only.
  addEventListener('message', (e) => {
    if (!PREVIEW || e.origin !== location.origin || e.data?.type !== 'snow-config') return;
    cfg = toCfg(e.data.settings || {});
    flakes = [];
    resize();
    scan();
    caps.forEach((c) => { c.sig = -1; }); // colour or depth changed: repaint every cap
  });

  if (location.search.includes('snowdebug')) window.__snow = { caps: () => caps, flakes: () => flakes, clumps: () => clumps };
  resize();
  scan();
  requestAnimationFrame(frame);
}

async function boot() {
  let settings = {};
  try {
    const res = await fetch('/api/site/snow/', { credentials: 'same-origin' });
    settings = await res.json();
  } catch { return; }
  if (settings.active || PREVIEW) start(settings);
}

if (!reduced || PREVIEW) {
  if (document.readyState === 'complete') setTimeout(boot, 300);
  else addEventListener('load', () => setTimeout(boot, 300), { once: true });
}
