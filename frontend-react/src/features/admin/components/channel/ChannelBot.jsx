// The client bot card: the bot's address, how many clients wrote, and the managers' group with topics
// (one topic per client). A staff member connects the group here; only groups the bot was added to are offered.
function ChannelBot({ bot, busy, onSave }) {
  if (!bot) return null
  const forums = bot.groups.filter((g) => g.is_forum)
  const plain = bot.groups.filter((g) => !g.is_forum)
  return (
    <section className="ch-card ch-bot" aria-label="Бот для клієнтів">
      <div className="ch-bot__head">
        <h3>Бот для клієнтів</h3>
        {bot.username ? <a href={`https://t.me/${bot.username}`} target="_blank" rel="noreferrer">@{bot.username}</a> : null}
      </div>
      {!bot.ready ? <p className="ch-error">Бота не підключено на сервері (TELEGRAM_CLIENT_BOT_TOKEN).</p> : null}
      <div className="ch-bot__stats">
        <span><b>{bot.clients}</b> клієнтів писали</span>
        <span><b>{bot.with_phone}</b> залишили номер</span>
      </div>
      {bot.team ? (
        <div className="ch-bot__team">
          <p>Група менеджерів: <b>{bot.team.title || bot.team.id}</b>. Кожен клієнт отримує там свою гілку: його повідомлення
            приходять туди, відповідь у гілці йде клієнту від імені бота. Команди в гілці: <code>!нагадати 2год подзвонити</code>,{' '}
            <code>!статус показ</code>, <code>!нотатка текст</code>.</p>
          <button type="button" className="admin-button admin-button--secondary" disabled={busy}
            onClick={() => onSave({ team_chat_id: null })}>Відключити групу</button>
        </div>
      ) : (
        <div className="ch-bot__team">
          <p>Без групи нові заявки приходять звичним сповіщенням. Щоб вести кожного клієнта в окремій гілці:</p>
          <ol>
            <li>Створіть у Telegram групу, напр. «DOMINIUM · клієнти», і додайте менеджерів.</li>
            <li>Налаштування групи → увімкніть <b>Теми</b>.</li>
            <li>Додайте <b>@{bot.username || 'бота'}</b> адміністратором із правом «Керувати темами».</li>
            <li>Натисніть «Оновити» вгорі сторінки, і група з'явиться нижче.</li>
          </ol>
          {forums.map((g) => (
            <div key={g.id} className="ch-bot__group">
              <span>{g.title}{g.can_manage_topics ? '' : ' · бот ще не адміністратор'}</span>
              <button type="button" className="admin-button admin-button--primary" disabled={busy}
                onClick={() => onSave({ team_chat_id: g.id })}>Зробити групою менеджерів</button>
            </div>
          ))}
          {plain.map((g) => (
            <p key={g.id} className="ch-muted">{g.title}: у групі вимкнені теми, увімкніть їх і натисніть «Оновити».</p>
          ))}
        </div>
      )}
    </section>
  )
}

export default ChannelBot
