// Each snow cap gets its own small canvas inside (or right before) its block, so it scrolls with the
// page on the compositor. One fixed canvas redrawn from JS lags a frame behind touch scrolling.
import { drawCap } from './caps.js';

const VOID = /^(IMG|INPUT|SELECT|TEXTAREA|VIDEO|IFRAME|CANVAS|SVG|PICTURE)$/i;

export function attach(cap) {
  const el = cap.el;
  const cs = getComputedStyle(el);
  const c = document.createElement('canvas');
  c.className = 'snow-cap';
  c.setAttribute('aria-hidden', 'true');
  c.style.cssText = 'position:absolute;pointer-events:none;z-index:5;margin:0;padding:0;border:0;max-width:none';
  cap.H = Math.ceil(cap.maxH * 1.8) + 6;
  cap.inside = !VOID.test(el.tagName) && cs.overflow === 'visible' && cs.overflowY === 'visible';
  if (cap.inside) {
    if (cs.position === 'static') { el.style.position = 'relative'; cap.posed = true; }
    el.append(c);
  } else {
    el.before(c);
  }
  cap.canvas = c;
  cap.sig = -1;
  place(cap);
}

function place(cap) {
  const c = cap.canvas, el = cap.el;
  cap.H = Math.ceil(cap.maxH * 1.8) + 6;
  const bl = cap.inside ? parseFloat(getComputedStyle(el).borderLeftWidth) || 0 : 0;
  const bt = cap.inside ? parseFloat(getComputedStyle(el).borderTopWidth) || 0 : 0;
  const left = cap.inside ? -bl : el.offsetLeft;
  const top = (cap.inside ? -bt : el.offsetTop) - cap.H;
  c.style.left = `${left}px`; c.style.top = `${top}px`;
  c.style.width = `${cap.rect.width}px`; c.style.height = `${cap.H + 3}px`;
  cap.placedW = cap.rect.width;
  cap.maxSeen = cap.maxH;
  cap.sig = -1;
}

export function detach(cap) {
  cap.canvas?.remove();
  if (cap.posed) cap.el.style.position = '';
  cap.canvas = null;
}

// Repaint only when the snow shape changed; the canvas itself never moves on scroll.
export function paint(cap, color) {
  const c = cap.canvas;
  if (!c) return;
  if (!cap.inside || cap.maxSeen !== cap.maxH || Math.abs(cap.placedW - cap.rect.width) > 1) place(cap);
  let sig = cap.rect.width;
  for (let i = 0; i < cap.n; i++) sig += cap.h[i] * (i + 1);
  sig = Math.round(sig * 4);
  if (sig === cap.sig) return;
  cap.sig = sig;
  const dpr = Math.min(2, devicePixelRatio || 1);
  const W = Math.ceil(cap.rect.width * dpr), Hpx = Math.ceil((cap.H + 3) * dpr);
  if (c.width !== W) c.width = W;
  if (c.height !== Hpx) c.height = Hpx;
  const ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cap.rect.width, cap.H + 3);
  ctx.translate(-cap.rect.left, cap.H - cap.rect.top);
  drawCap(ctx, cap, color);
}
