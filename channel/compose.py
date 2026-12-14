"""The text of a channel post, built from the object: title, price, area, rooms,
the first sentence of the description, the link with Telegram marks and the phone."""
import html
import re

from django.conf import settings

PHONE = "+38 077 003 21 21"
CAPTION_LIMIT = 1024  # Telegram limit for a photo caption
ICONS = {"Будинок": "🏡", "Квартира": "🏢", "Ділянка": "🌳", "Земельна ділянка": "🌳", "Комерційна": "🏬"}


def plain(text: str) -> str:
    """Only the short hyphen in posts: the owner does not want long dashes (07.12)."""
    return re.sub(r"\s*[\u2014\u2013]\s*", " - ", text or "").replace("  ", " ")


def _words(text: str) -> set[str]:
    text = (text or "").lower().replace("\u2019", "'").replace("\u02bc", "'")
    return {w for w in re.findall(r"[\w']+", text) if len(w) > 2}


def lead_link(prop) -> str:
    """The button «Залишити заявку»: opens the bot with the object, the bot takes the phone."""
    bot = str(getattr(settings, "TELEGRAM_CLIENT_BOT_USERNAME", "") or "").lstrip("@")
    if not bot:
        return object_link(prop, "lead") + "#o-lead"
    return f"https://t.me/{bot}?start=p{prop.pk}"


def site_url(path: str = "") -> str:
    scheme = getattr(settings, "SEO_CANONICAL_SCHEME", "") or "https"
    host = getattr(settings, "SEO_CANONICAL_HOST", "") or "dominium.com.ua"
    return f"{scheme}://{host}{path}"


def object_link(prop, campaign: str) -> str:
    return site_url(f"{prop.get_absolute_url()}?utm_source=telegram&utm_medium=channel&utm_campaign={campaign}")


def _num(value) -> str:
    return f"{int(round(value)):,}".replace(",", " ")


def _first_sentence(description: str) -> str:
    text = html.unescape(re.sub(r"<[^>]+>", " ", description or ""))
    text = re.sub(r"\s+", " ", text).strip()
    if not text:
        return ""
    match = re.match(r"(.{20,300}?[.!?])(\s|$)", text)
    sentence = match.group(1) if match else text[:200].rsplit(" ", 1)[0] + "…"
    return sentence


def _price(prop) -> str:
    symbol = {"USD": "$", "EUR": "€", "UAH": "₴"}.get(prop.price_currency or "USD", "$")
    if not prop.price:
        return "Ціна за запитом"
    rent = prop.deal_type and "оренд" in prop.deal_type.name.lower()
    return f"{_num(prop.price)} {symbol}" + (" / міс" if rent else "")


def default_text(prop) -> str:
    kind = prop.property_type.name if prop.property_type else "Об'єкт"
    deal = prop.deal_type.name if prop.deal_type else ""
    icon = ICONS.get(kind, "🏠")
    head = f"{icon} {kind}" + (f" · {deal.lower()}" if deal else "")
    known = _words(f"{kind} {deal} {prop.address} {getattr(prop, 'city', '') or ''}")
    if not _words(prop.title) <= known:  # «Продаж, Будинок, Кам'яниця» only repeats the line above
        head += f"\n{prop.title.strip()}"
    facts = [_price(prop)]
    if prop.area:
        facts.append(prop.area_label)
    if prop.rooms_known:
        facts.append(f"{prop.rooms_known} кімн.")
    parts = [head, " · ".join(facts)]
    if prop.address:
        parts.append(f"📍 {prop.address.strip()}")
    sentence = _first_sentence(prop.description)
    if sentence:
        parts.append(sentence)
    parts.append(f"📞 {PHONE}")
    return plain("\n\n".join(parts))[:CAPTION_LIMIT]


def article_link(article, campaign: str) -> str:
    return site_url(f"{article.get_absolute_url()}?utm_source=telegram&utm_medium=channel&utm_campaign={campaign}")


def article_text(article) -> str:
    parts = [f"📰 {article.title.strip()}"]
    if article.summary:
        parts.append(article.summary.strip())
    parts.append(f"📞 {PHONE}")
    return plain("\n\n".join(parts))[:CAPTION_LIMIT]


def news_text(item) -> str:
    parts = [f"🗞 {item.title.strip()}"]
    if item.summary:
        parts.append(item.summary.strip())
    if item.source:
        parts.append(f"Джерело: {item.source}")
    return plain("\n\n".join(parts))[:CAPTION_LIMIT]
