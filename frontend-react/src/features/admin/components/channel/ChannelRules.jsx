// The factory rules: on/off, posting times (Kyiv), weekdays, daily cap, what to post,
// how fresh it must be and what share of articles goes as Telegraph pages.
import { useState } from 'react'

const DAYS = [['1', 'Пн'], ['2', 'Вт'], ['3', 'Ср'], ['4', 'Чт'], ['5', 'Пт'], ['6', 'Сб'], ['7', 'Нд']]

function ChannelRules({ settings, busy, onSave }) {
  const [form, setForm] = useState(settings)
  const [newTime, setNewTime] = useState('')

  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }))
  const times = form.times ? form.times.split(',') : []
  const addTime = () => {
    if (!/^\d{1,2}:\d{2}$/.test(newTime)) return
    set('times', [...new Set([...times, newTime.padStart(5, '0')])].sort().join(','))
    setNewTime('')
  }
  const toggleDay = (d) => set('weekdays', form.weekdays.includes(d) ? form.weekdays.replace(d, '') : [...form.weekdays, d].sort().join(''))
  const changed = JSON.stringify(form) !== JSON.stringify(settings)

  return (
    <form className="ch-card ch-rules" onSubmit={(event) => { event.preventDefault(); onSave(form) }}>
      <h3>Правила фабрики</h3>
      <label className="ch-switch">
        <input type="checkbox" checked={form.autopost} onChange={(e) => set('autopost', e.target.checked)} />
        <span aria-hidden="true"></span> Працює сама за розкладом
      </label>

      <fieldset>
        <legend>Коли публікувати (час Києва, один пост на час)</legend>
        <div className="ch-times">
          {times.map((t) => (
            <span key={t} className="ch-time">{t}
              <button type="button" aria-label={`Прибрати ${t}`} onClick={() => set('times', times.filter((x) => x !== t).join(','))}>×</button>
            </span>
          ))}
          <input type="time" value={newTime} onChange={(e) => setNewTime(e.target.value)} aria-label="Новий час" />
          <button type="button" className="admin-button admin-button--secondary" onClick={addTime} disabled={!newTime}>Додати час</button>
        </div>
        <div className="ch-days" role="group" aria-label="Дні тижня">
          {DAYS.map(([d, label]) => (
            <button key={d} type="button" aria-pressed={form.weekdays.includes(d)} className={form.weekdays.includes(d) ? 'is-on' : ''}
              onClick={() => toggleDay(d)}>{label}</button>
          ))}
        </div>
        <label className="ch-range">
          <span>Випадкова хвилина: від часу слота до <b>+{form.random_minutes} хв</b></span>
          <input type="range" min="0" max="55" step="5" value={form.random_minutes} onChange={(e) => set('random_minutes', Number(e.target.value))} />
          <small>Щоб пости не виходили рівно о 9:00 щодня, як у робота.</small>
        </label>
        <label className="ch-num">Не більше постів на день
          <input type="number" min="1" max="24" value={form.max_per_day} onChange={(e) => set('max_per_day', e.target.value)} />
        </label>
      </fieldset>

      <fieldset>
        <legend>Що публікувати</legend>
        <label className="ch-check"><input type="checkbox" checked={form.post_objects} onChange={(e) => set('post_objects', e.target.checked)} />
          Нові об'єкти, додані за <input type="number" min="1" max="60" value={form.object_days} onChange={(e) => set('object_days', e.target.value)} /> дн.</label>
        <label className="ch-check"><input type="checkbox" checked={form.post_articles} onChange={(e) => set('post_articles', e.target.checked)} />
          Наші статті з сайту, опубліковані за <input type="number" min="1" max="365" value={form.article_days} onChange={(e) => set('article_days', e.target.value)} /> дн.</label>
        <label className="ch-range">
          <span>Статей сторінкою Telegraph: <b>{form.telegraph_share}%</b></span>
          <input type="range" min="0" max="100" step="10" value={form.telegraph_share} onChange={(e) => set('telegraph_share', Number(e.target.value))} />
          <small>Решта посиланням на сайт. Telegraph відкривається прямо в Telegram, сайт приводить відвідувачів і заявки.</small>
        </label>
        <label className="ch-check"><input type="checkbox" checked={form.post_news} onChange={(e) => set('post_news', e.target.checked)} />
          Новини ринку з інших видань за <input type="number" min="1" max="14" value={form.news_days} onChange={(e) => set('news_days', e.target.value)} /> дн.</label>
        <label className="ch-sources">
          <span>Джерела новин (RSS, по одному в рядку)</span>
          <textarea rows="5" value={form.news_sources} onChange={(e) => set('news_sources', e.target.value)} spellCheck="false" />
          <small>Беремо тільки заголовки про житло, ціни, оренду, іпотеку, новобудови; про Закарпаття першими. Новини про обстріли відсіюються. У канал іде заголовок, джерело і кнопка «Читати новину».</small>
        </label>
      </fieldset>

      <button type="submit" className="admin-button admin-button--primary" disabled={busy || !changed}>Зберегти правила</button>
    </form>
  )
}

export default ChannelRules
