"""The client bot: the channel button «Залишити заявку» opens it with the object (/start p<id>),
the client shares the phone with one tap and the lead lands in the admin «Заявки».
With a managers' group connected every client gets a topic there (team.py): the conversation
goes both ways through it. Without the group the managers get the old Telegram notice."""
import re
from datetime import timedelta

from django.utils import timezone

from crm.models import Lead, LeadNote
from crm.telegram import send_to_managers
from house.models import Property
from house.services.crm_import_policy import public_properties_queryset

from . import client_api, pick, team
from .compose import PHONE, _price, object_link, plain, site_url
from .models import BotChat

SHARE = {"keyboard": [[{"text": "📱 Надіслати номер", "request_contact": True}]],
         "resize_keyboard": True, "one_time_keyboard": True}
SITE = {"inline_keyboard": [[{"text": "Усі об'єкти на сайті",
                              "url": site_url("/?utm_source=telegram&utm_medium=bot&utm_campaign=lead")}]]}


def say(chat_id: int, text: str, markup: dict | None = None) -> None:
    data = {"chat_id": chat_id, "text": plain(text)}
    if markup:
        data["reply_markup"] = markup
    client_api.try_call("sendMessage", data)


def _property(payload: str):
    match = re.fullmatch(r"p(\d+)", payload or "")
    if not match:
        return None
    qs = public_properties_queryset(Property.objects.select_related("deal_type"))
    return qs.filter(pk=match.group(1)).first()


def _phone(text: str) -> str:
    digits = re.sub(r"\D", "", text or "")
    if len(digits) == 10 and digits.startswith("0"):
        digits = "38" + digits
    return f"+{digits}" if 11 <= len(digits) <= 13 else ""


def _manager(prop) -> str:
    external = prop.external_sources.filter(source="realtsoft").first() if prop else None
    return external.crm_manager_name.strip() if external else ""


def start(chat: BotChat, payload: str) -> None:
    prop = _property(payload)
    if prop or not chat.property_id:
        chat.property = prop
    chat.save()
    if chat.property:
        p = chat.property
        where = f" · {p.address.strip()}" if p.address else ""
        text = (f"Вітаємо! Це DOMINIUM, нерухомість Закарпаття.\n\nВас цікавить:\n{p.title.strip()}\n"
                f"{_price(p)}{where}\n\nНатисніть «Надіслати номер» нижче, і менеджер зателефонує. "
                "Або просто напишіть питання сюди: вам відповість живий менеджер.")
    else:
        text = ("Вітаємо! Це DOMINIUM, нерухомість Закарпаття.\n\nНапишіть, що шукаєте, або натисніть "
                "«Надіслати номер»: менеджер зателефонує і підбере варіанти.")
    say(chat.chat_id, text, SHARE)
    say(chat.chat_id, "Або підберіть варіанти самі: 4 питання кнопками, і бот покаже об'єкти з фото.", pick.START)
    team.ensure_topic(chat, "🆕 Клієнт відкрив бота" + (" з поста в каналі" if prop else ""))


