"""Commands a manager types in a client's topic: «!нагадати», «!статус», «!нотатка», «!допомога».
They change the lead in the CRM and are never sent to the client."""
import re
from datetime import datetime, timedelta

from django.utils import timezone

from crm.models import Lead, LeadNote

from . import client_api
from .models import BotChat
from .schedule import KYIV
from .team import HELP, rename, team_chat_id

STATUS = {"нова": "new", "у роботі": "in_progress", "в роботі": "in_progress", "показ": "showing",
          "угода": "deal", "відмова": "lost"}
UNITS = {"хв": 1, "м": 1, "год": 60, "г": 60, "д": 1440, "дн": 1440}


def parse_when(text: str, now: datetime | None = None) -> tuple[datetime | None, str]:
    """«2год подзвонити», «30хв …», «завтра 10:00 …», «18:00 …», «12.12 10:00 …» → (time, rest)."""
    local = (now or timezone.now()).astimezone(KYIV)
    text = text.strip()
    m = re.match(r"(\d+)\s*(хв|год|дн|г|м|д)\b\.?\s*(.*)", text, re.I | re.S)
    if m:
        return local + timedelta(minutes=int(m.group(1)) * UNITS[m.group(2).lower()]), m.group(3).strip()
    m = re.match(r"(?:(завтра|післязавтра)|(\d{1,2})\.(\d{1,2}))?\s*(\d{1,2})[:.](\d{2})\s*(.*)", text, re.I | re.S)
    if not m or int(m.group(4)) > 23 or int(m.group(5)) > 59:
        return None, text
    day = local
    if m.group(1):
        day = local + timedelta(days=1 if m.group(1).lower() == "завтра" else 2)
    elif m.group(2):
        try:
            day = local.replace(month=int(m.group(3)), day=int(m.group(2)))
        except ValueError:
            return None, text
        if day.date() < local.date():
            day = day.replace(year=day.year + 1)
    at = day.replace(hour=int(m.group(4)), minute=int(m.group(5)), second=0, microsecond=0)
    if at <= local and not (m.group(1) or m.group(2)):
        at += timedelta(days=1)
    return at, m.group(6).strip()


def ensure_lead(chat: BotChat) -> Lead:
    if not chat.lead:
        chat.lead = Lead.objects.create(name=chat.name, channel="messenger", property=chat.property,
                                        source_label="Telegram-бот", utm_source="telegram", utm_medium="bot",
                                        message="Клієнт написав у бота без номера")
        chat.save(update_fields=["lead", "updated_at"])
    return chat.lead


def run(chat: BotChat, text: str, sender: dict) -> str:
    word, _, rest = text[1:].partition(" ")
    word = word.lower().split("@")[0]
    if word in ("нагадати", "remind"):
        at, what = parse_when(rest)
        if not at:
            return "Не зрозумів час. Приклади: !нагадати 2год подзвонити · !нагадати завтра 10:00 показ"
        lead = ensure_lead(chat)
        Lead.objects.filter(pk=lead.pk).update(next_action_at=at, next_action=(what or "наступний крок")[:200],
                                               reminded_at=None)
        return f"⏰ Нагадаю тут {at:%d.%m о %H:%M}: {what or 'наступний крок'}"
    if word in ("статус", "status"):
        key = rest.strip().lower()
        code = next((v for k, v in STATUS.items() if key.startswith(k)), None)
        if not code:
            return "Статуси: нова, у роботі, показ, угода, відмова (причина)"
        lead = ensure_lead(chat)
        reason = rest.strip()[len("відмова"):].strip() if code == "lost" else ""
        Lead.objects.filter(pk=lead.pk).update(status=code, lost_reason=reason[:200] if code == "lost" else lead.lost_reason)
        method = "closeForumTopic" if code in ("deal", "lost") else "reopenForumTopic"
        client_api.try_call(method, {"chat_id": team_chat_id(), "message_thread_id": chat.topic_id})
        chat.lead.refresh_from_db()
        rename(chat)
        return f"✅ Статус заявки: {dict(Lead.STATUS_CHOICES)[code]}"
    if word in ("нотатка", "note"):
        if not rest.strip():
            return "Напишіть текст після !нотатка"
        who = " ".join(p for p in (sender.get("first_name"), sender.get("last_name")) if p) or "Менеджер"
        LeadNote.objects.create(lead=ensure_lead(chat), text=f"{who}: {rest.strip()[:2000]}")
        return "📝 Записав у заявку."
    return HELP
