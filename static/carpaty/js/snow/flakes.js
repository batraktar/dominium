// Falling snow in three depths. Far flakes are small and slow, near ones large, soft and fast and
// pass in front of the page without landing. Clumps are the snow that slid off a block: they fall
// with gravity and can land on a block below.
const TAU = Math.PI * 2;

export function flake(w, h, anywhere = false) {
  const depth = Math.random();
  const near = depth > 0.9;
  return {
    kind: near ? 'near' : 'flake',
    x: Math.random() * w,
    y: anywhere ? Math.random() * h : -10 - Math.random() * 40,
    py: 0,
    r: near ? 2.6 + Math.random() * 2.2 : 0.9 + depth * 2.1,
    vy: near ? 70 + Math.random() * 40 : 18 + depth * 46,
    vx: 0,
    sway: 8 + Math.random() * 22,
    freq: 0.4 + Math.random() * 0.9,
    phase: Math.random() * TAU,
    alpha: near ? 0.28 + Math.random() * 0.2 : 0.45 + depth * 0.5,
    drift: 0.35 + depth * 0.65,
  };
}

export function clump(x, y, mass, side = 0) {
  return {
    kind: 'clump',
    x, y, py: y,
    r: Math.min(3.4, 1.1 + mass * 0.12),
    mass,
    vy: 10 + Math.random() * 20,
    vx: side * (12 + Math.random() * 18) + (Math.random() - 0.5) * 10,
    alpha: 0.95,
    bits: Math.random() < 0.6 ? 3 : 1,
  };
}

export function step(f, dt, t, wind) {
  f.py = f.y;
  if (f.kind === 'clump') {
    f.vy = Math.min(260, f.vy + 520 * dt);
    f.vx *= 1 - dt * 1.5;
    f.x += (f.vx + wind * 0.3) * dt;
    f.y += f.vy * dt;
    return;
  }
  const s = Math.sin(t * f.freq + f.phase);
  f.x += (s * f.sway * 0.9 + wind * f.drift) * dt;
  f.y += f.vy * dt;
}

export function drawFlakes(ctx, list) {
  ctx.fillStyle = '#ffffff';
  for (const f of list) {
    ctx.globalAlpha = f.alpha;
    ctx.beginPath();
    if (f.kind === 'clump' && f.bits > 1) {
      ctx.arc(f.x, f.y, f.r, 0, TAU);
      ctx.arc(f.x + f.r * 0.9, f.y - f.r * 0.5, f.r * 0.6, 0, TAU);
      ctx.arc(f.x - f.r * 0.8, f.y - f.r * 0.3, f.r * 0.5, 0, TAU);
    } else {
      ctx.arc(f.x, f.y, f.r, 0, TAU);
    }
    ctx.fill();
    if (f.kind === 'near') {
      ctx.globalAlpha = f.alpha * 0.35;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * 1.9, 0, TAU);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}
