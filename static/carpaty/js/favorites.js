// Saved objects («Обране») for the «Карпати» pages: one heart button for every card and the
// object page, the counter in the top bar, and the toggle through the site's own like API.
// A guest who taps a heart is asked to sign in and comes back to the same page.
const readIds = () => {
  try { return new Set((JSON.parse(document.getElementById('carpaty-liked')?.textContent || '[]')).map(Number)); }
  catch { return new Set(); }
};

const liked = readIds();
export const signedIn = () => document.body.dataset.auth === '1';
export const isLiked = (id) => liked.has(Number(id));

const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.4 4.6 13.3A4.9 4.9 0 0 1 12 6.9a4.9 4.9 0 0 1 7.4 6.4z"/></svg>';

// `big` adds the word next to the heart (object page).
export function heart(id, big = false) {
  const on = isLiked(id);
  return `<button type="button" class="fav${big ? ' fav--big' : ''}" data-fav="${Number(id)}" aria-pressed="${on}"
    aria-label="${on ? 'Прибрати з обраного' : 'Зберегти в обране'}">${ICON}${big ? `<span>${on ? 'В обраному' : 'Зберегти'}</span>` : ''}</button>`;
}

function paint(id) {
  const on = isLiked(id);
  for (const b of document.querySelectorAll(`.fav[data-fav="${id}"]`)) {
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', on ? 'Прибрати з обраного' : 'Зберегти в обране');
    const word = b.querySelector('span');
    if (word) word.textContent = on ? 'В обраному' : 'Зберегти';
  }
  for (const c of document.querySelectorAll('[data-fav-count]')) {
    c.textContent = liked.size ? String(liked.size) : '';
    c.hidden = !liked.size;
  }
}

function toast(text) {
  let t = document.getElementById('fav-toast');
  if (!t) {
    t = Object.assign(document.createElement('div'), { id: 'fav-toast', className: 'fav-toast' });
    t.setAttribute('role', 'status');
    document.body.append(t);
  }
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('on'), 2200);
}

async function toggle(id, askLogin) {
  if (!signedIn()) { askLogin('Увійдіть, щоб зберігати об\'єкти в обране.'); return; }
  const csrf = document.getElementById('django-csrf-token')?.value || '';
  try {
    const r = await fetch(`/api/like/${id}/`, { method: 'POST', credentials: 'same-origin', headers: { 'X-CSRFToken': csrf } });
    if (r.status === 401 || r.status === 403) { askLogin('Увійдіть ще раз, щоб зберегти об\'єкт.'); return; }
    if (!r.ok) throw new Error(String(r.status));
    const { status } = await r.json();
    if (status === 'liked') liked.add(id); else liked.delete(id);
    paint(id);
    toast(status === 'liked' ? 'Додано в обране' : 'Прибрано з обраного');
    document.dispatchEvent(new CustomEvent('fav:change', { detail: { id, on: status === 'liked' } }));
  } catch {
    toast('Не вдалося зберегти. Спробуйте ще раз.');
  }
}

export function mountFavorites(askLogin) {
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.fav[data-fav]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    toggle(Number(b.dataset.fav), askLogin);
  });
  for (const b of document.querySelectorAll('.fav[data-fav]')) paint(Number(b.dataset.fav));
  paint(-1);
}
