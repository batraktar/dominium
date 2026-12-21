// Shared helpers: data loading, number format, motion preference.
import { dataUrl } from './routes.js';
import { areaText } from './area.js';
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const cache = {};
export function load(name) {
  cache[name] ??= fetch(dataUrl(name)).then((r) => {
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    return r.json();
  });
  return cache[name];
}

export const usd = (n) => `${Math.round(n).toLocaleString('uk-UA').replace(/ /g, ' ')} $`;
export const num = (n) => Math.round(n).toLocaleString('uk-UA').replace(/ /g, ' ');

export function el(tag, attrs = {}, html = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (html) node.innerHTML = html;
  return node;
}

export function svg(tag, attrs = {}) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

export function cardHTML(x) {
  const deal = x.k === 'Квартира' ? 'Квартира' : x.k;
  return `<a class="card" href="${x.u}" target="_blank" rel="noopener">
    <div class="ph"><img src="${x.th || x.img}" alt="${x.t}" loading="lazy" decoding="async"></div>
    <span class="tag">${deal} · ${x.city}</span>
    <div class="bd"><div class="pr">${usd(x.p)}</div>
    <div class="meta">${[areaText(x), x.rm && `${x.rm} кімн.`, x.a].filter(Boolean).join(' · ')}</div></div></a>`;
}

// GSAP comes from classic <script> tags; register plugins once.
export function gsapReady() {
  const { gsap, ScrollTrigger, DrawSVGPlugin, SplitText } = window;
  if (!gsap) return null;
  gsap.registerPlugin(...[ScrollTrigger, DrawSVGPlugin, SplitText].filter(Boolean));
  return gsap;
}

// Run a mount function and show a calm message instead of a blank block if it fails.
export async function safeMount(node, fn) {
  if (!node) return;
  try { await fn(node); } catch (err) {
    console.error(err);
    node.innerHTML = '<p class="note">Демо не завантажилось. Оновіть сторінку.</p>';
  }
}
