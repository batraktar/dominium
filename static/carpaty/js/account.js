// Sign-in window of the «Карпати» pages: opened from the top bar, by a heart for a guest, or by a
// link with ?login=1 (the site sends visitors there after a failed sign-in). After signing in the
// visitor returns to the page they were on.
import { mountFavorites } from './favorites.js';

const dlg = document.getElementById('login-dlg');
const here = () => `${location.pathname}${location.search.replace(/([?&])login=1(&|$)/, '$1').replace(/[?&]$/, '')}`;

function open(reason, keepNext = false) {
  if (!dlg) return;
  const input = dlg.querySelector('input[name=next]');
  const next = (keepNext && input.value) || here();
  input.value = next;
  const google = dlg.querySelector('[data-google]');
  google.href = `${google.dataset.base}?next=${encodeURIComponent(next)}`;
  const why = dlg.querySelector('[data-why]');
  why.textContent = reason || '';
  why.hidden = !reason;
  if (!dlg.open) dlg.showModal();
}

if (dlg) {
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg || e.target.closest('[data-close]')) dlg.close();
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-open-login]')) { e.preventDefault(); open(); }
  });
  const eye = dlg.querySelector('[data-eye]');
  eye?.addEventListener('click', () => {
    const pw = dlg.querySelector('input[name=password]');
    pw.type = pw.type === 'password' ? 'text' : 'password';
    eye.setAttribute('aria-pressed', String(pw.type === 'text'));
  });
  if (dlg.dataset.open === '1' || new URLSearchParams(location.search).get('login') === '1') open('', true);
}

mountFavorites(open);
