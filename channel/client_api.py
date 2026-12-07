"""The client bot (@dominium_realty_agency_bot): clients write to it, managers answer through
the topics of their group. Separate from the site's ADMIN bot that posts to the channel."""
import logging

import requests
from django.conf import settings

from .telegram_api import ChannelError, _human

logger = logging.getLogger(__name__)


def token() -> str:
    return str(getattr(settings, "TELEGRAM_CLIENT_BOT_TOKEN", "") or "").strip()


def username() -> str:
    return str(getattr(settings, "TELEGRAM_CLIENT_BOT_USERNAME", "") or "").strip().lstrip("@")


def call(method: str, data: dict) -> dict:
    if not token():
        raise ChannelError("Клієнтського бота не підключено: немає TELEGRAM_CLIENT_BOT_TOKEN.")
    try:
        response = requests.post(f"https://api.telegram.org/bot{token()}/{method}", json=data, timeout=20)
        body = response.json()
    except (requests.RequestException, ValueError) as exc:
        raise ChannelError(f"Telegram недоступний: {exc.__class__.__name__}") from exc
    if not body.get("ok"):
        raise ChannelError(_human(str(body.get("description") or f"HTTP {response.status_code}"))[:280])
    return body["result"]


def try_call(method: str, data: dict) -> dict | None:
    """The same, but a failure is only logged: a reply that did not go out must not break the webhook."""
    try:
        return call(method, data)
    except ChannelError as exc:
        logger.warning("Клієнтський бот: %s не вдалося: %s", method, exc)
        return None
