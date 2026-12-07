// Snow caps: every solid block on the page keeps a height map of the snow lying on its top edge.
// A column takes snow until it is steeper than its neighbours (the angle of repose), then the
// extra slides sideways; what slides past the left or right edge falls off as a clump.
export const COL = 3;
const REPOSE = 1.4;
const SKIP = '.topbar, .cookie-card, dialog, [role=dialog], [data-snow=off], .maplibregl-map, .lg-modal';

function alpha(colour) {
  const m = colour.match(/rgba?\(([^)]+)\)/);
  if (!m) return 0;
  const p = m[1].split(',');
  return p.length > 3 ? parseFloat(p[3]) : 1;
}

function solid(el, cs) {
  if (cs.position === 'fixed' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.6) return false;
  if (alpha(cs.backgroundColor) >= 0.12 || cs.backgroundImage.includes('gradient')) return true;
  return parseFloat(cs.borderTopWidth) >= 1 && alpha(cs.borderTopColor) >= 0.12;
}

// Blocks worth snowing on: visible boxes with a solid fill or border, not full-width section
// backgrounds, not the header or dialogs. A child that starts at its parent's top edge adds nothing.
export function findBlocks(root = document.body) {
  const vw = document.documentElement.clientWidth;
  const picked = [];
  for (const el of root.querySelectorAll('*')) {
    if (el.closest(SKIP)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 60 || r.height < 28 || r.width > vw * 0.96) continue;
    const cs = getComputedStyle(el);
    if (!solid(el, cs)) continue;
    const parent = picked.find((p) => p.el.contains(el));
    if (parent && r.top - parent.r.top < 48) continue;
    const radius = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, r.height / 2, r.width / 2);
    picked.push({ el, r, radius });
  }
  return picked;
}

export function makeCap(el, rect, radius, maxH) {
  const cap = { el, rect, radius, maxH, prevTop: rect.top, knockedAt: 0 };
  shape(cap, rect.width);
  for (let i = 0, seed = Math.random() * 9; i < cap.n; i++) {
    const wave = 0.5 + 0.3 * Math.sin(i * 0.21 + seed) + 0.2 * Math.sin(i * 0.07 + seed * 2);
    cap.h[i] = cap.max[i] * (0.3 + 0.35 * wave);
  }
  return cap;
}

// Width changed (resize, layout): resample the snow onto the new columns and rebuild the profile.
export function shape(cap, width) {
  const n = Math.max(2, Math.ceil(width / COL));
  const old = cap.h;
  cap.n = n;
  cap.h = new Float32Array(n);
  cap.max = new Float32Array(n);
  cap.base = new Float32Array(n);
  const r = Math.min(cap.radius, width / 2, cap.rect.height / 2);
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * COL;
    const d = Math.min(x, width - x);
    if (r > 0 && d < r) {
      const dy = r - Math.sqrt(Math.max(0, r * r - (r - d) * (r - d)));
      cap.base[i] = dy;
      cap.max[i] = cap.maxH * Math.min(1, 0.25 + (d / r) * 0.9);
    } else {
      cap.max[i] = cap.maxH;
    }
    if (old) cap.h[i] = old[Math.min(old.length - 1, Math.floor((i / n) * old.length))];
  }
  cap.width = width;
}

export function surfaceY(cap, i) {
  return cap.rect.top + cap.base[i] - cap.h[i];
}

export function deposit(cap, x, amount) {
  const i = Math.floor((x - cap.rect.left) / COL);
  if (i < 0 || i >= cap.n) return;
  cap.h[i] += amount * 0.5;
  if (i > 0) cap.h[i - 1] += amount * 0.25;
  if (i < cap.n - 1) cap.h[i + 1] += amount * 0.25;
  cap.dirty = true;
}

// One relaxation pass. Returns the snow that slid off each side, in height units.
export function relax(cap) {
  const { h, max, n } = cap;
  let left = 0, right = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < n - 1; k++) {
      const i = pass ? n - 2 - k : k;
      const d = h[i] - h[i + 1];
      if (Math.abs(d) > REPOSE) {
        const m = (Math.abs(d) - REPOSE) * 0.5 * Math.sign(d);
        h[i] -= m;
        h[i + 1] += m;
      }
    }
  }
  for (let i = 0; i < n; i++) {
    if (h[i] <= max[i]) continue;
    const extra = h[i] - max[i];
    h[i] = max[i];
    if (i < n / 2) i > 0 ? (h[i - 1] += extra) : (left += extra);
    else i < n - 1 ? (h[i + 1] += extra * 0.98) : (right += extra);
  }
  if (h[0] > REPOSE * 1.5) { left += h[0] - REPOSE * 1.5; h[0] = REPOSE * 1.5; }
  if (h[n - 1] > REPOSE * 1.5) { right += h[n - 1] - REPOSE * 1.5; h[n - 1] = REPOSE * 1.5; }
  cap.dirty = left + right > 0.01;
  return { left, right };
}

// Remove a share of the snow (a touch, a hover, a hard scroll). Returns clumps to drop.
export function knock(cap, share) {
  const clumps = [];
  let carry = 0;
  for (let i = 0; i < cap.n; i++) {
    const take = cap.h[i] * share;
    cap.h[i] -= take;
    carry += take;
    if (carry > 7) {
      clumps.push({ x: cap.rect.left + (i + 0.5) * COL, y: surfaceY(cap, i), mass: carry });
      carry = 0;
    }
  }
  return clumps;
}

const shadow = 'rgba(4, 20, 24, 0.35)';

export function drawCap(ctx, cap, color = '#ffffff') {
  const { rect, n, h, base } = cap;
  let top = 0;
  for (let i = 0; i < n; i++) if (h[i] > top) top = h[i];
  if (top < 0.4) return;
  const path = new Path2D();
  path.moveTo(rect.left, rect.top + base[0]);
  for (let i = 0; i < n; i++) {
    const x = rect.left + Math.min(rect.width, (i + 0.5) * COL);
    path.lineTo(x, rect.top + base[i] - h[i]);
  }
  path.lineTo(rect.right, rect.top + base[n - 1]);
  for (let i = n - 1; i >= 0; i--) path.lineTo(rect.left + Math.min(rect.width, (i + 0.5) * COL), rect.top + base[i] + 1.2);
  path.closePath();
  ctx.save();
  ctx.translate(0, 2);
  ctx.fillStyle = shadow;
  ctx.fill(path);
  ctx.restore();
  const g = ctx.createLinearGradient(0, rect.top - top, 0, rect.top + 2);
  g.addColorStop(0, color);
  g.addColorStop(0.6, '#f1f6f8');
  g.addColorStop(1, '#c9d9df');
  ctx.fillStyle = g;
  ctx.fill(path);
}
