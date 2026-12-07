"""Send a plain message to the managers' Telegram chats (same bot and chats as site requests)."""
import logging

import requests
from django.conf import settings

logger = logging.getLogger(__name__)


def send_to_managers(text: str) -> bool:
    token = getattr(settings, "TELEGRAM_BOT_TOKEN", "")
    chat_ids = getattr(settings, "TELEGRAM_CHAT_IDS", [])
    if not token or not chat_ids:
        logger.error("Telegram не налаштовано: нагадування не надіслано.")
        return False
    url = f"https://api.telegram.org/bot{token}/sendMessage"
    ok = True
    for chat_id in chat_ids:
        try:
            response = requests.post(url, json={"chat_id": chat_id, "text": text}, timeout=10)
            response.raise_for_status()
        except requests.RequestException as exc:
            logger.warning("Telegram недоступний (%s): %s", chat_id, exc)
            ok = False
    return ok
