// Admin only: publish this object in the agency's Telegram channel from its own page.
// Left: the post as it will look in Telegram (photo, text, two buttons). Right: the text
// to edit, the «Опублікувати» button and what already went out (/api/admin/channel/<id>/).
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const when = (iso) => new Date(iso).toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function historyRow(p) {
  const who = p.auto ? 'автоматично' : (p.author || 'вручну');
  const link = p.url ? ` · <a href="${esc(p.url)}" target="_blank" rel="noopener">відкрити пост</a>` : '';
  const state = p.status === 'sent' ? '<b class="ok">Опубліковано</b>' : `<b class="bad">Не вийшло</b> — ${esc(p.error)}`;
  return `<li><div>${state}</div><span>${when(p.at)} · ${esc(who)}${link}</span></li>`;
}

export async function mountChannelPanel(root, object) {
  const url = `/api/admin/channel/${object.id}/`;
  const res = await fetch(url, { credentials: 'same-origin' });
  if (!res.ok) return; // not an admin any more, or the module is off
  const data = await res.json();
  const sent = data.posts.some((p) => p.status === 'sent');
  root.hidden = false;
  root.innerHTML = `
    <div class="o-adm__head"><span class="o-adm__tag">Видно тільки адміну</span><h2 class="d">Telegram-канал</h2>
      <p>${data.configured ? `Пост піде в канал <b>${esc(data.channel)}</b> від імені бота сайту.` : 'Канал ще не підключено: потрібна адреса каналу і бот адміністратором у ньому. Кнопка запрацює одразу після цього.'}</p></div>
    <div class="o-adm__grid">
      <figure class="tgp" aria-label="Як виглядатиме пост">
        <div class="tgp__msg">${object.imgs?.[0] ? `<img src="${esc(object.imgs[0])}" alt="">` : ''}<p class="tgp__txt"></p></div>
        <div class="tgp__btns"><span>Дивитись на сайті</span><span>Залишити заявку</span></div>
      </figure>
      <form class="o-adm__form">
        <label><span>Текст поста <small class="cnt"></small></span><textarea name="text" rows="11" maxlength="1024">${esc(data.text)}</textarea></label>
        <div class="o-adm__row"><button class="btn sand" type="submit" ${data.configured ? '' : 'disabled'}>${sent ? 'Опублікувати ще раз' : 'Опублікувати в канал'}</button>
          <button class="btn ghost-l o-adm__reset" type="button">Текст за замовчуванням</button></div>
        <p class="o-adm__note" role="status" aria-live="polite">${sent ? 'Цей об\'єкт уже був у каналі. Повтор створить новий пост.' : 'Посилання в кнопках має мітку Telegram, заявки з поста видно в «Заявках».'}</p>
        <ul class="o-adm__hist">${data.posts.map(historyRow).join('')}</ul>
      </form>
    </div>`;
  const form = root.querySelector('form');
  const area = form.elements.text;
  const txt = root.querySelector('.tgp__txt');
  const cnt = root.querySelector('.cnt');
  const note = root.querySelector('.o-adm__note');
  const sync = () => {
    txt.textContent = area.value;
    cnt.textContent = `${area.value.length} / 1024`;
    area.style.height = 'auto';
    area.style.height = `${area.scrollHeight + 4}px`; // the whole text is visible, no inner scroll
  };
  area.addEventListener('input', sync);
  root.querySelector('.o-adm__reset').addEventListener('click', () => { area.value = data.text; sync(); });
  sync();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const button = form.querySelector('[type=submit]');
    if (!area.value.trim()) { note.textContent = 'Текст порожній.'; return; }
    button.disabled = true;
    note.textContent = 'Публікуємо…';
    try {
      const r = await fetch(url, { method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-CSRFToken': document.getElementById('django-csrf-token')?.value || '' },
        body: JSON.stringify({ text: area.value }) });
      const json = await r.json().catch(() => ({}));
      const post = json.post;
      if (post) form.querySelector('.o-adm__hist').insertAdjacentHTML('afterbegin', historyRow(post));
      note.textContent = post?.status === 'sent' ? 'Готово, пост у каналі.' : `Не вийшло: ${post?.error || 'помилка сервера'}`;
      if (post?.status === 'sent') button.textContent = 'Опублікувати ще раз';
    } catch {
      note.textContent = 'Немає зв\'язку з сайтом. Спробуйте ще раз.';
    } finally {
      button.disabled = false;
    }
  });
}
