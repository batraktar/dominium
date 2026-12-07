"""The client side of the site's bot: the channel button «Залишити заявку» opens it with the
object (/start p<id>), the client shares the phone with one tap, the lead lands in the admin
«Заявки» and the managers get the usual Telegram notice. Later messages go to the lead as notes."""
import json
import logging
import re
from datetime import timedelta

from django.utils import timezone

from crm.models import Lead, LeadNote
from crm.telegram import send_to_managers
from house.models import Property
from house.services.crm_import_policy import public_properties_queryset

from . import telegram_api
from .compose import PHONE, _price, object_link, plain, site_url
from .models import BotChat

logger = logging.getLogger(__name__)
SHARE = {"keyboard": [[{"text": "📱 Надіслати номер", "request_contact": True}]],
         "resize_keyboard": True, "one_time_keyboard": True}
SITE = {"inline_keyboard": [[{"text": "Усі об'єкти на сайті",
                              "url": site_url("/?utm_source=telegram&utm_medium=bot&utm_campaign=lead")}]]}


def say(chat_id: int, text: str, markup: dict | None = None) -> None:
    data = {"chat_id": chat_id, "text": plain(text)}
    if markup:
        data["reply_markup"] = json.dumps(markup)
    try:
        telegram_api._call("sendMessage", data)
    except telegram_api.ChannelError as exc:
        logger.warning("Бот не відповів клієнту %s: %s", chat_id, exc)


def _property(payload: str):
    match = re.fullmatch(r"p(\d+)", payload or "")
    if not match:
        return None
    return public_properties_queryset(Property.objects.select_related("deal_type")).filter(pk=match.group(1)).first()


def _phone(text: str) -> str:
    digits = re.sub(r"\D", "", text or "")
    if len(digits) == 10 and digits.startswith("0"):
        digits = "38" + digits
    return f"+{digits}" if 11 <= len(digits) <= 13 else ""


def _manager(prop) -> str:
    if not prop:
        return ""
    external = prop.external_sources.filter(source="realtsoft").first()
    return external.crm_manager_name.strip() if external else ""


def start(chat: BotChat, payload: str) -> None:
    prop = _property(payload)
    chat.property = prop
    chat.save()
    if prop:
        where = f" · {prop.address.strip()}" if prop.address else ""
        text = (f"Вітаємо! Це DOMINIUM, нерухомість Закарпаття.\n\nВас цікавить:\n{prop.title.strip()}\n"
                f"{_price(prop)}{where}\n\nНатисніть «Надіслати номер» нижче, і менеджер зателефонує, "
                "відповість на питання та домовиться про перегляд.")
    else:
        text = ("Вітаємо! Це DOMINIUM, нерухомість Закарпаття.\n\nНатисніть «Надіслати номер» нижче або напишіть, "
                "що шукаєте: менеджер зателефонує і підбере варіанти.")
    say(chat.chat_id, text, SHARE)


def take_phone(chat: BotChat, phone: str, user: dict) -> None:
    recent = chat.lead and chat.lead.phone == phone and chat.lead.property_id == chat.property_id \
        and chat.lead.created_at > timezone.now() - timedelta(days=1)
    if recent:
        say(chat.chat_id, "Ваш номер уже в нас, менеджер зателефонує найближчим часом.", {"remove_keyboard": True})
        return
    prop = chat.property
    name = " ".join(p for p in (user.get("first_name"), user.get("last_name")) if p).strip()
    username = user.get("username") or ""
    manager = _manager(prop)
    lead = Lead.objects.create(
        name=name[:150], phone=phone, channel="messenger", property=prop,
        property_url=object_link(prop, "bot")[:500] if prop else "", source_label="Telegram-бот",
        utm_source="telegram", utm_medium="bot", utm_campaign="channel" if prop else "direct",
        message="Заявка через Telegram-бота" + (f" (@{username})" if username else ""), crm_manager_name=manager[:150])
    chat.lead, chat.name, chat.username = lead, name[:150], username[:100]
    chat.save()
    lines = ["📩 Нова заявка з Telegram-бота", f"👤 Ім'я: {name or 'не вказано'}", f"📞 Телефон: {phone}"]
    if username:
        lines.append(f"💬 Telegram: @{username}")
    lines.append(f"🔗 Об'єкт: {object_link(prop, 'bot')}" if prop else "🔗 Об'єкт: не обрано (загальний запит)")
    if manager:
        lines.append(f"🧑‍💼 Менеджер: {manager}")
    send_to_managers("\n".join(lines))
    say(chat.chat_id, f"Дякуємо! Заявку прийнято, менеджер зателефонує найближчим часом.\n\n"
                      f"Якщо зручніше самим: 📞 {PHONE}", {"remove_keyboard": True})
    say(chat.chat_id, "Поки чекаєте, можна подивитися інші об'єкти:", SITE)


def note(chat: BotChat, text: str) -> None:
    if chat.lead:
        LeadNote.objects.create(lead=chat.lead, text=f"Повідомлення в боті: {text[:2000]}")
        who = chat.name or (f"@{chat.username}" if chat.username else "клієнт")
        send_to_managers(f"💬 {who} ({chat.lead.phone}) написав у боті:\n{text[:1500]}")
        say(chat.chat_id, "Передали менеджеру, він відповість телефоном.")
    else:
        say(chat.chat_id, "Щоб менеджер зателефонував, натисніть «Надіслати номер» або напишіть номер "
                          "у форматі 0XX XXX XX XX.", SHARE)


def handle(update: dict) -> None:
    message = update.get("message") or {}
    sender = message.get("from") or {}
    if (message.get("chat") or {}).get("type") != "private" or sender.get("is_bot"):
        return  # managers' groups and channels are not clients
    chat, _ = BotChat.objects.get_or_create(chat_id=message["chat"]["id"])
    text = (message.get("text") or "").strip()
    contact = message.get("contact")
    if text.startswith("/start"):
        start(chat, text[6:].strip())
    elif contact and contact.get("phone_number"):
        take_phone(chat, _phone(contact["phone_number"]) or contact["phone_number"], sender)
    elif _phone(text) and len(re.sub(r"\d", "", text)) <= 6:
        take_phone(chat, _phone(text), sender)
    elif text:
        note(chat, text)
