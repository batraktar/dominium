"""Booking a viewing from the client bot: the client picks a day and an hour with buttons,
the lead gets the time as its next step, and the managers confirm or ask for another time
with one tap in the client's topic. Without the managers' group they get a plain notice."""
from datetime import datetime, timedelta

from django.utils import timezone

from crm.models import Lead, LeadNote
from crm.telegram import send_to_managers

from . import client_api, team
from .models import BotChat
from .schedule import KYIV

DAYS = 6
HOURS = (10, 12, 14, 16, 18)
WEEKDAY = ("Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Нд")


def _kb(rows) -> dict:
    return {"inline_keyboard": rows}


def _when(dt: datetime) -> str:
    return f"{WEEKDAY[dt.weekday()]} {dt:%d.%m} о {dt:%H:%M}"


def offer_days(chat: BotChat, text: str = "Коли зручно подивитися об'єкт?") -> None:
    today = timezone.now().astimezone(KYIV).date()
    days = [today + timedelta(days=i) for i in range(DAYS)]
    if timezone.now().astimezone(KYIV).hour >= HOURS[-1]:
        days = days[1:]
    buttons = [{"text": f"{WEEKDAY[d.weekday()]} {d:%d.%m}", "callback_data": f"sh:d:{d:%Y%m%d}"} for d in days]
    rows = [buttons[i:i + 3] for i in range(0, len(buttons), 3)]
    rows.append([{"text": "Домовлюсь із менеджером", "callback_data": "sh:x"}])
    client_api.try_call("sendMessage", {"chat_id": chat.chat_id, "text": text, "reply_markup": _kb(rows)})


def offer_hours(chat: BotChat, day: str, mid: int) -> None:
    date = datetime.strptime(day, "%Y%m%d").date()
    now = timezone.now().astimezone(KYIV)
    hours = [h for h in HOURS if date > now.date() or h > now.hour + 1]
    rows = [[{"text": f"{h}:00", "callback_data": f"sh:t:{day}{h:02d}"} for h in hours]] if hours else []
    rows.append([{"text": "← Інший день", "callback_data": "sh:back"}])
    client_api.try_call("editMessageText", {"chat_id": chat.chat_id, "message_id": mid, "reply_markup": _kb(rows),
                                            "text": f"{WEEKDAY[date.weekday()]} {date:%d.%m}. Яка година?"})


def book(chat: BotChat, stamp: str, mid: int) -> str:
    at = datetime.strptime(stamp, "%Y%m%d%H").replace(tzinfo=KYIV)
    lead = chat.lead
    if not lead:
        return "Спершу надішліть номер, щоб менеджер міг підтвердити"
    what = f"Показ: {chat.property.title.strip()[:150]}" if chat.property else "Показ"
    Lead.objects.filter(pk=lead.pk).update(next_action_at=at, next_action=what[:200], reminded_at=None)
    LeadNote.objects.create(lead=lead, text=f"Клієнт у боті обрав час показу: {_when(at)}")
    client_api.try_call("editMessageText", {"chat_id": chat.chat_id, "message_id": mid,
                                            "text": f"🗓 Записали бажаний час: {_when(at)}.\nМенеджер підтвердить тут, "
                                                    "у цьому чаті."})
    buttons = _kb([[{"text": "✅ Підтвердити", "callback_data": f"sh:ok:{chat.chat_id}:{stamp}"},
                    {"text": "🔁 Інший час", "callback_data": f"sh:no:{chat.chat_id}"}]])
    text = f"🗓 Клієнт хоче показ {_when(at)}"
    if chat.topic_id and team.team_chat_id() and team.post(chat, text, buttons):
        return "Записали"
    send_to_managers(f"{text}\n👤 {chat.name or 'Клієнт'} · {lead.phone}\n🏡 {what}")
    return "Записали"


def manager_answer(data: str, manager: str, group_message: dict) -> str:
    """«sh:ok:<chat>:<stamp>» / «sh:no:<chat>» pressed in the managers' group."""
    parts = data.split(":")
    chat = BotChat.objects.select_related("lead").filter(chat_id=int(parts[2])).first() if parts[2].lstrip("-").isdigit() else None
    if not chat:
        return "Клієнта не знайдено"
    if parts[1] == "ok":
        at = datetime.strptime(parts[3], "%Y%m%d%H").replace(tzinfo=KYIV)
        client_api.try_call("sendMessage", {"chat_id": chat.chat_id, "text": f"✅ Показ підтверджено: {_when(at)}. "
                                            "Менеджер напише адресу і як зустрітися."})
        if chat.lead:
            Lead.objects.filter(pk=chat.lead.pk).update(status="showing")
            LeadNote.objects.create(lead=chat.lead, text=f"{manager}: підтвердив показ {_when(at)}")
        done = f"✅ {manager} підтвердив показ {_when(at)}"
    else:
        offer_days(chat, "Менеджер просить обрати інший час. Коли вам зручно?")
        done = f"🔁 {manager} попросив клієнта обрати інший час"
    client_api.try_call("editMessageText", {"chat_id": group_message["chat"]["id"],
                                            "message_id": group_message["message_id"],
                                            "text": f"{group_message.get('text', '')}\n\n{done}"})
    return "Готово"


def on_client(chat: BotChat, data: str, mid: int) -> str:
    _, key, *rest = data.split(":")
    if key == "d" and rest:
        offer_hours(chat, rest[0], mid)
    elif key == "t" and rest:
        return book(chat, rest[0], mid)
    elif key == "back":
        client_api.try_call("deleteMessage", {"chat_id": chat.chat_id, "message_id": mid})
        offer_days(chat)
    elif key == "x":
        client_api.try_call("editMessageText", {"chat_id": chat.chat_id, "message_id": mid,
                                                "text": "Добре, менеджер зателефонує і домовиться про зручний час."})
    return ""
