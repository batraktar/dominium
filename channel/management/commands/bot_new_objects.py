"""Tell the bot's subscribers about new public objects that fit their saved request.

Runs every 30 minutes from a systemd timer on the server. A client gets at most three cards
per run; the moment of the last check is kept in BotChat.pick["since"], so nothing repeats."""
from datetime import datetime

from django.core.management.base import BaseCommand
from django.utils import timezone

from channel import client_api
from channel.models import BotChat
from channel.pick import _card, matches, summary
from channel.compose import site_url
from dominium_backend.views.site_data import payloads
from house.models import Property
from house.services.crm_import_policy import public_properties_queryset

MAX = 3


def _since(pick: dict):
    raw = pick.get("since") or pick.get("at")
    try:
        return datetime.fromisoformat(raw) if raw else None
    except ValueError:
        return None


class Command(BaseCommand):
    help = "Надіслати підписникам бота нові об'єкти під їхній запит"

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Лише показати, кому що пішло б")

    def handle(self, *args, dry_run=False, **options):
        now = timezone.now()
        chats = [c for c in BotChat.objects.all() if (c.pick or {}).get("subscribed")]
        rows = payloads()["objects"] if chats else []
        sent = 0
        for chat in chats:
            since = _since(chat.pick) or now
            fresh = set(public_properties_queryset(Property.objects.filter(created_at__gt=since)).values_list("id", flat=True))
            found = [r for r in matches([r for r in rows if r["id"] in fresh], chat.pick)][:MAX]
            if found and not dry_run:
                client_api.try_call("sendMessage", {"chat_id": chat.chat_id,
                                                    "text": f"🔔 Новий об'єкт під ваш запит «{summary(chat.pick)}»:"})
                for row in found:
                    text, markup = _card(row)
                    photo = site_url(row["img"]) if row["img"] else ""
                    if not (photo and client_api.try_call("sendPhoto", {"chat_id": chat.chat_id, "photo": photo,
                                                                         "caption": text, "reply_markup": markup})):
                        client_api.try_call("sendMessage", {"chat_id": chat.chat_id, "text": text, "reply_markup": markup})
            sent += len(found)
            self.stdout.write(f"{chat.chat_id}: {len(found)} нових")
            if not dry_run:
                chat.pick = {**chat.pick, "since": now.isoformat()}
                chat.save(update_fields=["pick", "updated_at"])
        self.stdout.write(f"Підписників {len(chats)}, карток {sent}")