def take_phone(chat: BotChat, phone: str) -> None:
    lead = chat.lead
    if lead and lead.phone == phone and lead.property_id == chat.property_id \
            and lead.created_at > timezone.now() - timedelta(days=1):
        say(chat.chat_id, "Ваш номер уже в нас, менеджер зателефонує найближчим часом.", {"remove_keyboard": True})
        return
    prop = chat.property
    manager = _manager(prop)
    fields = dict(phone=phone, property=prop, property_url=object_link(prop, "bot")[:500] if prop else "",
                  crm_manager_name=manager[:150])
    if lead and not lead.phone:  # the manager opened it from the topic before the phone came
        Lead.objects.filter(pk=lead.pk).update(**fields)
        lead.refresh_from_db()
    else:
        lead = Lead.objects.create(
            name=chat.name, channel="messenger", source_label="Telegram-бот", utm_source="telegram",
            utm_medium="bot", utm_campaign="channel" if prop else "direct",
            message="Заявка через Telegram-бота" + (f" (@{chat.username})" if chat.username else ""), **fields)
    chat.lead = lead
    chat.save(update_fields=["lead", "updated_at"])
    if not team.ensure_topic(chat, "📩 Нова заявка: клієнт надіслав номер"):
        lines = ["📩 Нова заявка з Telegram-бота", f"👤 Ім'я: {chat.name or 'не вказано'}", f"📞 Телефон: {phone}"]
        if chat.username:
            lines.append(f"💬 Telegram: @{chat.username}")
        lines.append(f"🔗 Об'єкт: {object_link(prop, 'bot')}" if prop else "🔗 Об'єкт: загальний запит")
        if manager:
            lines.append(f"🧑‍💼 Менеджер: {manager}")
        send_to_managers("\n".join(lines))
    team.rename(chat)
    say(chat.chat_id, f"Дякуємо! Заявку прийнято, менеджер зателефонує найближчим часом. "
                      f"Можна й далі писати сюди.\n\nЯкщо зручніше самим: 📞 {PHONE}", {"remove_keyboard": True})
    if prop:
        from .showing import offer_days  # showing imports team, which this module already loads

        offer_days(chat)
    else:
        say(chat.chat_id, "Поки чекаєте, можна подивитися інші об'єкти:", SITE)


def from_client(chat: BotChat, message: dict) -> None:
    text = (message.get("text") or message.get("caption") or "").strip()
    if chat.lead and text:
        LeadNote.objects.create(lead=chat.lead, text=f"Клієнт у боті: {text[:2000]}")
    if not chat.topic_id:
        team.ensure_topic(chat, "💬 Клієнт написав у бота")
    delivered = team.copy_from_client(chat, message)
    if not delivered and chat.lead:
        send_to_managers(f"💬 {chat.name or 'Клієнт'} ({chat.lead.phone}) написав у боті:\n{text[:1500] or '(файл)'}")
    if not chat.lead and not chat.asked_phone:
        chat.asked_phone = True
        chat.save(update_fields=["asked_phone", "updated_at"])
        say(chat.chat_id, "Передали менеджеру, він відповість тут. Щоб він міг і зателефонувати, "
                          "натисніть «Надіслати номер».", SHARE)
    elif not delivered and not chat.lead:
        say(chat.chat_id, "Щоб менеджер зв'язався з вами, натисніть «Надіслати номер».", SHARE)


def handle(update: dict) -> None:
    if update.get("callback_query"):
        from .bot_buttons import handle_callback
        handle_callback(update["callback_query"])
        return
    if update.get("my_chat_member"):
        team.seen_group(update)
        return
    message = update.get("message") or {}
    sender = message.get("from") or {}
    room = message.get("chat") or {}
    if room.get("id") and room["id"] == team.team_chat_id():
        team.from_team(message)
        return
    if room.get("type") != "private" or sender.get("is_bot"):
        return
    chat, _ = BotChat.objects.select_related("lead", "property").get_or_create(chat_id=room["id"])
    name = " ".join(p for p in (sender.get("first_name"), sender.get("last_name")) if p).strip()
    chat.name, chat.username = (name or chat.name)[:150], (sender.get("username") or chat.username)[:100]
    text = (message.get("text") or "").strip()
    contact = message.get("contact")
    if text.startswith("/start"):
        start(chat, text[6:].strip())
    elif text.startswith("/pick"):
        chat.save()
        pick.ask_deal(chat, 0)
    elif text.startswith("/stop"):
        chat.pick = {**(chat.pick or {}), "subscribed": False}
        chat.save()
        say(chat.chat_id, "Підписку вимкнено. Увімкнути знову: /pick і кнопка «Повідомляти про нові».")
    elif contact and contact.get("phone_number"):
        take_phone(chat, _phone(contact["phone_number"]) or contact["phone_number"])
    elif _phone(text) and len(re.sub(r"\d", "", text)) <= 6:
        take_phone(chat, _phone(text))
    else:
        from_client(chat, message)
