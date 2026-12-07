// Today's slots as raised tiles (done / failed / due / later / off) plus the counters and «publish next now».
const STATE = {
  done: ['Опубліковано', 'ri-check-line'], failed: ['Не вийшло', 'ri-error-warning-line'],
  due: ['Зараз', 'ri-flashlight-line'], later: ['Чекає', 'ri-time-line'],
  missed: ['Пропущено', 'ri-skip-forward-line'], off: ['Вихідний', 'ri-moon-line'],
}

function ChannelToday({ data, busy, onNext }) {
  const s = data.settings
  const doneToday = data.today.filter((slot) => slot.state === 'done').length
  return (
    <section className="ch-today" aria-label="Сьогодні в каналі">
      <div className="ch-today__head">
        <div>
          <span className={`ch-badge ${s.autopost ? 'is-on' : ''}`}>{s.autopost ? 'Фабрика працює сама' : 'Фабрика на паузі'}</span>
          <h2>{data.configured ? `Канал ${data.channel}` : 'Telegram-канал'}</h2>
        </div>
        <div className="ch-stats">
          <div><b>{doneToday}/{s.max_per_day}</b><span>сьогодні</span></div>
          <div><b>{data.queue.length}{data.queue.length >= 8 ? '+' : ''}</b><span>у черзі</span></div>
          <div><b>{data.sent_total}</b><span>усього постів</span></div>
        </div>
      </div>
      <ol className="ch-slots">
        {data.today.map((slot) => {
          const [label, icon] = STATE[slot.state] || STATE.later
          return (
            <li key={slot.slot} className={`ch-slot ch-slot--${slot.state}`}>
              <i className={icon} aria-hidden="true"></i>
              <b>{slot.at || slot.slot}</b>
              <span>{label}</span>
            </li>
          )
        })}
      </ol>
      <div className="ch-today__foot">
        <button type="button" className="admin-button admin-button--primary" disabled={busy || !data.configured || !data.queue.length}
          onClick={onNext}>
          <i className="ri-send-plane-line" aria-hidden="true"></i> Опублікувати наступний зараз
        </button>
        <span className="ch-muted">Час київський, у кожному слоті своя випадкова хвилина. Слот, пропущений більше ніж на півтори години, пізніше не публікується.</span>
      </div>
    </section>
  )
}

export default ChannelToday
