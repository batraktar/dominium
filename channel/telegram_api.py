"""Sending one post to the channel through the Telegram Bot API (the site's bot).

A post with a photo goes as sendPhoto with the photo file and two link buttons;
when the photo is refused or missing, as sendMessage with the same buttons."""
import logging

import requests
from django.conf import settings

logger = logging.getLogger(__name__)


class ChannelError(Exception):
    pass


FATAL = ("unauthorized", "chat not found", "rights", "bot is not a member", "kicked")
HUMAN = [
    ("unauthorized", "Telegram не прийняв ключ бота (TELEGRAM_BOT_TOKEN)."),
    ("chat not found", "Канал не знайдено: перевірте адресу каналу і що бот у ньому є."),
    ("rights", "Бот не має права публікувати: зробіть його адміністратором каналу."),
    ("bot is not a member", "Бота немає в каналі: додайте його адміністратором."),
    ("kicked", "Бота видалили з каналу: додайте його знову."),
]


def _human(description: str) -> str:
    low = description.lower()
    for key, text in HUMAN:
        if key in low:
            return text
    return description


def channel_id() -> str:
    return str(getattr(settings, "TELEGRAM_CHANNEL_ID", "") or "").strip()


def is_configured() -> bool:
    return bool(channel_id() and getattr(settings, "TELEGRAM_BOT_TOKEN", ""))


def _call(method: str, data: dict, files=None) -> dict:
    url = f"https://api.telegram.org/bot{settings.TELEGRAM_BOT_TOKEN}/{method}"
    try:
        response = requests.post(url, data=data, files=files, timeout=30)
        body = response.json()
    except (requests.RequestException, ValueError) as exc:
        raise ChannelError(f"Telegram недоступний: {exc.__class__.__name__}") from exc
    if not body.get("ok"):
        raise ChannelError(_human(str(body.get("description") or f"HTTP {response.status_code}"))[:280])
    return body["result"]


def send_post(text: str, photo: bytes | None, buttons: list[tuple[str, str]]) -> int:
    import json

    markup = json.dumps({"inline_keyboard": [[{"text": t, "url": u} for t, u in buttons]]})
    base = {"chat_id": channel_id(), "reply_markup": markup}
    if photo:
        try:
            result = _call("sendPhoto", {**base, "caption": text}, files={"photo": ("photo.jpg", photo)})
            return result["message_id"]
        except ChannelError as exc:
            if any(text in str(exc) for _key, text in HUMAN):
                raise  # the channel or the bot is wrong: a text post would fail the same way
            logger.warning("Фото не прийнято (%s), шлю текстом.", exc)
    result = _call("sendMessage", {**base, "text": text})
    return result["message_id"]
