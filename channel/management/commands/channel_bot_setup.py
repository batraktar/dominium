"""Connects the client bot (@dominium_realty_agency_bot) to the site: the webhook with a secret
and the /start command. The bot's name and description stay as the team set them.
Run after deploy and after changing TELEGRAM_WEBHOOK_SECRET."""
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from channel import client_api
from channel.compose import site_url
from channel.telegram_api import ChannelError


MINI_APP = site_url("/search/?utm_source=telegram&utm_medium=miniapp&utm_campaign=menu")


class Command(BaseCommand):
    help = "Вебхук клієнтського бота і команда /start."

    def handle(self, *args, **options):
        secret = str(getattr(settings, "TELEGRAM_WEBHOOK_SECRET", "") or "")
        if len(secret) < 20:
            raise CommandError("Немає TELEGRAM_WEBHOOK_SECRET (мінімум 20 символів) у .env.")
        steps = [
            ("setWebhook", {"url": site_url("/api/telegram/webhook/"), "secret_token": secret,
                            "allowed_updates": ["message", "my_chat_member", "callback_query"],
                            "drop_pending_updates": True}),
            ("setMyCommands", {"commands": [{"command": "start", "description": "Почати / залишити заявку"},
                                            {"command": "pick", "description": "Підібрати об'єкт кнопками"},
                                            {"command": "stop", "description": "Вимкнути сповіщення про нові"}]}),
            ("setChatMenuButton", {"menu_button": {"type": "web_app", "text": "Пошук",
                                                   "web_app": {"url": MINI_APP}}}),
        ]
        for method, data in steps:
            try:
                client_api.call(method, data)
                self.stdout.write(f"{method}: OK")
            except ChannelError as exc:
                self.stderr.write(f"{method}: {exc}")
        info = client_api.call("getWebhookInfo", {})
        self.stdout.write(f"Вебхук: {'стоїть' if info.get('url') else 'немає'}, помилка: {info.get('last_error_message') or 'немає'}")
