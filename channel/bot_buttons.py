"""Inline buttons of the client bot (callback_query): the matching steps (pick.py) and
«Хочу показ», which ties the client to the object and asks for the phone."""
from house.models import Property
from house.services.crm_import_policy import public_properties_queryset

from . import client_api, pick, showing, team
from .models import BotChat


def _answer(query_id: str, text: str = "") -> None:
    client_api.try_call("answerCallbackQuery", {"callback_query_id": query_id, "text": text[:190]})


def want(chat: BotChat, prop_id: str) -> str:
    from .bot import SHARE, say  # bot imports this module
    prop = public_properties_queryset(Property.objects.all()).filter(pk=prop_id).first() if prop_id.isdigit() else None
    if not prop:
        return "Цей об'єкт уже недоступний"
    chat.property = prop
    chat.save(update_fields=["property", "updated_at"])
    if chat.lead and chat.lead.phone:
        team.ensure_topic(chat, f"🙋 Клієнт хоче показ: {prop.title.strip()[:80]}")
        showing.offer_days(chat, f"«{prop.title.strip()}». Коли зручно подивитися?")
        return "Передали менеджеру"
    say(chat.chat_id, f"Чудово, «{prop.title.strip()}». Натисніть «Надіслати номер», і менеджер "
                      "домовиться з вами про показ.", SHARE)
    return ""


def handle_callback(query: dict) -> None:
    sender = query.get("from") or {}
    message = query.get("message") or {}
    data = query.get("data") or ""
    room = (message.get("chat") or {}).get("id")
    if room and room == team.team_chat_id():
        from .team_buttons import handle as team_handle  # team_buttons imports showing, which imports team
        _answer(query.get("id", ""), team_handle(query) or "")
        return
    if (message.get("chat") or {}).get("type") != "private" or not sender.get("id"):
        _answer(query.get("id", ""))
        return
    chat, _ = BotChat.objects.select_related("lead", "property").get_or_create(chat_id=message["chat"]["id"])
    note = None
    if data.startswith("pk:w:"):
        note = want(chat, data[5:])
    elif data == "pk:sub":
        chat.pick = {**(chat.pick or {}), "subscribed": True}
        chat.save(update_fields=["pick", "updated_at"])
        client_api.try_call("sendMessage", {"chat_id": chat.chat_id, "text": f"🔔 Готово: напишемо, щойно з'явиться "
                            f"новий об'єкт під запит «{pick.summary(chat.pick)}». Вимкнути: /stop"})
        note = "Підписку ввімкнено"
    elif data.startswith("sh:"):
        note = showing.on_client(chat, data, message.get("message_id") or 0)
    elif data.startswith("pk:"):
        note = pick.on_callback(chat, data, message.get("message_id") or 0)
    _answer(query.get("id", ""), note or "")
