// Photo gallery: one large photo and four thumbnails; any photo opens a full-screen viewer
// with arrows, keyboard and swipe.
export function mountGallery(node, imgs, alt) {
  const more = imgs.length - 5;
  node.innerHTML = imgs.slice(0, 5).map((src, i) => `<button class="g-i g-${i}" type="button" data-i="${i}" aria-label="Фото ${i + 1} з ${imgs.length}">
    <img src="${src}" alt="${i ? '' : alt}" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async">
    ${i === 4 && more > 0 ? `<span class="g-more">+${more} фото</span>` : ''}</button>`).join('')
    + `<button class="g-all" type="button" data-i="0">${imgs.length > 1 ? `Усі ${imgs.length} фото` : "Відкрити фото"}</button>`;
  node.classList.add(`g-n${Math.min(5, imgs.length)}`);

  const box = document.createElement('div');
  box.className = 'lb';
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Фото об\'єкта');
  box.innerHTML = `<button class="lb-x" type="button" aria-label="Закрити">×</button>
    <button class="lb-p" type="button" aria-label="Попереднє фото">‹</button><img alt=""><button class="lb-n" type="button" aria-label="Наступне фото">›</button>
    <span class="lb-c"></span>`;
  document.body.append(box);
  const img = box.querySelector('img');
  let at = 0;
  const show = (i) => {
    at = (i + imgs.length) % imgs.length;
    img.src = imgs[at];
    img.alt = `${alt} — фото ${at + 1} з ${imgs.length}`;
    box.querySelector('.lb-c').textContent = `${at + 1} / ${imgs.length}`;
    new Image().src = imgs[(at + 1) % imgs.length];
  };
  let opener = null;
  const open = (i) => { opener = document.activeElement; show(i); box.hidden = false; document.body.style.overflow = 'hidden'; box.querySelector('.lb-x').focus(); };
  // focus goes back to the photo that opened the viewer
  const close = () => { box.hidden = true; document.body.style.overflow = ''; opener?.focus?.(); };
  node.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) open(+b.dataset.i); });
  box.addEventListener('click', (e) => {
    if (e.target.closest('.lb-x') || e.target === box) close();
    else if (e.target.closest('.lb-p')) show(at - 1);
    else if (e.target.closest('.lb-n')) show(at + 1);
  });
  addEventListener('keydown', (e) => {
    if (box.hidden) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') show(at - 1);
    if (e.key === 'ArrowRight') show(at + 1);
    if (e.key === 'Tab') { // keep Tab inside the viewer
      const els = [...box.querySelectorAll('button')];
      const i = els.indexOf(document.activeElement);
      e.preventDefault();
      els[(i + (e.shiftKey ? -1 : 1) + els.length) % els.length].focus();
    }
  });
  let x0 = null;
  box.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  box.addEventListener('touchend', (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 40) show(at + (dx < 0 ? 1 : -1));
    x0 = null;
  });
}
