"""The managers' group with topics: one topic per client of the bot. What the client writes
is copied into the topic; what a manager writes in the topic goes to the client from the bot;
lines starting with «!» are commands (team_commands). CRM reminders land in the same topic."""
import logging

from django.utils import timezone

from crm.models import Lead, LeadNote

from . import client_api
from .compose import _price, object_link, plain, site_url
from .models import BotChat, ChannelSettings, TeamGroup

logger = logging.getLogger(__name__)
HELP = ("Пишіть у цю гілку: повідомлення піде клієнту від імені бота.\n"
        "Команди (клієнт їх не бачить):\n"
        "!нагадати 2год подзвонити · !нагадати завтра 10:00 показ · !нагадати 18:00 текст\n"
        "!статус у роботі | показ | угода | відмова причина\n"
        "!нотатка текст (тільки в заявку)")


def team_chat_id() -> int | None:
    return ChannelSettings.load().team_chat_id


def _who(chat: BotChat) -> str:
    return chat.name or (f"@{chat.username}" if chat.username else "Клієнт")


def topic_title(chat: BotChat) -> str:
    phone = chat.lead.phone if chat.lead and chat.lead.phone else "без номера"
    where = f" · {chat.property.title.strip()}" if chat.property else ""
    return plain(f"{_who(chat)} · {phone}{where}")[:128]


def post(chat: BotChat, text: str, markup: dict | None = None) -> bool:
    group = team_chat_id()
    if not group or not chat.topic_id:
        return False
    data = {"chat_id": group, "message_thread_id": chat.topic_id, "text": plain(text),
            "link_preview_options": {"is_disabled": True}}
    if markup:
        data["reply_markup"] = markup
    return client_api.try_call("sendMessage", data) is not None


def card(chat: BotChat) -> str:
    lines = ["👤 " + _who(chat)]
    if chat.username:
        lines.append(f"💬 Telegram: @{chat.username}")
    lines.append(f"📞 {chat.lead.phone}" if chat.lead and chat.lead.phone else "📞 Номер ще не надіслав")
    if chat.property:
        prop = chat.property
        lines.append(f"🏡 {prop.title.strip()} · {_price(prop)}\n{object_link(prop, 'bot')}")
    else:
        lines.append("🏡 Об'єкт не обрано: загальний запит")
    if chat.lead:
        lines.append(f"🗂 Заявка №{chat.lead.pk}: {site_url('/api/admin/#leads')}")
        if chat.lead.crm_manager_name:
            lines.append(f"🧑‍💼 Менеджер об'єкта: {chat.lead.crm_manager_name}")
    return "\n".join(lines)


def ensure_topic(chat: BotChat, reason: str) -> bool:
    """Open the client's topic (once) and post the card; later calls only add the reason line."""
    group = team_chat_id()
    if not group:
        return False
    if not chat.topic_id:
        topic = client_api.try_call("createForumTopic", {"chat_id": group, "name": topic_title(chat),
                                                         "icon_color": 0x6FB9F0})
        if not topic:
            return False
        chat.topic_id = topic["message_thread_id"]
        chat.save(update_fields=["topic_id", "updated_at"])
        post(chat, f"{reason}\n\n{card(chat)}\n\n{HELP}", _buttons())
        return True
    return post(chat, f"{reason}\n\n{card(chat)}", _buttons())


def _buttons() -> dict:
    from .team_buttons import KB  # team_buttons imports this module

    return KB


def rename(chat: BotChat) -> None:
    group = team_chat_id()
    if group and chat.topic_id:
        client_api.try_call("editForumTopic", {"chat_id": group, "message_thread_id": chat.topic_id,
                                               "name": topic_title(chat)})


def copy_from_client(chat: BotChat, message: dict) -> bool:
    group = team_chat_id()
    if not group or not chat.topic_id:
        return False
    return client_api.try_call("copyMessage", {"chat_id": group, "message_thread_id": chat.topic_id,
                                               "from_chat_id": chat.chat_id,
                                               "message_id": message["message_id"]}) is not None


def notify_lead(lead: Lead, text: str) -> bool:
    """CRM reminder into the client's topic; False when the lead has no topic (send it the old way)."""
    chat = BotChat.objects.filter(lead=lead, topic_id__isnull=False).select_related("lead", "property").first()
    return bool(chat) and team_chat_id() is not None and post(chat, text)


def from_team(message: dict) -> None:
    from .team_commands import run  # the commands import this module

    thread = message.get("message_thread_id")
    sender = message.get("from") or {}
    if not thread or sender.get("is_bot"):
        return
    chat = BotChat.objects.filter(topic_id=thread).select_related("lead", "property").first()
    if not chat:
        return
    text = (message.get("text") or message.get("caption") or "").strip()
    if text.startswith(("!", "/")):
        post(chat, run(chat, text, sender))
        return
    sent = client_api.try_call("copyMessage", {"chat_id": chat.chat_id, "from_chat_id": message["chat"]["id"],
                                               "message_id": message["message_id"]})
    if not sent:
        post(chat, "⚠️ Клієнту не доставлено: можливо, він зупинив бота.")
        return
    if chat.lead:
        manager = " ".join(p for p in (sender.get("first_name"), sender.get("last_name")) if p) or "Менеджер"
        LeadNote.objects.create(lead=chat.lead, text=f"{manager} у боті: {text[:2000] or '(файл)'}")
        if chat.lead.status == "new":
            Lead.objects.filter(pk=chat.lead.pk).update(status="in_progress", updated_at=timezone.now())


def seen_group(update: dict) -> None:
    """The bot was added to (or removed from) a group: remember it for the admin's choice."""
    member = update.get("my_chat_member") or {}
    group = member.get("chat") or {}
    if group.get("type") not in ("group", "supergroup"):
        return
    status = (member.get("new_chat_member") or {}).get("status", "")
    rights = member.get("new_chat_member") or {}
    TeamGroup.objects.update_or_create(chat_id=group["id"], defaults={
        "title": (group.get("title") or "")[:150], "is_forum": bool(group.get("is_forum")),
        "can_manage_topics": bool(rights.get("can_manage_topics")),
        "active": status in ("member", "administrator")})
