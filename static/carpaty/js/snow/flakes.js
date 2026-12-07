// Falling snow in three depths. Far flakes are small and slow, near ones large, soft and fast and
// pass in front of the page without landing. Clumps are the snow that slid off a block: they fall
// with gravity and can land on a block below. Size, speed, look and colour come from the admin
// tab «Сніг» (cfg: size/speed/wind/opacity as multipliers, look dots|crystals|mix, color).
const TAU = Math.PI * 2;

export function flake(w, h, cfg, anywhere = false) {
  const depth = Math.random();
  const near = cfg.near && depth > 0.9;
  const crystal = cfg.look === 'crystals' || (cfg.look === 'mix' && Math.random() < 0.4);
  const r = (near ? 2.6 + Math.random() * 2.2 : 0.9 + depth * 2.1) * cfg.size * (crystal ? 1.8 : 1);
  return {
    kind: near ? 'near' : 'flake',
    crystal,
    x: Math.random() * w,
    y: anywhere ? Math.random() * h : -10 - Math.random() * 40,
    py: 0,
    r,
    vy: (near ? 70 + Math.random() * 40 : 18 + depth * 46) * cfg.speed * (crystal ? 0.75 : 1),
    vx: 0,
    sway: 8 + Math.random() * 22,
    freq: 0.4 + Math.random() * 0.9,
    phase: Math.random() * TAU,
    spin: (Math.random() - 0.5) * 1.6,
    alpha: (near ? 0.28 + Math.random() * 0.2 : 0.45 + depth * 0.5) * cfg.opacity,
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
  f.x += (s * f.sway * 0.9 + wind * f.drift) * (f.crystal ? 1.3 : 1) * dt;
  f.y += f.vy * dt;
}

// A six-armed crystal drawn once per colour into a small canvas and stamped with rotation.
const sprites = new Map();
function crystalSprite(color) {
  if (sprites.has(color)) return sprites.get(color);
  const s = 64, c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  g.translate(s / 2, s / 2);
  g.strokeStyle = color;
  g.lineCap = 'round';
  g.lineWidth = 4;
  for (let k = 0; k < 6; k++) {
    g.rotate(TAU / 6);
    g.beginPath();
    g.moveTo(0, 0); g.lineTo(0, -28);
    g.moveTo(0, -12); g.lineTo(-8, -20); g.moveTo(0, -12); g.lineTo(8, -20);
    g.moveTo(0, -21); g.lineTo(-5, -26); g.moveTo(0, -21); g.lineTo(5, -26);
    g.stroke();
  }
  sprites.set(color, c);
  return c;
}

export function drawFlakes(ctx, list, color, t) {
  ctx.fillStyle = color;
  const sprite = crystalSprite(color);
  for (const f of list) {
    ctx.globalAlpha = Math.min(1, f.alpha);
    if (f.crystal) {
      const d = f.r * 2.2;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.phase + t * f.spin);
      ctx.drawImage(sprite, -d / 2, -d / 2, d, d);
      ctx.restore();
      continue;
    }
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
