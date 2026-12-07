"""Webhook of the site's bot. Telegram signs every call with the secret token set by
`manage.py channel_bot_setup`; anything else gets 403."""
import json
import logging
import secrets

from django.conf import settings
from django.http import HttpResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from .bot import handle

logger = logging.getLogger(__name__)


@csrf_exempt
@require_POST
def webhook(request):
    expected = str(getattr(settings, "TELEGRAM_WEBHOOK_SECRET", "") or "")
    given = request.headers.get("X-Telegram-Bot-Api-Secret-Token", "")
    if not expected or not secrets.compare_digest(given, expected):
        return HttpResponse(status=403)
    try:
        handle(json.loads(request.body or b"{}"))
    except Exception:  # answer 200 anyway: Telegram would retry the same update forever
        logger.exception("Бот не обробив повідомлення.")
    return HttpResponse("ok")
