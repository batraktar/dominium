"""Publishing an object in the channel: by the admin's button or automatically.

Every attempt is written to ChannelPost, so the object page shows what went out and
the automatic run never posts the same object twice."""
import io
import logging
from datetime import timedelta

from django.conf import settings
from django.utils import timezone

from house.models import Property
from house.services.crm_import_policy import is_public_property, public_properties_queryset

from . import telegram_api
from .compose import CAPTION_LIMIT, default_text, object_link
from .models import ChannelPost

logger = logging.getLogger(__name__)


def _main_photo_jpeg(prop) -> bytes | None:
    image = sorted(prop.images.all(), key=lambda i: (not i.is_main, i.sort_order, i.id))
    if not image or not image[0].image:
        return None
    try:
        from PIL import Image

        with image[0].image.open("rb") as f, Image.open(f) as img:
            img = img.convert("RGB")
            img.thumbnail((1920, 1920))
            out = io.BytesIO()
            img.save(out, "JPEG", quality=88)
            return out.getvalue()
    except Exception as exc:  # missing file or unreadable picture: the post goes as text
        logger.warning("Фото об'єкта #%s не прочитано: %s", prop.pk, exc)
        return None


def publish(prop: Property, text: str | None = None, *, author=None, auto: bool = False) -> ChannelPost:
    text = (text or default_text(prop)).strip()[:CAPTION_LIMIT]
    post = ChannelPost(property=prop, text=text, auto=auto, author=author, channel=telegram_api.channel_id())
    if not telegram_api.is_configured():
        post.status, post.error = "failed", "Канал не підключено: немає TELEGRAM_CHANNEL_ID."
    elif not is_public_property(prop):
        post.status, post.error = "failed", "Об'єкт не показується на сайті (архів або без мітки «реклама»)."
    else:
        campaign = "autopost" if auto else "manual"
        url = object_link(prop, campaign)
        buttons = [("Дивитись на сайті", url), ("Залишити заявку", url + "#o-lead")]
        try:
            post.message_id = telegram_api.send_post(text, _main_photo_jpeg(prop), buttons)
            post.status = "sent"
        except telegram_api.ChannelError as exc:
            post.status, post.error = "failed", str(exc)[:300]
    post.save()
    return post


def autopost_candidates(limit: int):
    """Public objects added in the last days that never went to the channel."""
    days = int(getattr(settings, "CHANNEL_AUTOPOST_DAYS", 2) or 2)
    since = timezone.now() - timedelta(days=days)
    return (
        public_properties_queryset()
        .filter(created_at__gte=since)
        .exclude(channel_posts__isnull=False)
        .select_related("property_type", "deal_type")
        .prefetch_related("images")
        .order_by("created_at", "id")[:limit]
    )
