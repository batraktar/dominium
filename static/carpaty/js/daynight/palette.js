// Colours of the evening scene at five moments of the day; the scene mixes the two nearest moments.
// t = 0 is early afternoon, 1 is deep night.
const ROLES = ['skyTop', 'skyMid', 'skyBot', 'sun', 'far', 'mid', 'near', 'mist', 'ground', 'tree', 'wood', 'woodD', 'gable', 'roof', 'stone', 'door', 'cloud', 'glass'];
const KEYS = [
  [0, '#78adc4 #b5d3d6 #e6ecdc #fff3cc #91b1b3 #6f9493 #4b736e #e6ecdc #7f9c72 #2e5a51 #c08f5c #8a6240 #cfa274 #1f4046 #bdb4a2 #6e4a2e #ffffff #d6e6e6'],
  [0.42, '#6a9cbb #e4c79c #f5d59a #ffd27a #9ea79c #7a8a76 #55695a #f3d9a8 #8a8f5e #33503f #cc8f55 #8f5c36 #d99d62 #23383b #c9b394 #6a4329 #ffe7c2 #f2dcae'],
  [0.6, '#3c5a84 #d8896a #f4a25d #ff8a3d #6f6a7e #4f5566 #36434a #e7a27a #4f5a46 #263a37 #a06a45 #6b4430 #b07548 #1a2a30 #9d8a7c #4a3022 #f1a98a #f0b47c'],
  [0.78, '#1b2a4a #3f4a72 #8a6a86 #ff7a30 #3a4560 #2c3650 #1f2b3c #5d5a78 #26323a #16232b #5e4a48 #3d2f33 #6a5250 #11191f #5a5660 #2a1f22 #6a6a8a #ffcf73'],
  [1, '#060e1d #0e1d33 #1d3346 #ff7a30 #1a2b3a #142331 #0e1a25 #1f3242 #0f1c22 #0a141a #3a3433 #262124 #423a38 #0a1014 #3a3a40 #1b1517 #2a3548 #ffc865'],
].map(([t, s]) => [t, s.split(' ').map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)))]);

const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
export const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

export function colours(t) {
  let i = 0;
  while (i < KEYS.length - 2 && t > KEYS[i + 1][0]) i++;
  const [t0, a] = KEYS[i], [t1, b] = KEYS[i + 1];
  const k = smooth(0, 1, (t - t0) / (t1 - t0));
  const out = {};
  ROLES.forEach((r, j) => { out[r] = hex(a[j].map((v, n) => v + (b[j][n] - v) * k)); });
  return out;
}

// clock and name of the moment for the readout under the scene
export function moment(t) {
  const m = Math.round((13 * 60 + t * 600) / 5) * 5;
  const clock = `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const name = t < 0.3 ? 'День' : t < 0.52 ? 'Золота година' : t < 0.66 ? 'Захід сонця' : t < 0.84 ? 'Сутінки' : 'Ніч';
  return { clock, name };
}
