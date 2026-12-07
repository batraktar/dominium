"""Publishing in the channel: an object or an article, by the admin's button or by the factory.

Every attempt is written to ChannelPost, so the admin sees what went out and the factory
never posts the same thing twice."""
import io
import logging

from house.models import Article, Property
from house.services.crm_import_policy import is_public_property

from . import telegram_api, telegraph
from .compose import (CAPTION_LIMIT, article_link, article_text, default_text, lead_link, news_text, object_link,
                      plain)
from .models import ChannelPost, NewsItem

logger = logging.getLogger(__name__)


def _jpeg(field_file, label) -> bytes | None:
    if not field_file:
        return None
    try:
        from PIL import Image

        with field_file.open("rb") as f, Image.open(f) as img:
            img = img.convert("RGB")
            img.thumbnail((1920, 1920))
            out = io.BytesIO()
            img.save(out, "JPEG", quality=88)
            return out.getvalue()
    except Exception as exc:  # missing file or unreadable picture: the post goes as text
        logger.warning("Фото (%s) не прочитано: %s", label, exc)
        return None


def _main_photo(prop):
    images = sorted(prop.images.all(), key=lambda i: (not i.is_main, i.sort_order, i.id))
    return images[0].image if images and images[0].image else None


def _send(post: ChannelPost, photo: bytes | None, buttons) -> ChannelPost:
    try:
        post.message_id = telegram_api.send_post(post.text, photo, buttons)
        post.status = "sent"
    except telegram_api.ChannelError as exc:
        post.status, post.error = "failed", str(exc)[:300]
    post.save()
    return post


def _new(kind, text, author, auto, slot, **target) -> ChannelPost | None:
    post = ChannelPost(kind=kind, text=plain(text).strip()[:CAPTION_LIMIT], auto=auto, author=author, slot=slot,
                       channel=telegram_api.channel_id(), **target)
    if not telegram_api.is_configured():
        post.status, post.error = "failed", "Канал не підключено: немає TELEGRAM_CHANNEL_ID."
        post.save()
    return post


def publish(prop: Property, text: str | None = None, *, author=None, auto=False, slot="") -> ChannelPost:
    post = _new("object", text or default_text(prop), author, auto, slot, property=prop)
    if post.pk:
        return post
    if not is_public_property(prop):
        post.status, post.error = "failed", "Об'єкт не показується на сайті (архів або без мітки «реклама»)."
        post.save()
        return post
    url = object_link(prop, "autopost" if auto else "manual")
    buttons = [("Дивитись на сайті", url), ("Залишити заявку", lead_link(prop))]
    return _send(post, _jpeg(_main_photo(prop), f"об'єкт #{prop.pk}"), buttons)


def publish_article(article: Article, *, telegraph_page=False, text=None, author=None, auto=False,
                    slot="") -> ChannelPost:
    post = _new("article", text or article_text(article), author, auto, slot, article=article)
    if post.pk:
        return post
    if not article.is_published:
        post.status, post.error = "failed", "Стаття не опублікована на сайті."
        post.save()
        return post
    site = article_link(article, "autopost" if auto else "manual")
    buttons = [("Читати на сайті", site)]
    if telegraph_page:
        try:
            post.telegraph_url = telegraph.create_page(article, site)
            buttons = [("Читати в Telegram", post.telegraph_url), ("На сайті", site)]
        except telegram_api.ChannelError as exc:
            logger.warning("Telegraph не створив сторінку (%s), шлю посиланням на сайт.", exc)
    return _send(post, _jpeg(article.cover_image, f"стаття {article.pk}"), buttons)


def _remote_photo(url: str) -> bytes | None:
    if not url:
        return None
    try:
        import requests

        response = requests.get(url, timeout=15)
        response.raise_for_status()
        return response.content if response.headers.get("content-type", "").startswith("image/") else None
    except Exception as exc:  # the news goes as text
        logger.warning("Фото новини не завантажено: %s", exc.__class__.__name__)
        return None


def publish_news(item: NewsItem, *, author=None, auto=False, slot="") -> ChannelPost:
    post = _new("news", news_text(item), author, auto, slot, news=item)
    if post.pk:
        return post
    return _send(post, _remote_photo(item.image_url), [("Читати новину", item.url)])


def publish_item(entry: dict, *, author=None, auto=False, slot="") -> ChannelPost:
    """One entry of picker.queue()."""
    if entry["kind"] == "news":
        return publish_news(entry["item"], author=author, auto=auto, slot=slot)
    if entry["kind"] == "article":
        return publish_article(entry["item"], telegraph_page=entry["telegraph"], author=author, auto=auto, slot=slot)
    return publish(entry["item"], author=author, auto=auto, slot=slot)
