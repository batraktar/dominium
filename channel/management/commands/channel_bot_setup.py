"""Connects the site's bot to the site: webhook with a secret, the name and the texts clients
see. Run once after deploy (and after changing TELEGRAM_WEBHOOK_SECRET)."""
import json

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from channel import telegram_api
from channel.compose import site_url

NAME = "DOMINIUM"
SHORT = "Нерухомість Закарпаття: залиште номер, і менеджер зателефонує. Канал: @dominium_estate"
ABOUT = ("Агенція нерухомості DOMINIUM: квартири, будинки й ділянки в Ужгороді, Хусті та по Закарпаттю.\n\n"
         "Натисніть «Старт» і поділіться номером: менеджер зателефонує, відповість на питання і домовиться "
         "про перегляд.\n\n📞 +38 077 003 21 21\n🌐 dominium.com.ua")


class Command(BaseCommand):
    help = "Вебхук бота сайту і його профіль для клієнтів."

    def handle(self, *args, **options):
        secret = str(getattr(settings, "TELEGRAM_WEBHOOK_SECRET", "") or "")
        if len(secret) < 20:
            raise CommandError("Немає TELEGRAM_WEBHOOK_SECRET (мінімум 20 символів) у .env.")
        steps = [
            ("setWebhook", {"url": site_url("/api/telegram/webhook/"), "secret_token": secret,
                            "allowed_updates": json.dumps(["message"]), "drop_pending_updates": True}),
            ("setMyName", {"name": NAME}),
            ("setMyShortDescription", {"short_description": SHORT}),
            ("setMyDescription", {"description": ABOUT}),
            ("setMyCommands", {"commands": json.dumps([{"command": "start", "description": "Залишити заявку"}])}),
        ]
        for method, data in steps:
            try:
                telegram_api._call(method, data)
                self.stdout.write(f"{method}: OK")
            except telegram_api.ChannelError as exc:
                self.stderr.write(f"{method}: {exc}")
