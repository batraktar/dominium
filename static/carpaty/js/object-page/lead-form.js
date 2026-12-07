// «Залишити заявку» on the object page: sends name, phone and the object to the managers
// (Telegram and the admin inbox «Заявки») through /api/consultation/, with the visit's source.
import { track, visitId } from '../analytics.js';

export function mountLeadForm(form, object) {
  if (!form) return;
  const note = form.querySelector('.o-lead__note');
  const button = form.querySelector('button[type="submit"]');
  const say = (text, bad = false) => { note.textContent = text; note.classList.toggle('is-bad', bad); };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    const phone = String(data.get('phone') || '').trim();
    if (!name || phone.replace(/\D/g, '').length < 9) {
      say("Вкажіть ім'я і телефон, щоб менеджер міг передзвонити.", true);
      (name ? form.elements.phone : form.elements.name).focus();
      return;
    }
    const comment = String(data.get('message') || '').trim();
    const body = new URLSearchParams({
      name, phone,
      message: comment || `Хочу переглянути об'єкт #${object.id}: ${object.t}`,
      property: location.origin + location.pathname,
      property_id: String(object.id),
      journey_session_id: visitId(),
    });
    button.disabled = true;
    say('Надсилаємо…');
    try {
      const token = document.getElementById('django-csrf-token')?.value || '';
      const response = await fetch('/api/consultation/', { method: 'POST', credentials: 'same-origin',
        headers: { 'X-CSRFToken': token }, body });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error((json.errors || [])[0] || json.message || 'Не вдалося надіслати.');
      track('consultation', { metadata: { form: 'object_page' } });
      form.reset();
      say('Дякуємо! Заявку отримали, менеджер скоро передзвонить.');
      form.classList.add('is-sent');
    } catch (error) {
      say(`${error.message} Або зателефонуйте: +38 077 003 21 21.`, true);
    } finally {
      button.disabled = false;
    }
  });
}
