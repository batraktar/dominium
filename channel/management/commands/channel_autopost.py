"""Post new objects to the Telegram channel. Run by a timer; does nothing until
CHANNEL_AUTOPOST=1 and TELEGRAM_CHANNEL_ID are set."""
import time

from django.conf import settings
from django.core.management.base import BaseCommand

from channel import telegram_api
from channel.publish import autopost_candidates, publish


class Command(BaseCommand):
    help = "Публікує нові об'єкти в Telegram-канал (не більше --limit за запуск)."

    def add_arguments(self, parser):
        parser.add_argument("--limit", type=int, default=3)

    def handle(self, *args, limit, **options):
        if not getattr(settings, "CHANNEL_AUTOPOST", False):
            self.stdout.write("Автопостинг вимкнено (CHANNEL_AUTOPOST).")
            return
        if not telegram_api.is_configured():
            self.stdout.write("Канал не підключено (TELEGRAM_CHANNEL_ID).")
            return
        sent = 0
        for n, prop in enumerate(autopost_candidates(limit)):
            if n:
                time.sleep(3)  # a gap between posts, so the channel is not flooded
            post = publish(prop, auto=True)
            sent += post.status == "sent"
            if post.status != "sent":
                self.stderr.write(f"#{prop.pk}: {post.error}")
        self.stdout.write(f"Опубліковано в каналі: {sent}")
