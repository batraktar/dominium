"""Buttons under the client card in the managers' group: status and reminder in one tap,
the same actions as the «!статус» / «!нагадати» commands (team_commands.run)."""
from . import client_api, showing, team
from .models import BotChat
from .team_commands import run

KB = {"inline_keyboard": [
    [{"text": "🟡 У роботі", "callback_data": "st:у роботі"}, {"text": "🏠 Показ", "callback_data": "st:показ"}],
    [{"text": "🤝 Угода", "callback_data": "st:угода"}, {"text": "❌ Відмова", "callback_data": "st:відмова"}],
    [{"text": "⏰ Через 2 год", "callback_data": "rm:2год"}, {"text": "⏰ Завтра 10:00", "callback_data": "rm:завтра 10:00"}],
]}


def _manager(sender: dict) -> str:
    return " ".join(p for p in (sender.get("first_name"), sender.get("last_name")) if p) or "Менеджер"


def handle(query: dict) -> str:
    """A button pressed in the managers' group; returns the short notice for answerCallbackQuery."""
    data, sender, message = query.get("data") or "", query.get("from") or {}, query.get("message") or {}
    if data.startswith("sh:"):
        return showing.manager_answer(data, _manager(sender), message)
    chat = BotChat.objects.select_related("lead", "property").filter(topic_id=message.get("message_thread_id")).first()
    if not chat:
        return "Гілку клієнта не знайдено"
    if data.startswith("st:"):
        reply = run(chat, f"!статус {data[3:]}", sender)
    elif data.startswith("rm:"):
        reply = run(chat, f"!нагадати {data[3:]} зв'язатися з клієнтом", sender)
    else:
        return ""
    team.post(chat, f"{_manager(sender)}: {reply}")
    return reply[:190]
