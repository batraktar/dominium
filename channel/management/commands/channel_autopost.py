"""The post factory: run by a timer every 10 minutes. Posts one item when a slot of the
schedule (admin tab «Telegram») is due; does nothing while the factory is off."""
from django.core.management.base import BaseCommand

from channel import telegram_api
from channel.models import ChannelSettings
from channel.news import fetch
from channel.picker import queue
from channel.publish import publish_item
from channel.schedule import due_slot


class Command(BaseCommand):
    help = "Фабрика постів Telegram-каналу: один пост, коли настав слот розкладу."

    def handle(self, *args, **options):
        cfg = ChannelSettings.load()
        if not cfg.autopost:
            self.stdout.write("Фабрику вимкнено в адмінці (Telegram → «Працює сама»).")
            return
        if not telegram_api.is_configured():
            self.stdout.write("Канал не підключено (TELEGRAM_CHANNEL_ID).")
            return
        if cfg.post_news:
            added = fetch(cfg)
            if added:
                self.stdout.write(f"Нових новин ринку: {added}.")
        slot = due_slot(cfg)
        if not slot:
            self.stdout.write("Зараз не час публікації.")
            return
        items = queue(cfg, 1)
        if not items:
            self.stdout.write(f"Слот {slot}: черга порожня.")
            return
        post = publish_item(items[0], auto=True, slot=slot)
        if post.status == "sent":
            self.stdout.write(f"Слот {slot}: опубліковано ({post.kind}).")
        else:
            self.stderr.write(f"Слот {slot}: {post.error}")
