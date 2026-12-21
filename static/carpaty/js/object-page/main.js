// Object page: gallery, price and facts, description, price check against the town, map, similar objects.
import { load, usd, num, safeMount } from '../core.js';
import { areaText, unitOf, unitPrice } from '../area.js';
import { mountGallery } from './gallery.js';
import { mountCompare } from './compare.js';
import { mountLeadForm } from './lead-form.js';
import { mountMortgage } from './mortgage.js';
import { mountExtras } from './extras.js';
import { mountRealMap, searchUrl } from '../realmap/mount.js';
import { card } from '../search-page/results.js';
import { kindOf } from '../search-page/state.js';

const $ = (id) => document.getElementById(id);
const id = +document.body.dataset.objectId || +new URLSearchParams(location.search).get('id');
const objects = await load('objects');
const o = id ? await fetch(`/site-data/obj/${id}.json`).then((r) => (r.ok ? r.json() : null)) : null;

if (!o) {
  $('o-main').innerHTML = `<div class="o-empty wrap"><p class="d">Цього об'єкта вже немає</p><p>Можливо, його продали. Подивіться схожі в пошуку.</p><a class="btn sand" href="/search/">До пошуку</a></div>`;
} else {
  const rent = o.d === 'Оренда';
  $('o-crumbs').innerHTML = `<a href="/">Головна</a><span>/</span><a href="${searchUrl(o.city, rent ? { deal: 'rent' } : {})}">${o.city}</a><span>/</span><span>${o.k || "Об'єкт"}</span>`;
  mountGallery($('o-gallery'), o.imgs, o.t);
  $('o-tag').textContent = `${rent ? 'Оренда' : 'Продаж'} · ${o.k || "Об'єкт"}`;
  $('o-title').textContent = o.t;
  $('o-addr').textContent = o.a;
  $('o-price').innerHTML = `${usd(o.p)}${rent ? '<small> / міс</small>' : ''}`;
  $('o-cur').textContent = o.cur.map((c) => `${num(c.value)} ${c.symbol}`).join(' · ');
  const facts = [
    o.m && ['Площа', areaText(o)], o.rm && ['Кімнат', o.rm],
    unitPrice(o) && [`Ціна за ${unitOf(o)}`, usd(o.p / o.m)], ['Населений пункт', o.city], ['Номер', `#${o.id}`],
  ].filter(Boolean);
  $('o-facts').innerHTML = facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  $('o-sticky-price').innerHTML = $('o-price').innerHTML;
  $('o-desc').innerHTML = o.desc.length ? o.desc.map((p) => `<p>${p}</p>`).join('') : '<p class="muted">Опис готуємо. Зателефонуйте, і менеджер розкаже про об\'єкт.</p>';
  $('o-share').addEventListener('click', async () => {
    const data = { title: o.t, url: location.href };
    if (navigator.share) { try { await navigator.share(data); } catch { /* closed */ } return; }
    await navigator.clipboard?.writeText(location.href);
    $('o-share').textContent = 'Посилання скопійовано';
  });
  mountCompare($('o-compare'), o, objects);
  mountLeadForm($('o-lead'), o);
  if ($('o-channel')) import('./channel-panel.js').then((m) => m.mountChannelPanel($('o-channel'), o));

  const similar = objects.filter((x) => x.id !== o.id && x.d === o.d && kindOf(x.k) === kindOf(o.k))
    .sort((a, b) => (a.city === o.city ? 0 : 1) - (b.city === o.city ? 0 : 1) || Math.abs(Math.log(a.p / o.p)) - Math.abs(Math.log(b.p / o.p)))
    .slice(0, 4);
  $('o-similar').innerHTML = similar.map(card).join('');
  mountMortgage($('o-compare'), o);
  mountExtras(o, objects);

  safeMount($('o-map'), async (n) => {
    if (!o.lat) { n.closest('section').hidden = true; return; }
    const near = objects.filter((x) => x.lat && Math.abs(x.lat - o.lat) < 0.15 && Math.abs(x.lng - o.lng) < 0.2);
    const m = await mountRealMap(n, { objects: near });
    m.map.jumpTo({ center: [o.lng, o.lat], zoom: 14 });
    new window.maplibregl.Marker({ element: Object.assign(document.createElement('div'), { className: 'o-pin' }) }).setLngLat([o.lng, o.lat]).addTo(m.map);
  });
}
